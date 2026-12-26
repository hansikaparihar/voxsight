import { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Compass,
  Mic,
  MicOff,
  Palette,
  Pill,
  RotateCcw,
  ScanEye,
  Send,
  ShoppingBag,
  Square,
  Volume2,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import type { UseVoiceRecognitionReturn } from '../../hooks/useVoiceRecognition';
import {
  formatRelativeTimestamp,
  VISION_MODE_META,
  type ActivityEntry,
  type NavView,
  type VisionAnalysisResult,
  type VisionMode,
} from '../../utils/voxsightLogic';
import { CameraWorkspace } from '../CameraWorkspace';
import { AnalysisResultCard } from '../AnalysisResultCard';

interface HomeViewProps {
  greetingName: string;
  camera: UseCameraStreamReturn;
  voice: UseVoiceRecognitionReturn;
  activeMode: VisionMode;
  isAnalyzing: boolean;
  isSpeaking: boolean;
  lastSpokenText: string;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  activityLog: ActivityEntry[];
  pendingShoppingCount: number;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
  }) => Promise<void>;
  onVoiceCommandSubmit: (command: string) => void;
  onNavigate: (view: NavView, mode?: VisionMode) => void;
  onSpeak: (text: string) => void;
  onRepeatLast: () => void;
  onStopSpeaking: () => void;
  onAnnounce: (text: string) => void;
}

const QUICK_LAUNCHERS: Array<{
  mode: VisionMode;
  targetView: NavView;
  label: string;
  description: string;
  icon: typeof Compass;
}> = [
  {
    mode: 'scene',
    targetView: 'assistant',
    label: 'Understand Surroundings',
    description: 'Room layout, doors, and safe pathways',
    icon: Compass,
  },
  {
    mode: 'objects',
    targetView: 'assistant',
    label: 'Identify Objects',
    description: 'Locate everyday items around you',
    icon: ScanEye,
  },
  {
    mode: 'medicine',
    targetView: 'medicine',
    label: 'Read Medicine Labels',
    description: 'Directions, warnings, and expiry dates',
    icon: Pill,
  },
  {
    mode: 'shopping',
    targetView: 'shopping',
    label: 'Smart Shopping',
    description: 'Products, prices, allergens, and lists',
    icon: ShoppingBag,
  },
  {
    mode: 'currency',
    targetView: 'assistant',
    label: 'Currency Recognition',
    description: 'Identify banknotes and visible coins',
    icon: Banknote,
  },
  {
    mode: 'colors',
    targetView: 'assistant',
    label: 'Colours & Matching',
    description: 'Describe shades, fabrics, and patterns',
    icon: Palette,
  },
];

