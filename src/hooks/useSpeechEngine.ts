import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioResponseController,
  type AudioPriority,
} from '../services/AudioResponseController';
import { SpeechSynthesisService } from '../services/SpeechSynthesisService';
import {
  AUDIO_BEHAVIOR_CONFIG,
  detectsCloserLookOffer,
  normalizeSpeechPriority,
  type AudioBehaviorMode,
  type NeuralVoiceName,
  type SpeechPriority,
  type SpeechStyleContext,
  type VoiceEngineMode,
} from '../utils/audioIntelligence';
import type { AppLanguage } from '../utils/i18n';
import type { AudioSettings } from '../utils/voxsightLogic';

export interface SpeechEnginePolicy {
  audioBehavior: AudioBehaviorMode;
  commentaryMuted: boolean;
  voiceEngine: VoiceEngineMode;
  neuralVoice: NeuralVoiceName;
  nightMode: boolean;
}

export interface UseSpeechEngineReturn {
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  isSpeaking: boolean;
  isPaused: boolean;
  lastSpokenText: string;
  activePriority: SpeechPriority | null;
  activeEngine: VoiceEngineMode;
  lastSpeechLatencyMs: number;
  fallbackNotice: string | null;
  awaitingCloserLook: boolean;
  audioError: string | null;
  speak: (
    text: string,
    options?: {
      force?: boolean;
      rateOverride?: number;
      langOverride?: AppLanguage;
      priority?: AudioPriority;
      objectLabels?: string[];
      confidence?: number;
      category?: string;
      styleContext?: SpeechStyleContext;
    }
  ) => boolean;
  setUserInteracting: (interacting: boolean) => void;
  repeatLast: () => boolean;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  clearCloserLookPrompt: () => void;
  cancelSpeechCategory: (category: string) => void;
  clearError: () => void;
}

const DEFAULT_POLICY: SpeechEnginePolicy = {
  audioBehavior: 'balanced',
  commentaryMuted: false,
  voiceEngine: 'natural-ai',
  neuralVoice: 'Kore',
  nightMode: false,
};

