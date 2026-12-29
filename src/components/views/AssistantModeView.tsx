import { AlertTriangle, ArrowUpRight, Volume2 } from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import type { UseLiveVisualAssistantReturn } from '../../hooks/useLiveVisualAssistant';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import type { AppLanguage } from '../../utils/i18n';
import {
  formatRelativeTimestamp,
  formatSpokenResult,
  VISION_MODE_META,
  type FollowUpMessage,
  type VisionAnalysisResult,
  type VisionMode,
} from '../../utils/voxsightLogic';
import { AnalysisResultCard } from '../AnalysisResultCard';
import { CameraWorkspace } from '../CameraWorkspace';
import { IllustrationFrame, VOXSIGHT_ART } from '../IllustratedGraphics';
import { PipMascot } from '../PipMascot';

interface AssistantModeViewProps {
  mode: Exclude<VisionMode, 'shopping'>;
  language: AppLanguage;
  pipAnimations?: boolean;
  nightMode?: boolean;
  camera: UseCameraStreamReturn;
  live?: UseLiveVisualAssistantReturn;
  speech: UseSpeechEngineReturn;
  isAnalyzing: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  scanHistory: VisionAnalysisResult[];
  hasImageInMemory: boolean;
  followUpMessages: FollowUpMessage[];
  isAskingFollowUp: boolean;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
    signature?: number[];
  }) => Promise<void>;
  onStartLiveAssistance?: () => void;
  onPauseLiveAnalysis?: () => void;
  onResumeLiveAnalysis?: () => void;
  onWhatCanYouSee?: () => void;
  onCheckSceneChanges?: () => void;
  onToggleFlashlight?: () => Promise<void>;
  onAskFollowUp: (question: string) => Promise<void>;
  onVoiceFollowUp: (handler: (text: string) => void) => void;
  onAnnounce: (msg: string) => void;
}

const MODE_THEME: Record<
  Exclude<VisionMode, 'shopping'>,
  {
    bannerBg: string;
    cardTone: string;
    chipTone: string;
    accentInk: string;
    badgeInk: string;
    art: string;
    artAlt: string;
    noticeTitle: string;
    noticeBody: string;
    prompts: string[];
    tips: string[];
  }
> = {
  everyday: {
    bannerBg: 'bg-[#FCE4CC]',
    cardTone: 'bg-[#DCE8C8]',
    chipTone: 'bg-[#FFF5EB] text-[#5C310F] hover:bg-[#F5E0C8]',
    accentInk: 'text-[#4C260A]',
    badgeInk: 'text-[#243616]',
    art: VOXSIGHT_ART.everyday,
    artAlt: 'Editorial photograph of eyeglasses, brass keys, fluted water glass, and eucalyptus on a sunlit oak table',
    noticeTitle: 'Camera limitation notice',
    noticeBody:
      'Single camera frames cannot reliably measure exact distance, provide continuous navigation, or guarantee real-time obstacle avoidance.',
    prompts: [
      'What is right in front of me?',
      'Describe the objects on this table',
      'Is the doorway clearly visible?',
    ],
    tips: [
      'Hold the camera steady and level when asking about objects in front of you.',
      'Ask follow-up questions like “Where is my water bottle relative to the notebook?” right after scanning.',
      'Use bright, even room light for clearer spatial descriptions.',
    ],
  },
  reading: {
    bannerBg: 'bg-[#F7D7DC]',
    cardTone: 'bg-[#FCE4CC]',
    chipTone: 'bg-[#FFF1F3] text-[#6A232D] hover:bg-[#F4CBD2]',
    accentInk: 'text-[#6A232D]',
    badgeInk: 'text-[#5C310F]',
    art: VOXSIGHT_ART.reading,
    artAlt: 'Natural-light photograph of an open printed linen book, brass lamp, and magnifying glass on walnut wood',
    noticeTitle: 'Medication & label safety reminder',
    noticeBody:
      'Optical reading can miss curved, glossy, or worn text. Always verify critical medicine names, strengths, and doses with a pharmacist or prescriber.',
    prompts: [
      'Read the main heading and date',
      'Check for any warnings or expiry',
      'Summarize this page briefly',
    ],
    tips: [
      'Flatten receipts, menus, or boxes under even light without harsh flash glare.',
      'Use the Section player below each scan to listen step by step and repeat specific parts.',
      'If an expiry date is marked Unreadable, capture closer instead of assuming.',
    ],
  },
  clothing: {
    bannerBg: 'bg-[#E3D8F8]',
    cardTone: 'bg-[#F7D7DC]',
    chipTone: 'bg-[#F7F3FF] text-[#311F5B] hover:bg-[#E7DDF9]',
    accentInk: 'text-[#311F5B]',
    badgeInk: 'text-[#6A232D]',
    art: VOXSIGHT_ART.emptyCalm,
    artAlt: 'Serene photograph of dappled sunlight falling across a warm plaster wall and woven oatmeal linen throw',
    noticeTitle: 'Lighting affects perceived colour',
    noticeBody:
      'Warm indoor bulbs or shadows can shift dark navy, black, grey, and brown tones. Check near natural daylight for best accuracy.',
    prompts: [
      'What colour and pattern is this?',
      'Do these two pieces match?',
      'Describe the fabric texture',
    ],
    tips: [
      'Place two clothing items side by side to ask whether they match.',
      'Frame the fabric close enough to capture patterns such as stripes or checks.',
      'Ask follow-up questions about neckline, sleeve length, or contrast.',
    ],
  },
  currency: {
    bannerBg: 'bg-[#DCE8C8]',
    cardTone: 'bg-[#FCE4CC]',
    chipTone: 'bg-[#F5FAEC] text-[#243616] hover:bg-[#E2EDD0]',
    accentInk: 'text-[#243616]',
    badgeInk: 'text-[#5C310F]',
    art: VOXSIGHT_ART.emptyCalm,
    artAlt: 'Serene daylight photograph with soft shadows and calm neutral tones for careful note inspection',
    noticeTitle: 'Indian currency (INR) uncertainty notice',
    noticeBody:
      'Folded, overlapping, dimly lit, or cropped notes cannot be verified reliably. VOXSIGHT will explicitly flag uncertainty rather than guessing a denomination.',
    prompts: [
      'Identify this rupee note',
      'Check if the note is clearly visible',
      'Read any visible serial or value text',
    ],
    tips: [
      'Lay Indian rupee notes completely flat on a dark contrasting surface.',
      'Ensure the denomination numeral and RBI text are fully inside the frame.',
      'Separate overlapping bills and scan one side clearly before counting totals.',
    ],
  },
};

