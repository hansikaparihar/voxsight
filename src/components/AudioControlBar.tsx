import { HelpCircle, Mic, MicOff, Moon, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { getStrings, type AppLanguage } from '../utils/i18n';
import type { UseSpeechEngineReturn } from '../hooks/useSpeechEngine';
import type { VoiceListeningState } from '../hooks/useVoiceRecognition';

interface AudioControlBarProps {
  speech: UseSpeechEngineReturn;
  language: AppLanguage;
  speechRate: number;
  continuousMode: boolean;
  listeningState: VoiceListeningState;
  nightMode?: boolean;
  onToggleNightMode?: () => void;
  onToggleContinuousVoice: () => void;
  onVoiceHelp: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeRate: (rate: number) => void;
  onAnnounce: (msg: string) => void;
}

export function AudioControlBar({
  speech,
  language,
  speechRate,
  continuousMode,
  listeningState,
  nightMode = false,
  onToggleNightMode,
  onToggleContinuousVoice,
  onVoiceHelp,
  onChangeLanguage,
  onChangeRate,
  onAnnounce,
}: AudioControlBarProps) {
  const t = getStrings(language);

  const voiceBadgeText =
    listeningState === 'listening'
      ? language === 'hi'
        ? 'सुन रहा है'
        : 'Listening'
      : listeningState === 'processing'
        ? language === 'hi'
          ? 'जांच रहा है'
          : 'Processing'
        : listeningState === 'speaking'
          ? language === 'hi'
            ? 'बोल रहा है'
            : 'Speaking'
          : listeningState === 'requesting-permission'
            ? 'Mic...'
            : listeningState === 'unsupported'
              ? 'No mic API'
              : listeningState === 'denied'
                ? 'Mic denied'
                : language === 'hi'
                  ? 'वॉइस चालू करें'
                  : 'Voice Mode';

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Continuous Voice Mode button */}
      <button
        type="button"
        onClick={onToggleContinuousVoice}
        aria-pressed={continuousMode}
        aria-label={
          continuousMode
            ? 'Stop continuous voice listening'
            : 'Start continuous voice listening'
        }
        className={`vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 sm:px-4 rounded-full border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
          continuousMode
            ? 'bg-[#17161C] border-[#17161C] text-white hover:bg-[#2B2934]'
            : 'vx-mic-butter border-transparent'
        }`}
      >
        {continuousMode ? (
          <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{voiceBadgeText}</span>
      </button>

      {/* Night Mode quick toggle */}
      {onToggleNightMode && (
        <button
          type="button"
          onClick={onToggleNightMode}
          aria-pressed={nightMode}
          aria-label={nightMode ? 'Turn off Night Mode' : 'Turn on Night Mode'}
          className={`vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3 sm:px-3.5 rounded-full border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
            nightMode
              ? 'bg-[#D4E48E] border-[#D4E48E] text-[#17161C] hover:bg-[#E1EEA7]'
              : 'bg-[#FFFFFF] border-[#E8E2EC] text-[#17161C] hover:bg-[#F3EFF6]'
          }`}
        >
          <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">{nightMode ? 'Night ON' : 'Night'}</span>
        </button>
      )}

      {/* Help / What can I say */}
      <button
        type="button"
        onClick={onVoiceHelp}
        aria-label="Hear available voice commands"
        className="vx-btn-press hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#FFFFFF] border border-[#E8E2EC] text-xs font-semibold vx-text-secondary hover:bg-[#F3EFF6] cursor-pointer whitespace-nowrap"
      >
        <HelpCircle className="w-4 h-4 text-[#676273]" aria-hidden="true" />
        <span>Help</span>
      </button>

      {/* Language switcher */}
      <div
        role="group"
        aria-label={t.languageLabel}
        className="inline-flex items-center p-1 rounded-full bg-[#F3EFF6]"
      >
        {(['en', 'hi'] as AppLanguage[]).map((code) => {
          const active = language === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => onChangeLanguage(code)}
              aria-pressed={active}
              className={`vx-btn-press min-h-[32px] px-2.5 sm:px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#17161C] text-white shadow-xs'
                  : 'vx-text-secondary hover:text-[#17161C]'
              }`}
            >
              {code === 'en' ? 'EN' : 'हिंदी'}
            </button>
          );
        })}
      </div>

      {/* Quick speech speed display/cycle */}
      <button
        type="button"
        onClick={() => {
          const presets = [0.8, 1.0, 1.2, 1.5];
          const nextIdx =
            (presets.findIndex((p) => Math.abs(p - speechRate) < 0.05) + 1) % presets.length;
          onChangeRate(presets[nextIdx]);
          onAnnounce(`Speech speed set to ${presets[nextIdx].toFixed(1)}x.`);
        }}
        aria-label={`Speech speed ${speechRate.toFixed(1)}x. Press to change speed.`}
        className="hidden sm:inline-flex items-center min-h-[40px] px-2.5 rounded-xl bg-[#FFFFFF] border border-[#E1D8C8] text-xs font-mono font-bold text-[#8A4F36] hover:bg-[#F8EEE8] cursor-pointer tabular-nums whitespace-nowrap"
      >
        {speechRate.toFixed(1)}×
      </button>

      {/* Pause / Resume / Stop when speaking */}
      {speech.isSpeaking && (
        <>
          <button
            type="button"
            onClick={() => (speech.isPaused ? speech.resume() : speech.pause())}
            aria-label={speech.isPaused ? t.resumeAudio : t.pauseAudio}
            className="inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-xl bg-[#EEF2E9] border border-[#B8C5A8] text-xs font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer whitespace-nowrap"
          >
            {speech.isPaused ? (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={speech.stop}
            aria-label={t.stopAudio}
            className="inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-xl bg-[#FAEEEA] border border-[#D9AB9F] text-xs font-bold text-[#843D2D] hover:bg-[#F7DFE3] cursor-pointer whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </>
      )}

      {/* Repeat last spoken */}
      <button
        type="button"
        onClick={() => {
          if (!speech.repeatLast()) {
            onAnnounce(
              language === 'hi'
                ? 'दोहराने के लिए अभी कोई पिछला संदेश नहीं है।'
                : 'No previous spoken instruction to repeat yet.'
            );
          }
        }}
        aria-label={t.repeatAudio}
        className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#FFFFFF] border border-[#E1D8C8] text-xs sm:text-sm font-semibold text-[#39483B] hover:bg-[#EFE8DA] cursor-pointer whitespace-nowrap"
      >
        <RotateCcw className="w-3.5 h-3.5 text-[#565D41] shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">{t.repeatAudio}</span>
      </button>
    </div>
  );
}
