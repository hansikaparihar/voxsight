import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  LogOut,
  Mic,
  MicOff,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../hooks/useCameraStream';
import type { LowLightEstimate } from '../services/NightModeService';
import type { UseSpeechEngineReturn } from '../hooks/useSpeechEngine';
import type { UseVoiceRecognitionReturn } from '../hooks/useVoiceRecognition';
import type { AppLanguage } from '../utils/i18n';
import { getNightModeMessage } from '../services/NightModeService';
import { derivePipState } from '../utils/voxsightLogic';
import { PipMascot } from './PipMascot';
import { SoundWaveGraphic } from './IllustratedGraphics';

interface NightModePanelProps {
  nightMode: boolean;
  language: AppLanguage;
  pipAnimations?: boolean;
  camera: UseCameraStreamReturn;
  voice: UseVoiceRecognitionReturn;
  speech: UseSpeechEngineReturn;
  lowLightEstimate?: LowLightEstimate;
  isAnalyzing?: boolean;
  onToggleNightMode: (enabled: boolean) => void;
  onToggleFlashlight: () => Promise<void>;
  onToggleCamera: () => Promise<void>;
  onToggleMic: () => void;
  onAnnounce: (msg: string) => void;
}

/**
 * Night Mode control panel & low-light workspace.
 * Uses deep forest green, dark olive, warm charcoal, muted cream text,
 * and restrained golden accents — never auto-starts camera, mic, or torch.
 */