export function useSpeechEngine(
  audioSettings: AudioSettings,
  language: AppLanguage,
  policy: SpeechEnginePolicy = DEFAULT_POLICY
): UseSpeechEngineReturn {
  const serviceRef = useRef<SpeechSynthesisService | null>(null);
  const controllerRef = useRef<AudioResponseController>(new AudioResponseController());
  const settingsRef = useRef(audioSettings);
  const languageRef = useRef(language);
  const policyRef = useRef(policy);
  const userInteractingRef = useRef(false);
  settingsRef.current = audioSettings;
  languageRef.current = language;
  policyRef.current = policy;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [activePriority, setActivePriority] = useState<SpeechPriority | null>(null);
  const [activeEngine, setActiveEngine] = useState<VoiceEngineMode>(policy.voiceEngine);
  const [lastSpeechLatencyMs, setLastSpeechLatencyMs] = useState(0);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [awaitingCloserLook, setAwaitingCloserLook] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Sync user's Audio Behaviour & mute preferences immediately.
  useEffect(() => {
    controllerRef.current.setBehaviorMode(policy.audioBehavior);
    controllerRef.current.setCommentaryMuted(policy.commentaryMuted);
  }, [policy.audioBehavior, policy.commentaryMuted]);

  if (!serviceRef.current) {
    serviceRef.current = new SpeechSynthesisService({
      onStateChange: (state) => {
        setIsSpeaking(state.isSpeaking);
        setIsPaused(state.isPaused);
        setLastSpokenText(state.lastSpokenText);
        setActivePriority(state.activePriority);
        setActiveEngine(state.activeEngine);
        setLastSpeechLatencyMs(state.lastSpeechLatencyMs);
        setFallbackNotice(state.fallbackNotice);
      },
      onError: (msg) => setAudioError(msg),
      onPlaybackComplete: () => {
        // Stay quiet if the user began interacting while the previous phrase finished.
        if (userInteractingRef.current) return;
        const queued = controllerRef.current.dequeueNext(9000);
        if (queued && serviceRef.current) {
          const curPolicy = policyRef.current;
          serviceRef.current.speak(queued.text, settingsRef.current, languageRef.current, {
            force: queued.force,
            priority: queued.normalizedPriority,
            voiceEngine: curPolicy.voiceEngine,
            neuralVoice: curPolicy.neuralVoice,
            nightMode: curPolicy.nightMode,
            styleContext: queued.styleContext,
          });
        }
      },
    });
  }

  const supported = serviceRef.current.isSupported();

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      const available = synth.getVoices();
      if (available.length > 0) setVoices(available);
    };
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => synth.removeEventListener?.('voiceschanged', loadVoices);
  }, [supported]);

  useEffect(() => {
    const service = serviceRef.current;
    return () => {
      controllerRef.current.clearQueue();
      service?.dispose();
    };
  }, []);

  const setUserInteracting = useCallback((interacting: boolean) => {
    userInteractingRef.current = interacting;
    if (interacting) {
      // Purge stale queued automatic scenery so Pip never talks over a new question.
      controllerRef.current.cancelAutomaticVisualSpeech();
    }
  }, []);

  const speak = useCallback(
    (
      text: string,
      options?: {
        force?: boolean;
        rateOverride?: number;
        langOverride?: AppLanguage;
        priority?: AudioPriority;
        objectLabels?: string[];
        confidence?: number;
        category?: string;
        styleContext?: SpeechStyleContext;
      }
    ): boolean => {
      const service = serviceRef.current;
      if (!service) return false;
      const priority: AudioPriority = options?.priority ?? 'user-requested';
      const state = service.getState();

      // Priority-aware interruption: P1/P3 interrupt outdated P2/P4 commentary immediately.
      const willInterrupt =
        state.isSpeaking &&
        controllerRef.current.shouldInterruptActive(priority, state.activePriority);

      const allowed = controllerRef.current.shouldSpeak(
        {
          text,
          priority,
          force: options?.force,
          objectLabels: options?.objectLabels,
          confidence: options?.confidence,
          category: options?.category,
        },
        {
          isSpeaking: willInterrupt ? false : state.isSpeaking,
          activePriority: state.activePriority,
          isUserInteracting: userInteractingRef.current,
        }
      );

      if (!allowed) {
        // Queue only eligible visual updates (high enough confidence & allowed by Audio Behaviour)
        // when another utterance is finishing and the user is not actively interacting.
        const normPriority = normalizeSpeechPriority(priority);
        const cfg = AUDIO_BEHAVIOR_CONFIG[policyRef.current.audioBehavior];
        const meetsConfidence =
          typeof options?.confidence !== 'number' ||
          options.confidence >= cfg.minDetectionConfidence;
        const allowedByMode =
          normPriority === 'important-visual'
            ? cfg.allowAutoSceneSpeech
            : normPriority === 'optional'
              ? cfg.allowOptionalCommentary
              : false;

        if (
          state.isSpeaking &&
          !willInterrupt &&
          !userInteractingRef.current &&
          !policyRef.current.commentaryMuted &&
          allowedByMode &&
          meetsConfidence
        ) {
          controllerRef.current.enqueue({
            text,
            priority: normPriority,
            force: options?.force,
            objectLabels: options?.objectLabels,
            confidence: options?.confidence,
            category: options?.category,
            styleContext: options?.styleContext,
          });
        }
        return false;
      }

      // Direct user replies & critical alerts cancel outdated automatic scenery in the queue.
      if (priority === 'user-requested' || priority === 'normal' || priority === 'critical') {
        controllerRef.current.cancelAutomaticVisualSpeech();
      }

      if (detectsCloserLookOffer(text)) {
        setAwaitingCloserLook(true);
      } else if (priority === 'user-requested' || priority === 'critical') {
        setAwaitingCloserLook(false);
      }

      const curPolicy = policyRef.current;
      setAudioError(null);
      return service.speak(text, settingsRef.current, languageRef.current, {
        force: options?.force,
        rateOverride: options?.rateOverride,
        langOverride: options?.langOverride,
        priority: priority === 'normal' ? 'user-requested' : priority === 'ambient' ? 'important-visual' : priority,
        voiceEngine: curPolicy.voiceEngine,
        neuralVoice: curPolicy.neuralVoice,
        nightMode: curPolicy.nightMode,
        styleContext: options?.styleContext,
      });
    },
    []
  );

  const repeatLast = useCallback((): boolean => {
    return serviceRef.current?.repeatLast() ?? false;
  }, []);

  const pause = useCallback(() => {
    serviceRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    serviceRef.current?.resume();
  }, []);

  const stop = useCallback(() => {
    controllerRef.current.clearQueue();
    serviceRef.current?.stop();
  }, []);

  const cancelSpeechCategory = useCallback((category: string) => {
    controllerRef.current.cancelCategory(category);
  }, []);

  const clearCloserLookPrompt = useCallback(() => {
    setAwaitingCloserLook(false);
  }, []);

  return {
    supported,
    voices,
    isSpeaking,
    isPaused,
    lastSpokenText,
    activePriority,
    activeEngine,
    lastSpeechLatencyMs,
    fallbackNotice,
    awaitingCloserLook,
    audioError,
    speak,
    setUserInteracting,
    repeatLast,
    pause,
    resume,
    stop,
    clearCloserLookPrompt,
    cancelSpeechCategory,
    clearError: () => setAudioError(null),
  };
}
