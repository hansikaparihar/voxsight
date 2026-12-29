import {
  filterAndNormalizeDetections,
  LOCAL_MODEL_METADATA,
  type LocalDetection,
} from '../utils/visionPipeline';
import type { WorkerOutgoingMessage } from '../workers/objectDetector.worker';

export type LocalDetectorStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export interface LocalDetectOutput {
  detections: LocalDetection[];
  inferenceMs: number;
  delegate: 'GPU' | 'CPU';
}

/**
 * Manages the lazy-loaded MediaPipe ObjectDetector Web Worker.
 * Runs completely off the main thread using zero-copy ImageBitmap transfers
 * so camera preview stays smooth even on modest hardware.
 */
export class LocalObjectDetectorService {
  private worker: Worker | null = null;
  private status: LocalDetectorStatus = 'idle';
  private delegate: 'GPU' | 'CPU' | 'none' = 'none';
  private initTimeMs = 0;
  private error: string | null = null;
  private initPromise: Promise<boolean> | null = null;
  private busy = false;
  private nextRequestId = 1;
  private pendingResolve: ((res: LocalDetectOutput | null) => void) | null = null;
  private pendingRequestId = 0;
  private detectTimer: number | null = null;
  private pendingMinScore = 0.45;
  private onStatusChange?: (info: {
    status: LocalDetectorStatus;
    delegate: 'GPU' | 'CPU' | 'none';
    initTimeMs: number;
    error: string | null;
  }) => void;

  constructor(
    onStatusChange?: (info: {
      status: LocalDetectorStatus;
      delegate: 'GPU' | 'CPU' | 'none';
      initTimeMs: number;
      error: string | null;
    }) => void
  ) {
    this.onStatusChange = onStatusChange;
  }

  public getStatus() {
    return {
      status: this.status,
      delegate: this.delegate,
      initTimeMs: this.initTimeMs,
      error: this.error,
      modelName: LOCAL_MODEL_METADATA.name,
      modelSizeLabel: LOCAL_MODEL_METADATA.approxSizeLabel,
    };
  }

  public isBusy(): boolean {
    return this.busy;
  }

  private emitStatus() {
    this.onStatusChange?.({
      status: this.status,
      delegate: this.delegate,
      initTimeMs: this.initTimeMs,
      error: this.error,
    });
  }

