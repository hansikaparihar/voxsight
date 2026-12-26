import type {
  AnalysisPreferencesInput,
  VisionAnalysisResult,
  VisionMode,
} from '../utils/voxsightLogic';
import { createScanRecord } from './storageRepository';

export interface ServerHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  model?: string;
}

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, aiConfigured: false };
    }
    const data = await res.json();
    return {
      ok: Boolean(data.ok),
      aiConfigured: Boolean(data.aiConfigured),
      model: typeof data.model === 'string' ? data.model : undefined,
    };
  } catch {
    return { ok: false, aiConfigured: false };
  }
}

export async function analyzeImageWithServer(params: {
  mode: VisionMode;
  imageBase64: string;
  mimeType: string;
  question?: string;
  preferences: AnalysisPreferencesInput;
}): Promise<VisionAnalysisResult> {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Visual analysis failed (HTTP ${response.status}).`;
    throw new Error(message);
  }

  return createScanRecord({
    mode: params.mode,
    model: typeof data.model === 'string' ? data.model : 'gemini-helium',
    analyzedAt: typeof data.analyzedAt === 'string' ? data.analyzedAt : new Date().toISOString(),
    title: typeof data.title === 'string' ? data.title : 'Analysis complete',
    spokenSummary: typeof data.spokenSummary === 'string' ? data.spokenSummary : '',
    detailedDescription:
      typeof data.detailedDescription === 'string' ? data.detailedDescription : '',
    confidenceNote: typeof data.confidenceNote === 'string' ? data.confidenceNote : '',
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
    detectedItems: Array.isArray(data.detectedItems) ? data.detectedItems : [],
    structuredFields: Array.isArray(data.structuredFields) ? data.structuredFields : [],
    customQuestion: params.question?.trim() || undefined,
  });
}

export function fileToBase64Payload(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('Invalid image file encoding.'));
        return;
      }
      const mimeType = file.type || 'image/jpeg';
      resolve({
        base64: dataUrl.slice(commaIndex + 1),
        mimeType,
        previewUrl: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}
