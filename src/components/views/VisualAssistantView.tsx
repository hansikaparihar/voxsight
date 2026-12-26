import { Banknote, Compass, Palette, ScanEye } from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import {
  formatRelativeTimestamp,
  VISION_MODE_META,
  type VisionAnalysisResult,
  type VisionMode,
} from '../../utils/voxsightLogic';
import { CameraWorkspace } from '../CameraWorkspace';
import { AnalysisResultCard } from '../AnalysisResultCard';

interface VisualAssistantViewProps {
  camera: UseCameraStreamReturn;
  activeMode: VisionMode;
  onSelectMode: (mode: VisionMode) => void;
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

const ASSISTANT_MODES: Array<{ mode: VisionMode; icon: typeof Compass }> = [
  { mode: 'scene', icon: Compass },
  { mode: 'objects', icon: ScanEye },
  { mode: 'currency', icon: Banknote },
  { mode: 'colors', icon: Palette },
];

export function VisualAssistantView({
  camera,
  activeMode,
  onSelectMode,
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
}: VisualAssistantViewProps) {
  const effectiveMode: VisionMode = ASSISTANT_MODES.some((m) => m.mode === activeMode)
    ? activeMode
    : 'scene';

  const pastScans = scanHistory.filter((s) => ASSISTANT_MODES.some((m) => m.mode === s.mode));

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
          Visual Assistant
        </h1>
        <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
          Choose what you want to understand, then capture a live frame or upload a photo. Every
          description is generated directly from the image and read aloud.
        </p>
      </section>

      {/* Mode segmented selector */}
      <div
        role="tablist"
        aria-label="Visual analysis mode"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {ASSISTANT_MODES.map(({ mode, icon: Icon }) => {
          const selected = effectiveMode === mode;
          const meta = VISION_MODE_META[mode];
          return (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                onSelectMode(mode);
                onAnnounce(`${meta.label} mode selected.`);
              }}
              className={`min-h-[54px] px-4 py-3 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#3B82F6]/20 border-[#22D3EE] text-[#F1F5F9]'
                  : 'vx-surface vx-text-secondary hover:bg-[#192338] hover:text-white'
              }`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 ${selected ? 'text-[#22D3EE]' : 'text-[#A78BFA]'}`}
                aria-hidden="true"
              />
              <span className="font-semibold text-sm sm:text-base whitespace-nowrap truncate">
                {meta.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      <CameraWorkspace
        camera={camera}
        activeMode={effectiveMode}
        isAnalyzing={isAnalyzing}
        aiConfigured={aiConfigured}
        analysisError={analysisError}
        onClearError={onClearError}
        onAnalyzeImage={onAnalyzeImage}
        onAnnounce={onAnnounce}
      />

      {latestResult && ASSISTANT_MODES.some((m) => m.mode === latestResult.mode) && (
        <AnalysisResultCard
          result={latestResult}
          isSpeaking={isSpeaking}
          onSpeak={onSpeak}
          onStopSpeaking={onStopSpeaking}
        />
      )}

      {/* Tips + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 vx-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Capture tips for better accuracy</h2>
          <ul className="space-y-2.5 text-sm sm:text-base vx-text-secondary list-disc list-inside leading-relaxed">
            <li>For surroundings, hold the camera level at chest height facing the path ahead.</li>
            <li>For currency, spread notes flat on a dark surface with even overhead light.</li>
            <li>For colours, step near natural daylight — warm indoor bulbs shift shades.</li>
            <li>If text looks unclear, move closer and press Capture again instead of guessing.</li>
          </ul>
        </section>

        <section className="lg:col-span-7 vx-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Recent visual scans</h2>
          {pastScans.length === 0 ? (
            <p className="text-sm vx-text-muted py-4">
              Your analyzed surroundings, object checks, currency reads, and color descriptions will
              appear here after your first real scan.
            </p>
          ) : (
            <ul className="divide-y divide-slate-700/45 border-t vx-divider">
              {pastScans.slice(0, 6).map((scan) => (
                <li key={scan.id} className="py-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-[#F1F5F9]">{scan.title}</p>
                    <span className="text-xs vx-text-muted tabular-nums shrink-0">
                      {formatRelativeTimestamp(scan.analyzedAt)}
                    </span>
                  </div>
                  <p className="text-sm vx-text-secondary">{scan.spokenSummary}</p>
                  <p className="text-xs vx-text-muted">
                    {VISION_MODE_META[scan.mode].shortLabel}
                    {' · '}
                    <button
                      type="button"
                      onClick={() => onSpeak(scan.spokenSummary)}
                      className="text-[#22D3EE] hover:underline cursor-pointer"
                    >
                      Read aloud
                    </button>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