export function AssistantModeView({
  mode,
  language,
  pipAnimations = true,
  nightMode = false,
  camera,
  live,
  speech,
  isAnalyzing,
  aiConfigured,
  analysisError,
  latestResult,
  scanHistory,
  hasImageInMemory,
  followUpMessages,
  isAskingFollowUp,
  onClearError,
  onAnalyzeImage,
  onStartLiveAssistance,
  onPauseLiveAnalysis,
  onResumeLiveAnalysis,
  onWhatCanYouSee,
  onCheckSceneChanges,
  onToggleFlashlight,
  onAskFollowUp,
  onVoiceFollowUp,
  onAnnounce,
}: AssistantModeViewProps) {
  const meta = VISION_MODE_META[mode];
  const theme = MODE_THEME[mode];
  const filteredHistory = scanHistory.filter((s) => s.mode === mode);
  const matchingLatest = latestResult && latestResult.mode === mode ? latestResult : null;

  const handlePromptClick = (promptText: string) => {
    if (hasImageInMemory) {
      void onAskFollowUp(promptText);
      onAnnounce(`Asking Pip: ${promptText}`);
      return;
    }
    if (camera.isActive && onWhatCanYouSee) {
      onWhatCanYouSee();
      return;
    }
    onAnnounce(
      language === 'hi'
        ? `पहले कैमरा चालू करें या फ़ोटो अपलोड करें, फिर पूछें: ${promptText}`
        : `Turn on your camera or upload a photo first, then ask: ${promptText}`
    );
  };

  return (
    <div className="space-y-6">
      <section
        className={`relative overflow-hidden rounded-[34px] rounded-tr-[68px] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center shadow-[var(--vx-shadow)] ${theme.bannerBg}`}
      >
        <div className="md:col-span-7 space-y-4">
          <div className="flex items-center gap-3">
            <PipMascot
              state={isAnalyzing ? 'thinking' : 'idle'}
              size="sm"
              animate={pipAnimations}
              nightMode={nightMode}
              label={`Pip ready for ${meta.label}`}
            />
            <span className={`text-xs sm:text-sm font-semibold ${theme.accentInk}`}>
              {language === 'hi' ? 'Pip आपके साथ है' : 'Pip · Guided vision mode'}
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className={`text-[clamp(1.85rem,3vw,2.5rem)] font-extrabold tracking-[-0.025em] leading-[1.1] ${theme.accentInk}`}>
              {language === 'hi' ? meta.labelHi : meta.label}
            </h1>
            <p className="text-sm sm:text-base vx-text-secondary max-w-xl leading-relaxed">
              {language === 'hi' ? meta.descriptionHi : meta.description}
            </p>
          </div>

          {/* Engaging interactive prompt buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            {theme.prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handlePromptClick(prompt)}
                className={`vx-btn-press inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs sm:text-[13px] font-semibold cursor-pointer whitespace-nowrap shadow-2xs ${theme.chipTone}`}
              >
                <span>“{prompt}”</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-5 flex justify-center md:justify-end">
          <IllustrationFrame
            src={theme.art}
            alt={theme.artAlt}
            className="w-full max-w-[300px] aspect-[4/3] rounded-t-[90px] rounded-b-[24px] shadow-md"
            imgClassName="w-full h-full object-cover"
          />
        </div>
      </section>

      <div
        role="note"
        aria-label={theme.noticeTitle}
        className="vx-surface-soft rounded-2xl px-4 sm:px-5 py-3.5 flex items-start gap-3"
      >
        <AlertTriangle className="w-4 h-4 text-[#7A5114] shrink-0 mt-1" aria-hidden="true" />
        <p className="text-xs sm:text-sm vx-text-secondary leading-relaxed">
          <strong className="font-bold text-[#17161C]">{theme.noticeTitle}: </strong>
          {theme.noticeBody}
        </p>
      </div>

      <CameraWorkspace
        camera={camera}
        live={live}
        activeMode={mode}
        language={language}
        isAnalyzing={isAnalyzing}
        aiConfigured={aiConfigured}
        analysisError={analysisError}
        pipAnimations={pipAnimations}
        nightMode={nightMode}
        onClearError={onClearError}
        onAnalyzeImage={onAnalyzeImage}
        onStartLiveAssistance={onStartLiveAssistance}
        onPauseLiveAnalysis={onPauseLiveAnalysis}
        onResumeLiveAnalysis={onResumeLiveAnalysis}
        onWhatCanYouSee={onWhatCanYouSee}
        onCheckSceneChanges={onCheckSceneChanges}
        onToggleFlashlight={onToggleFlashlight}
        onAnnounce={onAnnounce}
      />

      {matchingLatest && (
        <AnalysisResultCard
          result={matchingLatest}
          language={language}
          isSpeaking={speech.isSpeaking}
          isPaused={speech.isPaused}
          largeText={mode === 'reading'}
          onSpeak={(text) => speech.speak(text, { force: true })}
          onPause={speech.pause}
          onResume={speech.resume}
          onStopSpeaking={speech.stop}
          hasImageInMemory={hasImageInMemory}
          followUpMessages={followUpMessages}
          isAskingFollowUp={isAskingFollowUp}
          onAskFollowUp={onAskFollowUp}
          onVoiceFollowUp={onVoiceFollowUp}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className={`lg:col-span-5 rounded-tl-[44px] rounded-br-[44px] rounded-tr-[20px] rounded-bl-[20px] p-6 space-y-4 shadow-[var(--vx-shadow)] ${theme.cardTone}`}>
          <h2 className={`text-lg font-extrabold tracking-[-0.015em] ${theme.badgeInk}`}>
            Tips for reliable results
          </h2>
          <ol className="space-y-3">
            {theme.tips.map((tip, index) => (
              <li key={tip} className="flex items-start gap-3 text-sm vx-text-secondary leading-relaxed">
                <span className={`font-mono text-xs font-bold tabular-nums w-7 h-7 rounded-full bg-white/75 flex items-center justify-center shrink-0 mt-0.5 ${theme.badgeInk}`}>
                  0{index + 1}
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="lg:col-span-7 vx-surface rounded-[30px] p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#39483B]">
            Recent {meta.shortLabel.toLowerCase()} history
          </h2>
          {filteredHistory.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 py-2">
              <IllustrationFrame
                src={VOXSIGHT_ART.emptyCalm}
                alt="Serene daylight photograph showing no scans recorded yet"
                className="w-32 h-24 rounded-t-[40px] rounded-b-[14px] shrink-0 shadow-xs"
              />
              <p className="text-sm vx-text-muted text-center sm:text-left leading-relaxed">
                No real scans in this mode yet. Capture a frame or upload a photo above to begin.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E1D8C8] border-t vx-divider">
              {filteredHistory.slice(0, 6).map((scan) => (
                <li key={scan.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-bold text-[#39483B]">{scan.title}</p>
                    <span className="text-xs vx-text-muted tabular-nums shrink-0">
                      {formatRelativeTimestamp(scan.analyzedAt)}
                    </span>
                  </div>
                  <p className="text-sm vx-text-secondary">{scan.spokenSummary}</p>
                  <button
                    type="button"
                    onClick={() => speech.speak(formatSpokenResult(scan), { force: true })}
                    className={`inline-flex items-center gap-1.5 text-sm font-bold hover:underline cursor-pointer ${theme.accentInk}`}
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span>Read aloud</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
