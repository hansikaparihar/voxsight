export type DetectionMode = 'quick' | 'balanced' | 'detailed';

export type SpatialPositionHint = 'on your left' | 'ahead' | 'on your right';

export interface LocalDetection {
  label: string;
  score: number;
  bbox: { x: number; y: number; width: number; height: number };
  positionHint: SpatialPositionHint;
}

export interface DetectionModeConfig {
  mode: DetectionMode;
  label: string;
  labelHi: string;
  description: string;
  localIntervalMs: number;
  localMinScore: number;
  geminiMinCooldownMs: number;
  geminiMaxIdleRefreshMs: number;
  geminiAutoEnabled: boolean;
  frameMaxWidth: number;
  frameQuality: number;
  diffThreshold: number;
  preferredLiveModel: 'gemini-3.5-flash-lite' | 'gemini-helium';
}

export const DETECTION_MODE_CONFIG: Record<DetectionMode, DetectionModeConfig> = {
  quick: {
    mode: 'quick',
    label: 'Quick',
    labelHi: 'त्वरित',
    description: 'Fast on-device object detection with minimal cloud calls and brief spoken updates.',
    localIntervalMs: 360,
    localMinScore: 0.45,
    geminiMinCooldownMs: 18000,
    geminiMaxIdleRefreshMs: 0, // Cloud analysis only on explicit request or major shift
    geminiAutoEnabled: false,
    frameMaxWidth: 512,
    frameQuality: 0.66,
    diffThreshold: 0.06,
    preferredLiveModel: 'gemini-3.5-flash-lite',
  },
  balanced: {
    mode: 'balanced',
    label: 'Balanced',
    labelHi: 'संतुलित',
    description: 'Recommended default. Fast local detection paired with adaptive Gemini scene descriptions.',
    localIntervalMs: 450,
    localMinScore: 0.48,
    geminiMinCooldownMs: 8500,
    geminiMaxIdleRefreshMs: 22000,
    geminiAutoEnabled: true,
    frameMaxWidth: 640,
    frameQuality: 0.72,
    diffThreshold: 0.045,
    preferredLiveModel: 'gemini-3.5-flash-lite',
  },
  detailed: {
    mode: 'detailed',
    label: 'Detailed',
    labelHi: 'विस्तृत',
    description: 'Richer Gemini scene understanding, sharper frames for labels, and contextual follow-ups.',
    localIntervalMs: 500,
    localMinScore: 0.42,
    geminiMinCooldownMs: 6500,
    geminiMaxIdleRefreshMs: 15000,
    geminiAutoEnabled: true,
    frameMaxWidth: 896,
    frameQuality: 0.8,
    diffThreshold: 0.035,
    preferredLiveModel: 'gemini-3.5-flash-lite',
  },
};

export const LOCAL_MODEL_METADATA = {
  name: 'MediaPipe EfficientDet-Lite0 (int8)',
  modelPath: '/mediapipe/efficientdet_lite0.tflite',
  wasmPath: '/mediapipe/wasm',
  approxSizeBytes: 4602795,
  approxSizeLabel: '4.4 MB',
};

const FRIENDLY_LABEL_MAP: Record<string, string> = {
  'dining table': 'table',
  'cell phone': 'phone',
  'potted plant': 'plant',
  'teddy bear': 'soft toy',
  tv: 'screen',
  couch: 'sofa',
  handbag: 'bag',
  backpack: 'backpack',
  suitcase: 'suitcase',
  refrigerator: 'fridge',
  wineglass: 'glass',
  'wine glass': 'glass',
  'hair drier': 'hair dryer',
};

export function normalizeObjectLabel(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  return FRIENDLY_LABEL_MAP[clean] ?? clean;
}

export function computePositionHint(
  bboxX: number,
  bboxWidth: number,
  frameWidth: number
): SpatialPositionHint {
  if (!Number.isFinite(frameWidth) || frameWidth <= 0) return 'ahead';
  const centerRatio = (bboxX + bboxWidth / 2) / frameWidth;
  if (centerRatio < 0.36) return 'on your left';
  if (centerRatio > 0.64) return 'on your right';
  return 'ahead';
}

