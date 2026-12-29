import {
  ArrowRight,
  Download,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import { getSupabaseStatus } from '../../services/supabaseClient';
import { isBarcodeDetectorSupported } from '../../utils/barcodeScanner';
import type { AppLanguage } from '../../utils/i18n';
import type {
  AudioSettings,
  NavView,
  TextScaleOption,
  UserPreferences,
  VerbosityLevel,
  VoxsightAppData,
} from '../../utils/voxsightLogic';
import {
  AUDIO_BEHAVIOR_CONFIG,
  NEURAL_VOICE_OPTIONS,
  type AudioBehaviorMode,
  type NeuralVoiceName,
  type VoiceEngineMode,
} from '../../utils/audioIntelligence';
import {
  DETECTION_MODE_CONFIG,
  type DetectionMode,
  type VisionDiagnosticsSnapshot,
} from '../../utils/visionPipeline';
import type { LocalDetectorStatus } from '../../services/LocalObjectDetector';
import { PerformanceDiagnosticsPanel } from '../PerformanceDiagnosticsPanel';
import { PipMascot } from '../PipMascot';

interface SettingsViewProps {
  audioSettings: AudioSettings;
  preferences: UserPreferences;
  language: AppLanguage;
  speech: UseSpeechEngineReturn;
  voiceRecognitionSupported: boolean;
  aiConfigured: boolean | null;
  serverOk: boolean | null;
  appData: VoxsightAppData;
  diagnostics?: VisionDiagnosticsSnapshot;
  detectorStatus?: LocalDetectorStatus;
  onUpdateAudio: (patch: Partial<AudioSettings>, spokenNote?: string) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>, spokenNote?: string) => void;
  onNavigate: (view: NavView) => void;
  onRequestLogout: () => void;
  onClearHistory: () => void;
  onResetWorkspace: () => void;
  onAnnounce: (msg: string) => void;
}

const TEXT_SCALES: Array<{ value: TextScaleOption; label: string }> = [
  { value: 100, label: '100% Standard' },
  { value: 112, label: '112% Comfortable' },
  { value: 125, label: '125% Large' },
  { value: 140, label: '140% Extra Large' },
];

const SHORTCUTS = [
  { keys: 'Alt + 1', action: 'Open Home dashboard' },
  { keys: 'Alt + 2', action: 'Open Everyday Assistant' },
  { keys: 'Alt + 3', action: 'Open Reading Assistant' },
  { keys: 'Alt + 4', action: 'Open Smart Shopping' },
  { keys: 'Alt + 5', action: 'Open Clothing & Colours' },
  { keys: 'Alt + 6', action: 'Open Currency (INR)' },
  { keys: 'Alt + 7', action: 'Open My Preferences' },
  { keys: 'Alt + 8', action: 'Open Settings' },
  { keys: 'Alt + 9', action: 'Open Account & Profile' },
  { keys: 'Alt + R', action: 'Repeat last spoken message' },
  { keys: 'Alt + P', action: 'Pause or resume speech playback' },
  { keys: 'Escape', action: 'Stop speech or close open modal/drawer' },
];

