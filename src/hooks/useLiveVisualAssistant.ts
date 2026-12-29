import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraSystemState } from '../services/CameraController';
import { computeFrameDifferenceScore } from '../services/FrameCapture';
import {
  hasSignificantItemChange,
  LiveSceneContext,
  type SceneSnapshot,
} from '../services/LiveSceneContext';
import {
  LocalObjectDetectorService,
  type LocalDetectorStatus,
} from '../services/LocalObjectDetector';
import {
  estimateLowLightFromSignature,
  getNightModeMessage,
  type LowLightEstimate,
} from '../services/NightModeService';
import { analyzeLiveFrameWithServer } from '../services/VisualAnalysisService';
import { createClientId } from '../services/storageRepository';
import type { SpeechPriority } from '../utils/audioIntelligence';
import {
  DETECTION_MODE_CONFIG,
  formatLocalDetectionSpeech,
  hasLocalSceneShifted,
  isSceneStale,
  shouldTriggerAdaptiveGeminiCall,
  VisionMetricsTracker,
  type DetectionMode,
  type LocalDetection,
  type VisionDiagnosticsSnapshot,
} from '../utils/visionPipeline';
import type { AnalysisPreferencesInput, VisionMode } from '../utils/voxsightLogic';
import type { UseCameraStreamReturn } from './useCameraStream';

export type LiveIntervalOptionMs = 4000 | 6000 | 10000 | 15000;

export interface SceneSpeakMeta {
  priority: SpeechPriority | 'normal' | 'ambient';
  objectLabels?: string[];
  confidence?: number;
  category?: string;
}

export interface UseLiveVisualAssistantReturn {
  cameraState: CameraSystemState;
  isLiveAnalysisActive: boolean;
  isSamplingFrame: boolean;
  intervalMs: LiveIntervalOptionMs;
  detectionMode: DetectionMode;
  localDetections: LocalDetection[];
  detectorStatus: LocalDetectorStatus;
  detectorDelegate: 'GPU' | 'CPU' | 'none';
  snapshots: SceneSnapshot[];
  latestSnapshot: SceneSnapshot | null;
  liveError: string | null;
  framesAnalyzedCount: number;
  lowLightEstimate: LowLightEstimate;
  isLatestSceneStale: boolean;
  diagnostics: VisionDiagnosticsSnapshot;
  setIntervalMs: (ms: LiveIntervalOptionMs) => void;
  startLiveAssistance: () => boolean;
  pauseVisualAnalysis: () => void;
  resumeVisualAnalysis: () => boolean;
  stopAll: () => void;
  analyzeNow: (options?: { question?: string; forceSpeak?: boolean }) => Promise<boolean>;
  describeFromContextOrFresh: (kind: 'around' | 'front' | 'place' | 'changes') => Promise<boolean>;
  clearLiveContext: () => void;
  clearError: () => void;
}

/**
 * Hybrid Real-Time Visual Assistant Pipeline:
 * 1. Fast local MediaPipe EfficientDet-Lite0 Web Worker (off main thread, ~40-150ms).
 * 2. Cheap 16x16 luma diff gate runs BEFORE full canvas resize or WebP/JPEG encoding.
 * 3. Adaptive Gemini 3.5 Flash Lite deep analysis with AbortController cancellation &
 *    monotonic sequence guards so stale responses never overwrite newer scene state.
 * 4. Full 3-state separation ('off' / 'preview' / 'live-assistance') & zero leaks on stop.
 */