export interface RawDetectorItem {
  label: string;
  score: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export function filterAndNormalizeDetections(
  raw: RawDetectorItem[],
  options: { minScore?: number; maxItems?: number; frameWidth: number }
): LocalDetection[] {
  const minScore = options.minScore ?? 0.45;
  const maxItems = options.maxItems ?? 6;
  const frameWidth = options.frameWidth > 0 ? options.frameWidth : 640;

  return raw
    .filter(
      (item) =>
        item &&
        typeof item.label === 'string' &&
        item.label.trim().length > 0 &&
        Number.isFinite(item.score) &&
        item.score >= minScore
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map((item) => ({
      label: normalizeObjectLabel(item.label),
      score: Math.min(1, Math.max(0, Number(item.score.toFixed(2)))),
      bbox: item.bbox,
      positionHint: computePositionHint(item.bbox.x, item.bbox.width, frameWidth),
    }));
}

/**
 * Compares two sets of local detections conservatively so minor detector flicker
 * does not trigger noisy speech or redundant cloud requests.
 */
export function hasLocalSceneShifted(
  previousLabels: string[],
  nextDetections: LocalDetection[],
  minConfidenceForNew = 0.55
): { shifted: boolean; added: LocalDetection[]; removed: string[] } {
  const prevSet = new Set(previousLabels.map(normalizeObjectLabel));
  const nextSet = new Set(nextDetections.map((d) => normalizeObjectLabel(d.label)));

  const added = nextDetections.filter(
    (d) => !prevSet.has(normalizeObjectLabel(d.label)) && d.score >= minConfidenceForNew
  );
  const removed = [...prevSet].filter((label) => !nextSet.has(label));

  const shifted =
    added.length > 0 ||
    (prevSet.size > 0 && nextSet.size === 0) ||
    removed.length >= 2;

  return { shifted, added, removed };
}

function articleFor(word: string): string {
  return /^[aeiou]/i.test(word.trim()) ? 'an' : 'a';
}

/**
 * Warm, conversational phrasing for fast local object awareness.
 * Never claims exact distances or uses robotic prefixes like "Object detected."
 */
export function formatLocalDetectionSpeech(
  detections: LocalDetection[],
  options?: {
    language?: 'en' | 'hi';
    nightMode?: boolean;
    onlyItems?: LocalDetection[];
  }
): string {
  const items = options?.onlyItems && options.onlyItems.length > 0 ? options.onlyItems : detections;
  if (items.length === 0) return '';

  const isHi = options?.language === 'hi';
  const top = items[0];

  if (isHi) {
    if (items.length === 1) {
      return options?.nightMode
        ? `कम रोशनी है। पास में ${top.label} लग रहा है।`
        : `पास में ${top.label} दिख रहा है।`;
    }
    const labels = [...new Set(items.slice(0, 3).map((d) => d.label))].join(' और ');
    return options?.nightMode
      ? `कम रोशनी में ${labels} दिखाई दे रहा है।`
      : `सामने ${labels} दिख रहा है।`;
  }

  // Deduplicate repeated labels so we speak naturally ("a chair" instead of "chair, chair").
  const unique: LocalDetection[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!seen.has(item.label)) {
      seen.add(item.label);
      unique.push(item);
    }
    if (unique.length >= 3) break;
  }

  if (options?.nightMode) {
    if (unique.length === 1) {
      return `The lighting is dim, but I can see what looks like ${articleFor(unique[0].label)} ${unique[0].label} ${unique[0].positionHint === 'ahead' ? 'nearby' : unique[0].positionHint}.`;
    }
    const names = unique.map((u) => `${articleFor(u.label)} ${u.label}`);
    return `Lighting is low. I can make out ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}, though other areas are unclear.`;
  }

  if (unique.length === 1) {
    const u = unique[0];
    if (u.label === 'person') {
      return u.positionHint === 'ahead'
        ? "There's a person ahead."
        : `I can see a person ${u.positionHint}.`;
    }
    return u.positionHint === 'ahead'
      ? `There's ${articleFor(u.label)} ${u.label} nearby.`
      : `There's ${articleFor(u.label)} ${u.label} ${u.positionHint}.`;
  }

  if (unique.length === 2) {
    return `I can see ${articleFor(unique[0].label)} ${unique[0].label} and ${articleFor(unique[1].label)} ${unique[1].label}.`;
  }

  return `I can see ${articleFor(unique[0].label)} ${unique[0].label}, ${articleFor(unique[1].label)} ${unique[1].label}, and ${articleFor(unique[2].label)} ${unique[2].label}.`;
}

export function isSceneStale(
  timestampIso: string | null | undefined,
  maxAgeMs = 15000,
  nowMs = Date.now()
): boolean {
  if (!timestampIso) return true;
  const ts = Date.parse(timestampIso);
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > maxAgeMs;
}

export function shouldTriggerAdaptiveGeminiCall(params: {
  mode: DetectionMode;
  hasPreviousGemini: boolean;
  msSinceLastGemini: number;
  frameDiffScore: number;
  localShifted: boolean;
  hasPendingQuestion: boolean;
  /** Optional user-selected Max Refresh cadence (ms) from LiveCamera selector. */
  maxRefreshOverrideMs?: number;
}): { trigger: boolean; reason: 'manual' | 'initial' | 'local-shift' | 'frame-diff' | 'idle-refresh' | 'skip' } {
  if (params.hasPendingQuestion) return { trigger: true, reason: 'manual' };
  const cfg = DETECTION_MODE_CONFIG[params.mode];
  if (!params.hasPreviousGemini) {
    return cfg.geminiAutoEnabled || params.mode === 'quick'
      ? { trigger: true, reason: 'initial' }
      : { trigger: false, reason: 'skip' };
  }
  if (!cfg.geminiAutoEnabled) {
    return { trigger: false, reason: 'skip' };
  }

  // Respect user-selected intervalMs when valid while keeping a safe floor against API spam.
  const effectiveIdleRefreshMs =
    typeof params.maxRefreshOverrideMs === 'number' && params.maxRefreshOverrideMs > 0
      ? Math.max(4000, params.maxRefreshOverrideMs)
      : cfg.geminiMaxIdleRefreshMs;
  const effectiveCooldownMs =
    typeof params.maxRefreshOverrideMs === 'number' && params.maxRefreshOverrideMs > 0
      ? Math.min(cfg.geminiMinCooldownMs, Math.max(3500, params.maxRefreshOverrideMs * 0.75))
      : cfg.geminiMinCooldownMs;

  if (params.msSinceLastGemini < effectiveCooldownMs) {
    return { trigger: false, reason: 'skip' };
  }
  if (params.localShifted) {
    return { trigger: true, reason: 'local-shift' };
  }
  if (params.frameDiffScore >= cfg.diffThreshold) {
    return { trigger: true, reason: 'frame-diff' };
  }
  if (
    effectiveIdleRefreshMs > 0 &&
    params.msSinceLastGemini >= effectiveIdleRefreshMs &&
    params.frameDiffScore >= cfg.diffThreshold * 0.45
  ) {
    return { trigger: true, reason: 'idle-refresh' };
  }
  return { trigger: false, reason: 'skip' };
}

export interface VisionDiagnosticsSnapshot {
  cameraFps: number;
  avgLocalInferenceMs: number;
  lastLocalInferenceMs: number;
  avgGeminiMs: number;
  lastGeminiMs: number;
  lastUploadMs: number;
  lastAudioLatencyMs: number;
  firstFeedbackMs: number;
  skippedStaticFrames: number;
  droppedStaleFrames: number;
  requestsPerMinute: number;
  lastPayloadKB: number;
  detectorDelegate: string;
  detectorInitMs: number;
  activeModel: string;
}

const MAX_SAMPLES = 16;

function avgOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  return Math.round(arr.reduce((sum, n) => sum + n, 0) / arr.length);
}

