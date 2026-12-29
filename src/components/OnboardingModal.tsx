import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Mic, RotateCcw, SkipForward, X } from 'lucide-react';
import type { AppLanguage } from '../utils/i18n';
import type { UseSpeechEngineReturn } from '../hooks/useSpeechEngine';
import type { UseVoiceRecognitionReturn } from '../hooks/useVoiceRecognition';
import {
  derivePipState,
  parseOnboardingVoiceCommand,
  type AudioSettings,
  type UserPreferences,
  type UserProfile,
  type VerbosityLevel,
} from '../utils/voxsightLogic';
import { DecorativeSky } from './IllustratedGraphics';
import { PipMascot } from './PipMascot';

interface OnboardingModalProps {
  open: boolean;
  initialProfile: UserProfile;
  initialPreferences: UserPreferences;
  initialAudio: AudioSettings;
  speech: UseSpeechEngineReturn;
  voice: UseVoiceRecognitionReturn;
  pipAnimations?: boolean;
  onRegisterVoiceHandler: (handler: ((text: string) => void) | null) => void;
  onComplete: (result: {
    profilePatch: Partial<UserProfile>;
    preferencesPatch: Partial<UserPreferences>;
    audioPatch: Partial<AudioSettings>;
  }) => void;
  onClose: () => void;
}

const TOTAL_STEPS = 8;

const SHOPPING_CATEGORIES = [
  'Groceries',
  'Fresh Produce',
  'Dairy',
  'Medicines & Pharmacy',
  'Personal Care',
  'Clothing',
  'Electronics',
  'Household',
];

const OPTIONAL_STEPS = new Set([4, 5, 6, 7]);

