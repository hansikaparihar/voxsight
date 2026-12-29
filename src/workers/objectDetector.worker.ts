import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';

export interface WorkerInitMessage {
  type: 'init';
  wasmPath: string;
  modelPath: string;
  scoreThreshold?: number;
  maxResults?: number;
}

export interface WorkerDetectMessage {
  type: 'detect';
  requestId: number;
  bitmap: ImageBitmap;
  timestampMs: number;
  scoreThreshold?: number;
}

export interface WorkerDisposeMessage {
  type: 'dispose';
}

export type WorkerIncomingMessage =
  | WorkerInitMessage
  | WorkerDetectMessage
  | WorkerDisposeMessage;

export interface WorkerDetectionItem {
  label: string;
  score: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export type WorkerOutgoingMessage =
  | {
      type: 'init-result';
      ok: boolean;
      delegate: 'GPU' | 'CPU' | 'none';
      initTimeMs: number;
      error?: string;
    }
  | {
      type: 'detect-result';
      requestId: number;
      ok: boolean;
      detections: WorkerDetectionItem[];
      frameWidth: number;
      frameHeight: number;
      inferenceMs: number;
      delegate: 'GPU' | 'CPU';
      error?: string;
    };

let detector: ObjectDetector | null = null;
let activeDelegate: 'GPU' | 'CPU' = 'CPU';
let lastTimestamp = 0;

function postMsg(msg: WorkerOutgoingMessage): void {
  self.postMessage(msg);
}

async function createDetector(msg: WorkerInitMessage): Promise<void> {
  const t0 = performance.now();
  try {
    if (detector) {
      detector.close();
      detector = null;
    }

    const vision = await FilesetResolver.forVisionTasks(msg.wasmPath);

    // Prefer hardware-accelerated GPU delegate where WebGL2 OffscreenCanvas is available,
    // falling back seamlessly to CPU WASM when unavailable (e.g. headless or older mobile browsers).
    const tryDelegates: Array<'GPU' | 'CPU'> = ['GPU', 'CPU'];
    let lastError: unknown = null;

    for (const delegate of tryDelegates) {
      try {
        detector = await ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: msg.modelPath,
            delegate,
          },
          scoreThreshold: msg.scoreThreshold ?? 0.42,
          maxResults: msg.maxResults ?? 6,
          runningMode: 'VIDEO',
        });
        activeDelegate = delegate;
        postMsg({
          type: 'init-result',
          ok: true,
          delegate,
          initTimeMs: Math.round(performance.now() - t0),
        });
        return;
      } catch (err) {
        lastError = err;
      }
    }

    postMsg({
      type: 'init-result',
      ok: false,
      delegate: 'none',
      initTimeMs: Math.round(performance.now() - t0),
      error: lastError instanceof Error ? lastError.message : 'Could not initialize local object detector.',
    });
  } catch (err) {
    postMsg({
      type: 'init-result',
      ok: false,
      delegate: 'none',
      initTimeMs: Math.round(performance.now() - t0),
      error: err instanceof Error ? err.message : 'Failed to load MediaPipe vision runtime.',
    });
  }
}

function runDetect(msg: WorkerDetectMessage): void {
  const { bitmap, requestId } = msg;
  if (!detector) {
    bitmap.close();
    postMsg({
      type: 'detect-result',
      requestId,
      ok: false,
      detections: [],
      frameWidth: 0,
      frameHeight: 0,
      inferenceMs: 0,
      delegate: activeDelegate,
      error: 'Local detector not initialized.',
    });
    return;
  }

  const t0 = performance.now();
  const frameWidth = bitmap.width;
  const frameHeight = bitmap.height;
  try {
    // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps.
    const ts = Math.max(lastTimestamp + 1, Math.round(msg.timestampMs));
    lastTimestamp = ts;

    const result = detector.detectForVideo(bitmap, ts);
    const detections: WorkerDetectionItem[] = (result.detections ?? []).map((det) => {
      const topCat = det.categories?.[0];
      const box = det.boundingBox;
      return {
        label: topCat?.categoryName ?? 'object',
        score: topCat?.score ?? 0,
        bbox: {
          x: box?.originX ?? 0,
          y: box?.originY ?? 0,
          width: box?.width ?? 0,
          height: box?.height ?? 0,
        },
      };
    });

    postMsg({
      type: 'detect-result',
      requestId,
      ok: true,
      detections,
      frameWidth,
      frameHeight,
      inferenceMs: Math.round(performance.now() - t0),
      delegate: activeDelegate,
    });
  } catch (err) {
    postMsg({
      type: 'detect-result',
      requestId,
      ok: false,
      detections: [],
      frameWidth,
      frameHeight,
      inferenceMs: Math.round(performance.now() - t0),
      delegate: activeDelegate,
      error: err instanceof Error ? err.message : 'Detection error.',
    });
  } finally {
    bitmap.close();
  }
}

self.onmessage = (event: MessageEvent<WorkerIncomingMessage>) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'init') {
    void createDetector(data);
  } else if (data.type === 'detect') {
    runDetect(data);
  } else if (data.type === 'dispose') {
    if (detector) {
      detector.close();
      detector = null;
    }
    lastTimestamp = 0;
  }
};
