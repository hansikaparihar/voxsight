import { AlertTriangle, Volume2 } from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import {
  formatRelativeTimestamp,
  formatSpokenResult,
  type VisionAnalysisResult,
} from '../../utils/voxsightLogic';
import { CameraWorkspace } from '../CameraWorkspace';
import { AnalysisResultCard } from '../AnalysisResultCard';

interface MedicineReaderViewProps {
  camera: UseCameraStreamReturn;
  allergenAlerts: string[];
  isAnalyzing: boolean;
  isSpeaking: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  scanHistory: VisionAnalysisResult[];
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
  }) => Promise<void>;
  onSpeak: (text: string) => void;
  onStopSpeaking: () => void;
  onAnnounce: (message: string) => void;
}

export function MedicineReaderView({
  camera,
  allergenAlerts,
  isAnalyzing,
  isSpeaking,
  aiConfigured,
  analysisError,
  latestResult,
  scanHistory,
  onClearError,
  onAnalyzeImage,
  onSpeak,
  onStopSpeaking,
  onAnnounce,
}: MedicineReaderViewProps) {
  const medicineHistory = scanHistory.filter((s) => s.mode === 'medicine');

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
          Medicine Reader
        </h1>
        <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
          Read printed medication boxes, prescription labels, active ingredients, directions, and
          expiry dates with large high-contrast output and voice playback.
        </p>
      </section>

      {/* Honest safety disclaimer */}
      <div
        role="note"
        aria-label="Medication safety reminder"
        className="rounded-2xl bg-amber-950/35 border border-amber-400/45 p-5 flex items-start gap-3.5"
      >
        <AlertTriangle className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-amber-200">Safety verification required</h2>
          <p className="text-sm sm:text-base text-amber-100 leading-relaxed">
            Optical label reading can miss worn text, curved bottle edges, or glare. Always verify
            critical medication names, strengths, and dosing instructions with a pharmacist,
            prescriber, or trusted person.
          </p>
          {allergenAlerts.length > 0 && (
            <p className="text-sm text-amber-200 pt-1">
              Active allergen alerts checked on scans: {allergenAlerts.join(', ')}.
            </p>
          )}
        </div>
      </div>

      <CameraWorkspace
        camera={camera}
        activeMode="medicine"
        isAnalyzing={isAnalyzing}
        aiConfigured={aiConfigured}
        analysisError={analysisError}
        onClearError={onClearError}
        onAnalyzeImage={onAnalyzeImage}
        onAnnounce={onAnnounce}
      />

      {latestResult && latestResult.mode === 'medicine' && (
        <AnalysisResultCard
          result={latestResult}
          isSpeaking={isSpeaking}
          onSpeak={onSpeak}
          onStopSpeaking={onStopSpeaking}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 vx-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Fields extracted when legible</h2>
          <dl className="divide-y divide-slate-700/45 border-t vx-divider text-sm sm:text-base">
            {[
              ['Medication name', 'Brand and generic name on front label'],
              ['Active ingredients', 'Strength per tablet, capsule, or ml'],
              ['Dosage directions', 'Frequency and intake instructions'],
              ['Warnings', 'Key cautions and side-effect notes'],
              ['Expiry date', 'Marked clearly as Unreadable if obscured'],
            ].map(([term, desc]) => (
              <div key={term} className="py-3">
                <dt className="font-semibold text-[#F1F5F9]">{term}</dt>
                <dd className="vx-text-muted text-sm mt-0.5">{desc}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="lg:col-span-7 vx-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Previous label reads</h2>
          {medicineHistory.length === 0 ? (
            <p className="text-sm vx-text-muted py-4">
              No medicine labels have been scanned yet. Capture a well-lit flat photo of a label or
              upload one above to see structured details.
            </p>
          ) : (
            <ul className="divide-y divide-slate-700/45 border-t vx-divider">
              {medicineHistory.slice(0, 6).map((entry) => (
                <li key={entry.id} className="py-4 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-base font-semibold text-[#F1F5F9]">{entry.title}</p>
                    <span className="text-xs vx-text-muted tabular-nums shrink-0">
                      {formatRelativeTimestamp(entry.analyzedAt)}
                    </span>
                  </div>
                  <p className="text-sm vx-text-secondary leading-relaxed">{entry.spokenSummary}</p>
                  <button
                    type="button"
                    onClick={() => onSpeak(formatSpokenResult(entry))}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#22D3EE] hover:underline cursor-pointer pt-1"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span>Read label summary aloud</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