export function useLiveVisualAssistant(params: {
  camera: UseCameraStreamReturn;
  mode: VisionMode;
  preferences: AnalysisPreferencesInput;
  onSpeakScene: (text: string, meta: SceneSpeakMeta) => void;
  onFrameCapturedForMemory?: (frame: { base64: string; mimeType: string }) => void;
}): UseLiveVisualAssistantReturn {
  const { camera, mode, preferences, onSpeakScene, onFrameCapturedForMemory } = params;
  const detectionMode: DetectionMode = preferences.detectionMode ?? 'balanced';

  const contextRef = useRef<LiveSceneContext>(new LiveSceneContext());
  const metricsRef = useRef<VisionMetricsTracker>(new VisionMetricsTracker());
  const detectorRef = useRef<LocalObjectDetectorService | null>(null);

  const inFlightAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const lastSignatureRef = useRef<number[] | null>(null);
  const lastGeminiAtRef = useRef(0);
  const lastLocalLabelsRef = useRef<string[]>([]);
  const localLoopTimerRef = useRef<number | null>(null);
  const localTickInFlightRef = useRef(false);
  const liveActiveRef = useRef(false);
  const modeRef = useRef(mode);
  const prefsRef = useRef(preferences);
  const detectionModeRef = useRef<DetectionMode>(detectionMode);
  const intervalMsRef = useRef<LiveIntervalOptionMs>(6000);
  const speakRef = useRef(onSpeakScene);
  const captureMemRef = useRef(onFrameCapturedForMemory);
  const sessionStartRef = useRef<number | null>(null);
  const firstFeedbackRecordedRef = useRef(false);
  const lowLightSpokenRef = useRef(false);
  const lastDiagEmitRef = useRef(0);
  const lastLumaStateRef = useRef<LowLightEstimate>({
    isLowLight: false,
    averageLuma: -1,
    level: 'unknown',
  });
  const lastLocalRenderKeyRef = useRef('');

  modeRef.current = mode;
  prefsRef.current = preferences;
  detectionModeRef.current = detectionMode;
  speakRef.current = onSpeakScene;
  captureMemRef.current = onFrameCapturedForMemory;

  const [isLiveAnalysisActive, setIsLiveAnalysisActive] = useState(false);
  const [isSamplingFrame, setIsSamplingFrame] = useState(false);
  const [intervalMs, setIntervalMs] = useState<LiveIntervalOptionMs>(6000);
  const [localDetections, setLocalDetections] = useState<LocalDetection[]>([]);
  const [detectorStatus, setDetectorStatus] = useState<LocalDetectorStatus>('idle');
  const [detectorDelegate, setDetectorDelegate] = useState<'GPU' | 'CPU' | 'none'>('none');
  const [snapshots, setSnapshots] = useState<SceneSnapshot[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [framesAnalyzedCount, setFramesAnalyzedCount] = useState(0);
  const [lowLightEstimate, setLowLightEstimate] = useState<LowLightEstimate>({
    isLowLight: false,
    averageLuma: -1,
    level: 'unknown',
  });
  const [diagnostics, setDiagnostics] = useState<VisionDiagnosticsSnapshot>(() =>
    metricsRef.current.getSnapshot()
  );

  liveActiveRef.current = isLiveAnalysisActive;
  intervalMsRef.current = intervalMs;

  // Lazy-create detector service once; dispose cleanly on unmount.
  useEffect(() => {
    const service = new LocalObjectDetectorService((info) => {
      setDetectorStatus(info.status);
      setDetectorDelegate(info.delegate);
      metricsRef.current.setDelegate(info.delegate);
      if (info.initTimeMs > 0) {
        metricsRef.current.setDetectorInitMs(info.initTimeMs);
      }
      setDiagnostics(metricsRef.current.getSnapshot());
    });
    detectorRef.current = service;
    return () => {
      service.dispose();
      detectorRef.current = null;
    };
  }, []);

  const clearTimer = useCallback(() => {
    if (localLoopTimerRef.current !== null) {
      window.clearInterval(localLoopTimerRef.current);
      localLoopTimerRef.current = null;
    }
  }, []);

  const abortInFlight = useCallback((countAsDropped = false) => {
    if (inFlightAbortRef.current) {
      inFlightAbortRef.current.abort();
      inFlightAbortRef.current = null;
      if (countAsDropped) {
        metricsRef.current.incrementDroppedStale();
      }
    }
  }, []);

  const recordFirstFeedbackIfNeeded = useCallback(() => {
    if (sessionStartRef.current !== null && !firstFeedbackRecordedRef.current) {
      firstFeedbackRecordedRef.current = true;
      metricsRef.current.recordFirstFeedback(performance.now() - sessionStartRef.current);
    }
  }, []);

  const maybeUpdateLowLight = useCallback((next: LowLightEstimate) => {
    const prev = lastLumaStateRef.current;
    if (
      prev.level !== next.level ||
      prev.isLowLight !== next.isLowLight ||
      Math.abs(prev.averageLuma - next.averageLuma) >= 10
    ) {
      lastLumaStateRef.current = next;
      setLowLightEstimate(next);
    }
  }, []);

  const maybeEmitDiagnostics = useCallback((force = false) => {
    const now = performance.now();
    if (force || now - lastDiagEmitRef.current >= 900) {
      lastDiagEmitRef.current = now;
      setDiagnostics(metricsRef.current.getSnapshot());
    }
  }, []);

  const runGeminiFrameAnalysis = useCallback(
    async (options?: {
      bypassDiffGate?: boolean;
      question?: string;
      forceSpeak?: boolean;
      precomputedSignature?: number[];
      lumaHint?: boolean;
    }): Promise<boolean> => {
      if (!camera.isActive) return false;

      const isUrgentManual = Boolean(options?.question || options?.forceSpeak);
      // Cancel outdated background poll if user asks an urgent question ("Look again" / "What is in front of me?").
      if (isUrgentManual && inFlightAbortRef.current) {
        abortInFlight(true);
      } else if (inFlightAbortRef.current) {
        return false;
      }

      const cfg = DETECTION_MODE_CONFIG[detectionModeRef.current];
      const maxWidth = options?.question ? Math.max(cfg.frameMaxWidth, 768) : cfg.frameMaxWidth;
      const quality = options?.question ? Math.max(cfg.frameQuality, 0.78) : cfg.frameQuality;

      // Capture compressed WebP (or JPEG fallback) ONLY after diff gate passed.
      const frame = camera.captureSampleFrame({
        maxWidth,
        quality,
        computeSignature: !options?.precomputedSignature,
        preferWebp: true,
        precomputedSignature: options?.precomputedSignature,
      });
      if (!frame) return false;

      const luma = estimateLowLightFromSignature(frame.signature);
      maybeUpdateLowLight(luma);
      lastSignatureRef.current = frame.signature ?? null;

      const previous = contextRef.current.getLatest();
      const localLabels = contextRef.current.getLocalDetections().map((d) => d.label);
      const seq = ++requestSeqRef.current;
      const controller = new AbortController();
      inFlightAbortRef.current = controller;
      lastGeminiAtRef.current = Date.now();
      setIsSamplingFrame(true);
      setLiveError(null);
      captureMemRef.current?.({ base64: frame.base64, mimeType: frame.mimeType });

      const tStart = performance.now();
      try {
        const result = await analyzeLiveFrameWithServer(
          {
            mode: modeRef.current,
            imageBase64: frame.base64,
            mimeType: frame.mimeType,
            previousSceneSummary: previous?.sceneSummary,
            previousDetectedItems: previous?.detectedItems,
            localDetections: localLabels,
            recentHistory: contextRef.current.buildRecentHistoryText(2),
            question: options?.question,
            preferences: {
              ...prefsRef.current,
              lowLightHint: options?.lumaHint ?? luma.isLowLight,
              detectionMode: detectionModeRef.current,
            },
          },
          { signal: controller.signal, timeoutMs: 12000 }
        );

        // Guard against stale responses finishing after a newer request or camera shutdown.
        if (seq !== requestSeqRef.current || !camera.isActive) {
          metricsRef.current.incrementDroppedStale();
          return false;
        }

        const totalMs = performance.now() - tStart;
        metricsRef.current.recordGeminiRequest({
          totalMs,
          geminiServerMs: result.serverTiming?.geminiMs,
          payloadKB: frame.byteSizeEstimate / 1024,
          model: result.serverTiming?.model ?? result.model,
        });
        maybeEmitDiagnostics(true);

        const itemsChanged = previous
          ? hasSignificantItemChange(previous.detectedItems, result.detectedItems)
          : true;

        const isMeaningful = Boolean(
          options?.question || !previous || (result.hasMeaningfulChange && itemsChanged)
        );

        const snap: SceneSnapshot = {
          id: createClientId(),
          mode: modeRef.current,
          model: result.model,
          timestamp: result.analyzedAt,
          sceneSummary: result.sceneSummary,
          detectedItems: result.detectedItems,
          hasMeaningfulChange: isMeaningful,
          changeDescription: result.changeDescription,
          confidenceNote: result.confidenceNote,
          warnings: result.warnings,
        };

        const updated = contextRef.current.addSnapshot(snap);
        setSnapshots(updated);
        setFramesAnalyzedCount((c) => c + 1);

        if (options?.forceSpeak || options?.question) {
          const text =
            result.sceneSummary ||
            result.changeDescription ||
            "I couldn't make out enough detail just yet. Could we try again?";
          recordFirstFeedbackIfNeeded();
          speakRef.current(text, { priority: 'user-requested', category: 'scene' });
        } else if (isMeaningful) {
          const text =
            !previous
              ? result.sceneSummary
              : result.changeDescription || result.sceneSummary;
          if (text) {
            recordFirstFeedbackIfNeeded();
            speakRef.current(text, {
              priority: 'important-visual',
              objectLabels: result.detectedItems,
              confidence: 0.8,
              category: 'scene',
            });
          }
        }

        return true;
      } catch (err) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return false;
        }
        const msg =
          err instanceof Error ? err.message : "I couldn't finish checking the scene just now.";
        setLiveError(msg);
        if (options?.forceSpeak) {
          speakRef.current(msg, { priority: 'critical' });
        }
        return false;
      } finally {
        if (inFlightAbortRef.current === controller) {
          inFlightAbortRef.current = null;
          setIsSamplingFrame(false);
        }
      }
    },
    [abortInFlight, camera, maybeEmitDiagnostics, maybeUpdateLowLight, recordFirstFeedbackIfNeeded]
  );

  // Hybrid tick loop:
  // 1) Runs cheap 16x16 luma diff FIRST (~0.3ms)
  // 2) Runs MediaPipe ObjectDetector Web Worker off main thread (~40-150ms)
  // 3) Dispatches adaptive Gemini asynchronously WITHOUT blocking subsequent local ticks
  const runHybridTick = useCallback(async () => {
    if (!liveActiveRef.current || !camera.isActive || localTickInFlightRef.current) return;
    const video = camera.videoRef.current;
    if (!video || video.readyState < 2) return;

    localTickInFlightRef.current = true;
    try {
      metricsRef.current.recordFrameTick();
      const cfg = DETECTION_MODE_CONFIG[detectionModeRef.current];

      // Step 1: Cheap pre-encode luma signature & low-light check.
      const quickSig = camera.getQuickSignature();
      const diffScore = quickSig
        ? computeFrameDifferenceScore(lastSignatureRef.current, quickSig)
        : 1;
      const luma = estimateLowLightFromSignature(quickSig);
      maybeUpdateLowLight(luma);

      if (prefsRef.current.nightMode && luma.level === 'dark' && !lowLightSpokenRef.current) {
        lowLightSpokenRef.current = true;
        speakRef.current(getNightModeMessage('lowLightCaution', prefsRef.current.language), {
          priority: 'important-visual',
          category: 'low-light',
        });
      } else if (luma.level === 'adequate') {
        lowLightSpokenRef.current = false;
      }

      // Step 2: Fast local object detection in Web Worker.
      let localShifted = false;
      const detector = detectorRef.current;
      if (detector && detector.getStatus().status === 'ready' && !detector.isBusy()) {
        const detOut = await detector.detectVideoFrame(video, {
          minScore: cfg.localMinScore,
          maxWidth: 416,
        });
        if (detOut && liveActiveRef.current && camera.isActive) {
          metricsRef.current.recordLocalInference(detOut.inferenceMs, detOut.delegate);
          const shift = hasLocalSceneShifted(lastLocalLabelsRef.current, detOut.detections, 0.56);
          localShifted = shift.shifted;
          lastLocalLabelsRef.current = detOut.detections.map((d) => d.label);
          contextRef.current.updateLocalDetections(detOut.detections);

          const renderKey = detOut.detections
            .map((d) => `${d.label}:${d.positionHint}`)
            .join('|');
          if (renderKey !== lastLocalRenderKeyRef.current) {
            lastLocalRenderKeyRef.current = renderKey;
            setLocalDetections(detOut.detections);
          }

          if (shift.added.length > 0) {
            const phrase = formatLocalDetectionSpeech(detOut.detections, {
              language: prefsRef.current.language,
              nightMode: prefsRef.current.nightMode,
              onlyItems: shift.added,
            });
            if (phrase) {
              recordFirstFeedbackIfNeeded();
              speakRef.current(phrase, {
                priority: 'important-visual',
                objectLabels: shift.added.map((d) => d.label),
                confidence: Math.max(...shift.added.map((d) => d.score)),
                category: 'local-scene',
              });
            }
          }
          maybeEmitDiagnostics(false);
        }
      }

      // Step 3: Adaptive Gemini check (fire-and-forget so local detection stays responsive!).
      const msSinceLastGemini = Date.now() - lastGeminiAtRef.current;
      const decision = shouldTriggerAdaptiveGeminiCall({
        mode: detectionModeRef.current,
        hasPreviousGemini: Boolean(contextRef.current.getLatest()),
        msSinceLastGemini:
          lastGeminiAtRef.current === 0 ? Number.MAX_SAFE_INTEGER : msSinceLastGemini,
        frameDiffScore: diffScore,
        localShifted,
        hasPendingQuestion: false,
        maxRefreshOverrideMs: intervalMsRef.current,
      });

      if (!decision.trigger) {
        if (diffScore < cfg.diffThreshold) {
          metricsRef.current.incrementSkippedStatic();
        }
        maybeEmitDiagnostics(false);
        return;
      }

      if (inFlightAbortRef.current) return;

      void runGeminiFrameAnalysis({
        bypassDiffGate: decision.reason === 'initial',
        precomputedSignature: quickSig ?? undefined,
        lumaHint: luma.isLowLight,
      });
    } finally {
      localTickInFlightRef.current = false;
    }
  }, [camera, maybeEmitDiagnostics, maybeUpdateLowLight, recordFirstFeedbackIfNeeded, runGeminiFrameAnalysis]);

  // Manage local worker loop & lazy model loading when live assistance starts.
  useEffect(() => {
    clearTimer();
    if (!camera.isActive || !isLiveAnalysisActive) return;

    sessionStartRef.current = performance.now();
    firstFeedbackRecordedRef.current = false;

    // Lazy-initialize MediaPipe local object detector in the background.
    void detectorRef.current?.ensureInitialized();

    // Run an immediate hybrid tick right away (fast feedback!).
    void runHybridTick();

    const tickMs = DETECTION_MODE_CONFIG[detectionMode].localIntervalMs;
    localLoopTimerRef.current = window.setInterval(() => {
      void runHybridTick();
    }, tickMs);

    return () => clearTimer();
  }, [camera.isActive, clearTimer, detectionMode, isLiveAnalysisActive, runHybridTick]);

  // Auto-stop processing when camera turns off unexpectedly.
  useEffect(() => {
    if (!camera.isActive && isLiveAnalysisActive) {
      clearTimer();
      abortInFlight();
      setIsLiveAnalysisActive(false);
    }
  }, [abortInFlight, camera.isActive, clearTimer, isLiveAnalysisActive]);

  const startLiveAssistance = useCallback((): boolean => {
    if (!camera.isActive) return false;
    setLiveError(null);
    setIsLiveAnalysisActive(true);
    return true;
  }, [camera.isActive]);

  const pauseVisualAnalysis = useCallback(() => {
    clearTimer();
    abortInFlight();
    setIsLiveAnalysisActive(false);
  }, [abortInFlight, clearTimer]);

  const resumeVisualAnalysis = useCallback((): boolean => {
    if (!camera.isActive) return false;
    setLiveError(null);
    setIsLiveAnalysisActive(true);
    return true;
  }, [camera.isActive]);

  const stopAll = useCallback(() => {
    clearTimer();
    abortInFlight();
    localTickInFlightRef.current = false;
    lastLocalRenderKeyRef.current = '';
    requestSeqRef.current += 1;
    setIsLiveAnalysisActive(false);
    lastSignatureRef.current = null;
    lastLocalLabelsRef.current = [];
    setLocalDetections([]);
    setIsSamplingFrame(false);
  }, [abortInFlight, clearTimer]);

  const analyzeNow = useCallback(
    async (options?: { question?: string; forceSpeak?: boolean }) => {
      return runGeminiFrameAnalysis({
        bypassDiffGate: true,
        question: options?.question,
        forceSpeak: options?.forceSpeak ?? true,
      });
    },
    [runGeminiFrameAnalysis]
  );

  // Answers natural questions ("What is around me?", "What is in front of me?", etc.)
  // using fresh local context when very recent, or grabbing a fresh Gemini frame if stale/asked.
  const describeFromContextOrFresh = useCallback(
    async (kind: 'around' | 'front' | 'place' | 'changes'): Promise<boolean> => {
      if (!camera.isActive) {
        speakRef.current(
          prefsRef.current.language === 'hi'
            ? 'कैमरा अभी बंद है। पहले कैमरा चालू करें।'
            : 'Your camera is off right now. Turn it on when you want me to look.',
          { priority: 'user-requested' }
        );
        return false;
      }

      const state = contextRef.current.getState();
      const localFresh = !isSceneStale(state.lastLocalDetectionAt, 3500);
      const geminiFresh = !isSceneStale(state.latestGeminiSnapshot?.timestamp, 12000);

      if (kind === 'changes') {
        if (state.meaningfulChangesSinceLast.length > 0 && localFresh) {
          recordFirstFeedbackIfNeeded();
          speakRef.current(
            `Since a moment ago: ${state.meaningfulChangesSinceLast.slice(0, 2).join('. ')}.`,
            { priority: 'user-requested' }
          );
          return true;
        }
        return runGeminiFrameAnalysis({
          bypassDiffGate: true,
          question: 'Has anything changed compared to the previous view? Mention only clear changes.',
          forceSpeak: true,
        });
      }

      // Speak instant local object awareness first when fresh so feedback feels immediate.
      if (localFresh && state.localDetections.length > 0) {
        const quickPhrase = formatLocalDetectionSpeech(state.localDetections, {
          language: prefsRef.current.language,
          nightMode: prefsRef.current.nightMode,
        });
        if (quickPhrase) {
          recordFirstFeedbackIfNeeded();
          speakRef.current(quickPhrase, { priority: 'user-requested', category: 'local-scene' });
          // For "What is in front of me?", return immediately when Gemini context is also fresh.
          if (kind === 'front' && geminiFresh) {
            return true;
          }
        }
      }

      const prompt =
        kind === 'place'
          ? 'Describe this place warmly in one or two short sentences.'
          : kind === 'around'
            ? 'What is around me right now? Keep it concise and natural.'
            : 'What is directly in front of me? Mention the clearest items first.';

      return runGeminiFrameAnalysis({
        bypassDiffGate: true,
        question: prompt,
        forceSpeak: true,
      });
    },
    [camera.isActive, recordFirstFeedbackIfNeeded, runGeminiFrameAnalysis]
  );

  const clearLiveContext = useCallback(() => {
    contextRef.current.clear();
    lastSignatureRef.current = null;
    lastLocalLabelsRef.current = [];
    lastLocalRenderKeyRef.current = '';
    lastGeminiAtRef.current = 0;
    lowLightSpokenRef.current = false;
    lastLumaStateRef.current = { isLowLight: false, averageLuma: -1, level: 'unknown' };
    setLocalDetections([]);
    setSnapshots([]);
    setFramesAnalyzedCount(0);
    setLiveError(null);
    setLowLightEstimate({ isLowLight: false, averageLuma: -1, level: 'unknown' });
    metricsRef.current.reset();
    setDiagnostics(metricsRef.current.getSnapshot());
  }, []);

  const cameraState: CameraSystemState = !camera.isActive
    ? 'off'
    : isLiveAnalysisActive
      ? 'live-assistance'
      : 'preview';

  const latestSnapshot = snapshots[0] ?? null;
  const isLatestSceneStale = isSceneStale(latestSnapshot?.timestamp, 22000);

  return {
    cameraState,
    isLiveAnalysisActive,
    isSamplingFrame,
    intervalMs,
    detectionMode,
    localDetections,
    detectorStatus,
    detectorDelegate,
    snapshots,
    latestSnapshot,
    liveError,
    framesAnalyzedCount,
    lowLightEstimate,
    isLatestSceneStale,
    diagnostics,
    setIntervalMs,
    startLiveAssistance,
    pauseVisualAnalysis,
    resumeVisualAnalysis,
    stopAll,
    analyzeNow,
    describeFromContextOrFresh,
    clearLiveContext,
    clearError: () => setLiveError(null),
  };
}