export function HomeView({
  greetingName,
  camera,
  voice,
  activeMode,
  isAnalyzing,
  isSpeaking,
  lastSpokenText,
  aiConfigured,
  analysisError,
  latestResult,
  activityLog,
  pendingShoppingCount,
  onClearError,
  onAnalyzeImage,
  onVoiceCommandSubmit,
  onNavigate,
  onSpeak,
  onRepeatLast,
  onStopSpeaking,
  onAnnounce,
}: HomeViewProps) {
  const [typedCommand, setTypedCommand] = useState('');

  const assistantStateLabel = isAnalyzing
    ? 'Analyzing image'
    : voice.isListening
      ? 'Listening for voice command'
      : isSpeaking
        ? 'Speaking audio guidance'
        : camera.isActive
          ? 'Camera live and ready'
          : 'Ready for camera or voice input';

  const handleMicToggle = () => {
    if (voice.isListening) {
      voice.stopListening();
      onAnnounce('Microphone listening stopped.');
    } else {
      onStopSpeaking();
      voice.startListening();
    }
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = typedCommand.trim();
    if (!cleaned) return;
    onVoiceCommandSubmit(cleaned);
    setTypedCommand('');
  };

  const recentItems = activityLog.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Welcome & status banner */}
      <section aria-labelledby="welcome-heading" className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b vx-divider">
        <div>
          <h1
            id="welcome-heading"
            className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold tracking-tight text-[#F1F5F9] leading-tight"
          >
            Welcome back, {greetingName || 'Friend'}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base vx-text-secondary max-w-2xl leading-relaxed">
            Your audio-first visual assistant for surroundings, objects, labels, currency, and
            independent shopping.
          </p>
        </div>

        {/* Assistant status indicator (text + icon, never color alone) */}
        <div
          role="status"
          aria-live="polite"
          className="vx-surface rounded-2xl px-4 py-3 flex items-center gap-3 shrink-0 self-start lg:self-auto"
        >
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isAnalyzing || voice.isListening
                ? 'bg-[#22D3EE]'
                : isSpeaking
                  ? 'bg-[#A78BFA]'
                  : camera.isActive
                    ? 'bg-[#3B82F6]'
                    : 'bg-slate-400'
            }`}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold vx-text-muted">Assistant status</p>
            <p className="text-sm font-semibold text-[#F1F5F9] whitespace-nowrap">
              {assistantStateLabel}
            </p>
          </div>
        </div>
      </section>

      {/* Main two-column workspace: Central live camera + Voice Command Deck */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 flex flex-col gap-6">
          <CameraWorkspace
            camera={camera}
            activeMode={activeMode}
            isAnalyzing={isAnalyzing}
            aiConfigured={aiConfigured}
            analysisError={analysisError}
            onClearError={onClearError}
            onAnalyzeImage={onAnalyzeImage}
            onAnnounce={onAnnounce}
          />

          {latestResult && (
            <AnalysisResultCard
              result={latestResult}
              isSpeaking={isSpeaking}
              onSpeak={onSpeak}
              onStopSpeaking={onStopSpeaking}
            />
          )}
        </div>

        {/* Right column: Prominent Microphone & Audio Controls */}
        <aside aria-labelledby="voice-control-heading" className="xl:col-span-4 flex flex-col gap-6">
          <div className="vx-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <h2 id="voice-control-heading" className="text-lg font-semibold text-[#F1F5F9]">
                Voice Assistant
              </h2>
              <p className="text-sm vx-text-muted mt-1 leading-relaxed">
                {voice.supported
                  ? 'Speak commands like “Read medicine label”, “Start camera”, or “Open shopping list”.'
                  : 'Browser dictation is unavailable here. Type any command below to navigate or control audio.'}
              </p>
            </div>

            {/* Prominent Microphone Button */}
            <div className="flex flex-col items-center py-2">
              <button
                type="button"
                onClick={handleMicToggle}
                aria-pressed={voice.isListening}
                aria-label={
                  voice.isListening
                    ? 'Stop listening to microphone'
                    : 'Start voice command microphone'
                }
                className={`w-28 h-28 rounded-full flex flex-col items-center justify-center gap-1.5 font-semibold text-sm transition-transform duration-150 cursor-pointer border-2 active:scale-[0.97] ${
                  voice.isListening
                    ? 'bg-[#22D3EE] border-[#67E8F9] text-[#04131B]'
                    : 'bg-[#192338] border-[#A78BFA]/70 text-[#F1F5F9] hover:bg-[#222F4A]'
                }`}
              >
                {voice.isListening ? (
                  <>
                    <MicOff className="w-8 h-8" aria-hidden="true" />
                    <span>Listening</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-8 h-8 text-[#A78BFA]" aria-hidden="true" />
                    <span>Tap to Speak</span>
                  </>
                )}
              </button>
              <p className="mt-3 text-xs vx-text-muted text-center">
                {voice.supported
                  ? 'Uses browser speech recognition'
                  : 'Text command fallback active'}
              </p>
            </div>

            {/* Live transcript or voice error */}
            {voice.transcript && (
              <div className="rounded-xl bg-[#0B101B] border border-[#22D3EE]/35 px-4 py-3">
                <p className="text-xs font-semibold vx-text-muted">Heard transcript</p>
                <p className="text-sm text-[#F1F5F9] mt-0.5">{voice.transcript}</p>
              </div>
            )}

            {voice.error && (
              <div
                role="alert"
                className="rounded-xl bg-amber-950/45 border border-amber-400/40 px-4 py-3 text-sm text-amber-100"
              >
                {voice.error}
              </div>
            )}

            {/* Text command input (always accessible fallback) */}
            <form onSubmit={handleCommandSubmit} className="space-y-2.5">
              <label htmlFor="dashboard-command-input" className="block text-sm font-medium vx-text-secondary">
                Or type a command
              </label>
              <div className="flex gap-2">
                <input
                  id="dashboard-command-input"
                  type="text"
                  value={typedCommand}
                  onChange={(e) => setTypedCommand(e.target.value)}
                  placeholder="e.g. Open medicine reader"
                  className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-sm text-[#F1F5F9] placeholder:text-[#8FA2BC]"
                />
                <button
                  type="submit"
                  aria-label="Run command"
                  className="min-w-[46px] min-h-[46px] rounded-xl bg-[#3B82F6] text-white flex items-center justify-center hover:bg-[#2563EB] transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>

            {/* Last spoken playback bar */}
            <div className="pt-4 border-t vx-divider space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold vx-text-muted">Audio readout</span>
                <span className="text-xs vx-text-muted">
                  {isSpeaking ? 'Speaking now' : lastSpokenText ? 'Last message ready' : 'Idle'}
                </span>
              </div>
              <p className="text-sm vx-text-secondary line-clamp-2 min-h-[2.6rem]">
                {lastSpokenText || 'Spoken guidance and analysis summaries will appear here.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onRepeatLast}
                  disabled={!lastSpokenText}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold text-[#F1F5F9] hover:bg-[#22304B] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
                  <span>Repeat Last</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isSpeaking
                      ? onStopSpeaking()
                      : onSpeak(
                          'VOXSIGHT is ready. Start your camera or upload a photo to analyze your surroundings, read medicine labels, or check shopping items.'
                        )
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold text-[#F1F5F9] hover:bg-[#22304B] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-4 h-4" aria-hidden="true" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                      <span>Guide</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Concise capability & shopping summary */}
          <div className="vx-surface rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F1F5F9]">Shopping list</h2>
              <button
                type="button"
                onClick={() => onNavigate('shopping')}
                className="text-sm font-semibold text-[#22D3EE] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Open list</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm vx-text-secondary">
              <span className="text-2xl font-bold text-[#F1F5F9] tabular-nums mr-1.5">
                {pendingShoppingCount}
              </span>{' '}
              {pendingShoppingCount === 1 ? 'pending item saved locally' : 'pending items saved locally'}
            </p>
            <p className="text-xs vx-text-muted pt-3 border-t vx-divider">
              Vision analysis: {aiConfigured === true ? 'Gemini server connected' : aiConfigured === false ? 'API key not configured' : 'Checking server...'}
              {' · '}
              Storage: Local browser (Firebase ready)
            </p>
          </div>
        </aside>
      </div>

      {/* Quick visual modes grid */}
      <section aria-labelledby="quick-modes-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="quick-modes-heading" className="text-xl font-bold text-[#F1F5F9]">
            Assistance modes
          </h2>
          <p className="text-sm vx-text-muted">Select any mode to switch your workspace</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_LAUNCHERS.map((item) => {
            const Icon = item.icon;
            const isSelected = activeMode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                onClick={() => onNavigate(item.targetView, item.mode)}
                className={`text-left rounded-2xl p-5 transition-colors cursor-pointer flex items-start gap-4 border ${
                  isSelected
                    ? 'bg-[#192540] border-[#3B82F6]/65'
                    : 'vx-surface hover:bg-[#192338]'
                }`}
              >
                <span className="w-11 h-11 rounded-xl bg-[#0B101B] border border-slate-700/60 flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-5 h-5 ${isSelected ? 'text-[#22D3EE]' : 'text-[#A78BFA]'}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-semibold text-[#F1F5F9]">
                    {item.label}
                  </span>
                  <span className="block text-sm vx-text-muted mt-1 leading-snug">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section aria-labelledby="recent-activity-heading" className="vx-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="recent-activity-heading" className="text-xl font-bold text-[#F1F5F9]">
              Recent activity
            </h2>
            <p className="text-sm vx-text-muted mt-0.5">
              Real visual scans, voice commands, and list updates recorded in this browser.
            </p>
          </div>
          {activityLog.length > 0 && (
            <span className="text-sm vx-text-muted tabular-nums">
              {activityLog.length} {activityLog.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
        </div>

        {recentItems.length === 0 ? (
          <div className="rounded-xl bg-[#0B101B] border border-slate-700/50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-base font-semibold text-[#F1F5F9]">No scans recorded yet</p>
              <p className="text-sm vx-text-muted mt-1">
                Start your camera or upload a photo above. VOXSIGHT only logs real results — never
                simulated recognitions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('assistant', 'scene')}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#3B82F6] text-white text-sm font-semibold hover:bg-[#2563EB] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Open Visual Assistant</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-700/45 border-t vx-divider">
            {recentItems.map((entry) => (
              <li
                key={entry.id}
                className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-base font-semibold text-[#F1F5F9]">{entry.title}</p>
                  <p className="text-sm vx-text-secondary mt-0.5 leading-relaxed">{entry.summary}</p>
                  <p className="text-xs vx-text-muted mt-1.5 flex flex-wrap items-center gap-x-2">
                    <span>
                      {entry.source === 'live-ai'
                        ? 'Live AI scan'
                        : entry.source === 'browser-voice'
                          ? 'Voice command'
                          : 'Workspace update'}
                    </span>
                    {entry.mode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{VISION_MODE_META[entry.mode].shortLabel}</span>
                      </>
                    )}
                  </p>
                </div>
                <span className="text-xs vx-text-muted tabular-nums shrink-0 whitespace-nowrap">
                  {formatRelativeTimestamp(entry.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