/**
 * Lightweight rolling telemetry tracker for internal development diagnostics.
 * Keeps bounded arrays only — zero memory leaks across long camera sessions.
 */
export class VisionMetricsTracker {
  private localTimes: number[] = [];
  private geminiTimes: number[] = [];
  private requestTimestamps: number[] = [];
  private frameTimestamps: number[] = [];
  private lastLocalMs = 0;
  private lastGeminiMs = 0;
  private lastUploadMs = 0;
  private lastAudioMs = 0;
  private firstFeedbackMs = 0;
  private skippedStaticFrames = 0;
  private droppedStaleFrames = 0;
  private lastPayloadKB = 0;
  private detectorDelegate = 'none';
  private detectorInitMs = 0;
  private activeModel = 'gemini-3.5-flash-lite';

  public recordFrameTick(nowMs = performance.now()): void {
    this.frameTimestamps.push(nowMs);
    const cutoff = nowMs - 3000;
    while (this.frameTimestamps.length > 0 && this.frameTimestamps[0] < cutoff) {
      this.frameTimestamps.shift();
    }
  }

  public recordLocalInference(ms: number, delegate?: string): void {
    const clean = Math.max(0, Math.round(ms));
    this.lastLocalMs = clean;
    this.localTimes.push(clean);
    if (this.localTimes.length > MAX_SAMPLES) this.localTimes.shift();
    if (delegate) this.detectorDelegate = delegate;
  }

