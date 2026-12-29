import type {
  AnalysisPreferencesInput,
  FollowUpMessage,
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
    if (!res.ok) return { ok: false, aiConfigured: false };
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
  barcodeValue?: string;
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
    language: params.preferences.language,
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
    textChunks: Array.isArray(data.textChunks) ? data.textChunks : [],
    customQuestion: params.question?.trim() || undefined,
    barcodeValue: typeof data.barcodeValue === 'string' ? data.barcodeValue : undefined,
  });
}

export async function askFollowUpAboutImage(params: {
  imageBase64: string;
  mimeType: string;
  question: string;
  history: FollowUpMessage[];
  preferences: AnalysisPreferencesInput;
}): Promise<{ answer: string; supportedByImage: boolean; confidenceNote: string }> {
  const response = await fetch('/api/followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      question: params.question,
      history: params.history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      preferences: params.preferences,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Follow-up question failed (HTTP ${response.status}).`
    );
  }

  return {
    answer: typeof data.answer === 'string' ? data.answer.trim() : '',
    supportedByImage: Boolean(data.supportedByImage),
    confidenceNote: typeof data.confidenceNote === 'string' ? data.confidenceNote.trim() : '',
  };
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
      resolve({
        base64: dataUrl.slice(commaIndex + 1),
        mimeType: file.type || 'image/jpeg',
        previewUrl: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  });
}
