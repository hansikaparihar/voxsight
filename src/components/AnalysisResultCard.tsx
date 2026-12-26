import { useState } from 'react';
import { AlertTriangle, Check, Copy, Info, Square, Volume2 } from 'lucide-react';
import {
  formatRelativeTimestamp,
  formatSpokenResult,
  VISION_MODE_META,
  type VisionAnalysisResult,
} from '../utils/voxsightLogic';

interface AnalysisResultCardProps {
  result: VisionAnalysisResult;
  isSpeaking: boolean;
  onSpeak: (text: string) => void;
  onStopSpeaking: () => void;
}

export function AnalysisResultCard({
  result,
  isSpeaking,
  onSpeak,
  onStopSpeaking,
}: AnalysisResultCardProps) {
  const [copied, setCopied] = useState(false);
  const fullSpeech = formatSpokenResult(result);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullSpeech);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <article
      aria-labelledby={`result-title-${result.id}`}
      className="vx-surface rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b vx-divider pb-4">
        <div className="min-w-0">
          <p className="text-sm vx-text-muted flex flex-wrap items-center gap-x-2">
            <span>{VISION_MODE_META[result.mode].label}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatRelativeTimestamp(result.analyzedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Live AI ({result.model})</span>
          </p>
          <h3 id={`result-title-${result.id}`} className="text-xl font-bold text-[#F1F5F9] mt-1">
            {result.title}
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (isSpeaking ? onStopSpeaking() : onSpeak(fullSpeech))}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#A78BFA]/20 border border-[#A78BFA]/45 text-sm font-semibold text-[#EDE9FE] hover:bg-[#A78BFA]/30 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isSpeaking ? (
              <>
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>Read Aloud</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy analysis text"
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-medium vx-text-secondary hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Spoken summary */}
      <div>
        <h4 className="text-sm font-semibold vx-text-muted mb-1.5">Audio summary</h4>
        <p className="text-lg text-[#F1F5F9] leading-relaxed">{result.spokenSummary}</p>
      </div>

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div
          role="note"
          aria-label="Safety and allergen warnings"
          className="rounded-xl bg-amber-950/40 border border-amber-400/45 p-4 space-y-2"
        >
          <p className="inline-flex items-center gap-2 text-sm font-bold text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Important notice</span>
          </p>
          <ul className="space-y-1.5 text-base text-amber-100 list-disc list-inside">
            {result.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Structured fields */}
      {result.structuredFields.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold vx-text-muted mb-2.5">Extracted details</h4>
          <dl className="divide-y divide-slate-700/50 border-t border-b vx-divider">
            {result.structuredFields.map((field, idx) => (
              <div
                key={`${field.label}-${idx}`}
                className="py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6"
              >
                <dt className="text-sm font-medium vx-text-muted shrink-0">{field.label}</dt>
                <dd className="text-base text-[#F1F5F9] tabular-nums sm:text-right">{field.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Detailed description & items */}
      {result.detailedDescription && (
        <div>
          <h4 className="text-sm font-semibold vx-text-muted mb-1.5">Detailed description</h4>
          <p className="text-base vx-text-secondary leading-relaxed">{result.detailedDescription}</p>
        </div>
      )}

      {result.detectedItems.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold vx-text-muted mb-1.5">Key items noticed</h4>
          <p className="text-base vx-text-secondary">
            {result.detectedItems.join(' · ')}
          </p>
        </div>
      )}

      {/* Confidence / clarity honesty */}
      {result.confidenceNote && (
        <div className="flex items-start gap-2.5 text-sm vx-text-muted pt-2 border-t vx-divider">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#22D3EE]" aria-hidden="true" />
          <p>
            <span className="font-semibold vx-text-secondary">Clarity note: </span>
            {result.confidenceNote}
          </p>
        </div>
      )}
    </article>
  );
}
