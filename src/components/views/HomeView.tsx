import {
  ArrowRight,
  Banknote,
  Bookmark,
  Moon,
  Settings,
  Shirt,
  Sun,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import type { UseLiveVisualAssistantReturn } from '../../hooks/useLiveVisualAssistant';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import type { UseVoiceRecognitionReturn } from '../../hooks/useVoiceRecognition';
import { getStrings, type AppLanguage } from '../../utils/i18n';
import {
  derivePipState,
  formatRelativeTimestamp,
  getTimeOfDayGreeting,
  type FollowUpMessage,
  type NavView,
  type SavedProduct,
  type VisionAnalysisResult,
  type VisionMode,
} from '../../utils/voxsightLogic';
import { AnalysisResultCard } from '../AnalysisResultCard';
import { CameraWorkspace } from '../CameraWorkspace';
import { IllustrationFrame, VOXSIGHT_ART } from '../IllustratedGraphics';
import { ObsidianProgressCard, ScrollReveal } from '../MotionPrimitives';
import { NightModePanel } from '../NightModePanel';
import { PIP_DIALOGUE, PipMascot } from '../PipMascot';
import { VoiceController } from '../VoiceController';

interface HomeViewProps {
  preferredName: string;
  onboardingCompleted: boolean;
  language: AppLanguage;
  pipAnimations?: boolean;
  nightMode?: boolean;
  camera: UseCameraStreamReturn;
  live: UseLiveVisualAssistantReturn;
  voice: UseVoiceRecognitionReturn;
  speech: UseSpeechEngineReturn;
  activeMode: VisionMode;
  isAnalyzing: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  scanHistory: VisionAnalysisResult[];
  pendingShoppingCount: number;
  savedProducts: SavedProduct[];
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
    barcodeValue?: string;
    signature?: number[];
  }) => Promise<void>;
  onStartLiveAssistance: () => void;
  onPauseLiveAnalysis: () => void;
  onResumeLiveAnalysis: () => void;
  onWhatCanYouSee: () => void;
  onCheckSceneChanges: () => void;
  onAskFollowUp: (question: string) => Promise<void>;
  onSaveProductFromResult: (record: VisionAnalysisResult) => void;
  onAddShoppingFromResult: (record: VisionAnalysisResult) => void;
  onVoiceCommandSubmit: (command: string) => void;
  onToggleNightMode: (enabled: boolean) => void;
  onToggleFlashlight: () => Promise<void>;
  onToggleCamera: () => Promise<void>;
  onToggleMic: () => void;
  onNavigate: (view: NavView, mode?: VisionMode) => void;
  onOpenOnboarding: () => void;
  onAnnounce: (msg: string) => void;
}

