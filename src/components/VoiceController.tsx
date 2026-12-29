import { useState } from 'react';
import {
  AlertTriangle,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
} from 'lucide-react';
import type { UseSpeechEngineReturn } from '../hooks/useSpeechEngine';
import type { UseVoiceRecognitionReturn } from '../hooks/useVoiceRecognition';
import { getStrings, type AppLanguage } from '../utils/i18n';
import { derivePipState } from '../utils/voxsightLogic';
import { ProcessingIndicator, SoundWaveGraphic } from './IllustratedGraphics';
import { PIP_DIALOGUE, PipMascot } from './PipMascot';

interface VoiceControllerProps {
  voice: UseVoiceRecognitionReturn;
  speech: UseSpeechEngineReturn;
  language: AppLanguage;
  pipAnimations?: boolean;
  nightMode?: boolean;
  onVoiceCommandSubmit: (command: string) => void;
  onAnnounce: (msg: string) => void;
}

/**
 * Reusable voice input & audio response control panel.
 * Supports continuous listening when available, press-to-talk fallback,
 * Pip companion state feedback, sound-wave visual, retry button on errors,
 * and manual text command fallback.
 */
export function VoiceController({
  voice,
  speech,
  language,
  pipAnimations = true,
  nightMode = false,
  onVoiceCommandSubmit,
  onAnnounce,
}: VoiceControllerProps) {
  const t = getStrings(language);
  const [typedCommand, setTypedCommand] = useState('');

  const handleMicToggle = () => {
    if (voice.continuousMode || voice.isListening) {
      voice.disableContinuousListening();
      onAnnounce('Voice listening stopped.');
    } else if (voice.supportsContinuous) {
      speech.stop();
      void voice.enableContinuousListening();
    } else {
      speech.stop();
      void voice.startListening();
    }
  };

  const handleRetry = () => {
    voice.clearError();
    speech.stop();
    void voice.retryListening();
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = typedCommand.trim();
    if (!cleaned) return;
    onVoiceCommandSubmit(cleaned);
    setTypedCommand('');
  };

  const micLabel =
    voice.listeningState === 'requesting-permission'
      ? language === 'hi'
        ? 'अनुमति...'
        : 'Permission...'
      : voice.listeningState === 'processing'
        ? language === 'hi'
          ? 'जांच रहा है'
          : 'Processing'
        : voice.listeningState === 'speaking'
          ? language === 'hi'
            ? 'बोल रहा है'
            : 'Speaking'
          : voice.listeningState === 'listening'
            ? t.listening
            : voice.continuousMode
              ? language === 'hi'
                ? 'चालू'
                : 'Active'
              : t.tapToSpeak;

  const isActiveState =
    voice.continuousMode ||
    voice.isListening ||
    voice.listeningState === 'processing' ||
    voice.listeningState === 'speaking';

  const pipState = derivePipState({
    isError: Boolean(voice.error || speech.audioError),
    isThinking:
      voice.listeningState === 'processing' || voice.listeningState === 'requesting-permission',
    isListening: voice.isListening || voice.continuousMode,
    isSpeaking: speech.isSpeaking || voice.listeningState === 'speaking',
  });

  const pipLine =
    pipState === 'error'
      ? PIP_DIALOGUE.error
      : pipState === 'thinking'
        ? PIP_DIALOGUE.thinking
        : pipState === 'listening'
          ? PIP_DIALOGUE.listening
          : pipState === 'speaking'
            ? 'Reading aloud — pause or stop anytime.'
            : nightMode
              ? PIP_DIALOGUE.nightIdle
              : PIP_DIALOGUE.idle;

  return (
    <div className="vx-card-voice rounded-[30px] p-5 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-2xl bg-[#E8D9FA] text-[#3F2373] flex items-center justify-center shrink-0 shadow-xs"
          >
            <Mic className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="voice-panel-heading" className="text-base sm:text-lg font-bold text-[#2E2235]">
              {language === 'hi' ? 'वॉइस सहायक' : 'Voice Assistant'}
            </h2>
            <p className="text-xs sm:text-sm vx-text-secondary mt-0.5 leading-relaxed">
              {language === 'hi'
                ? 'बोलें: "कैमरा चालू करें" या "लाइव सहायता शुरू करें"।'
                : 'Say “Turn on camera” or “Start live assistance”.'}
            </p>
          </div>
        </div>
        <span
          aria-live="polite"
          className="vx-status-pill inline-flex items-center min-h-[28px] px-2.5 rounded-full text-xs font-bold shrink-0"
        >
          {language === 'hi' ? 'हिंदी' : 'EN'}
        </span>
      </div>

      {/* Bright translucent Pip speech strip */}
      <div className="rounded-[22px] bg-[#FFFFFF]/88 border border-[#EBDCF2] px-3.5 py-2.5 flex items-center gap-3 shadow-xs">
        <PipMascot state={pipState} size="xs" animate={pipAnimations} nightMode={nightMode} />
        <p className="text-xs sm:text-sm font-medium text-[#17161C] leading-snug flex-1 min-w-0">
          “{pipLine}”
        </p>
        <SoundWaveGraphic
          active={voice.isListening || speech.isSpeaking}
          tone={nightMode ? 'gold' : voice.isListening ? 'sage' : 'olive'}
          className="shrink-0"
        />
      </div>

      {/* Signature circular lime-sage / obsidian mic button with sunlit glowing halo */}
      <div className="flex flex-col items-center py-2">
        <div className="relative flex items-center justify-center w-36 h-36">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full transition-transform duration-300 ${
              isActiveState ? 'vx-voice-halo-active' : 'vx-voice-halo'
            }`}
          />
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={!voice.supported && !voice.isSecureContext}
            aria-pressed={voice.continuousMode || voice.isListening}
            aria-label={
              voice.continuousMode || voice.isListening
                ? 'Stop voice listening'
                : voice.supportsContinuous
                  ? 'Start continuous voice command mode'
                  : 'Press to speak a command'
            }
            className={`vx-btn-press relative z-10 w-28 h-28 rounded-full px-3 flex flex-col items-center justify-center gap-1.5 text-center font-bold text-xs leading-tight cursor-pointer disabled:opacity-50 ${
              isActiveState
                ? 'bg-[#17161C] text-white hover:bg-[#2B2934] shadow-lg'
                : 'vx-mic-butter ring-2 ring-white/80'
            }`}
          >
            {voice.listeningState === 'processing' ||
            voice.listeningState === 'requesting-permission' ? (
              <ProcessingIndicator size={24} nightMode={nightMode || isActiveState} />
            ) : voice.continuousMode || voice.isListening ? (
              <MicOff className="w-6 h-6 shrink-0" aria-hidden="true" />
            ) : (
              <Mic className="w-6 h-6 shrink-0" aria-hidden="true" />
            )}
            <span>{micLabel}</span>
          </button>
        </div>

        <p className="mt-2.5 text-xs vx-text-secondary text-center max-w-xs leading-relaxed">
          {!voice.isSecureContext
            ? 'Microphone requires HTTPS or localhost. Use the typed command box below.'
            : !voice.supported
              ? 'Speech recognition is unavailable in this browser. Type commands below (Chrome/Edge recommended).'
              : voice.continuousMode
                ? language === 'hi'
                  ? 'निरंतर सुनना चालू है — रोकने के लिए "सुनना बंद" कहें'
                  : 'Continuous listening active — pauses automatically while speaking'
                : language === 'hi'
                  ? 'बोलने से पहले ब्राउज़र माइक की अनुमति मांगेगा'
                  : 'Browser asks for mic permission before listening'}
        </p>
      </div>

      {/* Live transcript */}
      {voice.transcript && (
        <div className="rounded-2xl bg-[#E8F3E4] border border-[#B8D5B2] px-3.5 py-2.5 shadow-2xs">
          <p className="text-xs font-bold text-[#1D3E25]">Heard</p>
          <p className="text-sm text-[#17161C] mt-0.5">{voice.transcript}</p>
        </div>
      )}

      {/* Voice error + Retry button */}
      {voice.error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#F9F2DC] border border-[#DEC981] px-3.5 py-3 space-y-2.5 text-sm text-[#5B4917]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#5B4917] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-snug">{voice.error}</p>
          </div>
          {voice.supported && voice.isSecureContext && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#D7B55B] text-xs font-bold text-[#5B4917] hover:bg-[#FAF0D0] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Microphone</span>
            </button>
          )}
        </div>
      )}

      {/* Audio playback error if any */}
      {speech.audioError && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] px-3.5 py-2.5 text-xs font-medium text-[#843D2D]"
        >
          {speech.audioError}
        </div>
      )}

      {/* Manual text command fallback */}
      <form onSubmit={handleCommandSubmit} className="space-y-2">
        <label
          htmlFor="home-command-input"
          className="block text-sm font-semibold vx-text-secondary"
        >
          {language === 'hi' ? 'या कमांड लिखें' : 'Or type a command'}
        </label>
        <div className="flex gap-2">
          <input
            id="home-command-input"
            type="text"
            value={typedCommand}
            onChange={(e) => setTypedCommand(e.target.value)}
            placeholder={
              language === 'hi' ? 'उदा. कैमरा चालू करें' : 'e.g. Start live assistance'
            }
            className="flex-1 min-w-0 min-h-[46px] px-4 rounded-2xl bg-[#FFFFFF]/90 border border-[#E4CFE8] text-sm text-[#17161C] placeholder:text-[#7B7487] shadow-2xs"
          />
          <button
            type="submit"
            aria-label="Run command"
            className="vx-btn-press min-w-[46px] min-h-[46px] rounded-2xl bg-[#17161C] text-white flex items-center justify-center hover:bg-[#2B2934] cursor-pointer shrink-0 shadow-xs"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* Bright colour-coded audio playback controls */}
      <div className="pt-3.5 border-t vx-divider space-y-2.5">
        <p className="text-xs font-bold vx-text-secondary">
          {language === 'hi' ? 'ऑडियो नियंत्रण' : 'Audio playback'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => speech.repeatLast()}
            disabled={!speech.lastSpokenText}
            className="vx-btn-press vx-audio-repeat inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-full border text-xs sm:text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.repeatAudio}</span>
          </button>
          <button
            type="button"
            onClick={() => (speech.isPaused ? speech.resume() : speech.pause())}
            disabled={!speech.isSpeaking}
            className="vx-btn-press vx-audio-pause inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-full border text-xs sm:text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            {speech.isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.resumeAudio}</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.pauseAudio}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={speech.stop}
            disabled={!speech.isSpeaking}
            className="vx-btn-press vx-audio-stop inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-full border text-xs sm:text-sm font-bold disabled:opacity-60 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.stopAudio}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