export function SettingsView({
  audioSettings,
  preferences,
  language,
  speech,
  voiceRecognitionSupported,
  aiConfigured,
  serverOk,
  appData,
  diagnostics,
  detectorStatus = 'idle',
  onUpdateAudio,
  onUpdatePreferences,
  onNavigate,
  onRequestLogout,
  onClearHistory,
  onResetWorkspace,
  onAnnounce,
}: SettingsViewProps) {
  const isHi = language === 'hi';
  const supabaseStatus = getSupabaseStatus();
  const barcodeSupported = isBarcodeDetectorSupported();
  const cameraSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

  const handleTestVoice = () => {
    const sample = isHi
      ? `VOXSIGHT ऑडियो जांच। बोलने की गति ${audioSettings.speechRate.toFixed(1)} है।`
      : `VOXSIGHT audio check. Speech speed is ${audioSettings.speechRate.toFixed(1)} times normal.`;
    if (!speech.speak(sample, { force: true })) {
      onAnnounce('Speech synthesis is unavailable in this browser.');
    }
  };

  const handleExportLocal = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      note: 'VOXSIGHT stores text records only — raw camera images are never saved.',
      data: appData,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `voxsight-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onAnnounce('Local workspace JSON exported.');
  };

  const capabilities = [
    {
      name: 'Visual AI analysis (/api/analyze & /api/followup)',
      status:
        serverOk === null
          ? 'Checking...'
          : !serverOk
            ? 'Server unreachable'
            : aiConfigured
              ? 'Configured (server-side key)'
              : 'Needs GEMINI_API_KEY',
      ready: Boolean(serverOk && aiConfigured),
      detail: 'Gemini Vision runs exclusively on the backend server. No API keys enter the browser.',
    },
    {
      name: 'Device camera (WebRTC getUserMedia)',
      status: cameraSupported ? 'Browser supported' : 'Unavailable',
      ready: cameraSupported,
      detail: 'Requires HTTPS or localhost plus user permission. Photo upload works as fallback.',
    },
    {
      name: 'Camera flashlight / torch (MediaStreamTrack)',
      status: 'Checked when camera starts',
      ready: cameraSupported,
      detail:
        'Available only on mobile browsers/cameras reporting hardware torch capability. VOXSIGHT never pretends torch is on when unsupported.',
    },
    {
      name: 'Native barcode & QR detector (BarcodeDetector)',
      status: barcodeSupported ? 'Browser supported' : 'Not supported here',
      ready: barcodeSupported,
      detail: 'Runs locally inside supported browsers. AI vision still reads printed packaging otherwise.',
    },
    {
      name: 'Text-to-speech (Web Speech Synthesis)',
      status: speech.supported ? `${speech.voices.length} voice(s) loaded` : 'Unavailable',
      ready: speech.supported,
      detail: 'English (en-US) and Hindi (hi-IN) depend on voices installed by your OS or browser.',
    },
    {
      name: 'Voice commands (Web Speech Recognition)',
      status: voiceRecognitionSupported ? 'Browser supported' : 'Unavailable — text fallback',
      ready: voiceRecognitionSupported,
      detail: 'Requests explicit microphone permission before listening. Text input always works.',
    },
    {
      name: 'Supabase Auth & PostgreSQL sync',
      status: supabaseStatus.configured ? 'Configured' : 'Not configured (local mode)',
      ready: supabaseStatus.configured,
      detail: supabaseStatus.configured
        ? 'Live Supabase client ready. Profile & preferences sync automatically when signed in.'
        : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and run supabase/schema.sql.',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="vx-surface rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-extrabold text-[#39483B]">
            {isHi ? 'सेटिंग्स' : 'Settings'}
          </h1>
          <p className="mt-1.5 text-base vx-text-secondary max-w-2xl leading-relaxed">
            {isHi
              ? 'भाषा, आवाज़, टेक्स्ट आकार, कंट्रास्ट, Pip एनीमेशन और खाता विकल्प नियंत्रित करें।'
              : 'Personalise language, speech, text size, contrast, reduced motion, Pip animations, and account controls.'}
          </p>
        </div>
        <PipMascot
          state="idle"
          size="md"
          animate={preferences.pipAnimations && !preferences.reducedMotion}
          nightMode={preferences.nightMode}
          label="Pip companion preview"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Audio, Language & Response Detail */}
        <section
          aria-labelledby="settings-audio-heading"
          className="vx-surface rounded-3xl p-6 space-y-5"
        >
          <h2 id="settings-audio-heading" className="text-lg font-extrabold text-[#39483B]">
            {isHi ? 'भाषा, आवाज़ और उत्तर विवरण' : 'Language, voice & response detail'}
          </h2>

          {/* Language */}
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['en', 'English'],
                ['hi', 'हिंदी (Hindi)'],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() =>
                  onUpdatePreferences(
                    { language: code },
                    code === 'hi' ? 'भाषा हिंदी में बदली गई।' : 'Language switched to English.'
                  )
                }
                aria-pressed={preferences.language === code}
                className={`min-h-[44px] px-4 rounded-2xl border-2 text-sm font-bold cursor-pointer ${
                  preferences.language === code
                    ? 'bg-[#EEF2E9] border-[#39483B] text-[#2D392F]'
                    : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Response detail */}
          <div className="space-y-2">
            <p className="text-sm font-semibold vx-text-secondary">
              {isHi ? 'विवरण शैली' : 'Response detail'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['concise', isHi ? 'संक्षिप्त' : 'Concise'],
                  ['detailed', isHi ? 'विस्तृत' : 'Detailed'],
                ] as Array<[VerbosityLevel, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences(
                      { verbosity: value },
                      isHi ? `विवरण ${label} सेट किया गया।` : `Response detail set to ${value}.`
                    )
                  }
                  aria-pressed={preferences.verbosity === value}
                  className={`min-h-[44px] px-4 rounded-full border text-sm font-semibold cursor-pointer ${
                    preferences.verbosity === value
                      ? 'bg-[#17161C] border-[#17161C] text-white'
                      : 'bg-[#F7F5F9] border-[#E6DFEC] vx-text-secondary hover:bg-[#EEE9F2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Behaviour — How often Pip speaks */}
          <div className="space-y-2.5 pt-3 border-t vx-divider">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#17161C]">
                {isHi ? 'ऑडियो व्यवहार — Pip कितना बोले' : 'Audio behaviour — how often Pip speaks'}
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.commentaryMuted}
                aria-label="Mute automatic commentary"
                onClick={() =>
                  onUpdatePreferences(
                    { commentaryMuted: !preferences.commentaryMuted },
                    preferences.commentaryMuted
                      ? 'Automatic commentary resumed.'
                      : 'Automatic commentary muted. I will only speak when asked.'
                  )
                }
                className={`min-h-[34px] px-3 rounded-full text-xs font-semibold cursor-pointer shrink-0 ${
                  preferences.commentaryMuted
                    ? 'bg-[#FDEBEC] text-[#7A2F36]'
                    : 'bg-[#E8F4E9] text-[#1D3E25]'
                }`}
              >
                {preferences.commentaryMuted ? 'Muted' : 'Active'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['minimal', 'balanced', 'descriptive'] as AudioBehaviorMode[]).map((mode) => {
                const cfg = AUDIO_BEHAVIOR_CONFIG[mode];
                const active = preferences.audioBehavior === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdatePreferences(
                        { audioBehavior: mode },
                        `Audio behaviour set to ${cfg.label}.`
                      )
                    }
                    className={`min-h-[42px] px-3 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#17161C] text-white'
                        : 'bg-[#F7F5F9] text-[#4A4654] hover:bg-[#EEE9F2]'
                    }`}
                  >
                    {isHi ? cfg.labelHi : cfg.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs vx-text-muted leading-relaxed">
              {AUDIO_BEHAVIOR_CONFIG[preferences.audioBehavior].description}
            </p>
          </div>

          {/* Voice Engine — Natural AI TTS vs Browser fallback */}
          <div className="space-y-2.5 pt-3 border-t vx-divider">
            <p className="text-sm font-bold text-[#17161C]">
              {isHi ? 'आवाज़ इंजन' : 'Voice engine'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['natural-ai', isHi ? 'प्राकृतिक AI आवाज़' : 'Natural AI Voice'],
                  ['browser', isHi ? 'ब्राउज़र आवाज़' : 'Browser Voice'],
                ] as Array<[VoiceEngineMode, string]>
              ).map(([engine, label]) => (
                <button
                  key={engine}
                  type="button"
                  aria-pressed={preferences.voiceEngine === engine}
                  onClick={() =>
                    onUpdatePreferences(
                      { voiceEngine: engine },
                      engine === 'natural-ai'
                        ? 'Switched to natural AI voice with automatic browser fallback.'
                        : 'Switched to fast local browser voice.'
                    )
                  }
                  className={`min-h-[42px] px-3 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                    preferences.voiceEngine === engine
                      ? 'bg-[#17161C] text-white'
                      : 'bg-[#F7F5F9] text-[#4A4654] hover:bg-[#EEE9F2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {preferences.voiceEngine === 'natural-ai' && (
              <div className="space-y-1.5">
                <label htmlFor="settings-neural-voice" className="block text-xs font-semibold vx-text-secondary">
                  AI voice persona (AI-generated speech via Gemini TTS)
                </label>
                <select
                  id="settings-neural-voice"
                  value={preferences.neuralVoice}
                  onChange={(e) =>
                    onUpdatePreferences(
                      { neuralVoice: e.target.value as NeuralVoiceName },
                      `AI voice updated to ${e.target.value}.`
                    )
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#F7F5F9] border border-[#E6DFEC] text-sm text-[#17161C]"
                >
                  {NEURAL_VOICE_OPTIONS.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.label} — {v.tone}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] vx-text-muted leading-snug">
                  Uses server-side Gemini 3.8 Flash Lite TTS when connected (uses Gemini API quota). Automatically falls back to your browser voice if offline or slow.
                </p>
                {speech.fallbackNotice && (
                  <p className="text-[11px] font-medium text-[#633B13] bg-[#FCF0E2] border border-[#E8CFAF] rounded-xl px-3 py-2">
                    {speech.fallbackNotice}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Voice selector */}
          <div>
            <label
              htmlFor="settings-voice"
              className="block text-sm font-semibold vx-text-secondary mb-1.5"
            >
              Voice selection
            </label>
            <select
              id="settings-voice"
              value={audioSettings.voiceURI}
              onChange={(e) => onUpdateAudio({ voiceURI: e.target.value }, 'Voice updated.')}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F]"
            >
              <option value="">
                Automatic voice for active language ({language === 'hi' ? 'hi-IN' : 'en-US'})
              </option>
              {speech.voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </div>

          {/* Speech speed */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="settings-rate" className="text-sm font-semibold vx-text-secondary">
                Speech speed
              </label>
              <span className="font-mono text-sm font-bold text-[#39483B] tabular-nums">
                {audioSettings.speechRate.toFixed(1)}×
              </span>
            </div>
            <input
              id="settings-rate"
              type="range"
              min={0.6}
              max={2.0}
              step={0.1}
              value={audioSettings.speechRate}
              onChange={(e) => onUpdateAudio({ speechRate: Number(e.target.value) })}
              className="w-full accent-[#39483B] cursor-pointer"
            />
          </div>

          {/* Speech pitch */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="settings-pitch" className="text-sm font-semibold vx-text-secondary">
                Speech pitch
              </label>
              <span className="font-mono text-sm font-bold text-[#565D41] tabular-nums">
                {audioSettings.speechPitch.toFixed(1)}
              </span>
            </div>
            <input
              id="settings-pitch"
              type="range"
              min={0.7}
              max={1.4}
              step={0.1}
              value={audioSettings.speechPitch}
              onChange={(e) => onUpdateAudio({ speechPitch: Number(e.target.value) })}
              className="w-full accent-[#565D41] cursor-pointer"
            />
          </div>

          {/* Auto-speak */}
          <div className="pt-3 border-t vx-divider flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#39483B]">Auto-speak AI responses</p>
              <p className="text-xs vx-text-muted mt-0.5">
                Read summaries and follow-up answers aloud automatically when ready.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={audioSettings.autoSpeak}
              aria-label="Auto-speak AI responses"
              onClick={() =>
                onUpdateAudio(
                  { autoSpeak: !audioSettings.autoSpeak },
                  audioSettings.autoSpeak ? 'Auto-speak turned off.' : 'Auto-speak turned on.'
                )
              }
              className={`min-w-[68px] min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                audioSettings.autoSpeak
                  ? 'bg-[#39483B] border-[#39483B] text-white'
                  : 'bg-[#EFE8DA] border-[#C9BDA8] vx-text-secondary'
              }`}
            >
              {audioSettings.autoSpeak ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleTestVoice}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>Test Voice</span>
            </button>
            <button
              type="button"
              onClick={() => speech.repeatLast()}
              disabled={!speech.lastSpokenText}
              className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-semibold text-[#39483B] hover:bg-[#EFE8DA] disabled:opacity-45 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
              <span>Repeat</span>
            </button>
            <button
              type="button"
              onClick={() => (speech.isPaused ? speech.resume() : speech.pause())}
              disabled={!speech.isSpeaking}
              className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-semibold text-[#39483B] disabled:opacity-45 cursor-pointer"
            >
              {speech.isPaused ? (
                <>
                  <Play className="w-4 h-4 text-[#39483B]" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={speech.stop}
              disabled={!speech.isSpeaking}
              className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] text-sm font-semibold text-[#843D2D] disabled:opacity-45 cursor-pointer"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span>Stop</span>
            </button>
          </div>
        </section>

        {/* Display, Motion, Pip Animation, Camera & Account */}
        <section className="space-y-6">
          <div className="vx-surface rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-[#39483B]">
              {isHi ? 'डिस्प्ले और Pip एनीमेशन' : 'Display, comfort & Pip'}
            </h2>

            <div className="space-y-2">
              <label htmlFor="settings-text-scale" className="block text-sm font-semibold vx-text-secondary">
                Text size
              </label>
              <select
                id="settings-text-scale"
                value={preferences.textScale}
                onChange={(e) => {
                  const scale = Number(e.target.value) as TextScaleOption;
                  onUpdatePreferences({ textScale: scale }, `Text size set to ${scale} percent.`);
                }}
                className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F]"
              >
                {TEXT_SCALES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-[#E1D8C8] border-t vx-divider">
              {(
                [
                  [
                    'highContrast',
                    'High contrast mode',
                    'Crisper borders and higher surface contrast for low-vision readability.',
                  ],
                  [
                    'reducedMotion',
                    'Reduce motion',
                    'Turns off decorative movement and smooth transitions across VOXSIGHT.',
                  ],
                  [
                    'pipAnimations',
                    'Pip animations',
                    'Animate Pip’s gentle breathing, blinking, listening ripples, speaking motion, and subtle transitions.',
                  ],
                  [
                    'nightMode',
                    'Night Mode (cautious low-light AI)',
                    'Deep midnight theme, nighttime Pip, torch control where supported, and extra-cautious low-light descriptions.',
                  ],
                ] as const
              ).map(([key, title, desc]) => {
                const checked = preferences[key];
                return (
                  <div key={key} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-[#39483B]">{title}</p>
                      <p className="text-xs vx-text-muted mt-0.5 leading-relaxed">{desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={title}
                      onClick={() =>
                        onUpdatePreferences(
                          { [key]: !checked },
                          `${title} ${checked ? 'turned off' : 'turned on'}.`
                        )
                      }
                      className={`min-w-[68px] min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                        checked
                          ? 'bg-[#39483B] border-[#39483B] text-white'
                          : 'bg-[#EFE8DA] border-[#C9BDA8] vx-text-secondary'
                      }`}
                    >
                      {checked ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real-Time Detection Mode */}
          <div className="vx-surface rounded-3xl p-6 space-y-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#17161C]">
                {isHi ? 'विज़न डिटेक्शन मोड' : 'Visual detection mode'}
              </h2>
              <p className="text-xs vx-text-muted mt-0.5 leading-relaxed">
                Balance fast on-device object awareness against deeper Gemini descriptions.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['quick', 'balanced', 'detailed'] as DetectionMode[]).map((mode) => {
                const cfg = DETECTION_MODE_CONFIG[mode];
                const active = preferences.detectionMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdatePreferences(
                        { detectionMode: mode },
                        `Detection mode set to ${cfg.label}.`
                      )
                    }
                    className={`min-h-[44px] px-3 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                      active
                        ? 'bg-[#17161C] text-white'
                        : 'bg-[#F7F5F9] text-[#4A4654] hover:bg-[#EEE9F2]'
                    }`}
                  >
                    {isHi ? cfg.labelHi : cfg.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs vx-text-muted leading-relaxed">
              {DETECTION_MODE_CONFIG[preferences.detectionMode].description}
            </p>
          </div>

          <div className="vx-surface rounded-3xl p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-[#39483B]">Default camera lens</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['environment', 'Rear camera', 'Best for objects, labels, and INR currency'],
                  ['user', 'Front camera', 'Useful for webcams or clothing check'],
                ] as const
              ).map(([facing, title, desc]) => (
                <button
                  key={facing}
                  type="button"
                  onClick={() =>
                    onUpdateAudio({ cameraFacing: facing }, `Default camera set to ${title}.`)
                  }
                  aria-pressed={audioSettings.cameraFacing === facing}
                  className={`text-left p-3.5 rounded-2xl border-2 cursor-pointer ${
                    audioSettings.cameraFacing === facing
                      ? 'bg-[#EEF2E9] border-[#39483B] text-[#40392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  <span className="block text-sm font-bold text-[#39483B]">{title}</span>
                  <span className="block text-xs vx-text-muted mt-0.5">{desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Shortcuts to Shopping Preferences & Account / Logout */}
          <div className="vx-surface rounded-3xl p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-[#39483B]">Preferences & account</h2>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('preferences')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#F9F2DC] border border-[#DEC981] text-sm font-bold text-[#5B4917] hover:bg-[#F9ECC3] cursor-pointer"
              >
                <span>Shopping & Allergen Preferences</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer"
              >
                <span>Account & Profile</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onRequestLogout}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] text-sm font-bold text-[#843D2D] hover:bg-[#F7DFE3] cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Keyboard shortcuts */}
      <section className="vx-surface rounded-3xl p-6 space-y-3">
        <h2 className="text-lg font-extrabold text-[#39483B]">Keyboard shortcuts</h2>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-[#E1D8C8] md:divide-y-0">
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              className="py-2.5 flex items-center justify-between gap-4 border-b border-[#E1D8C8]"
            >
              <dt className="text-sm vx-text-secondary">{s.action}</dt>
              <dd className="font-mono text-xs font-bold text-[#8A4F36] bg-[#F8EEE8] border border-[#D9B29E] px-2.5 py-1 rounded-lg whitespace-nowrap">
                {s.keys}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Capability & Integration Status */}
      <section aria-labelledby="cap-heading" className="vx-surface rounded-3xl p-6 space-y-4">
        <div>
          <h2 id="cap-heading" className="text-lg font-extrabold text-[#39483B]">
            Browser capabilities & backend integrations
          </h2>
          <p className="text-sm vx-text-muted mt-1">
            Real runtime checks — VOXSIGHT never pretends an unconfigured service is active.
          </p>
        </div>

        <ul className="divide-y divide-[#E1D8C8] border-t vx-divider">
          {capabilities.map((cap) => (
            <li
              key={cap.name}
              className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#39483B]">{cap.name}</p>
                <p className="text-xs vx-text-muted leading-relaxed">{cap.detail}</p>
              </div>
              <span
                className={`text-xs font-bold whitespace-nowrap shrink-0 ${
                  cap.ready ? 'text-[#2D392F]' : 'text-[#5B4917]'
                }`}
              >
                {cap.status}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Local Data Management */}
      <section aria-labelledby="data-heading" className="vx-surface rounded-3xl p-6 space-y-4">
        <div>
          <h2 id="data-heading" className="text-lg font-extrabold text-[#39483B]">
            Local data management
          </h2>
          <p className="text-sm vx-text-muted mt-1">
            Raw camera photos stay in temporary browser memory and are never included in exports or
            storage.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportLocal}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-bold text-[#39483B] hover:bg-[#EFE8DA] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#8A4F36]" aria-hidden="true" />
            <span>Export Local JSON</span>
          </button>

          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-bold text-[#39483B] hover:bg-[#EFE8DA] cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
            <span>Clear Scan & Activity History</span>
          </button>

          <button
            type="button"
            onClick={onResetWorkspace}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] text-sm font-bold text-[#843D2D] hover:bg-[#F7DFE3] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Reset Local Workspace</span>
          </button>
        </div>
      </section>
      {/* Collapsed-by-default internal developer diagnostics */}
      {diagnostics && (
        <PerformanceDiagnosticsPanel
          diagnostics={diagnostics}
          detectorStatus={detectorStatus}
          activeSpeechEngine={speech.activeEngine}
          lastSpeechLatencyMs={speech.lastSpeechLatencyMs}
        />
      )}
    </div>
  );
}