const MODE_SPACES = [
  {
    id: 'everyday',
    nav: 'everyday' as NavView,
    mode: 'everyday' as VisionMode,
    art: VOXSIGHT_ART.everyday,
    alt: 'Editorial photograph of tortoiseshell eyeglasses, brass keys, a fluted water glass, and fresh eucalyptus on a sunlit oak table',
    titleEn: 'Everyday',
    titleHi: 'दैनिक सहायक',
    descEn: 'Surroundings & objects',
    descHi: 'आस-पास का विवरण',
    toneClass: 'bg-[#FCE4CC]',
    inkClass: 'text-[#5C310F]',
    cardShape: 'rounded-t-[58px] rounded-b-[24px]',
    mediaShape: 'w-full aspect-[4/3] rounded-t-[44px] rounded-b-[16px]',
    chipBg: 'bg-[#FFF5EB]/85',
  },
  {
    id: 'reading',
    nav: 'reading' as NavView,
    mode: 'reading' as VisionMode,
    art: VOXSIGHT_ART.reading,
    alt: 'Warm natural-light photograph of an open printed linen book, brass reading lamp, and tortoiseshell magnifying glass on walnut wood',
    titleEn: 'Read Anything',
    titleHi: 'कुछ भी पढ़ें',
    descEn: 'Labels, mail & menus',
    descHi: 'लेबल और छपी जानकारी',
    toneClass: 'bg-[#F7D7DC]',
    inkClass: 'text-[#6A232D]',
    cardShape: 'rounded-tl-[48px] rounded-br-[48px] rounded-tr-[18px] rounded-bl-[18px]',
    mediaShape: 'w-full aspect-[4/3] rounded-tl-[36px] rounded-br-[36px] rounded-tr-[12px] rounded-bl-[12px]',
    chipBg: 'bg-[#FFF1F3]/85',
  },
  {
    id: 'shopping',
    nav: 'shopping' as NavView,
    mode: 'shopping' as VisionMode,
    art: VOXSIGHT_ART.shopping,
    alt: 'Documentary kitchen counter photograph with a sage woven tote of fresh greens, glass jars of lentils and oats, and kraft bag',
    titleEn: 'Smart Shopping',
    titleHi: 'स्मार्ट शॉपिंग',
    descEn: 'Packs, colours & INR',
    descHi: 'उत्पाद, रंग और कीमत',
    toneClass: 'bg-[#E3D8F8]',
    inkClass: 'text-[#311F5B]',
    cardShape: 'rounded-[28px]',
    mediaShape: 'w-[86%] mx-auto aspect-square rounded-full',
    chipBg: 'bg-[#F7F3FF]/90',
  },
  {
    id: 'list',
    nav: 'shopping' as NavView,
    mode: 'shopping' as VisionMode,
    art: VOXSIGHT_ART.list,
    alt: 'Warm editorial photograph of an open cream checklist notebook, sage wooden pencil, and stoneware espresso cup on a walnut desk',
    titleEn: 'Shopping List',
    titleHi: 'खरीदारी सूची',
    descEn: 'Saved items & favourites',
    descHi: 'सहेजी गई सूची',
    toneClass: 'bg-[#DCE8C8]',
    inkClass: 'text-[#243616]',
    cardShape: 'rounded-[28px] rounded-tr-[52px]',
    mediaShape: 'w-full aspect-[4/3] rounded-[18px] rounded-tr-[38px]',
    chipBg: 'bg-[#F5FAEC]/85',
  },
] as const;

const QUICK_ASK_ACTIONS = [
  {
    id: 'front',
    labelEn: 'What is in front of me?',
    labelHi: 'मेरे सामने क्या है?',
    command: 'What is in front of me?',
    tone: 'bg-[#FCE4CC] text-[#5C310F] hover:bg-[#F8D5B2]',
  },
  {
    id: 'read',
    labelEn: 'Read a label',
    labelHi: 'लेबल पढ़ें',
    command: 'Open reading assistant',
    tone: 'bg-[#F7D7DC] text-[#6A232D] hover:bg-[#F2C3CB]',
  },
  {
    id: 'shop',
    labelEn: 'Check a product',
    labelHi: 'उत्पाद जांचें',
    command: 'Open shopping assistant',
    tone: 'bg-[#E3D8F8] text-[#311F5B] hover:bg-[#D5C5F4]',
  },
  {
    id: 'night',
    labelEn: 'Switch to Night Mode',
    labelHi: 'नाइट मोड चालू करें',
    command: 'Turn on night mode',
    tone: 'bg-[#DCE8C8] text-[#243616] hover:bg-[#CEE0B3]',
  },
] as const;