export function OnboardingModal({
  open,
  initialProfile,
  initialPreferences,
  initialAudio,
  speech,
  voice,
  pipAnimations = true,
  onRegisterVoiceHandler,
  onComplete,
  onClose,
}: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [preferredName, setPreferredName] = useState(initialProfile.preferredName);
  const [language, setLanguage] = useState<AppLanguage>(initialPreferences.language);
  const [speechRate, setSpeechRate] = useState(initialAudio.speechRate);
  const [verbosity, setVerbosity] = useState<VerbosityLevel>(initialPreferences.verbosity);
  const [shoppingNotes, setShoppingNotes] = useState(initialPreferences.shoppingNotes);
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>(
    initialPreferences.favoriteCategories
  );
  const [favoriteBrandsText, setFavoriteBrandsText] = useState(
    initialPreferences.favoriteBrands.join(', ')
  );
  const [budgetRange, setBudgetRange] = useState(initialPreferences.budgetRange);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setPreferredName(initialProfile.preferredName);
    setLanguage(initialPreferences.language);
    setSpeechRate(initialAudio.speechRate);
    setVerbosity(initialPreferences.verbosity);
    setShoppingNotes(initialPreferences.shoppingNotes);
    setFavoriteCategories(initialPreferences.favoriteCategories);
    setFavoriteBrandsText(initialPreferences.favoriteBrands.join(', '));
    setBudgetRange(initialPreferences.budgetRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const questions: Array<{ en: string; hi: string; helper: string; pipNote: string }> = [
    {
      en: 'What would you like me to call you?',
      hi: 'मैं आपको किस नाम से पुकारूं?',
      helper: 'Say your name or type it. Say next, repeat, skip, or cancel anytime.',
      pipNote: "Hey! I'm Pip. Let's make VOXSIGHT feel like home.",
    },
    {
      en: 'Would you prefer English or Hindi?',
      hi: 'क्या आप अंग्रेज़ी या हिंदी पसंद करेंगे?',
      helper: 'Say English or Hindi, or tap a choice.',
      pipNote: 'Pick the language you feel most comfortable hearing.',
    },
    {
      en: 'What speech speed feels best?',
      hi: 'आप बोलने की गति कितनी रखना चाहते हैं?',
      helper: 'Say slow, normal, or fast, or adjust the slider.',
      pipNote: 'You can change this anytime inside Settings.',
    },
    {
      en: 'Would you prefer concise or detailed descriptions?',
      hi: 'क्या आप संक्षिप्त या विस्तृत विवरण पसंद करेंगे?',
      helper: 'Say short or detailed.',
      pipNote: 'Short gives key facts first; detailed shares richer context.',
    },
    {
      en: 'Any shopping preferences or notes? (Optional)',
      hi: 'क्या आपकी कोई खरीदारी पसंद या नोट हैं? (वैकल्पिक)',
      helper: 'e.g. Low-sodium packs, vegetarian, large-print labels — or simply skip.',
      pipNote: 'Totally optional — skip if you prefer!',
    },
    {
      en: 'Which categories do you shop for most? (Optional)',
      hi: 'आप किन श्रेणियों में सबसे अधिक खरीदारी करते हैं? (वैकल्पिक)',
      helper: 'Say categories like groceries or pharmacy, or select below.',
      pipNote: 'I’ll keep these handy in Smart Shopping.',
    },
    {
      en: 'Do you have any favourite brands? (Optional)',
      hi: 'क्या आपके कोई पसंदीदा ब्रांड हैं? (वैकल्पिक)',
      helper: 'Separate brand names with commas, or skip to continue.',
      pipNote: 'Helps me spot familiar packaging faster.',
    },
    {
      en: 'Would you like to note a shopping budget? (Optional)',
      hi: 'क्या आप खरीदारी का बजट लिखना चाहते हैं? (वैकल्पिक)',
      helper: 'e.g. Under ₹500 per item — or skip to finish setup.',
      pipNote: 'Almost done! Tap Save & Finish whenever you’re ready.',
    },
  ];

  const currentQ = questions[step];
  const promptText = language === 'hi' ? currentQ.hi : currentQ.en;
  const isOptionalStep = OPTIONAL_STEPS.has(step);

  const speakCurrentQuestion = useCallback(
    (stepIndex: number, includeIntro = false) => {
      const q = questions[stepIndex];
      const text = language === 'hi' ? q.hi : q.en;
      const intro =
        includeIntro && stepIndex === 0
          ? language === 'hi'
            ? 'VOXSIGHT में आपका स्वागत है। मैं पिप हूँ। आइए आपके अनुभव को व्यक्तिगत बनाएं। '
            : "Hey! I'm Pip. Welcome to VOXSIGHT. Let's personalise your experience. "
          : '';
      speech.speak(`${intro}Step ${stepIndex + 1} of ${TOTAL_STEPS}. ${text}`, {
        force: true,
        langOverride: language,
        rateOverride: speechRate,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, speechRate]
  );

  useEffect(() => {
    if (!open) return;
    titleRef.current?.focus();
    speakCurrentQuestion(step, step === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const handleFinish = useCallback(() => {
    const brands = favoriteBrandsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onComplete({
      profilePatch: {
        preferredName: preferredName.trim(),
        onboardingCompleted: true,
      },
      preferencesPatch: {
        language,
        verbosity,
        shoppingNotes: shoppingNotes.trim(),
        favoriteCategories,
        favoriteBrands: brands,
        budgetRange: budgetRange.trim(),
      },
      audioPatch: {
        speechRate,
      },
    });
  }, [
    budgetRange,
    favoriteBrandsText,
    favoriteCategories,
    language,
    onComplete,
    preferredName,
    shoppingNotes,
    speechRate,
    verbosity,
  ]);

  const handleNext = useCallback(() => {
    if (step < TOTAL_STEPS - 1) setStep((s) => s + 1);
    else handleFinish();
  }, [handleFinish, step]);

  const handleClearCurrentAnswer = useCallback(() => {
    if (step === 0) setPreferredName('');
    else if (step === 1) setLanguage('en');
    else if (step === 2) setSpeechRate(1.0);
    else if (step === 3) setVerbosity('detailed');
    else if (step === 4) setShoppingNotes('');
    else if (step === 5) setFavoriteCategories([]);
    else if (step === 6) setFavoriteBrandsText('');
    else if (step === 7) setBudgetRange('');
    speech.speak(
      language === 'hi' ? `उत्तर साफ़ किया गया। ${promptText}` : `Answer cleared. ${promptText}`,
      { force: true, langOverride: language, rateOverride: speechRate }
    );
  }, [language, promptText, speech, speechRate, step]);

  const applySpokenAnswer = useCallback(
    (cleaned: string) => {
      if (step === 0) {
        setPreferredName(cleaned);
        speech.speak(`Nice to meet you, ${cleaned}. Say next to continue.`, {
          force: true,
          langOverride: language,
          rateOverride: speechRate,
        });
      } else if (step === 1) {
        if (/hindi|हिंदी/i.test(cleaned)) {
          setLanguage('hi');
          speech.speak('भाषा हिंदी चुनी गई। आगे बढ़ने के लिए अगला कहें।', {
            force: true,
            langOverride: 'hi',
            rateOverride: speechRate,
          });
        } else if (/english|अंग्रेज़ी/i.test(cleaned)) {
          setLanguage('en');
          speech.speak('English selected. Say next to continue.', {
            force: true,
            langOverride: 'en',
            rateOverride: speechRate,
          });
        }
      } else if (step === 2) {
        if (/slow|धीरे/i.test(cleaned)) {
          setSpeechRate(0.8);
          speech.speak('Speech speed set to slow, 0.8 times. Say next to continue.', {
            force: true,
            langOverride: language,
            rateOverride: 0.8,
          });
        } else if (/fast|तेज़/i.test(cleaned)) {
          setSpeechRate(1.3);
          speech.speak('Speech speed set to fast, 1.3 times. Say next to continue.', {
            force: true,
            langOverride: language,
            rateOverride: 1.3,
          });
        } else {
          setSpeechRate(1.0);
          speech.speak('Speech speed set to normal, 1.0 times. Say next to continue.', {
            force: true,
            langOverride: language,
            rateOverride: 1.0,
          });
        }
      } else if (step === 3) {
        if (/short|concise|brief|संक्षिप्त|छोट/i.test(cleaned)) {
          setVerbosity('concise');
          speech.speak('Concise descriptions selected. Say next to continue.', {
            force: true,
            langOverride: language,
            rateOverride: speechRate,
          });
        } else {
          setVerbosity('detailed');
          speech.speak('Detailed descriptions selected. Say next to continue.', {
            force: true,
            langOverride: language,
            rateOverride: speechRate,
          });
        }
      } else if (step === 4) {
        setShoppingNotes(cleaned);
        speech.speak(`Saved shopping note: ${cleaned}. Say next to continue.`, {
          force: true,
          langOverride: language,
          rateOverride: speechRate,
        });
      } else if (step === 5) {
        const lower = cleaned.toLowerCase();
        const matched = SHOPPING_CATEGORIES.filter((cat) =>
          lower.includes(cat.toLowerCase().split(' ')[0])
        );
        if (matched.length > 0) {
          setFavoriteCategories((prev) => Array.from(new Set([...prev, ...matched])));
          speech.speak(`Added ${matched.join(', ')}. Say next to continue.`, {
            force: true,
            langOverride: language,
            rateOverride: speechRate,
          });
        } else {
          speech.speak(
            'Say categories like groceries, dairy, pharmacy, clothing, or household, or say skip.',
            { force: true, langOverride: language, rateOverride: speechRate }
          );
        }
      } else if (step === 6) {
        setFavoriteBrandsText(cleaned);
        speech.speak(`Saved favourite brands: ${cleaned}. Say next to continue.`, {
          force: true,
          langOverride: language,
          rateOverride: speechRate,
        });
      } else if (step === 7) {
        setBudgetRange(cleaned);
        speech.speak(`Saved budget preference: ${cleaned}. Say next or finish to save setup.`, {
          force: true,
          langOverride: language,
          rateOverride: speechRate,
        });
      }
    },
    [language, speech, speechRate, step]
  );

  useEffect(() => {
    if (!open) return;

    const handler = (rawTranscript: string) => {
      const intent = parseOnboardingVoiceCommand(rawTranscript);
      switch (intent.type) {
        case 'next':
          handleNext();
          break;
        case 'back':
          if (step > 0) setStep((s) => s - 1);
          else speech.speak('You are on the first question.', { force: true, langOverride: language });
          break;
        case 'repeat':
          speakCurrentQuestion(step, false);
          break;
        case 'skip':
          handleNext();
          break;
        case 'change':
          handleClearCurrentAnswer();
          break;
        case 'cancel':
          speech.speak('Onboarding cancelled. You can run it again anytime from Account.', {
            force: true,
            langOverride: language,
          });
          onClose();
          break;
        case 'answer':
          applySpokenAnswer(intent.value);
          break;
      }
    };

    onRegisterVoiceHandler(handler);
    return () => onRegisterVoiceHandler(null);
  }, [
    applySpokenAnswer,
    handleClearCurrentAnswer,
    handleNext,
    language,
    onClose,
    onRegisterVoiceHandler,
    open,
    speakCurrentQuestion,
    speech,
    step,
  ]);

  if (!open) return null;

  const toggleCategory = (cat: string) => {
    setFavoriteCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const pipState = derivePipState({
    isError: Boolean(voice.error),
    isListening: voice.isListening || voice.continuousMode,
    isSpeaking: speech.isSpeaking,
    isSuccess: step === TOTAL_STEPS - 1,
  });

  return (
    <div
      className="vx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17161C]/48 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          speech.stop();
          onClose();
        }
      }}
    >
      <div className="vx-modal-enter relative vx-surface w-full max-w-2xl rounded-[30px] p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl">
        <DecorativeSky density="subtle" />

        <div className="relative z-10 flex items-start justify-between gap-4 border-b vx-divider pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PipMascot
              state={pipState}
              size="sm"
              animate={pipAnimations}
              label={`Pip guiding step ${step + 1} of ${TOTAL_STEPS}`}
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#676273] tabular-nums">
                {language === 'hi'
                  ? `चरण ${step + 1} / ${TOTAL_STEPS}`
                  : `Step ${step + 1} of ${TOTAL_STEPS}`}
                {isOptionalStep ? ' · Optional' : ''}
              </p>
              <h2
                ref={titleRef}
                tabIndex={-1}
                id="onboarding-title"
                className="text-xl sm:text-2xl font-bold text-[#17161C] mt-0.5 focus:outline-none"
              >
                {language === 'hi' ? 'Pip के साथ सेटअप' : 'Personalise with Pip'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              speech.stop();
              onClose();
            }}
            aria-label="Cancel onboarding"
            className="vx-btn-press w-11 h-11 rounded-full bg-[#F3EFF6] flex items-center justify-center vx-text-secondary hover:bg-[#EEE9F2] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Luminous aura progress bar */}
        <div
          className="relative z-10 w-full h-2 rounded-full bg-[#F3EFF6] overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${((step + 1) / TOTAL_STEPS) * 100}%`,
              background: 'linear-gradient(90deg, #C79BE8 0%, #F2BEB3 55%, #C9DC7E 100%)',
            }}
          />
        </div>

        <div className="relative z-10 space-y-1.5">
          <p className="text-lg sm:text-xl font-bold text-[#39483B] leading-snug">
            {promptText}
          </p>
          <p className="text-sm font-medium text-[#565D41]">“{currentQ.pipNote}”</p>
          <p className="text-xs sm:text-sm vx-text-muted">{currentQ.helper}</p>
        </div>

        <div className="relative z-10 space-y-4">
          {step === 0 && (
            <div>
              <label
                htmlFor="onb-name"
                className="block text-sm font-semibold vx-text-secondary mb-2"
              >
                Preferred name
              </label>
              <input
                id="onb-name"
                type="text"
                value={preferredName}
                onChange={(e) => setPreferredName(e.target.value)}
                placeholder="Type or say your preferred name"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['en', 'English', 'UI and voice guidance in English'],
                  ['hi', 'हिंदी (Hindi)', 'इंटरफ़ेस और ऑडियो हिंदी में'],
                ] as const
              ).map(([code, title, desc]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                  className={`text-left min-h-[76px] p-4 rounded-2xl border-2 transition-colors cursor-pointer ${
                    language === code
                      ? 'bg-[#EEF2E9] border-[#39483B] text-[#40392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  <span className="block text-base font-bold text-[#39483B]">{title}</span>
                  <span className="block text-sm vx-text-muted mt-1">{desc}</span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label htmlFor="onb-rate" className="text-sm font-semibold vx-text-secondary">
                  Speech speed
                </label>
                <span className="font-mono text-base font-bold text-[#39483B] tabular-nums">
                  {speechRate.toFixed(1)}×
                </span>
              </div>
              <input
                id="onb-rate"
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-full accent-[#39483B] cursor-pointer"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  { rate: 0.8, label: 'Slow (0.8×)' },
                  { rate: 1.0, label: 'Normal (1.0×)' },
                  { rate: 1.3, label: 'Fast (1.3×)' },
                ].map(({ rate, label }) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      setSpeechRate(rate);
                      speech.speak(
                        language === 'hi'
                          ? `यह गति ${rate.toFixed(1)} है।`
                          : `This is speech speed ${rate.toFixed(1)}.`,
                        { force: true, rateOverride: rate, langOverride: language }
                      );
                    }}
                    className={`min-h-[42px] px-4 rounded-2xl border-2 text-sm font-bold tabular-nums cursor-pointer ${
                      Math.abs(speechRate - rate) < 0.08
                        ? 'bg-[#EEF2E9] border-[#39483B] text-[#2D392F]'
                        : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['concise', 'Concise descriptions', '1–2 clear sentences with essential facts first'],
                  ['detailed', 'Detailed descriptions', 'Richer layout, positions, and printed details'],
                ] as const
              ).map(([value, title, desc]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setVerbosity(value)}
                  aria-pressed={verbosity === value}
                  className={`text-left p-4 rounded-2xl border-2 cursor-pointer ${
                    verbosity === value
                      ? 'bg-[#EEF2E9] border-[#565D41] text-[#40392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  <span className="block text-base font-bold text-[#39483B]">{title}</span>
                  <span className="block text-sm vx-text-muted mt-1">{desc}</span>
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div>
              <label
                htmlFor="onb-shopping-notes"
                className="block text-sm font-semibold vx-text-secondary mb-2"
              >
                Shopping preferences & notes (optional)
              </label>
              <input
                id="onb-shopping-notes"
                type="text"
                value={shoppingNotes}
                onChange={(e) => setShoppingNotes(e.target.value)}
                placeholder="e.g. Vegetarian, low-sugar, easy-open packs"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
          )}

          {step === 5 && (
            <div className="flex flex-wrap gap-2.5">
              {SHOPPING_CATEGORIES.map((cat) => {
                const selected = favoriteCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-pressed={selected}
                    className={`min-h-[44px] px-4 rounded-2xl border-2 text-sm font-bold cursor-pointer ${
                      selected
                        ? 'bg-[#EEF2E9] border-[#39483B] text-[#2D392F]'
                        : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                    }`}
                  >
                    {selected ? `✓ ${cat}` : cat}
                  </button>
                );
              })}
            </div>
          )}

          {step === 6 && (
            <div>
              <label
                htmlFor="onb-brands"
                className="block text-sm font-semibold vx-text-secondary mb-2"
              >
                Favourite brands (comma-separated, optional)
              </label>
              <input
                id="onb-brands"
                type="text"
                value={favoriteBrandsText}
                onChange={(e) => setFavoriteBrandsText(e.target.value)}
                placeholder="e.g. Amul, Tata, Mother Dairy"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
          )}

          {step === 7 && (
            <div>
              <label
                htmlFor="onb-budget"
                className="block text-sm font-semibold vx-text-secondary mb-2"
              >
                Typical shopping budget (optional)
              </label>
              <input
                id="onb-budget"
                type="text"
                value={budgetRange}
                onChange={(e) => setBudgetRange(e.target.value)}
                placeholder="e.g. Under ₹500 per item"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
          )}
        </div>

        {/* Voice utility row */}
        <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => speakCurrentQuestion(step, false)}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-semibold text-[#39483B] hover:bg-[#EFE8DA] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
            <span>{language === 'hi' ? 'दोहराएं' : 'Repeat'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (voice.isListening) {
                voice.stopListening();
              } else {
                void voice.enableContinuousListening();
              }
            }}
            aria-pressed={voice.continuousMode || voice.isListening}
            className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-2xl border text-sm font-bold cursor-pointer ${
              voice.isListening || voice.continuousMode
                ? 'bg-[#39483B] border-[#39483B] text-white'
                : 'bg-[#EEF2E9] border-[#B8C5A8] text-[#39483B] hover:bg-[#E4EAD9]'
            }`}
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            <span>
              {voice.isListening || voice.continuousMode ? 'Voice Active' : 'Answer by Voice'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleClearCurrentAnswer}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#E1D8C8] text-sm font-semibold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer"
          >
            <span>Change Answer</span>
          </button>
        </div>

        <p className="relative z-10 text-xs vx-text-muted">
          Voice commands: “Next”, “Go back”, “Repeat”, “Skip”, “Change my answer”, or “Cancel”.
        </p>

        {voice.error && (
          <p
            role="alert"
            className="relative z-10 text-sm text-[#5B4917] bg-[#F9F2DC] border border-[#DEC981] rounded-2xl p-3"
          >
            {voice.error}
          </p>
        )}

        {/* Footer Navigation */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-4 border-t vx-divider">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-semibold text-[#39483B] hover:bg-[#EFE8DA] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Go Back</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-3.5 rounded-2xl bg-transparent border border-[#E1D8C8] text-sm font-semibold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 min-h-[46px] px-4 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-sm font-semibold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
              <span>{isOptionalStep ? 'Skip' : 'Skip step'}</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer"
            >
              {step === TOTAL_STEPS - 1 ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Save & Finish</span>
                </>
              ) : (
                <>
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
