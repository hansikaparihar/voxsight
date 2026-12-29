import { useState } from 'react';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import type { LocalDetectorStatus } from '../services/LocalObjectDetector';
import { LOCAL_MODEL_METADATA, type VisionDiagnosticsSnapshot } from '../utils/visionPipeline';
import type { VoiceEngineMode } from '../utils/audioIntelligence';

interface PerformanceDiagnosticsPanelProps {
  diagnostics: VisionDiagnosticsSnapshot;
  detectorStatus: LocalDetectorStatus;
  activeSpeechEngine: VoiceEngineMode;
  lastSpeechLatencyMs: number;
}

/**
 * Internal development diagnostics disclosure — collapsed by default so ordinary
 * users are never cluttered with technical telemetry.
 */
export function PerformanceDiagnosticsPanel({
  diagnostics,
  detectorStatus,
  activeSpeechEngine,
  lastSpeechLatencyMs,
}: PerformanceDiagnosticsPanelProps) {
  const [open, setOpen] = useState(false);

  const metrics: Array<[string, string]> = [
    ['Local model', `${LOCAL_MODEL_METADATA.name.replace('MediaPipe ', '')} · ${LOCAL_MODEL_METADATA.approxSizeLabel}`],
    ['Local detector status', `${detectorStatus} (${diagnostics.detectorDelegate})`],
    ['Detector init time', diagnostics.detectorInitMs > 0 ? `${diagnostics.detectorInitMs} ms` : '—'],
    ['Avg local inference', diagnostics.avgLocalInferenceMs > 0 ? `${diagnostics.avgLocalInferenceMs} ms` : '—'],
    ['Last local inference', diagnostics.lastLocalInferenceMs > 0 ? `${diagnostics.lastLocalInferenceMs} ms` : '—'],
    ['Camera sampling FPS', diagnostics.cameraFps > 0 ? `${diagnostics.cameraFps} fps` : '—'],
    ['Active Gemini model', diagnostics.activeModel],
    ['Avg Gemini latency', diagnostics.avgGeminiMs > 0 ? `${diagnostics.avgGeminiMs} ms` : '—'],
    ['Last upload overhead', diagnostics.lastUploadMs > 0 ? `${diagnostics.lastUploadMs} ms` : '—'],
    ['Last frame payload', diagnostics.lastPayloadKB > 0 ? `${diagnostics.lastPayloadKB} KB` : '—'],
    ['First useful feedback', diagnostics.firstFeedbackMs > 0 ? `${diagnostics.firstFeedbackMs} ms` : '—'],
    ['Speech engine / latency', `${activeSpeechEngine}${lastSpeechLatencyMs > 0 ? ` (${lastSpeechLatencyMs} ms)` : ''}`],
    ['Skipped static frames', String(diagnostics.skippedStaticFrames)],
    ['Cancelled stale frames', String(diagnostics.droppedStaleFrames)],
    ['Cloud requests / min', String(diagnostics.requestsPerMinute)],
  ];

  return (
    <section className="vx-surface rounded-[28px] p-5 sm:p-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Activity className="w-4 h-4 text-[#5A5466] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-[#17161C]">Developer performance diagnostics</p>
            <p className="text-xs vx-text-muted">
              Optional internal timing metrics for camera, local AI, Gemini, and audio.
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#5A5466] shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#5A5466] shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <dl className="mt-4 pt-4 border-t vx-divider grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {metrics.map(([label, value]) => (
            <div
              key={label}
              className="rounded-2xl bg-[#F7F5F9] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <dt className="vx-text-muted font-medium">{label}</dt>
              <dd className="font-mono font-bold text-[#17161C] tabular-nums text-right truncate">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
