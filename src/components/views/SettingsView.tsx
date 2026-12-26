import { Download, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import { getFirebaseIntegrationStatus } from '../../services/firebaseConfig';
import type { AudioSettings, VoxsightAppData } from '../../utils/voxsightLogic';

interface SettingsViewProps {
  audioSettings: AudioSettings;
  speech: UseSpeechEngineReturn;
  voiceRecognitionSupported: boolean;
  aiConfigured: boolean | null;
  appData: VoxsightAppData;
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  onClearHistory: () => void;
  onResetAll: () => void;
  onAnnounce: (message: string) => void;
}

export function SettingsView({
  audioSettings,
  speech,
  voiceRecognitionSupported,
  aiConfigured,
  appData,
  onUpdateAudioSettings,
  onClearHistory,
  onResetAll,
  onAnnounce,
}: SettingsViewProps) {
  const firebaseStatus = getFirebaseIntegrationStatus();

  const handleExport = () => {
    const json = JSON.stringify(appData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `voxsight-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    onAnnounce('Exported VOXSIGHT data backup file.');
  };

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
          Settings
        </h1>
        <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
          Configure browser speech synthesis, camera defaults, keyboard shortcuts, and inspect which
          services are currently active or ready for connection.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Audio & Voice Synthesis */}
        <section aria-labelledby="voice-settings-heading" className="vx-surface rounded-2xl p-6 space-y-6">
          <div>
            <h2 id="voice-settings-heading" className="text-xl font-bold text-[#F1F5F9]">
              Audio & voice readout
            </h2>
            <p className="text-sm vx-text-muted mt-1">
              {speech.supported
                ? 'Uses your browser’s real Speech Synthesis engine with live speed and voice controls.'
                : 'Speech synthesis is unavailable in this browser environment.'}
            </p>
          </div>

          <div>
            <label htmlFor="voice-select" className="block text-sm font-semibold vx-text-secondary mb-2">
              Voice selection
            </label>
            <select
              id="voice-select"
              value={audioSettings.voiceURI}
              disabled={!speech.supported || speech.voices.length === 0}
              onChange={(e) => {
                onUpdateAudioSettings({ voiceURI: e.target.value });
                onAnnounce('Voice updated.');
              }}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] disabled:opacity-55"
            >
              <option value="">System default voice</option>
              {speech.voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="speech-rate-range" className="text-sm font-semibold vx-text-secondary">
                Speech speed
              </label>
              <span className="text-sm font-mono font-semibold text-[#22D3EE] tabular-nums">
                {audioSettings.speechRate.toFixed(1)}×
              </span>
            </div>
            <input
              id="speech-rate-range"
              type="range"
              min={0.6}
              max={2.0}
              step={0.1}
              value={audioSettings.speechRate}
              onChange={(e) => onUpdateAudioSettings({ speechRate: Number(e.target.value) })}
              className="w-full accent-[#22D3EE] cursor-pointer min-h-[32px]"
            />
            <div className="flex justify-between text-xs vx-text-muted mt-1 tabular-nums">
              <span>0.6× Slower</span>
              <span>1.0× Normal</span>
              <span>2.0× Faster</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="speech-pitch-range" className="text-sm font-semibold vx-text-secondary">
                Voice pitch
              </label>
              <span className="text-sm font-mono font-semibold text-[#A78BFA] tabular-nums">
                {audioSettings.speechPitch.toFixed(1)}
              </span>
            </div>
            <input
              id="speech-pitch-range"
              type="range"
              min={0.7}
              max={1.4}
              step={0.1}
              value={audioSettings.speechPitch}
              onChange={(e) => onUpdateAudioSettings({ speechPitch: Number(e.target.value) })}
              className="w-full accent-[#A78BFA] cursor-pointer min-h-[32px]"
            />
          </div>

          <label className="flex items-start justify-between gap-4 pt-3 border-t vx-divider cursor-pointer">
            <span>
              <span className="block text-base font-semibold text-[#F1F5F9]">
                Auto-speak analysis results
              </span>
              <span className="block text-sm vx-text-muted mt-0.5">
                Automatically read summaries aloud as soon as an image scan completes.
              </span>
            </span>
            <input
              type="checkbox"
              checked={audioSettings.autoSpeak}
              onChange={(e) => onUpdateAudioSettings({ autoSpeak: e.target.checked })}
              className="w-6 h-6 mt-1 accent-[#22D3EE] cursor-pointer shrink-0"
            />
          </label>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() =>
                speech.speak(
                  `This is VOXSIGHT speaking at ${audioSettings.speechRate.toFixed(1)} times normal speed.`,
                  { force: true }
                )
              }
              className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl bg-[#3B82F6] text-white font-semibold text-sm hover:bg-[#2563EB] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>Test Voice</span>
            </button>

            <button
              type="button"
              onClick={() => speech.repeatLast()}
              disabled={!speech.lastSpokenText}
              className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 font-semibold text-sm text-[#F1F5F9] hover:bg-[#22304B] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
            >
              <RotateCcw className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
              <span>Repeat Last</span>
            </button>

            {speech.isSpeaking && (
              <button
                type="button"
                onClick={speech.stop}
                className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-xl bg-red-950/50 border border-red-400/50 font-semibold text-sm text-red-100 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </section>

        {/* Camera & Shortcuts */}
        <div className="space-y-6">
          <section className="vx-surface rounded-2xl p-6 space-y-4">
            <h2 className="text-xl font-bold text-[#F1F5F9]">Default camera lens</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['environment', 'Rear camera (outward)'],
                  ['user', 'Front camera (facing you)'],
                ] as const
              ).map(([value, label]) => {
                const active = audioSettings.cameraFacing === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onUpdateAudioSettings({ cameraFacing: value })}
                    aria-pressed={active}
                    className={`min-h-[48px] px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3B82F6]/25 border-[#22D3EE] text-[#F1F5F9]'
                        : 'bg-[#0B101B] border-slate-700/60 vx-text-secondary hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="shortcuts-heading" className="vx-surface rounded-2xl p-6 space-y-3">
            <h2 id="shortcuts-heading" className="text-xl font-bold text-[#F1F5F9]">
              Keyboard shortcuts
            </h2>
            <dl className="divide-y divide-slate-700/45 border-t vx-divider text-sm">
              {[
                ['Alt + 1 to Alt + 7', 'Jump directly to any navigation view'],
                ['Alt + R', 'Repeat the last spoken instruction'],
                ['Escape', 'Stop speaking audio or close mobile menu'],
                ['Tab / Shift + Tab', 'Move between accessible controls'],
              ].map(([keys, desc]) => (
                <div key={keys} className="py-3 flex items-center justify-between gap-4">
                  <dt className="font-mono text-[#22D3EE] font-medium shrink-0">{keys}</dt>
                  <dd className="vx-text-secondary text-right">{desc}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      {/* Honest Implementation & Data Readiness Table */}
      <section aria-labelledby="integration-status-heading" className="vx-surface rounded-2xl p-6 space-y-4">
        <div>
          <h2 id="integration-status-heading" className="text-xl font-bold text-[#F1F5F9]">
            Capability & integration status
          </h2>
          <p className="text-sm vx-text-muted mt-1">
            Transparent breakdown of live browser/server features versus planned cloud integrations.
          </p>
        </div>

        <dl className="divide-y divide-slate-700/45 border-t border-b vx-divider text-sm sm:text-base">
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <dt className="font-semibold text-[#F1F5F9]">Visual recognition & label OCR</dt>
            <dd className="vx-text-secondary">
              {aiConfigured === true
                ? 'Live — Server Gemini Vision connected'
                : aiConfigured === false
                  ? 'Unavailable — Server GEMINI_API_KEY not set'
                  : 'Checking server connection...'}
            </dd>
          </div>
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <dt className="font-semibold text-[#F1F5F9]">Live camera capture & photo upload</dt>
            <dd className="vx-text-secondary">Live — Browser WebRTC & file reader</dd>
          </div>
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <dt className="font-semibold text-[#F1F5F9]">Audio speech output</dt>
            <dd className="vx-text-secondary">
              {speech.supported
                ? 'Live — Browser Web Speech Synthesis'
                : 'Unavailable in this browser'}
            </dd>
          </div>
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <dt className="font-semibold text-[#F1F5F9]">Microphone voice dictation</dt>
            <dd className="vx-text-secondary">
              {voiceRecognitionSupported
                ? 'Live — Browser SpeechRecognition supported'
                : 'Placeholder fallback — Use text command input in this browser'}
            </dd>
          </div>
          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <dt className="font-semibold text-[#F1F5F9]">Firebase Auth & Cloud Firestore</dt>
            <dd className="vx-text-secondary">
              {firebaseStatus.configured
                ? 'Environment configured — Firestore adapter ready'
                : 'Ready to connect — Currently saving to LocalStorage'}
            </dd>
          </div>
        </dl>

        {/* Data actions */}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold text-[#F1F5F9] hover:bg-[#22304B] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
            <span>Export Local Data (JSON)</span>
          </button>

          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold vx-text-secondary hover:text-white cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Clear Scan & Activity History</span>
          </button>

          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-red-950/35 border border-red-400/40 text-sm font-semibold text-red-200 hover:bg-red-950/55 cursor-pointer whitespace-nowrap"
          >
            <span>Reset Local Workspace</span>
          </button>
        </div>
      </section>
    </div>
  );
}
