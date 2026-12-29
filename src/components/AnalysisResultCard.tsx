import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Send,
  ShoppingCart,
  Square,
  Volume2,
} from 'lucide-react';
import { getStrings, type AppLanguage } from '../utils/i18n';
import {
  formatRelativeTimestamp,
  formatSpokenResult,
  VISION_MODE_META,
  type FollowUpMessage,
  type VisionAnalysisResult,
} from '../utils/voxsightLogic';

interface AnalysisResultCardProps {
  result: VisionAnalysisResult;
  language: AppLanguage;
  isSpeaking: boolean;
  isPaused: boolean;
  largeText?: boolean;
  onSpeak: (text: string) => void;
  onPause: () => void;
  onResume: () => void;
  onStopSpeaking: () => void;
  hasImageInMemory?: boolean;
  followUpMessages?: FollowUpMessage[];
  isAskingFollowUp?: boolean;
  onAskFollowUp?: (question: string) => Promise<void>;
  onVoiceFollowUp?: (handler: (text: string) => void) => void;
  onSaveProduct?: (result: VisionAnalysisResult) => void;
  onAddToShoppingList?: (result: VisionAnalysisResult) => void;
}

export function AnalysisResultCard({
  result,
  language,
  isSpeaking,
  isPaused,
  largeText = false,
  onSpeak,
  onPause,
  onResume,
  onStopSpeaking,
  hasImageInMemory = false,
  followUpMessages = [],
  isAskingFollowUp = false,
  onAskFollowUp,
  onVoiceFollowUp,
  onSaveProduct,
  onAddToShoppingList,
}: AnalysisResultCardProps) {
  const t = getStrings(language);
  const [copied, setCopied] = useState(false);
  const [chunkIndex, setChunkIndex] = useState(0);
  const [followUpInput, setFollowUpInput] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const fullSpeech = formatSpokenResult(result);
  const chunks = result.textChunks ?? [];
  const hasChunks = chunks.length > 1;
  const activeChunkText = chunks[Math.min(chunkIndex, Math.max(0, chunks.length - 1))] ?? '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullSpeech);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted.
    }
  };

  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAskFollowUp || !followUpInput.trim() || isAskingFollowUp) return;
    const q = followUpInput.trim();
    setFollowUpInput('');
    await onAskFollowUp(q);
  };

  const modeMeta = VISION_MODE_META[result.mode];
  const modeDisplay = language === 'hi' ? modeMeta.labelHi : modeMeta.label;
  const isReading = result.mode === 'reading' || largeText;

  return (
    <article
      aria-labelledby={`result-title-${result.id}`}
      className="vx-surface rounded-3xl p-5 sm:p-7 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b vx-divider pb-4">
        <div className="min-w-0">
          <p className="text-sm vx-text-muted flex flex-wrap items-center gap-x-2">
            <span className="font-semibold text-[#565D41]">{modeDisplay}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatRelativeTimestamp(result.analyzedAt)}</span>
            {result.barcodeValue && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#8A4F36]">Code: {result.barcodeValue}</span>
              </>
            )}
          </p>
          <h3 id={`result-title-${result.id}`} className="text-xl sm:text-2xl font-extrabold text-[#39483B] mt-1">
            {result.title}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSpeaking ? (
            <>
              <button
                type="button"
                onClick={isPaused ? onResume : onPause}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer whitespace-nowrap"
              >
                {isPaused ? (
                  <>
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>{t.resumeAudio}</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4" aria-hidden="true" />
                    <span>{t.pauseAudio}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onStopSpeaking}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] text-sm font-bold text-[#843D2D] cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>{t.stopAudio}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSpeak(fullSpeech)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
              <span>{language === 'hi' ? 'पढ़कर सुनाएं' : 'Read Aloud'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy analysis text"
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-semibold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#39483B]" aria-hidden="true" />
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

      {/* Spoken summary (extra-large for Reading Mode) */}
      <div>
        <h4 className="text-sm font-bold vx-text-muted mb-1.5">
          {language === 'hi' ? 'ऑडियो सारांश' : 'Audio summary'}
        </h4>
        <p
          className={`${
            isReading ? 'text-xl sm:text-2xl leading-relaxed font-medium' : 'text-lg leading-relaxed'
          } text-[#40392F]`}
        >
          {result.spokenSummary}
        </p>
      </div>

      {/* Chunked reading player */}
      {hasChunks && (
        <section
          aria-label="Audio reading sections"
          className="rounded-2xl bg-[#F8EEE8] border border-[#D9B29E] p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-[#8A4F36]">
              {language === 'hi'
                ? `ऑडियो हिस्सा ${chunkIndex + 1} / ${chunks.length}`
                : `Section ${chunkIndex + 1} of ${chunks.length}`}
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={chunkIndex === 0}
                onClick={() => {
                  const next = Math.max(0, chunkIndex - 1);
                  setChunkIndex(next);
                  onSpeak(chunks[next]);
                }}
                aria-label="Read previous section"
                className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-[#FFFFFF] border border-[#D9B29E] text-[#39483B] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSpeak(activeChunkText)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#D9B29E] text-sm font-bold text-[#39483B] hover:bg-[#F5FAFF] cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
                <span>{t.repeatAudio}</span>
              </button>
              <button
                type="button"
                disabled={chunkIndex >= chunks.length - 1}
                onClick={() => {
                  const next = Math.min(chunks.length - 1, chunkIndex + 1);
                  setChunkIndex(next);
                  onSpeak(chunks[next]);
                }}
                aria-label="Read next section"
                className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl bg-[#FFFFFF] border border-[#D9B29E] text-[#39483B] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <p className={`${isReading ? 'text-lg sm:text-xl' : 'text-base'} text-[#40392F] leading-relaxed`}>
            {activeChunkText}
          </p>
        </section>
      )}

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div
          role="note"
          aria-label="Safety and uncertainty warnings"
          className="rounded-2xl bg-[#F9F2DC] border border-[#DEC981] p-4 space-y-2"
        >
          <p className="inline-flex items-center gap-2 text-sm font-extrabold text-[#5B4917]">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{language === 'hi' ? 'महत्वपूर्ण सूचना' : 'Important notice'}</span>
          </p>
          <ul className="space-y-1.5 text-base text-[#5B4917] list-disc list-inside">
            {result.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Structured fields */}
      {result.structuredFields.length > 0 && (
        <div>
          <h4 className="text-sm font-bold vx-text-muted mb-2.5">
            {language === 'hi' ? 'मुख्य जानकारी' : 'Extracted details'}
          </h4>
          <dl className="divide-y divide-[#E1D8C8] border-t border-b vx-divider">
            {result.structuredFields.map((field, idx) => (
              <div
                key={`${field.label}-${idx}`}
                className="py-3 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6"
              >
                <dt className="text-sm font-semibold vx-text-muted shrink-0">{field.label}</dt>
                <dd className="text-base font-medium text-[#40392F] tabular-nums sm:text-right">
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Detailed description & items */}
      {result.detailedDescription && !hasChunks && (
        <div>
          <h4 className="text-sm font-bold vx-text-muted mb-1.5">
            {language === 'hi' ? 'विस्तृत विवरण' : 'Detailed description'}
          </h4>
          <p className="text-base vx-text-secondary leading-relaxed">{result.detailedDescription}</p>
        </div>
      )}

      {result.detectedItems.length > 0 && (
        <div>
          <h4 className="text-sm font-bold vx-text-muted mb-1.5">
            {language === 'hi' ? 'पहचानी गई वस्तुएं' : 'Key items noticed'}
          </h4>
          <p className="text-base vx-text-secondary">{result.detectedItems.join(' · ')}</p>
        </div>
      )}

      {/* Smart shopping quick actions */}
      {(result.mode === 'shopping' || onSaveProduct || onAddToShoppingList) &&
        (onSaveProduct || onAddToShoppingList) && (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {onAddToShoppingList && (
              <button
                type="button"
                onClick={() => {
                  onAddToShoppingList(result);
                  setSavedNotice('Added to shopping list.');
                  setTimeout(() => setSavedNotice(null), 2500);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                <span>Add to Shopping List</span>
              </button>
            )}
            {onSaveProduct && (
              <button
                type="button"
                onClick={() => {
                  onSaveProduct(result);
                  setSavedNotice('Saved to favourite products.');
                  setTimeout(() => setSavedNotice(null), 2500);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-[#39483B] text-sm font-bold hover:bg-[#EEF2E9] cursor-pointer whitespace-nowrap"
              >
                <BookmarkPlus className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
                <span>Save Favourite Product</span>
              </button>
            )}
            {savedNotice && (
              <span role="status" className="text-sm font-bold text-[#39483B]">
                {savedNotice}
              </span>
            )}
          </div>
        )}

      {/* Clarity / honesty note */}
      {result.confidenceNote && (
        <div className="flex items-start gap-2.5 text-sm vx-text-muted pt-3 border-t vx-divider">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#8A4F36]" aria-hidden="true" />
          <p>
            <span className="font-bold vx-text-secondary">
              {language === 'hi' ? 'स्पष्टता नोट: ' : 'Clarity note: '}
            </span>
            {result.confidenceNote}
          </p>
        </div>
      )}

      {/* Contextual follow-up conversation */}
      {hasImageInMemory && onAskFollowUp && (
        <section
          aria-label={t.followUpHeading}
          className="pt-4 border-t vx-divider space-y-3"
        >
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
            <h4 className="text-base font-extrabold text-[#39483B]">{t.followUpHeading}</h4>
          </div>
          <p className="text-sm vx-text-muted">
            {language === 'hi'
              ? 'यह छवि केवल आपकी मेमोरी में अस्थायी रूप से रखी गई है और डिफ़ॉल्ट रूप से सहेजी नहीं जाती।'
              : 'Answered strictly from this latest image (kept only in memory during this session).'}
          </p>

          {followUpMessages.length > 0 && (
            <ul className="space-y-3 pt-1">
              {followUpMessages.map((msg) => (
                <li
                  key={msg.id}
                  className={`rounded-2xl px-4 py-3 text-sm sm:text-base leading-relaxed border ${
                    msg.role === 'user'
                      ? 'bg-[#EEF2E9] border-[#B8C5A8] text-[#40392F]'
                      : 'bg-[#EEF2E9]/65 border-[#B8C5A8] text-[#40392F]'
                  }`}
                >
                  <p className="text-xs font-bold vx-text-muted mb-1">
                    {msg.role === 'user' ? 'You' : 'Pip · VOXSIGHT'}
                    {msg.role === 'assistant' && msg.supportedByImage === false && (
                      <span> · Not clearly supported by image</span>
                    )}
                  </p>
                  <p>{msg.text}</p>
                  {msg.confidenceNote && (
                    <p className="text-xs vx-text-muted mt-1.5">{msg.confidenceNote}</p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={(e) => void handleFollowUpSubmit(e)} className="flex gap-2">
            <label htmlFor={`followup-${result.id}`} className="sr-only">
              {t.followUpHeading}
            </label>
            <input
              id={`followup-${result.id}`}
              type="text"
              value={followUpInput}
              onChange={(e) => setFollowUpInput(e.target.value)}
              placeholder={t.followUpPlaceholder}
              disabled={isAskingFollowUp}
              className="flex-1 min-w-0 min-h-[46px] px-4 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F] placeholder:text-[#7E7566]"
            />
            {onVoiceFollowUp && (
              <button
                type="button"
                onClick={() =>
                  onVoiceFollowUp((spoken) => {
                    void onAskFollowUp(spoken);
                  })
                }
                disabled={isAskingFollowUp}
                aria-label="Ask follow-up question by voice"
                className="min-w-[46px] min-h-[46px] rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-[#565D41] flex items-center justify-center hover:bg-[#E4EAD9] cursor-pointer shrink-0"
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={isAskingFollowUp || !followUpInput.trim()}
              aria-label="Send follow-up question"
              className="min-w-[46px] min-h-[46px] rounded-2xl bg-[#39483B] text-white flex items-center justify-center hover:bg-[#2D392F] cursor-pointer disabled:opacity-45 shrink-0"
            >
              {isAskingFollowUp ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </form>
        </section>
      )}
    </article>
  );
}
