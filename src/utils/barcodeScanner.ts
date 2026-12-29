/**
 * Native browser Barcode / QR detection helper.
 * Uses the standard BarcodeDetector Web API where available without faking results.
 */

interface DetectedBarcodeLike {
  rawValue?: string;
  format?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcodeLike[]>;
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export function isBarcodeDetectorSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as Record<string, unknown>).BarcodeDetector === 'function';
}

export async function detectBarcodeFromElement(
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap
): Promise<{ value: string; format: string } | null> {
  if (!isBarcodeDetectorSupported()) return null;

  const Ctor = (window as unknown as { BarcodeDetector: BarcodeDetectorConstructor })
    .BarcodeDetector;

  try {
    const detector = new Ctor({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
    });
    const results = await detector.detect(source);
    const first = results.find((r) => typeof r.rawValue === 'string' && r.rawValue.trim().length > 0);
    if (!first || !first.rawValue) return null;
    return {
      value: first.rawValue.trim(),
      format: first.format || 'barcode',
    };
  } catch {
    return null;
  }
}

export async function detectBarcodeFromDataUrl(
  dataUrl: string
): Promise<{ value: string; format: string } | null> {
  if (!isBarcodeDetectorSupported()) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      void detectBarcodeFromElement(img).then(resolve).catch(() => resolve(null));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
