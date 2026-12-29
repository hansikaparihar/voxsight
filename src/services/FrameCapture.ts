export interface CapturedFrame {
  base64: string;
  mimeType: 'image/webp' | 'image/jpeg';
  previewUrl: string;
  width: number;
  height: number;
  byteSizeEstimate: number;
  signature?: number[];
}

// Reusable offscreen canvases eliminate repeated DOM allocation & GC pauses on every frame.
let cachedResizeCanvas: HTMLCanvasElement | null = null;
let cachedSignatureCanvas: HTMLCanvasElement | null = null;
let cachedWebpSupport: boolean | null = null;

function getResizeCanvas(width: number, height: number): HTMLCanvasElement {
  if (!cachedResizeCanvas) {
    cachedResizeCanvas = document.createElement('canvas');
  }
  if (cachedResizeCanvas.width !== width) cachedResizeCanvas.width = width;
  if (cachedResizeCanvas.height !== height) cachedResizeCanvas.height = height;
  return cachedResizeCanvas;
}

function getSignatureCanvas(size: number): HTMLCanvasElement {
  if (!cachedSignatureCanvas) {
    cachedSignatureCanvas = document.createElement('canvas');
    cachedSignatureCanvas.width = size;
    cachedSignatureCanvas.height = size;
  } else if (cachedSignatureCanvas.width !== size || cachedSignatureCanvas.height !== size) {
    cachedSignatureCanvas.width = size;
    cachedSignatureCanvas.height = size;
  }
  return cachedSignatureCanvas;
}

export function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 4;
    testCanvas.height = 4;
    const url = testCanvas.toDataURL('image/webp', 0.5);
    cachedWebpSupport = url.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

/**
 * Ultra-cheap 16x16 luma signature helper (~0.2-0.8ms) that lets callers run
 * duplicate-frame & low-light checks BEFORE paying for full resize + base64 encoding.
 */
export function computeQuickFrameSignature(video: HTMLVideoElement): number[] | null {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < 2) {
    return null;
  }
  const size = 16;
  const canvas = getSignatureCanvas(size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const sig = new Array<number>(size * size);
  let outIdx = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    sig[outIdx++] = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
  }
  return sig;
}

/**
 * Optimized frame capture helper for both sharp still shots and adaptive live sampling.
 * Uses cached canvases and WebP compression (when supported) for ~30-45% smaller payloads.
 */
export function captureVideoFrame(
  video: HTMLVideoElement,
  options?: {
    maxWidth?: number;
    quality?: number;
    computeSignature?: boolean;
    preferWebp?: boolean;
    precomputedSignature?: number[];
  }
): CapturedFrame | null {
  if (!video || video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < 2) {
    return null;
  }

  const maxWidth = options?.maxWidth ?? 1024;
  const quality = options?.quality ?? 0.78;
  const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = getResizeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);

  const wantWebp = options?.preferWebp !== false && supportsWebpEncoding();
  let mimeType: 'image/webp' | 'image/jpeg' = wantWebp ? 'image/webp' : 'image/jpeg';
  let dataUrl = canvas.toDataURL(mimeType, quality);
  if (mimeType === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const base64 = dataUrl.slice(commaIdx + 1);

  let signature = options?.precomputedSignature;
  if (!signature && options?.computeSignature) {
    // Sample signature from the ALREADY-resized canvas rather than re-reading the video texture.
    const size = 16;
    const sigCanvas = getSignatureCanvas(size);
    const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
    if (sigCtx) {
      sigCtx.drawImage(canvas, 0, 0, size, size);
      const pixels = sigCtx.getImageData(0, 0, size, size).data;
      const arr = new Array<number>(size * size);
      let outIdx = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        arr[outIdx++] = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
      }
      signature = arr;
    }
  }

  return {
    base64,
    mimeType,
    previewUrl: dataUrl,
    width,
    height,
    byteSizeEstimate: Math.floor((base64.length * 3) / 4),
    signature,
  };
}

/**
 * Pure normalized mean absolute luminance difference (0 = identical, 1 = completely different).
 */
export function computeFrameDifferenceScore(prevSig: number[] | null, nextSig: number[] | null): number {
  if (!prevSig || !nextSig || prevSig.length === 0 || prevSig.length !== nextSig.length) {
    return 1;
  }
  let sum = 0;
  for (let i = 0; i < prevSig.length; i++) {
    sum += Math.abs(prevSig[i] - nextSig[i]);
  }
  return sum / (prevSig.length * 255);
}