export function NightModePanel({
  nightMode,
  language,
  pipAnimations = true,
  camera,
  voice,
  speech,
  lowLightEstimate,
  isAnalyzing = false,
  onToggleNightMode,
  onToggleFlashlight,
  onToggleCamera,
  onToggleMic,
  onAnnounce,
}: NightModePanelProps) {
  const isHi = language === 'hi';

  const pipState = derivePipState({
    isError: Boolean(camera.error || voice.error),
    isThinking: isAnalyzing,
    isListening: voice.isListening || voice.continuousMode,
    isSpeaking: speech.isSpeaking,
  });

  if (!nightMode) {
    return (
      <section
        aria-label={isHi ? 'नाइट मोड नियंत्रण' : 'Night Mode control'}
        className="rounded-2xl border border-[#435246] bg-[#222C25] text-[#F3EDE0] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors duration-200"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            aria-hidden="true"
            className="w-11 h-11 rounded-xl bg-[#2B362D] border border-[#5F7559] flex items-center justify-center shrink-0"
          >
            <Moon className="w-5 h-5 text-[#EBD99B]" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-base sm:text-lg font-semibold text-[#F3EDE0]">
              {isHi ? 'नाइट मोड' : 'Night Mode'}
            </h2>
            <p className="text-sm text-[#CFC9BA] leading-snug">
              {isHi
                ? 'कम रोशनी में अतिरिक्त सावधानी वाले विवरण और फ्लैशलाइट नियंत्रण।'
                : 'Cautious low-light descriptions, deep forest theme, and flashlight control.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleNightMode(true)}
          aria-pressed={false}
          className="vx-btn-press inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#EBD99B] text-[#1C241D] hover:bg-[#F2E4B3] font-semibold text-sm cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Moon className="w-4 h-4" aria-hidden="true" />
          <span>{isHi ? 'नाइट मोड चालू करें' : 'Turn On Night Mode'}</span>
        </button>
      </section>
    );
  }

  const torchLabel = !camera.isActive
    ? isHi
      ? 'फ्लैशलाइट · कैमरा बंद'
      : 'Flashlight · Camera off'
    : camera.torchSupport === 'unsupported'
      ? isHi
        ? 'फ्लैशलाइट समर्थित नहीं'
        : 'Flashlight unsupported'
      : camera.isTorchOn
        ? isHi
          ? 'फ्लैशलाइट बंद करें'
          : 'Turn flashlight off'
        : isHi
          ? 'फ्लैशलाइट चालू करें'
          : 'Turn flashlight on';

  const lightLevelText =
    lowLightEstimate?.level === 'dark'
      ? isHi
        ? 'बहुत कम रोशनी'
        : 'Very dark frame'
      : lowLightEstimate?.level === 'dim'
        ? isHi
          ? 'कम रोशनी'
          : 'Dim lighting'
        : lowLightEstimate?.level === 'adequate'
          ? isHi
            ? 'पर्याप्त रोशनी'
            : 'Moderate lighting'
          : isHi
            ? 'कैमरा चालू होने पर जांच'
            : 'Lighting check on capture';

  const pipLine =
    lowLightEstimate?.level === 'dark'
      ? getNightModeMessage('lowLightCaution', language)
      : getNightModeMessage('activated', language);

  return (
    <section
      aria-labelledby="night-mode-heading"
      className="vx-page-enter rounded-[28px] bg-[#1F2922] text-[#F3EDE0] p-5 sm:p-6 space-y-5 shadow-lg"
    >
      {/* Header row with calm nighttime frog Pip + Exit */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <PipMascot
            state={pipState}
            size="md"
            animate={pipAnimations}
            nightMode
            label="Pip frog companion in calm Night Mode"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#EBD99B] font-semibold">
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isHi ? 'नाइट मोड चालू' : 'Night Mode on'}</span>
              <span aria-hidden="true" className="text-[#858D68]">·</span>
              <span className="text-[#CFC9BA] font-normal">{lightLevelText}</span>
            </div>
            <h2 id="night-mode-heading" className="text-xl font-semibold text-[#F3EDE0]">
              {isHi ? 'सावधानीपूर्ण रात्रि सहायता' : 'Cautious Low-Light Assistance'}
            </h2>
            <p className="text-sm text-[#DDD6C5] leading-snug">“{pipLine}”</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleNightMode(false)}
          className="vx-btn-press inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#2B362D] border border-[#7D8D78] text-[#F3EDE0] hover:bg-[#354237] font-semibold text-sm cursor-pointer shrink-0 whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 text-[#EBD99B]" aria-hidden="true" />
          <span>{isHi ? 'नाइट मोड बंद करें' : 'Exit Night Mode'}</span>
        </button>
      </div>

      {/* Controls grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Flashlight toggle */}
        <button
          type="button"
          onClick={() => void onToggleFlashlight()}
          aria-pressed={camera.isTorchOn}
          className={`vx-btn-press min-h-[58px] px-4 py-3 rounded-xl border flex items-center gap-3 text-left cursor-pointer ${
            camera.isTorchOn
              ? 'bg-[#EBD99B] border-[#DEC981] text-[#1C241D]'
              : camera.torchSupport === 'unsupported'
                ? 'bg-[#252E27] border-[#4D5A4E] text-[#CFC9BA]'
                : 'bg-[#263229] border-[#5F7559] text-[#F3EDE0] hover:bg-[#303E33]'
          }`}
        >
          {camera.isTorchOn ? (
            <Flashlight className="w-5 h-5 shrink-0" aria-hidden="true" />
          ) : (
            <FlashlightOff className="w-5 h-5 shrink-0 text-[#EBD99B]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight truncate">{torchLabel}</p>
            <p className={`text-xs mt-0.5 ${camera.isTorchOn ? 'text-[#2D3326]' : 'text-[#B6B0A0]'}`}>
              {camera.isTorchOn
                ? isHi
                  ? 'चालू'
                  : 'On'
                : camera.torchSupport === 'supported'
                  ? isHi
                    ? 'बंद · समर्थित'
                    : 'Off · Supported'
                  : camera.torchSupport === 'unsupported'
                    ? isHi
                      ? 'डिवाइस समर्थित नहीं'
                      : 'Not supported'
                    : isHi
                      ? 'पहले कैमरा चालू करें'
                      : 'Start camera to check'}
            </p>
          </div>
        </button>

        {/* Camera toggle */}
        <button
          type="button"
          onClick={() => void onToggleCamera()}
          aria-pressed={camera.isActive}
          className={`vx-btn-press min-h-[58px] px-4 py-3 rounded-xl border flex items-center gap-3 text-left cursor-pointer ${
            camera.isActive
              ? 'bg-[#2B3E31] border-[#8CA07E] text-[#F3EDE0]'
              : 'bg-[#263229] border-[#5F7559] text-[#F3EDE0] hover:bg-[#303E33]'
          }`}
        >
          {camera.isActive ? (
            <Camera className="w-5 h-5 text-[#EBD99B] shrink-0" aria-hidden="true" />
          ) : (
            <CameraOff className="w-5 h-5 text-[#B8C5A8] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">
              {camera.isActive
                ? isHi
                  ? 'कैमरा चालू'
                  : 'Camera on'
                : isHi
                  ? 'कैमरा बंद'
                  : 'Camera off'}
            </p>
            <p className="text-xs text-[#B6B0A0] mt-0.5">
              {camera.isActive
                ? isHi
                  ? 'बंद करें (टॉर्च भी बंद)'
                  : 'Tap to stop'
                : isHi
                  ? 'अनुमति से शुरू करें'
                  : 'Tap to start'}
            </p>
          </div>
        </button>

        {/* Mic toggle */}
        <button
          type="button"
          onClick={onToggleMic}
          aria-pressed={voice.continuousMode || voice.isListening}
          className={`vx-btn-press min-h-[58px] px-4 py-3 rounded-xl border flex items-center gap-3 text-left cursor-pointer ${
            voice.continuousMode || voice.isListening
              ? 'bg-[#303B2A] border-[#EBD99B] text-[#F3EDE0]'
              : 'bg-[#263229] border-[#5F7559] text-[#F3EDE0] hover:bg-[#303E33]'
          }`}
        >
          {voice.continuousMode || voice.isListening ? (
            <Mic className="w-5 h-5 text-[#EBD99B] shrink-0" aria-hidden="true" />
          ) : (
            <MicOff className="w-5 h-5 text-[#B8C5A8] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">
              {voice.continuousMode || voice.isListening
                ? isHi
                  ? 'सुन रहा है'
                  : 'Mic listening'
                : isHi
                  ? 'माइक्रोफ़ोन बंद'
                  : 'Mic off'}
            </p>
            <p className="text-xs text-[#B6B0A0] mt-0.5">
              {voice.supported
                ? voice.continuousMode
                  ? isHi
                    ? 'बोलें: नाइट मोड बंद करें'
                    : 'Say “Exit night mode”'
                  : isHi
                    ? 'वॉइस चालू करें'
                    : 'Tap for voice'
                : isHi
                  ? 'वॉइस समर्थित नहीं'
                  : 'Browser unsupported'}
            </p>
          </div>
          <SoundWaveGraphic
            active={voice.isListening || speech.isSpeaking}
            tone="gold"
            className="shrink-0"
          />
        </button>

        {/* Audio playback */}
        <div className="min-h-[58px] px-3 py-2 rounded-xl border border-[#435246] bg-[#171F1A] flex items-center justify-around gap-1">
          <button
            type="button"
            onClick={() => {
              if (!speech.repeatLast()) {
                onAnnounce(isHi ? 'दोहराने के लिए कुछ नहीं है।' : 'Nothing to repeat yet.');
              }
            }}
            aria-label={isHi ? 'दोहराएं' : 'Repeat last spoken message'}
            className="vx-btn-press inline-flex flex-col items-center justify-center min-w-[46px] min-h-[42px] px-2 rounded-lg hover:bg-[#2B362D] text-[#F3EDE0] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#B8C5A8]" aria-hidden="true" />
            <span className="text-[11px] font-semibold mt-0.5">{isHi ? 'दोहराएं' : 'Repeat'}</span>
          </button>

          <button
            type="button"
            onClick={() => (speech.isPaused ? speech.resume() : speech.pause())}
            disabled={!speech.isSpeaking}
            aria-label={speech.isPaused ? 'Resume speech' : 'Pause speech'}
            className="vx-btn-press inline-flex flex-col items-center justify-center min-w-[46px] min-h-[42px] px-2 rounded-lg hover:bg-[#2B362D] text-[#F3EDE0] disabled:opacity-40 cursor-pointer"
          >
            {speech.isPaused ? (
              <Play className="w-4 h-4 text-[#B8C5A8]" aria-hidden="true" />
            ) : (
              <Pause className="w-4 h-4 text-[#EBD99B]" aria-hidden="true" />
            )}
            <span className="text-[11px] font-semibold mt-0.5">
              {speech.isPaused ? (isHi ? 'चालू' : 'Resume') : isHi ? 'रोकें' : 'Pause'}
            </span>
          </button>

          <button
            type="button"
            onClick={speech.stop}
            disabled={!speech.isSpeaking}
            aria-label="Stop speech"
            className="vx-btn-press inline-flex flex-col items-center justify-center min-w-[46px] min-h-[42px] px-2 rounded-lg hover:bg-[#3A231E] text-[#EFB8AA] disabled:opacity-40 cursor-pointer"
          >
            <Square className="w-4 h-4" aria-hidden="true" />
            <span className="text-[11px] font-semibold mt-0.5">{isHi ? 'बंद' : 'Stop'}</span>
          </button>
        </div>
      </div>

      {camera.torchMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl bg-[#2A3327] border border-[#BFA359] px-4 py-3 text-sm font-medium text-[#F1DF9F]"
        >
          {camera.torchMessage}
        </div>
      )}

      <div className="rounded-xl bg-[#171F1A] border border-[#3B483D] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#CFC9BA]">
        <ShieldAlert className="w-4 h-4 text-[#EBD99B] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">{getNightModeMessage('safetyNote', language)}</p>
      </div>
    </section>
  );
}
