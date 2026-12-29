import {
  Activity,
  Eye,
  GitCompare,
  Loader2,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import type {
  LiveIntervalOptionMs,
  UseLiveVisualAssistantReturn,
} from '../hooks/useLiveVisualAssistant';
import type { AppLanguage } from '../utils/i18n';
import { DETECTION_MODE_CONFIG } from '../utils/visionPipeline';

interface LiveCameraProps {
  cameraActive: boolean;
  live: UseLiveVisualAssistantReturn;
  language: AppLanguage;
  onStartLive: () => void;
  onPauseLive: () => void;
  onResumeLive: () => void;
  onWhatCanYouSee: () => void;
  onCheckChanges: () => void;
}

const INTERVAL_OPTIONS: LiveIntervalOptionMs[] = [4000, 6000, 10000, 15000];

/**
 * Explicit 3-state hybrid live camera controls (Camera off / Live preview / Live assistance).
 * Displays fast on-device detections immediately while Gemini refreshes deeper context adaptively.
 */
export function LiveCamera({
  cameraActive,
  live,
  language,
  onStartLive,
  onPauseLive,
  onResumeLive,
  onWhatCanYouSee,
  onCheckChanges,
}: LiveCameraProps) {
  if (!cameraActive && !live.latestSnapshot && live.localDetections.length === 0) return null;

  const modeCfg = DETECTION_MODE_CONFIG[live.detectionMode];
  const modeLabel = language === 'hi' ? modeCfg.labelHi : modeCfg.label;

  const statusLabel =
    live.cameraState === 'live-assistance'
      ? language === 'hi'
        ? `लाइव सहायता (${modeLabel})`
        : `Live assistance · ${modeLabel} mode`
      : live.cameraState === 'preview'
        ? language === 'hi'
          ? 'लाइव प्रीव्यू — AI रुका हुआ है'
          : 'Live preview — AI paused'
        : language === 'hi'
          ? 'कैमरा बंद है'
          : 'Camera off';

  return (
    <div className="px-5 sm:px-6 pt-4 pb-3 space-y-3 border-b vx-divider bg-[#F7F5F9]/70">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              live.cameraState === 'live-assistance'
                ? 'bg-[#2C7A47]'
                : live.cameraState === 'preview'
                  ? 'bg-[#B08328]'
                  : 'bg-[#948A9E]'
            }`}
          />
          <span className="text-sm font-bold text-[#17161C] truncate">{statusLabel}</span>
          {live.detectorStatus === 'loading' && (
            <span className="text-[11px] font-medium vx-text-muted whitespace-nowrap">
              Loading fast vision…
            </span>
          )}
          {live.isSamplingFrame && (
            <Loader2
              className="w-4 h-4 text-[#17161C] animate-spin shrink-0"
              aria-label="Refreshing scene description"
            />
          )}
        </div>

        {cameraActive && live.detectionMode !== 'quick' && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="live-interval-select"
              className="text-xs font-semibold vx-text-muted whitespace-nowrap"
            >
              {language === 'hi' ? 'अंतराल' : 'Max refresh'}
            </label>
            <select
              id="live-interval-select"
              value={live.intervalMs}
              onChange={(e) => live.setIntervalMs(Number(e.target.value) as LiveIntervalOptionMs)}
              className="min-h-[34px] px-2.5 rounded-full bg-[#FFFFFF] border border-[#E6DFEC] text-xs font-bold text-[#17161C]"
            >
              {INTERVAL_OPTIONS.map((ms) => (
                <option key={ms} value={ms}>
                  {ms / 1000}s
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Fast on-device object detections appear immediately without waiting for Gemini */}
      {cameraActive && live.localDetections.length > 0 && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-[11px] font-semibold vx-text-muted mr-1">
            {language === 'hi' ? 'पास में:' : 'Nearby:'}
          </span>
          {live.localDetections.slice(0, 5).map((det, idx) => (
            <span
              key={`${det.label}-${idx}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F4E9] text-[#1D3E25] text-xs font-semibold"
            >
              <span>{det.label}</span>
              <span className="text-[10px] opacity-75">
                {det.positionHint === 'ahead'
                  ? 'ahead'
                  : det.positionHint === 'on your left'
                    ? 'left'
                    : 'right'}
              </span>
            </span>
          ))}
        </div>
      )}

      {cameraActive && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          {live.isLiveAnalysisActive ? (
            <button
              type="button"
              onClick={onPauseLive}
              className="vx-btn-press inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#FFFFFF] border border-[#DFD8E6] text-xs sm:text-sm font-semibold text-[#17161C] hover:bg-[#EEE9F2] cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-4 h-4 text-[#5A5466]" aria-hidden="true" />
              <span>{language === 'hi' ? 'विश्लेषण रोकें' : 'Pause Analysis'}</span>
            </button>
          ) : live.framesAnalyzedCount > 0 ? (
            <button
              type="button"
              onClick={onResumeLive}
              className="vx-btn-press inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#17161C] text-xs sm:text-sm font-semibold text-white hover:bg-[#2B2934] cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>{language === 'hi' ? 'विश्लेषण जारी रखें' : 'Resume Analysis'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartLive}
              className="vx-btn-press inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#17161C] text-xs sm:text-sm font-semibold text-white hover:bg-[#2B2934] cursor-pointer whitespace-nowrap"
            >
              <Activity className="w-4 h-4 text-[#D4E48E]" aria-hidden="true" />
              <span>{language === 'hi' ? 'लाइव सहायता शुरू करें' : 'Start Live Assistance'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onWhatCanYouSee}
            className="vx-btn-press inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#FFFFFF] border border-[#E6DFEC] text-xs sm:text-sm font-semibold text-[#17161C] hover:bg-[#E8E0FA] cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#392863]" aria-hidden="true" />
            <span>{language === 'hi' ? 'क्या दिख रहा है?' : 'What can you see?'}</span>
          </button>

          {live.latestSnapshot && (
            <button
              type="button"
              onClick={onCheckChanges}
              className="vx-btn-press inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#FFFFFF] border border-[#E6DFEC] text-xs sm:text-sm font-semibold text-[#17161C] hover:bg-[#E8F4E9] cursor-pointer whitespace-nowrap"
            >
              <GitCompare className="w-4 h-4 text-[#1D3E25]" aria-hidden="true" />
              <span>{language === 'hi' ? 'कुछ बदला?' : 'What changed?'}</span>
            </button>
          )}
        </div>
      )}

      {live.liveError && (
        <p
          role="alert"
          className="text-xs sm:text-sm text-[#633B13] bg-[#FCF0E2] border border-[#E8CFAF] rounded-2xl px-3.5 py-2.5"
        >
          {live.liveError}
        </p>
      )}

      {live.latestSnapshot && (
        <div className="rounded-[22px] bg-[#FFFFFF] p-4 space-y-1.5 shadow-[0_8px_24px_-16px_rgba(32,26,44,0.18)]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold text-[#17161C]">
                {language === 'hi' ? 'नवीनतम दृश्य संदर्भ' : 'Latest scene context'}
              </p>
              {live.isLatestSceneStale && (
                <span className="text-[11px] font-semibold text-[#633B13]">
                  (may be outdated)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={live.clearLiveContext}
              aria-label="Clear live scene context"
              className="inline-flex items-center gap-1 text-xs vx-text-muted hover:text-[#17161C] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
          <p className="text-sm text-[#17161C] leading-relaxed">
            {live.latestSnapshot.sceneSummary}
          </p>
          {live.latestSnapshot.confidenceNote && (
            <p className="text-xs vx-text-muted">{live.latestSnapshot.confidenceNote}</p>
          )}
        </div>
      )}
    </div>
  );
}
