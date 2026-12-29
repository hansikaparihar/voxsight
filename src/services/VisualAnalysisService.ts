import type { AnalysisPreferencesInput, VisionMode } from '../utils/voxsightLogic';
export {
  analyzeImageWithServer,
  askFollowUpAboutImage,
  fetchServerHealth,
  fileToBase64Payload,
  type ServerHealthStatus,
} from './visionApi';

export interface LiveFrameAnalysisResponse {
  mode: VisionMode;
  model: string;
  analyzedAt: string;
  sceneSummary: string;
  detectedItems: string[];
  hasMeaningfulChange: boolean;
  changeDescription: string;
  confidenceNote: string;
  warnings: string[];
  shouldSpeak: boolean;
  serverTiming?: {
    geminiMs: number;
    parseMs?: number;
    totalServerMs?: number;
    model: string;
  };
}

export async function analyzeLiveFrameWithServer(
  params: {
    mode: VisionMode;
    imageBase64: string;
    mimeType: string;
    previousSceneSummary?: string;
    previousDetectedItems?: string[];
    localDetections?: string[];
    recentHistory?: string;
    question?: string;
    preferences: AnalysisPreferencesInput;
  },
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<LiveFrameAnalysisResponse> {
  const timeoutMs = options?.timeoutMs ?? 12000;
  const timeoutController = new AbortController();
  let timedOut = false;

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  const onCallerAbort = () => {
    timeoutController.abort();
  };

  if (options?.signal) {
    if (options.signal.aborted) {
      globalThis.clearTimeout(timer);
      throw new DOMException('Request aborted', 'AbortError');
    }
    options.signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const response = await fetch('/api/live-analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: timeoutController.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data?.error === 'string' && data.error.trim().length > 0
          ? data.error
          : `Live frame analysis failed (HTTP ${response.status}).`
      );
    }

    return {
      mode: params.mode,
      model: typeof data.model === 'string' ? data.model : 'gemini-3.5-flash-lite',
      analyzedAt: typeof data.analyzedAt === 'string' ? data.analyzedAt : new Date().toISOString(),
      sceneSummary: typeof data.sceneSummary === 'string' ? data.sceneSummary.trim() : '',
      detectedItems: Array.isArray(data.detectedItems) ? data.detectedItems : [],
      hasMeaningfulChange: Boolean(data.hasMeaningfulChange),
      changeDescription:
        typeof data.changeDescription === 'string' ? data.changeDescription.trim() : '',
      confidenceNote: typeof data.confidenceNote === 'string' ? data.confidenceNote.trim() : '',
      warnings: Array.isArray(data.warnings) ? data.warnings : [],
      shouldSpeak: Boolean(data.shouldSpeak),
      serverTiming:
        data.serverTiming && typeof data.serverTiming === 'object'
          ? {
              geminiMs: Number(data.serverTiming.geminiMs) || 0,
              parseMs: Number(data.serverTiming.parseMs) || 0,
              totalServerMs: Number(data.serverTiming.totalServerMs) || 0,
              model:
                typeof data.serverTiming.model === 'string'
                  ? data.serverTiming.model
                  : 'gemini-3.5-flash-lite',
            }
          : undefined,
    };
  } catch (err) {
    if (timedOut) {
      throw new Error('Scene description took too long. Skipping to stay responsive.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onCallerAbort);
  }
}