  public recordGeminiRequest(params: {
    totalMs: number;
    geminiServerMs?: number;
    payloadKB?: number;
    model?: string;
    nowMs?: number;
  }): void {
    const now = params.nowMs ?? Date.now();
    const serverMs = params.geminiServerMs ?? params.totalMs;
    this.lastGeminiMs = Math.round(serverMs);
    this.lastUploadMs = Math.max(0, Math.round(params.totalMs - serverMs));
    this.geminiTimes.push(this.lastGeminiMs);
    if (this.geminiTimes.length > MAX_SAMPLES) this.geminiTimes.shift();
    if (typeof params.payloadKB === 'number') this.lastPayloadKB = Number(params.payloadKB.toFixed(1));
    if (params.model) this.activeModel = params.model;
    this.requestTimestamps.push(now);
    const cutoff = now - 60000;
    while (this.requestTimestamps.length > 0 && this.requestTimestamps[0] < cutoff) {
      this.requestTimestamps.shift();
    }
  }

  public recordAudioLatency(ms: number): void {
    this.lastAudioMs = Math.max(0, Math.round(ms));
  }

  public recordFirstFeedback(ms: number): void {
    if (ms >= 0) this.firstFeedbackMs = Math.round(ms);
  }

  public incrementSkippedStatic(): void {
    this.skippedStaticFrames += 1;
  }

  public incrementDroppedStale(): void {
    this.droppedStaleFrames += 1;
  }

  public setDelegate(delegate: string): void {
    this.detectorDelegate = delegate;
  }

  public setDetectorInitMs(ms: number): void {
    this.detectorInitMs = Math.max(0, Math.round(ms));
  }

  public getSnapshot(nowMs = Date.now()): VisionDiagnosticsSnapshot {
    const cutoff = nowMs - 60000;
    while (this.requestTimestamps.length > 0 && this.requestTimestamps[0] < cutoff) {
      this.requestTimestamps.shift();
    }
    const fps =
      this.frameTimestamps.length >= 2
        ? Number(
            (
              ((this.frameTimestamps.length - 1) * 1000) /
              Math.max(1, this.frameTimestamps[this.frameTimestamps.length - 1] - this.frameTimestamps[0])
            ).toFixed(1)
          )
        : 0;
    return {
      cameraFps: fps,
      avgLocalInferenceMs: avgOf(this.localTimes),
      lastLocalInferenceMs: this.lastLocalMs,
      avgGeminiMs: avgOf(this.geminiTimes),
      lastGeminiMs: this.lastGeminiMs,
      lastUploadMs: this.lastUploadMs,
      lastAudioLatencyMs: this.lastAudioMs,
      firstFeedbackMs: this.firstFeedbackMs,
      skippedStaticFrames: this.skippedStaticFrames,
      droppedStaleFrames: this.droppedStaleFrames,
      requestsPerMinute: this.requestTimestamps.length,
      lastPayloadKB: this.lastPayloadKB,
      detectorDelegate: this.detectorDelegate,
      detectorInitMs: this.detectorInitMs,
      activeModel: this.activeModel,
    };
  }

  public reset(): void {
    this.localTimes = [];
    this.geminiTimes = [];
    this.requestTimestamps = [];
    this.frameTimestamps = [];
    this.lastLocalMs = 0;
    this.lastGeminiMs = 0;
    this.lastUploadMs = 0;
    this.lastAudioMs = 0;
    this.firstFeedbackMs = 0;
    this.skippedStaticFrames = 0;
    this.droppedStaleFrames = 0;
    this.lastPayloadKB = 0;
  }
}