  public async ensureInitialized(): Promise<boolean> {
    if (this.status === 'ready') return true;
    if (this.status === 'unavailable') return false;
    if (this.initPromise) return this.initPromise;

    if (typeof window === 'undefined' || typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      this.status = 'unavailable';
      this.error = 'Web Worker or ImageBitmap is not supported in this browser.';
      this.emitStatus();
      return false;
    }

    this.status = 'loading';
    this.error = null;
    this.emitStatus();

    this.initPromise = new Promise<boolean>((resolve) => {
      try {
        const worker = new Worker(new URL('../workers/objectDetector.worker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker = worker;

        const initTimeout = window.setTimeout(() => {
          if (this.status === 'loading') {
            this.status = 'unavailable';
            this.error = 'Local object detector took too long to initialize. Using cloud analysis.';
            this.emitStatus();
            resolve(false);
          }
        }, 25000);

        worker.onmessage = (event: MessageEvent<WorkerOutgoingMessage>) => {
          const msg = event.data;
          if (!msg) return;
          if (msg.type === 'init-result') {
            window.clearTimeout(initTimeout);
            this.initTimeMs = msg.initTimeMs;
            this.delegate = msg.delegate;
            if (msg.ok) {
              this.status = 'ready';
              this.error = null;
            } else {
              this.status = 'unavailable';
              this.error = msg.error ?? 'Local detector unavailable.';
            }
            this.emitStatus();
            resolve(msg.ok);
            return;
          }
          if (msg.type === 'detect-result') {
            if (msg.requestId !== this.pendingRequestId) {
              return;
            }
            if (this.detectTimer !== null) {
              window.clearTimeout(this.detectTimer);
              this.detectTimer = null;
            }
            const resolver = this.pendingResolve;
            this.pendingResolve = null;
            this.busy = false;
            if (!resolver) return;
            if (!msg.ok) {
              resolver(null);
              return;
            }
            const normalized = filterAndNormalizeDetections(msg.detections, {
              minScore: this.pendingMinScore,
              maxItems: 6,
              frameWidth: msg.frameWidth,
            });
            resolver({
              detections: normalized,
              inferenceMs: msg.inferenceMs,
              delegate: msg.delegate,
            });
          }
        };

        worker.onerror = (ev) => {
          window.clearTimeout(initTimeout);
          if (this.detectTimer !== null) {
            window.clearTimeout(this.detectTimer);
            this.detectTimer = null;
          }
          this.status = 'unavailable';
          this.error = ev.message || 'Local detector worker error.';
          this.busy = false;
          if (this.pendingResolve) {
            this.pendingResolve(null);
            this.pendingResolve = null;
          }
          this.emitStatus();
          resolve(false);
        };

        const origin = window.location.origin;
        worker.postMessage({
          type: 'init',
          wasmPath: `${origin}${LOCAL_MODEL_METADATA.wasmPath}`,
          modelPath: `${origin}${LOCAL_MODEL_METADATA.modelPath}`,
          scoreThreshold: 0.4,
          maxResults: 6,
        });
      } catch (err) {
        this.status = 'unavailable';
        this.error = err instanceof Error ? err.message : 'Unable to start local detector worker.';
        this.emitStatus();
        resolve(false);
      }
    });

    const ok = await this.initPromise;
    this.initPromise = null;
    return ok;
  }

  public async detectVideoFrame(
    video: HTMLVideoElement,
    options?: { minScore?: number; maxWidth?: number }
  ): Promise<LocalDetectOutput | null> {
    if (this.status !== 'ready' || !this.worker || this.busy) return null;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < 2) {
      return null;
    }

    const maxWidth = options?.maxWidth ?? 416;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.max(64, Math.round(video.videoWidth * scale));
    const height = Math.max(64, Math.round(video.videoHeight * scale));

    this.busy = true;
    this.pendingMinScore = options?.minScore ?? 0.45;

    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(video, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'low',
      });
    } catch {
      this.busy = false;
      return null;
    }

    return new Promise<LocalDetectOutput | null>((resolve) => {
      const requestId = this.nextRequestId++;
      this.pendingRequestId = requestId;
      this.pendingResolve = resolve;

      if (this.detectTimer !== null) {
        window.clearTimeout(this.detectTimer);
      }
      // Watchdog prevents permanent deadlock if worker stalls on mobile GPU/WASM.
      this.detectTimer = window.setTimeout(() => {
        if (this.pendingRequestId === requestId && this.pendingResolve) {
          this.detectTimer = null;
          this.busy = false;
          const staleResolver = this.pendingResolve;
          this.pendingResolve = null;
          staleResolver(null);
        }
      }, 4000);

      try {
        this.worker?.postMessage(
          {
            type: 'detect',
            requestId,
            bitmap,
            timestampMs: performance.now(),
          },
          [bitmap]
        );
      } catch {
        if (this.detectTimer !== null) {
          window.clearTimeout(this.detectTimer);
          this.detectTimer = null;
        }
        bitmap.close();
        this.busy = false;
        this.pendingResolve = null;
        resolve(null);
      }
    });
  }

  public dispose(): void {
    if (this.detectTimer !== null) {
      window.clearTimeout(this.detectTimer);
      this.detectTimer = null;
    }
    if (this.pendingResolve) {
      this.pendingResolve(null);
      this.pendingResolve = null;
    }
    this.busy = false;
    if (this.worker) {
      try {
        this.worker.postMessage({ type: 'dispose' });
        this.worker.terminate();
      } catch {
        // Ignore worker cleanup errors.
      }
      this.worker = null;
    }
    this.status = 'idle';
    this.delegate = 'none';
    this.initPromise = null;
    this.emitStatus();
  }
}