export function HomeView({
  preferredName,
  onboardingCompleted,
  language,
  pipAnimations = true,
  nightMode = false,
  camera,
  live,
  voice,
  speech,
  activeMode,
  isAnalyzing,
  aiConfigured,
  analysisError,
  latestResult,
  scanHistory,
  pendingShoppingCount,
  savedProducts,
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
  onAskFollowUp,
  onSaveProductFromResult,
  onAddShoppingFromResult,
  onVoiceCommandSubmit,
  onToggleNightMode,
  onToggleFlashlight,
  onToggleCamera,
  onToggleMic,
  onNavigate,
  onOpenOnboarding,
  onAnnounce,
}: HomeViewProps) {
  const t = getStrings(language);
  const greeting = getTimeOfDayGreeting(preferredName, language);

  const pipState = derivePipState({
    isError: Boolean(analysisError || voice.error || camera.error),
    isThinking: isAnalyzing || live.isSamplingFrame || isAskingFollowUp,
    isListening: voice.isListening || voice.continuousMode,
    isSpeaking: speech.isSpeaking,
    isSuccess: Boolean(latestResult && !analysisError),
  });

  const pipSubtitle =
    pipState === 'error'
      ? PIP_DIALOGUE.error
      : pipState === 'thinking'
        ? PIP_DIALOGUE.thinking
        : pipState === 'listening'
          ? PIP_DIALOGUE.listening
          : pipState === 'speaking'
            ? PIP_DIALOGUE.speaking
            : pipState === 'success'
              ? PIP_DIALOGUE.success
              : nightMode
                ? PIP_DIALOGUE.nightIdle
                : PIP_DIALOGUE.idle;

  return (
    <div className="space-y-8">
      {/* Compact, borderless top greeting & pill navigation strip */}
      <header className="vx-stagger-1 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <PipMascot
            state={pipState}
            size="sm"
            animate={pipAnimations}
            nightMode={nightMode}
            label={`Pip frog companion feeling ${pipState}`}
          />
          <div className="min-w-0">
            <h1
              id="welcome-heading"
              className="text-[clamp(1.45rem,2.4vw,1.95rem)] font-bold tracking-[-0.02em] text-[#39483B] leading-tight truncate"
            >
              {greeting}
            </h1>
            <p className="text-sm text-[#6C6355] truncate">
              {pipSubtitle}
              {!onboardingCompleted && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={onOpenOnboarding}
                    className="font-semibold text-[#565D41] underline underline-offset-2 cursor-pointer"
                  >
                    {t.onboardingCta}
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Soft pill quick switcher inspired by reference top pills */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('clothing', 'clothing')}
            className="vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#FBE9EB] text-[#7A2F36] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Shirt className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{language === 'hi' ? 'रंग' : 'Colours'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('currency', 'currency')}
            className="vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#FCF0E2] text-[#72451A] text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{language === 'hi' ? 'मुद्रा' : 'INR'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleNightMode(!nightMode)}
            aria-pressed={nightMode}
            className={`vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
              nightMode
                ? 'bg-[#D4E48E] text-[#17161C]'
                : 'bg-[#17161C] text-white hover:bg-[#2B2934]'
            }`}
          >
            {nightMode ? (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{language === 'hi' ? 'सामान्य मोड' : 'Day'}</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{language === 'hi' ? 'नाइट मोड' : 'Night'}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label={language === 'hi' ? 'सेटिंग्स' : 'Settings'}
            className="vx-btn-press inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#FFFFFF] text-[#17161C] shadow-xs hover:bg-[#F3EFF6] cursor-pointer"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* PRIORITY #1: Live Camera Workspace + Voice Companion RIGHT ABOVE THE FOLD */}
      <div className="vx-stagger-2 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          <CameraWorkspace
            camera={camera}
            live={live}
            activeMode={activeMode}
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

          {latestResult && (
            <AnalysisResultCard
              result={latestResult}
              language={language}
              isSpeaking={speech.isSpeaking}
              isPaused={speech.isPaused}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onPause={speech.pause}
              onResume={speech.resume}
              onStopSpeaking={speech.stop}
              hasImageInMemory={hasImageInMemory}
              followUpMessages={followUpMessages}
              isAskingFollowUp={isAskingFollowUp}
              onAskFollowUp={onAskFollowUp}
              onVoiceFollowUp={(handler) => void voice.startListening(handler)}
              onSaveProduct={latestResult.mode === 'shopping' ? onSaveProductFromResult : undefined}
              onAddToShoppingList={
                latestResult.mode === 'shopping' ? onAddShoppingFromResult : undefined
              }
            />
          )}
        </div>

        <aside aria-labelledby="voice-panel-heading" className="xl:col-span-4 space-y-5">
          <VoiceController
            voice={voice}
            speech={speech}
            language={language}
            pipAnimations={pipAnimations}
            nightMode={nightMode}
            onVoiceCommandSubmit={onVoiceCommandSubmit}
            onAnnounce={onAnnounce}
          />

          <ObsidianProgressCard
            title={language === 'hi' ? 'आज की झलक' : "Today's overview"}
            centerValue={`${scanHistory.length}`}
            centerLabel={language === 'hi' ? 'स्कैन' : 'scans'}
            percent={Math.min(100, (scanHistory.length + savedProducts.length) * 12 || 8)}
            stats={[
              {
                label: language === 'hi' ? 'बाकी वस्तुएं' : 'Shopping pending',
                value: pendingShoppingCount,
              },
              {
                label: language === 'hi' ? 'सहेजे उत्पाद' : 'Saved products',
                value: savedProducts.length,
              },
              {
                label: language === 'hi' ? 'मोड' : 'Active mode',
                value: nightMode ? 'Night' : 'Day',
              },
            ]}
            onAction={() => onNavigate('shopping')}
            actionLabel={language === 'hi' ? 'सूची खोलें' : 'Open list'}
          />
        </aside>
      </div>

      {/* Expanded Night Mode Command Deck (shown prominently right below camera when active) */}
      {nightMode && (
        <NightModePanel
          nightMode={nightMode}
          language={language}
          pipAnimations={pipAnimations}
          camera={camera}
          voice={voice}
          speech={speech}
          lowLightEstimate={live.lowLightEstimate}
          isAnalyzing={isAnalyzing || live.isSamplingFrame}
          onToggleNightMode={onToggleNightMode}
          onToggleFlashlight={onToggleFlashlight}
          onToggleCamera={onToggleCamera}
          onToggleMic={onToggleMic}
          onAnnounce={onAnnounce}
        />
      )}

      {/* Colorful, Organic-Shape Illustrated Mode Spaces with Scroll-Reveal Pop-Up */}
      <ScrollReveal as="section" variant="rise" aria-labelledby="modes-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <h2 id="modes-heading" className="text-xl sm:text-2xl font-bold tracking-[-0.025em] text-[#17161C]">
              {language === 'hi' ? 'रोज़मर्रा के विकल्प' : 'Everyday spaces'}
            </h2>
            <p className="text-xs sm:text-sm vx-text-muted mt-0.5">
              {language === 'hi'
                ? 'एक मोड चुनें या नीचे दिए गए त्वरित निर्देश से Pip को बोलें'
                : 'Pick a space below, or tap a quick phrase to ask Pip'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('everyday', 'everyday')}
            className="vx-btn-press inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#5C310F] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            <span>{language === 'hi' ? 'दैनिक सहायक खोलें' : 'Open Everyday Assistant'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 items-stretch">
          {MODE_SPACES.map((card, idx) => (
            <ScrollReveal key={card.id} variant="pop" delayIndex={idx} className="flex">
              <button
                type="button"
                onClick={() => onNavigate(card.nav, card.mode)}
                className={`vx-card-interactive group w-full text-left p-4 flex flex-col justify-between gap-3.5 cursor-pointer ${card.cardShape} ${card.toneClass}`}
              >
                <div className="w-full pt-0.5">
                  <IllustrationFrame
                    src={card.art}
                    alt={card.alt}
                    className={`${card.mediaShape} shadow-xs`}
                    imgClassName="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-end justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <h3 className={`text-[15px] sm:text-base font-bold leading-snug ${card.inkClass}`}>
                      {language === 'hi' ? card.titleHi : card.titleEn}
                    </h3>
                    <p className="text-xs sm:text-[13px] vx-text-secondary leading-snug mt-0.5 tabular-nums">
                      {card.id === 'list'
                        ? `${pendingShoppingCount} ${language === 'hi' ? 'बाकी' : 'pending'}`
                        : language === 'hi'
                          ? card.descHi
                          : card.descEn}
                    </p>
                  </div>
                  <span
                    className={`w-9 h-9 rounded-full ${card.chipBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shadow-2xs`}
                  >
                    <ArrowRight className={`w-4 h-4 ${card.inkClass}`} aria-hidden="true" />
                  </span>
                </div>
              </button>
            </ScrollReveal>
          ))}
        </div>

        {/* Engaging Interactive Quick-Ask Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1 px-0.5">
          <span className="text-xs font-semibold vx-text-muted mr-1 whitespace-nowrap">
            {language === 'hi' ? 'त्वरित निर्देश:' : 'Try asking:'}
          </span>
          {QUICK_ASK_ACTIONS.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() =>
                action.id === 'night'
                  ? onToggleNightMode(!nightMode)
                  : onVoiceCommandSubmit(action.command)
              }
              className={`vx-btn-press inline-flex items-center min-h-[38px] px-4 rounded-full text-xs sm:text-[13px] font-semibold cursor-pointer whitespace-nowrap ${action.tone}`}
            >
              {action.id === 'night' && nightMode
                ? language === 'hi'
                  ? 'सामान्य मोड पर लौटें'
                  : 'Return to Day Mode'
                : language === 'hi'
                  ? action.labelHi
                  : action.labelEn}
            </button>
          ))}
        </div>
      </ScrollReveal>

      {/* Airy Recent Activity & Saved Products (soft tonal layering, zero stacked boxes) */}
      <ScrollReveal variant="rise" delayIndex={1} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="recent-scans-heading"
          className="lg:col-span-7 vx-surface rounded-[28px] p-6 space-y-4"
        >
          <h2 id="recent-scans-heading" className="text-base sm:text-lg font-bold text-[#39483B]">
            {t.recentScansHeading}
          </h2>
          {scanHistory.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 py-1">
              <IllustrationFrame
                src={VOXSIGHT_ART.emptyCalm}
                alt="Calm botanical illustration showing an empty activity log"
                className="w-32 h-24 rounded-[18px] shrink-0"
              />
              <p className="text-sm vx-text-muted leading-relaxed text-center sm:text-left">
                {language === 'hi'
                  ? 'अभी कोई स्कैन नहीं हुआ है। कैमरा शुरू करें या फ़ोटो अपलोड करें — VOXSIGHT केवल वास्तविक परिणाम दर्ज करता है।'
                  : 'No scans yet. Start your camera or upload a photo above — VOXSIGHT only logs real results.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E1D8C8]">
              {scanHistory.slice(0, 5).map((scan) => (
                <li key={scan.id} className="py-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-[#39483B]">{scan.title}</p>
                    <span className="text-xs vx-text-muted tabular-nums shrink-0">
                      {formatRelativeTimestamp(scan.analyzedAt)}
                    </span>
                  </div>
                  <p className="text-sm vx-text-secondary line-clamp-2">{scan.spokenSummary}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="home-saved-products-heading"
          className="lg:col-span-5 vx-surface-soft rounded-[28px] p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="home-saved-products-heading" className="text-base sm:text-lg font-bold text-[#39483B]">
              {t.savedProductsHeading}
            </h2>
            <Bookmark className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
          </div>
          {savedProducts.length === 0 ? (
            <p className="text-sm vx-text-muted py-2 leading-relaxed">
              Scan a product in Smart Shopping and save it to keep it close by.
            </p>
          ) : (
            <ul className="divide-y divide-[#E1D8C8]">
              {savedProducts.slice(0, 4).map((prod) => (
                <li key={prod.id} className="py-3">
                  <p className="text-sm font-semibold text-[#39483B]">{prod.name}</p>
                  <p className="text-xs vx-text-muted mt-0.5">
                    {[prod.brand, prod.category, prod.priceText].filter(Boolean).join(' · ') ||
                      'Saved item'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </ScrollReveal>
    </div>
  );
}
