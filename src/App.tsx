import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Compass,
  Home,
  LogOut,
  Menu,
  Settings,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { AudioControlBar } from './components/AudioControlBar';
import { FloatingPipHomeButton } from './components/FloatingPipHomeButton';
import { DecorativeSky } from './components/IllustratedGraphics';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { ScrollProgressBar } from './components/MotionPrimitives';
import { OnboardingModal } from './components/OnboardingModal';
import { PipMascot } from './components/PipMascot';
import { SplashIntro } from './components/SplashIntro';
import { VoxsightLogo } from './components/VoxsightLogo';
import { smoothScrollToTop } from './hooks/useScrollReveal';
import { AccountView } from './components/views/AccountView';
import { AssistantModeView } from './components/views/AssistantModeView';
import { AuthGateView } from './components/views/AuthGateView';
import { HomeView } from './components/views/HomeView';
import { PreferencesView } from './components/views/PreferencesView';
import { SettingsView } from './components/views/SettingsView';
import { SmartShoppingView } from './components/views/SmartShoppingView';
import { useCameraStream } from './hooks/useCameraStream';
import { useLiveVisualAssistant } from './hooks/useLiveVisualAssistant';
import { useSpeechEngine } from './hooks/useSpeechEngine';
import { useVoiceRecognition } from './hooks/useVoiceRecognition';
import { isAffirmativeReply } from './utils/audioIntelligence';
import { dispatchVoiceCommand } from './services/VoiceCommandHandler';
import {
  estimateLowLightFromSignature,
  getNightModeMessage,
} from './services/NightModeService';
import { useAuth } from './contexts/AuthContext';
import {
  createActivityEntry,
  createClientId,
  loadFromSupabase,
  localRepository,
  syncProfileAndPreferencesToSupabase,
  syncSavedProductDelete,
  syncSavedProductUpsert,
  syncShoppingItemDelete,
  syncShoppingItemUpsert,
} from './services/storageRepository';
import {
  analyzeImageWithServer,
  askFollowUpAboutImage,
  fetchServerHealth,
} from './services/VisualAnalysisService';
import { getStrings, type AppLanguage } from './utils/i18n';
import {
  computeRootFontSizePercent,
  formatShoppingListSpeech,
  formatSpokenResult,
  redactSensitiveText,
  type AudioSettings,
  type FollowUpMessage,
  type NavView,
  type SavedProduct,
  type ShoppingItem,
  type UserPreferences,
  type UserProfile,
  type VisionAnalysisResult,
  type VisionMode,
  type VoxsightAppData,
} from './utils/voxsightLogic';

const NAV_ORDER: NavView[] = [
  'home',
  'everyday',
  'reading',
  'shopping',
  'clothing',
  'currency',
  'preferences',
  'settings',
  'account',
];

const CAMERA_VIEWS: NavView[] = ['home', 'everyday', 'reading', 'shopping', 'clothing', 'currency'];

function extractProductFields(result: VisionAnalysisResult): {
  brand: string;
  priceText: string;
  barcode: string;
} {
  let brand = '';
  let priceText = '';
  for (const field of result.structuredFields) {
    const label = field.label.toLowerCase();
    if (!brand && label.includes('brand')) brand = field.value;
    if (!priceText && (label.includes('price') || label.includes('mrp'))) priceText = field.value;
  }
  return {
    brand,
    priceText,
    barcode: result.barcodeValue || '',
  };
}

export default function App() {
  const [appData, setAppData] = useState<VoxsightAppData>(() => localRepository.load());
  const [activeView, setActiveView] = useState<NavView>('home');
  const [activeMode, setActiveMode] = useState<VisionMode>('everyday');
  const navHistoryRef = useRef<NavView[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  });

  // Access gate: first screen is always Login / Signup unless authenticated or explicitly in local mode.
  const [localModeEntered, setLocalModeEntered] = useState(false);
  const dashboardIntroSpokenRef = useRef(false);
  const logoutConfirmOpenRef = useRef(false);
  logoutConfirmOpenRef.current = logoutConfirmOpen;

  // Scoped voice handler ref lets AuthGateView or OnboardingModal intercept continuous speech cleanly.
  const scopedVoiceHandlerRef = useRef<((text: string) => void) | null>(null);
  const registerVoiceHandler = useCallback((handler: ((text: string) => void) | null) => {
    scopedVoiceHandlerRef.current = handler;
  }, []);

  const [announcement, setAnnouncement] = useState('');
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Volatile in-memory state for latest image & follow-up Q&A (NEVER persisted).
  const [hasImageInMemory, setHasImageInMemory] = useState(false);
  const latestImageRef = useRef<{ base64: string; mimeType: string } | null>(null);
  const [followUpMessages, setFollowUpMessages] = useState<FollowUpMessage[]>([]);
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<VisionAnalysisResult | null>(null);

  // Centralized Supabase Auth state from AuthContext (single listener, no duplicates)
  const {
    user: authUser,
    loading: authLoading,
    isPasswordRecovery,
    signOut: authSignOut,
  } = useAuth();
  const authUserId = authUser?.id ?? null;
  const authEmail = authUser?.email ?? null;
  const [syncStatusMessage, setSyncStatusMessage] = useState<string | null>(null);
  const [remoteProfileLoaded, setRemoteProfileLoaded] = useState<boolean>(!authUserId);

  const isInsideApp = Boolean((authUserId || localModeEntered) && !isPasswordRecovery);

  const language: AppLanguage = appData.preferences.language;
  const t = getStrings(language);

  const speech = useSpeechEngine(appData.audioSettings, language, {
    audioBehavior: appData.preferences.audioBehavior,
    commentaryMuted: appData.preferences.commentaryMuted,
    voiceEngine: appData.preferences.voiceEngine,
    neuralVoice: appData.preferences.neuralVoice,
    nightMode: appData.preferences.nightMode,
  });
  const camera = useCameraStream(appData.audioSettings.cameraFacing);

  const announce = useCallback(
    (
      message: string,
      options?: {
        speak?: boolean;
        forceSpeak?: boolean;
        priority?:
          | 'critical'
          | 'important-visual'
          | 'user-requested'
          | 'optional'
          | 'normal'
          | 'ambient';
        objectLabels?: string[];
        confidence?: number;
        category?: string;
        styleContext?: 'conversation' | 'reading' | 'night' | 'shopping' | 'alert';
      }
    ) => {
      const safe = redactSensitiveText(message);
      setAnnouncement(safe);
      if (options?.speak !== false) {
        const derivedStyle =
          options?.styleContext ??
          (options?.priority === 'critical'
            ? 'alert'
            : appData.preferences.nightMode
              ? 'night'
              : activeMode === 'reading'
                ? 'reading'
                : activeMode === 'shopping'
                  ? 'shopping'
                  : 'conversation');
        speech.speak(safe, {
          force: options?.forceSpeak,
          priority: options?.priority ?? 'user-requested',
          objectLabels: options?.objectLabels,
          confidence: options?.confidence,
          category: options?.category,
          styleContext: derivedStyle,
        });
      }
    },
    [activeMode, appData.preferences.nightMode, speech]
  );

  // Live periodic frame analysis engine (3-state: off / preview / live-assistance).
  const live = useLiveVisualAssistant({
    camera,
    mode: activeMode,
    preferences: {
      language: appData.preferences.language,
      verbosity: appData.preferences.verbosity,
      readingPriority: appData.preferences.readingPriority,
      allergenAlerts: appData.preferences.allergenAlerts,
      describeColors: appData.preferences.describeColors,
      favoriteBrands: appData.preferences.favoriteBrands,
      favoriteCategories: appData.preferences.favoriteCategories,
      budgetRange: appData.preferences.budgetRange,
      nightMode: appData.preferences.nightMode,
      detectionMode: appData.preferences.detectionMode,
    },
    onSpeakScene: (text, meta) => {
      const isUrgent = meta.priority === 'normal' || meta.priority === 'user-requested' || meta.priority === 'critical';
      const styleContext =
        meta.priority === 'critical'
          ? 'alert'
          : appData.preferences.nightMode
            ? 'night'
            : activeMode === 'reading'
              ? 'reading'
              : activeMode === 'shopping'
                ? 'shopping'
                : 'conversation';
      announce(text, {
        forceSpeak: isUrgent,
        priority: meta.priority,
        objectLabels: meta.objectLabels,
        confidence: meta.confidence,
        category: meta.category,
        styleContext,
      });
    },
    onFrameCapturedForMemory: (frame) => {
      latestImageRef.current = frame;
      setHasImageInMemory(true);
    },
  });

  // Persist local workspace (text records only — never raw images).
  useEffect(() => {
    localRepository.save(appData);
  }, [appData]);

  // Keep accessibility root attributes and html[lang] synced.
  useEffect(() => {
    const html = document.documentElement;
    html.lang = language === 'hi' ? 'hi' : 'en';
    html.style.fontSize = computeRootFontSizePercent(appData.preferences.textScale);
    html.dataset.contrast = appData.preferences.highContrast ? 'high' : 'standard';
    html.dataset.focus = appData.preferences.thickFocusRing ? 'thick' : 'standard';
    html.dataset.motion = appData.preferences.reducedMotion ? 'reduced' : 'normal';
    html.dataset.pipMotion =
      appData.preferences.pipAnimations && !appData.preferences.reducedMotion ? 'on' : 'off';
    html.dataset.night = appData.preferences.nightMode ? 'on' : 'off';
  }, [
    language,
    appData.preferences.textScale,
    appData.preferences.highContrast,
    appData.preferences.thickFocusRing,
    appData.preferences.reducedMotion,
    appData.preferences.pipAnimations,
    appData.preferences.nightMode,
  ]);

  // Check backend health & Gemini key configuration.
  useEffect(() => {
    let active = true;
    void fetchServerHealth().then((status) => {
      if (!active) return;
      setServerOk(status.ok);
      setAiConfigured(status.aiConfigured);
    });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate user profile, preferences, and shopping data from Supabase when signed in.
  useEffect(() => {
    if (!authUserId) {
      setSyncStatusMessage(null);
      setRemoteProfileLoaded(true);
      dashboardIntroSpokenRef.current = false;
      return;
    }

    let mounted = true;
    setRemoteProfileLoaded(false);
    setSyncStatusMessage('Loading your saved profile from Supabase...');
    void loadFromSupabase(authUserId)
      .then((remote) => {
        if (!mounted) return;
        if (remote) {
          setAppData((prev) => ({
            ...prev,
            profile: remote.profile ? { ...prev.profile, ...remote.profile } : prev.profile,
            preferences: remote.preferences
              ? { ...prev.preferences, ...remote.preferences }
              : prev.preferences,
            audioSettings: remote.audioSettings
              ? { ...prev.audioSettings, ...remote.audioSettings }
              : prev.audioSettings,
            shoppingItems: remote.shoppingItems ?? prev.shoppingItems,
            savedProducts: remote.savedProducts ?? prev.savedProducts,
            scanHistory: remote.scanHistory ?? prev.scanHistory,
          }));
          setSyncStatusMessage(
            remote.profile
              ? 'Synced with Supabase.'
              : 'Connected to Supabase. Complete onboarding to save your profile.'
          );
        }
        setRemoteProfileLoaded(true);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        const detail = err instanceof Error ? err.message : 'Check that supabase/schema.sql has been executed.';
        setSyncStatusMessage(`Could not load remote profile: ${detail}`);
        setRemoteProfileLoaded(true);
      });

    return () => {
      mounted = false;
    };
  }, [authUserId]);

  // Debounced Supabase profile/preferences sync when signed in (only after initial hydration).
  useEffect(() => {
    if (!authUserId || !remoteProfileLoaded) return;
    const timer = window.setTimeout(() => {
      void syncProfileAndPreferencesToSupabase(
        authUserId,
        appData.profile,
        appData.preferences,
        appData.audioSettings,
        authEmail
      ).then((res) => {
        setSyncStatusMessage(
          res.ok ? 'Synced with Supabase.' : `Sync failed: ${res.error ?? 'Unknown error'}`
        );
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [authUserId, authEmail, remoteProfileLoaded, appData.profile, appData.preferences, appData.audioSettings]);

  // First-time user onboarding trigger after entering app and confirming remote profile state.
  useEffect(() => {
    if (isInsideApp && remoteProfileLoaded && !appData.profile.onboardingCompleted) {
      setOnboardingOpen(true);
    }
  }, [isInsideApp, remoteProfileLoaded, appData.profile.onboardingCompleted]);

  // Dashboard spoken introduction when entering main app with onboarding complete.
  useEffect(() => {
    if (
      !isInsideApp ||
      !appData.profile.onboardingCompleted ||
      onboardingOpen ||
      dashboardIntroSpokenRef.current
    ) {
      return;
    }
    dashboardIntroSpokenRef.current = true;
    const name = appData.profile.preferredName;
    const intro = name
      ? language === 'hi'
        ? `वापस स्वागत है, ${name}। मैं आपकी मदद के लिए तैयार हूँ। आप अपने आस-पास का विवरण, टेक्स्ट पढ़ने, उत्पादों की पहचान, रंग या खरीदारी के बारे में कह सकते हैं।`
        : `Welcome back, ${name}. I'm ready to help you. You can ask me to describe your surroundings, read text, identify products, recognise colours or help with shopping.`
      : language === 'hi'
        ? 'VOXSIGHT में आपका स्वागत है। मैं आपकी मदद के लिए तैयार हूँ। शुरू करने के लिए वॉइस मोड चालू करें या बोलें।'
        : "Welcome to VOXSIGHT. I'm ready to help you. You can ask me to describe your surroundings, read text, identify products, recognise colours or help with shopping.";
    announce(intro, { forceSpeak: true });
  }, [announce, appData.profile.preferredName, isInsideApp, language, onboardingOpen]);

  // Release camera hardware & stop live analysis whenever navigating away from camera modes!
  const navigate = useCallback(
    (view: NavView, mode?: VisionMode, options?: { recordHistory?: boolean }) => {
      if (options?.recordHistory !== false && view !== activeView) {
        navHistoryRef.current = [...navHistoryRef.current.slice(-10), activeView];
      }
      if (!CAMERA_VIEWS.includes(view)) {
        live.stopAll();
        if (camera.isActive) {
          camera.stopCamera();
        }
      }
      setActiveView(view);
      setDrawerOpen(false);
      if (mode) {
        setActiveMode(mode);
      } else if (
        view === 'everyday' ||
        view === 'reading' ||
        view === 'shopping' ||
        view === 'clothing' ||
        view === 'currency'
      ) {
        setActiveMode(view);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      const mainEl = document.getElementById('main-content');
      if (mainEl) mainEl.focus({ preventScroll: true });
    },
    [activeView, camera, live]
  );

  const navigateBack = useCallback(() => {
    const prev = navHistoryRef.current.pop();
    if (!prev) {
      navigate('home', undefined, { recordHistory: false });
      announce(language === 'hi' ? 'होम स्क्रीन पर वापस आ गए।' : 'Returning to Home dashboard.', {
        forceSpeak: true,
      });
      return;
    }
    navigate(prev, undefined, { recordHistory: false });
    announce(language === 'hi' ? `${prev} पर वापस आ गए।` : `Returned to ${prev}.`, {
      forceSpeak: true,
    });
  }, [announce, language, navigate]);

  // Stop camera helper with exact spoken feedback.
  const turnOffCamera = useCallback(() => {
    live.stopAll();
    if (camera.isActive) {
      camera.stopCamera();
    }
    announce(language === 'hi' ? 'कैमरा अब बंद है।' : 'Camera is now off.', { forceSpeak: true });
  }, [announce, camera, language, live]);

  // Start camera helper with exact requested permission + ready dialogue.
  const turnOnCamera = useCallback(async () => {
    announce(
      language === 'hi'
        ? 'मैं अभी कैमरे की अनुमति मांग रहा हूँ।'
        : 'I will request camera permission now.',
      { forceSpeak: true }
    );
    const ok = await camera.startCamera();
    if (ok) {
      announce(
        language === 'hi'
          ? 'आपका कैमरा अब चालू है। आप मुझसे पूछ सकते हैं कि मुझे क्या दिख रहा है।'
          : 'Your camera is now on. You can ask me to describe what I see.',
        { forceSpeak: true }
      );
    } else {
      announce(
        language === 'hi'
          ? 'कैमरे की अनुमति नहीं मिली। ब्राउज़र सेटिंग में कैमरा सक्षम करें या फ़ोटो अपलोड का उपयोग करें।'
          : 'Camera permission was denied or unavailable. Please allow camera access in your browser site settings and try again, or use Upload Photo instead.',
        { forceSpeak: true }
      );
    }
  }, [announce, camera, language]);

  const handleStartLiveAssistance = useCallback(() => {
    if (!camera.isActive) {
      announce(
        language === 'hi'
          ? 'लाइव सहायता के लिए पहले कैमरा चालू करें।'
          : 'Turn on the camera first, then say start live assistance.',
        { forceSpeak: true }
      );
      return;
    }
    live.startLiveAssistance();
    announce(
      language === 'hi'
        ? 'लाइव सहायता शुरू हो गई है। मैं दृश्य का विवरण दूँगा और महत्वपूर्ण बदलाव बताऊँगा।'
        : 'Live assistance started. I will describe what I see and announce meaningful changes.',
      { forceSpeak: true }
    );
  }, [announce, camera.isActive, language, live]);

  const handlePauseLiveAnalysis = useCallback(() => {
    live.pauseVisualAnalysis();
    announce(
      language === 'hi'
        ? 'विश्लेषण रोक दिया गया है। आपका कैमरा अभी चालू है।'
        : 'Visual analysis paused. Your camera is still on.',
      { forceSpeak: true }
    );
  }, [announce, language, live]);

  const handleResumeLiveAnalysis = useCallback(() => {
    if (!camera.isActive) {
      announce('Turn on the camera first to resume visual analysis.', { forceSpeak: true });
      return;
    }
    live.resumeVisualAnalysis();
    announce(
      language === 'hi'
        ? 'विश्लेषण फिर से शुरू हो गया है।'
        : 'Visual analysis resumed.',
      { forceSpeak: true }
    );
  }, [announce, camera.isActive, language, live]);

  const handleWhatCanYouSee = useCallback(() => {
    if (!camera.isActive) {
      announce('Camera is off. Say turn on camera first, or upload a photo.', { forceSpeak: true });
      return;
    }
    void live.analyzeNow({ forceSpeak: true });
  }, [announce, camera.isActive, live]);

  const handleCheckSceneChanges = useCallback(() => {
    if (!camera.isActive) {
      announce('Camera is off. Turn on the camera first to check for changes.', { forceSpeak: true });
      return;
    }
    void live.analyzeNow({
      question: 'Has anything changed compared to the previous analysed frame? Mention only clearly visible changes.',
      forceSpeak: true,
    });
  }, [announce, camera.isActive, live]);

  const handleAnalyzeImage = useCallback(
    async (payload: {
      base64: string;
      mimeType: string;
      previewUrl: string;
      sourceLabel: 'Live camera frame' | 'Uploaded photo';
      question?: string;
      barcodeValue?: string;
      modeOverride?: VisionMode;
      signature?: number[];
    }) => {
      const targetMode = payload.modeOverride ?? activeMode;
      setIsAnalyzing(true);
      setAnalysisError(null);
      latestImageRef.current = { base64: payload.base64, mimeType: payload.mimeType };
      setHasImageInMemory(true);
      setFollowUpMessages([]);

      const lumaEstimate = estimateLowLightFromSignature(payload.signature);

      announce(
        appData.preferences.nightMode && lumaEstimate.level === 'dark'
          ? getNightModeMessage('lowLightCaution', language)
          : language === 'hi'
            ? 'ठीक है, अभी देख रहा हूँ।'
            : 'Got it — taking a look.',
        { forceSpeak: true, styleContext: appData.preferences.nightMode ? 'night' : 'conversation' }
      );

      try {
        const result = await analyzeImageWithServer({
          mode: targetMode,
          imageBase64: payload.base64,
          mimeType: payload.mimeType,
          question: payload.question,
          barcodeValue: payload.barcodeValue,
          preferences: {
            language: appData.preferences.language,
            verbosity: appData.preferences.verbosity,
            readingPriority: appData.preferences.readingPriority,
            allergenAlerts: appData.preferences.allergenAlerts,
            describeColors: appData.preferences.describeColors,
            favoriteBrands: appData.preferences.favoriteBrands,
            favoriteCategories: appData.preferences.favoriteCategories,
            budgetRange: appData.preferences.budgetRange,
            nightMode: appData.preferences.nightMode,
            lowLightHint: lumaEstimate.isLowLight,
          },
        });

        setLatestResult(result);
        setAppData((prev) => ({
          ...prev,
          scanHistory: prev.preferences.storeScanHistory
            ? [result, ...prev.scanHistory].slice(0, 30)
            : prev.scanHistory,
          activityLog: [
            createActivityEntry({
              type: 'scan',
              mode: result.mode,
              title: result.title,
              summary: result.spokenSummary,
              source: 'live-ai',
            }),
            ...prev.activityLog,
          ].slice(0, 40),
        }));

        const spoken = formatSpokenResult(result);
        setAnnouncement(spoken);
        speech.speak(spoken, {
          force: true,
          priority: 'user-requested',
          styleContext: appData.preferences.nightMode
            ? 'night'
            : targetMode === 'reading'
              ? 'reading'
              : targetMode === 'shopping'
                ? 'shopping'
                : 'conversation',
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "I couldn't make that out clearly. Could we try again?";
        setAnalysisError(message);
        announce(message, { forceSpeak: true, priority: 'critical', styleContext: 'alert' });
      } finally {
        setIsAnalyzing(false);
      }
    },
    [activeMode, announce, appData.preferences, language, speech]
  );

  const handleAskFollowUp = useCallback(
    async (question: string) => {
      const cleaned = redactSensitiveText(question.trim());
      if (!cleaned) return;
      if (!latestImageRef.current) {
        announce(
          language === 'hi'
            ? 'पहले कोई फ़ोटो कैप्चर या अपलोड करें ताकि मैं उसका विवरण दे सकूं।'
            : 'Please capture or upload a photo first before asking a follow-up question.',
          { forceSpeak: true }
        );
        return;
      }

      const userMsg: FollowUpMessage = {
        id: createClientId(),
        role: 'user',
        text: cleaned,
        timestamp: new Date().toISOString(),
      };
      setFollowUpMessages((prev) => [...prev, userMsg]);
      setIsAskingFollowUp(true);

      try {
        // If live camera is running and cached scene context is stale, refresh the frame silently first.
        let imageForFollowUp = latestImageRef.current;
        if (camera.isActive && live.isLiveAnalysisActive && live.isLatestSceneStale) {
          const fresh = camera.captureSampleFrame({ maxWidth: 896, quality: 0.8 });
          if (fresh) {
            imageForFollowUp = { base64: fresh.base64, mimeType: fresh.mimeType };
            latestImageRef.current = imageForFollowUp;
          }
        }

        const reply = await askFollowUpAboutImage({
          imageBase64: imageForFollowUp.base64,
          mimeType: imageForFollowUp.mimeType,
          question: cleaned,
          history: followUpMessages,
          preferences: {
            language: appData.preferences.language,
            verbosity: appData.preferences.verbosity,
            readingPriority: appData.preferences.readingPriority,
            allergenAlerts: appData.preferences.allergenAlerts,
            describeColors: appData.preferences.describeColors,
            favoriteBrands: appData.preferences.favoriteBrands,
            favoriteCategories: appData.preferences.favoriteCategories,
            budgetRange: appData.preferences.budgetRange,
            nightMode: appData.preferences.nightMode,
            lowLightHint: live.lowLightEstimate.isLowLight,
          },
        });

        const assistantMsg: FollowUpMessage = {
          id: createClientId(),
          role: 'assistant',
          text: reply.answer,
          confidenceNote: reply.confidenceNote,
          supportedByImage: reply.supportedByImage,
          timestamp: new Date().toISOString(),
        };
        setFollowUpMessages((prev) => [...prev, assistantMsg]);
        announce(reply.answer, {
          forceSpeak: true,
          priority: 'user-requested',
          styleContext: appData.preferences.nightMode
            ? 'night'
            : activeMode === 'reading'
              ? 'reading'
              : activeMode === 'shopping'
                ? 'shopping'
                : 'conversation',
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "I couldn't answer that just now. Could we try again?";
        setAnalysisError(msg);
        announce(msg, { forceSpeak: true, priority: 'critical', styleContext: 'alert' });
      } finally {
        setIsAskingFollowUp(false);
      }
    },
    [activeMode, announce, appData.preferences, camera, followUpMessages, language, live.isLatestSceneStale, live.isLiveAnalysisActive, live.lowLightEstimate.isLowLight]
  );

  const handleAddShoppingItem = useCallback(
    (input: { name: string; quantity: string; category: string; notes: string }) => {
      const item: ShoppingItem = {
        id: createClientId(),
        name: input.name,
        quantity: input.quantity || '1',
        category: input.category || 'Groceries',
        notes: input.notes,
        checked: false,
        createdAt: new Date().toISOString(),
      };
      setAppData((prev) => ({
        ...prev,
        shoppingItems: [item, ...prev.shoppingItems],
        activityLog: [
          createActivityEntry({
            type: 'shopping',
            title: `Added ${item.name}`,
            summary: `${item.quantity} · ${item.category}`,
            source: 'user-action',
          }),
          ...prev.activityLog,
        ].slice(0, 40),
      }));
      if (authUserId) void syncShoppingItemUpsert(authUserId, item);
      announce(
        language === 'hi'
          ? `${item.name} खरीदारी सूची में जोड़ा गया।`
          : `Added ${item.name} to your shopping list.`,
        { forceSpeak: true }
      );
    },
    [announce, authUserId, language]
  );

  const handleToggleShoppingItem = useCallback(
    (id: string) => {
      setAppData((prev) => {
        const nextItems = prev.shoppingItems.map((item) =>
          item.id === id ? { ...item, checked: !item.checked } : item
        );
        const updated = nextItems.find((i) => i.id === id);
        if (updated && authUserId) void syncShoppingItemUpsert(authUserId, updated);
        return { ...prev, shoppingItems: nextItems };
      });
    },
    [authUserId]
  );

  const handleDeleteShoppingItem = useCallback(
    (id: string) => {
      setAppData((prev) => ({
        ...prev,
        shoppingItems: prev.shoppingItems.filter((item) => item.id !== id),
      }));
      if (authUserId) void syncShoppingItemDelete(authUserId, id);
      announce('Shopping item removed.');
    },
    [announce, authUserId]
  );

  const handleClearChecked = useCallback(() => {
    setAppData((prev) => {
      const checkedIds = prev.shoppingItems.filter((i) => i.checked).map((i) => i.id);
      if (authUserId) {
        for (const id of checkedIds) void syncShoppingItemDelete(authUserId, id);
      }
      return {
        ...prev,
        shoppingItems: prev.shoppingItems.filter((i) => !i.checked),
      };
    });
    announce('Cleared checked shopping items.');
  }, [announce, authUserId]);

  const handleSaveProduct = useCallback(
    (input: Omit<SavedProduct, 'id' | 'createdAt'>) => {
      const product: SavedProduct = {
        ...input,
        id: createClientId(),
        createdAt: new Date().toISOString(),
      };
      setAppData((prev) => ({
        ...prev,
        savedProducts: [product, ...prev.savedProducts],
        activityLog: [
          createActivityEntry({
            type: 'product',
            title: `Saved ${product.name}`,
            summary: [product.brand, product.priceText].filter(Boolean).join(' · ') || product.category,
            source: 'user-action',
          }),
          ...prev.activityLog,
        ].slice(0, 40),
      }));
      if (authUserId) void syncSavedProductUpsert(authUserId, product);
      announce(
        language === 'hi'
          ? `${product.name} पसंदीदा उत्पादों में सहेजा गया।`
          : `Saved ${product.name} to your favourite products.`,
        { forceSpeak: true }
      );
    },
    [announce, authUserId, language]
  );

  const handleDeleteSavedProduct = useCallback(
    (id: string) => {
      setAppData((prev) => ({
        ...prev,
        savedProducts: prev.savedProducts.filter((p) => p.id !== id),
      }));
      if (authUserId) void syncSavedProductDelete(authUserId, id);
      announce('Saved product removed.');
    },
    [announce, authUserId]
  );

  const handleSaveProductFromResult = useCallback(
    (result: VisionAnalysisResult) => {
      const details = extractProductFields(result);
      handleSaveProduct({
        name: result.detectedItems[0] || result.title,
        brand: details.brand,
        category: appData.preferences.favoriteCategories[0] || 'Groceries',
        priceText: details.priceText,
        barcode: details.barcode,
        notes: result.spokenSummary.slice(0, 140),
      });
    },
    [appData.preferences.favoriteCategories, handleSaveProduct]
  );

  const handleAddShoppingFromResult = useCallback(
    (result: VisionAnalysisResult) => {
      handleAddShoppingItem({
        name: result.detectedItems[0] || result.title,
        quantity: '1',
        category: appData.preferences.favoriteCategories[0] || 'Groceries',
        notes: result.barcodeValue ? `Barcode ${result.barcodeValue}` : '',
      });
    },
    [appData.preferences.favoriteCategories, handleAddShoppingItem]
  );

  const handleUpdatePreferences = useCallback(
    (patch: Partial<UserPreferences>, spokenNote?: string) => {
      setAppData((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }));
      if (spokenNote) announce(spokenNote, { forceSpeak: true });
    },
    [announce]
  );

  const handleUpdateAudio = useCallback(
    (patch: Partial<AudioSettings>, spokenNote?: string) => {
      setAppData((prev) => ({
        ...prev,
        audioSettings: { ...prev.audioSettings, ...patch },
      }));
      if (spokenNote) announce(spokenNote, { forceSpeak: true });
    },
    [announce]
  );

  const handleUpdateProfile = useCallback(
    (patch: Partial<UserProfile>, spokenNote?: string) => {
      setAppData((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      if (spokenNote) announce(spokenNote, { forceSpeak: true });
    },
    [announce]
  );

  const handleApplyPreset = useCallback(
    (preset: UserProfile['assistanceProfile']) => {
      if (preset === 'screen-reader') {
        setAppData((prev) => ({
          ...prev,
          profile: { ...prev.profile, assistanceProfile: preset },
          preferences: {
            ...prev.preferences,
            verbosity: 'concise',
            readingPriority: 'safety',
            thickFocusRing: true,
          },
          audioSettings: { ...prev.audioSettings, autoSpeak: true, speechRate: 1.1 },
        }));
        announce('Applied screen-reader first preset.', { forceSpeak: true });
      } else if (preset === 'low-vision') {
        setAppData((prev) => ({
          ...prev,
          profile: { ...prev.profile, assistanceProfile: preset },
          preferences: {
            ...prev.preferences,
            textScale: 125,
            highContrast: true,
            thickFocusRing: true,
          },
          audioSettings: { ...prev.audioSettings, speechRate: 0.9 },
        }));
        announce('Applied low-vision boost preset.', { forceSpeak: true });
      } else {
        setAppData((prev) => ({
          ...prev,
          profile: { ...prev.profile, assistanceProfile: preset },
          preferences: {
            ...prev.preferences,
            textScale: 100,
            highContrast: false,
            verbosity: 'detailed',
          },
          audioSettings: { ...prev.audioSettings, speechRate: 1.0 },
        }));
        announce('Applied balanced everyday preset.', { forceSpeak: true });
      }
    },
    [announce]
  );

  const handleRequestLogout = useCallback(() => {
    setLogoutConfirmOpen(true);
    announce(
      'Are you sure you want to log out? Say confirm log out to proceed, or cancel log out to stay.',
      { forceSpeak: true }
    );
  }, [announce]);

  const stopVoiceRef = useRef<() => void>(() => {});

  const handleConfirmLogout = useCallback(async () => {
    setLogoutConfirmOpen(false);
    live.stopAll();
    live.clearLiveContext();
    camera.stopCamera();
    stopVoiceRef.current();
    speech.stop();
    latestImageRef.current = null;
    setHasImageInMemory(false);
    setFollowUpMessages([]);
    setLatestResult(null);
    dashboardIntroSpokenRef.current = false;
    navHistoryRef.current = [];

    if (authUserId) {
      try {
        await authSignOut();
      } catch {
        // Ignore network failure during logout cleanup.
      }
    }
    setLocalModeEntered(false);
    setActiveView('home');
    announce('You have logged out. Camera and microphone are off.', { forceSpeak: true });
  }, [announce, authSignOut, authUserId, camera, live, speech]);

  const handleToggleNightMode = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        void camera.turnOffTorch(language);
      }
      setAppData((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, nightMode: enabled },
      }));
      announce(
        getNightModeMessage(enabled ? 'activated' : 'deactivated', language),
        { forceSpeak: true }
      );
    },
    [announce, camera, language]
  );

  const handleToggleFlashlight = useCallback(async () => {
    const res = await camera.toggleTorch(language);
    announce(res.message, { forceSpeak: true });
  }, [announce, camera, language]);

  const handleSetFlashlight = useCallback(
    async (enabled: boolean) => {
      const res = await camera.setTorch(enabled, language);
      announce(res.message, { forceSpeak: true });
    },
    [announce, camera, language]
  );

  const speakCommandHelp = useCallback(() => {
    announce(
      'Available voice commands include: Turn on night mode, Exit night mode, Turn on flashlight, Turn off flashlight, Turn on camera, Start live assistance, Pause visual analysis, Resume visual analysis, What can you see, Has anything changed, Switch camera, Capture image, Turn off camera, Describe my surroundings, Open reading assistant, Open shopping assistant, Open my shopping list, Open settings, Go home, Go back, Repeat, Speak slower, Stop speaking, Stop listening, and Log out.',
      { forceSpeak: true }
    );
  }, [announce]);

  const handleVoiceCommand = useCallback(
    (rawTranscript: string) => {
      // Allow AuthGateView or OnboardingModal to handle speech exclusively when mounted.
      if (scopedVoiceHandlerRef.current) {
        scopedVoiceHandlerRef.current(rawTranscript);
        return;
      }

      // Conversational follow-up: if Pip just offered "Would you like me to take a closer look?"
      // and the user answers "Yes", grab a fresh sharper frame automatically.
      if (speech.awaitingCloserLook && isAffirmativeReply(rawTranscript)) {
        speech.clearCloserLookPrompt();
        if (camera.isActive) {
          announce('Taking a closer look now.', { forceSpeak: true, priority: 'user-requested' });
          void live.analyzeNow({
            question: 'Look closely at the text, label, or main detail in front of the camera.',
            forceSpeak: true,
          });
          return;
        }
      }

      dispatchVoiceCommand(rawTranscript, {
        isLogoutConfirmOpen: () => logoutConfirmOpenRef.current,
        onConfirmLogout: () => void handleConfirmLogout(),
        onCancelLogout: () => {
          setLogoutConfirmOpen(false);
          announce('Log out cancelled.', { forceSpeak: true });
        },
        onPrivacyBlocked: () => {
          announce('For your privacy, VOXSIGHT does not speak or record passwords.', {
            forceSpeak: true,
          });
        },
        onNavigate: (view, visionMode) => {
          navigate(view, visionMode);
          const label =
            view === 'everyday'
              ? 'Everyday Assistant ready. Say turn on camera or start live assistance.'
              : view === 'reading'
                ? 'Reading Assistant opened. Say turn on camera or upload a photo to read text.'
                : view === 'shopping'
                  ? 'Smart Shopping assistant opened. Say turn on camera to scan a product, or open my shopping list.'
                  : view === 'clothing'
                    ? 'Colour and Clothing assistant opened. Say turn on camera to identify colours.'
                    : view === 'currency'
                      ? 'Indian Currency assistant opened. Say turn on camera to inspect notes or coins.'
                      : `Opened ${view}.`;
          announce(label, { forceSpeak: true });
        },
        onAddItem: (itemName) => {
          handleAddShoppingItem({
            name: itemName,
            quantity: '1',
            category: appData.preferences.favoriteCategories[0] || 'Groceries',
            notes: 'Added by voice',
          });
        },
        onAction: (action) => {
          switch (action) {
            case 'go-back':
              navigateBack();
              break;
            case 'stop-listening':
              stopVoiceRef.current();
              announce('Voice listening stopped. Tap Voice Mode whenever you need me again.', {
                forceSpeak: true,
              });
              break;
            case 'request-logout':
              handleRequestLogout();
              break;
            case 'confirm-logout':
              void handleConfirmLogout();
              break;
            case 'cancel-logout':
              setLogoutConfirmOpen(false);
              announce('Log out cancelled.', { forceSpeak: true });
              break;
            case 'voice-help':
              speakCommandHelp();
              break;
            case 'repeat-audio':
              if (!speech.repeatLast()) announce('Nothing to repeat yet.', { forceSpeak: true });
              break;
            case 'pause-audio':
              speech.pause();
              break;
            case 'resume-audio':
              speech.resume();
              break;
            case 'stop-audio':
              speech.stop();
              break;
            case 'slow-down-speech': {
              const nextRate = Math.max(0.6, Number((appData.audioSettings.speechRate - 0.2).toFixed(1)));
              handleUpdateAudio(
                { speechRate: nextRate },
                language === 'hi'
                  ? `बोलने की गति धीमी कर दी गई: ${nextRate.toFixed(1)}।`
                  : `Speaking more slowly at ${nextRate.toFixed(1)} times speed.`
              );
              break;
            }
            case 'speed-up-speech': {
              const nextRate = Math.min(2.0, Number((appData.audioSettings.speechRate + 0.2).toFixed(1)));
              handleUpdateAudio(
                { speechRate: nextRate },
                language === 'hi'
                  ? `बोलने की गति तेज़ कर दी गई: ${nextRate.toFixed(1)}।`
                  : `Speaking faster at ${nextRate.toFixed(1)} times speed.`
              );
              break;
            }
            case 'set-language-hi':
              handleUpdatePreferences({ language: 'hi' }, 'भाषा हिंदी में बदल दी गई है।');
              break;
            case 'set-language-en':
              handleUpdatePreferences({ language: 'en' }, 'Language changed to English.');
              break;
            case 'night-mode-on':
              handleToggleNightMode(true);
              break;
            case 'night-mode-off':
              handleToggleNightMode(false);
              break;
            case 'flashlight-on':
              void handleSetFlashlight(true);
              break;
            case 'flashlight-off':
              void handleSetFlashlight(false);
              break;
            case 'start-camera':
              if (!CAMERA_VIEWS.includes(activeView)) {
                navigate('everyday', 'everyday');
              }
              void turnOnCamera();
              break;
            case 'stop-camera':
              turnOffCamera();
              break;
            case 'switch-camera':
              void camera.toggleFacingMode().then((ok) => {
                if (ok) {
                  announce(
                    camera.facingMode === 'environment'
                      ? 'Switched to front camera.'
                      : 'Switched to rear camera.',
                    { forceSpeak: true }
                  );
                } else {
                  announce('Could not switch camera lens on this device.', { forceSpeak: true });
                }
              });
              break;
            case 'start-live-assistance':
              handleStartLiveAssistance();
              break;
            case 'pause-live-analysis':
              handlePauseLiveAnalysis();
              break;
            case 'resume-live-analysis':
              handleResumeLiveAnalysis();
              break;
            case 'analyze-latest-frame':
              handleWhatCanYouSee();
              break;
            case 'check-scene-changes':
              void live.describeFromContextOrFresh('changes');
              break;
            case 'look-again':
              void live.analyzeNow({ forceSpeak: true });
              break;
            case 'what-around-me':
              void live.describeFromContextOrFresh('around');
              break;
            case 'what-in-front':
              void live.describeFromContextOrFresh('front');
              break;
            case 'describe-place':
              void live.describeFromContextOrFresh('place');
              break;
            case 'mute-commentary':
              handleUpdatePreferences(
                { commentaryMuted: true },
                'Got it. I will stay quiet until you ask me something.'
              );
              break;
            case 'unmute-commentary':
              handleUpdatePreferences(
                { commentaryMuted: false },
                'Automatic updates are back on.'
              );
              break;
            case 'audio-minimal':
              handleUpdatePreferences(
                { audioBehavior: 'minimal' },
                'Audio set to minimal. I will only speak when you ask.'
              );
              break;
            case 'audio-balanced':
              handleUpdatePreferences(
                { audioBehavior: 'balanced' },
                'Audio set to balanced.'
              );
              break;
            case 'audio-descriptive':
              handleUpdatePreferences(
                { audioBehavior: 'descriptive' },
                'Audio set to descriptive.'
              );
              break;
            case 'detection-quick':
              handleUpdatePreferences(
                { detectionMode: 'quick' },
                'Switched to quick on-device detection.'
              );
              break;
            case 'detection-balanced':
              handleUpdatePreferences(
                { detectionMode: 'balanced' },
                'Switched to balanced detection.'
              );
              break;
            case 'detection-detailed':
              handleUpdatePreferences(
                { detectionMode: 'detailed' },
                'Switched to detailed detection.'
              );
              break;
            case 'retake-photo':
            case 'clear-context':
              live.clearLiveContext();
              latestImageRef.current = null;
              setHasImageInMemory(false);
              setFollowUpMessages([]);
              setLatestResult(null);
              announce(
                action === 'retake-photo'
                  ? 'Ready for a new picture. Position the object and say capture image.'
                  : 'Previous image context cleared.',
                { forceSpeak: true }
              );
              break;
            case 'capture-analyze': {
              const frame = camera.captureFrame();
              if (!frame) {
                announce(
                  'Camera is not active yet. Say turn on camera first, or upload a photo.',
                  { forceSpeak: true }
                );
                return;
              }
              void handleAnalyzeImage({ ...frame, sourceLabel: 'Live camera frame' });
              break;
            }
            case 'read-shopping':
              navigate('shopping');
              speech.speak(formatShoppingListSpeech(appData.shoppingItems, language), {
                force: true,
              });
              break;
            case 'add-last-to-shopping':
              if (latestResult) {
                handleAddShoppingFromResult(latestResult);
              } else {
                announce('Scan a product first so I can add it to your shopping list.', {
                  forceSpeak: true,
                });
              }
              break;
            case 'show-saved-products':
              navigate('shopping');
              announce(
                appData.savedProducts.length === 0
                  ? 'You have no saved favourite products yet.'
                  : `You have ${appData.savedProducts.length} saved products. Open the Saved Products tab in Smart Shopping.`,
                { forceSpeak: true }
              );
              break;
            case 'start-onboarding':
              setOnboardingOpen(true);
              break;
          }
        },
        onFollowUp: (question) => {
          if (latestImageRef.current) {
            void handleAskFollowUp(question);
          } else if (camera.isActive) {
            void live.analyzeNow({ question, forceSpeak: true });
          } else {
            announce(
              language === 'hi'
                ? 'यह सवाल पूछने से पहले कैमरा चालू करें और तस्वीर लें।'
                : 'Turn on the camera and capture an image first, or upload a photo, so I can answer that question accurately.',
              { forceSpeak: true }
            );
          }
        },
      });
    },
    [
      activeView,
      announce,
      appData.audioSettings.speechRate,
      appData.preferences.favoriteCategories,
      appData.savedProducts.length,
      appData.shoppingItems,
      camera,
      handleAddShoppingFromResult,
      handleAddShoppingItem,
      handleAnalyzeImage,
      handleAskFollowUp,
      handleCheckSceneChanges,
      handleConfirmLogout,
      handlePauseLiveAnalysis,
      handleRequestLogout,
      handleResumeLiveAnalysis,
      handleSetFlashlight,
      handleStartLiveAssistance,
      handleToggleNightMode,
      handleUpdateAudio,
      handleUpdatePreferences,
      handleWhatCanYouSee,
      language,
      latestResult,
      live,
      navigate,
      navigateBack,
      speakCommandHelp,
      speech,
      turnOffCamera,
      turnOnCamera,
    ]
  );

  const voice = useVoiceRecognition(handleVoiceCommand, language, {
    isSpeaking: speech.isSpeaking,
  });
  stopVoiceRef.current = voice.disableContinuousListening;

  // Keep voice processing state synced strictly with user-initiated requests so
  // silent background live-frame checks never make Pip appear busy or interruptible.
  useEffect(() => {
    const busyWithUserRequest = isAnalyzing || isAskingFollowUp;
    voice.setProcessing(busyWithUserRequest);
    speech.setUserInteracting(voice.isListening || busyWithUserRequest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnalyzing, isAskingFollowUp, voice.isListening]);

  // Global accessible keyboard shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (logoutConfirmOpen) {
          setLogoutConfirmOpen(false);
        } else if (onboardingOpen) {
          speech.stop();
          setOnboardingOpen(false);
        } else if (drawerOpen) {
          setDrawerOpen(false);
        } else if (speech.isSpeaking) {
          speech.stop();
        }
        return;
      }
      if (!isInsideApp || !event.altKey) return;
      const num = Number(event.key);
      if (num >= 1 && num <= NAV_ORDER.length) {
        event.preventDefault();
        navigate(NAV_ORDER[num - 1]);
        return;
      }
      const lower = event.key.toLowerCase();
      if (lower === 'r') {
        event.preventDefault();
        speech.repeatLast();
      } else if (lower === 'p') {
        event.preventDefault();
        if (speech.isSpeaking) {
          if (speech.isPaused) speech.resume();
          else speech.pause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, isInsideApp, logoutConfirmOpen, navigate, onboardingOpen, speech]);

  const handleToggleContinuousVoice = () => {
    if (voice.continuousMode) {
      voice.disableContinuousListening();
      announce('Continuous voice listening stopped.', { forceSpeak: true });
    } else {
      void voice.enableContinuousListening().then((ok) => {
        if (ok) {
          announce(
            'Continuous voice mode active. Say a command like describe my surroundings, turn on camera, or help.',
            { forceSpeak: true }
          );
        }
      });
    }
  };

  // Restoring persistent Supabase session
  if (authLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen vx-paper-canvas text-[#40392F] flex flex-col items-center justify-center px-6 text-center gap-4"
      >
        <VoxsightLogo nightMode={appData.preferences.nightMode} />
        <PipMascot
          state="thinking"
          size="md"
          animate={appData.preferences.pipAnimations && !appData.preferences.reducedMotion}
          nightMode={appData.preferences.nightMode}
          label="Pip restoring your session"
        />
        <div className="space-y-1">
          <p className="text-base font-extrabold text-[#39483B]">Checking your saved session…</p>
          <p className="text-sm vx-text-secondary max-w-sm">
            Restoring your VOXSIGHT authentication state securely.
          </p>
        </div>
      </div>
    );
  }

  // FIRST SCREEN: Voice-guided Login / Signup Gate
  if (!isInsideApp) {
    return (
      <>
        {showSplash && (
          <SplashIntro
            nightMode={appData.preferences.nightMode}
            animate={appData.preferences.pipAnimations && !appData.preferences.reducedMotion}
            onFinish={() => setShowSplash(false)}
          />
        )}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>
        <AuthGateView
          speech={speech}
          voiceSupported={voice.supported}
          voiceListeningState={voice.listeningState}
          continuousMode={voice.continuousMode}
          voiceTranscript={voice.transcript}
          voiceError={voice.error}
          pipAnimations={appData.preferences.pipAnimations && !appData.preferences.reducedMotion}
          nightMode={appData.preferences.nightMode}
          onActivateVoice={voice.enableContinuousListening}
          onRetryVoice={voice.retryListening}
          onStopVoice={voice.disableContinuousListening}
          onRegisterVoiceHandler={registerVoiceHandler}
          onEnterLocalMode={() => {
            setLocalModeEntered(true);
            dashboardIntroSpokenRef.current = false;
            announce('Entering VOXSIGHT in local mode without an account.', { forceSpeak: true });
          }}
          onAnnounce={(msg, forceSpeak) => announce(msg, { forceSpeak })}
        />
      </>
    );
  }

  const pendingShoppingCount = appData.shoppingItems.filter((i) => !i.checked).length;

  const navItems: Array<{ id: NavView; label: string; icon: typeof Home; shortcut: string }> = [
    { id: 'home', label: t.navHome, icon: Home, shortcut: 'Alt+1' },
    { id: 'everyday', label: t.navEveryday, icon: Compass, shortcut: 'Alt+2' },
    { id: 'reading', label: t.navReading, icon: BookOpen, shortcut: 'Alt+3' },
    { id: 'shopping', label: t.navShopping, icon: ShoppingBag, shortcut: 'Alt+4' },
    { id: 'clothing', label: t.navClothing, icon: Shirt, shortcut: 'Alt+5' },
    { id: 'currency', label: t.navCurrency, icon: Banknote, shortcut: 'Alt+6' },
    { id: 'preferences', label: t.navPreferences, icon: SlidersHorizontal, shortcut: 'Alt+7' },
    { id: 'settings', label: t.navSettings, icon: Settings, shortcut: 'Alt+8' },
    { id: 'account', label: t.navAccount, icon: User, shortcut: 'Alt+9' },
  ];

  const handleClearHistory = () => {
    setAppData((prev) => localRepository.clearHistory(prev));
    setLatestResult(null);
    setFollowUpMessages([]);
    latestImageRef.current = null;
    setHasImageInMemory(false);
    announce('Scan and activity history cleared.', { forceSpeak: true });
  };

  const handleResetWorkspace = () => {
    setAppData(localRepository.resetAll());
    setLatestResult(null);
    setFollowUpMessages([]);
    latestImageRef.current = null;
    setHasImageInMemory(false);
    announce('Local workspace reset to a clean state.', { forceSpeak: true });
  };

  const pipAnimationsEnabled =
    appData.preferences.pipAnimations && !appData.preferences.reducedMotion;
  const isNightMode = appData.preferences.nightMode;

  return (
    <div className="relative min-h-screen flex vx-paper-canvas text-[#17161C]">
      {showSplash && (
        <SplashIntro
          nightMode={isNightMode}
          animate={pipAnimationsEnabled}
          onFinish={() => setShowSplash(false)}
        />
      )}
      <ScrollProgressBar nightMode={isNightMode} />
      <DecorativeSky density="subtle" nightMode={isNightMode} />
      <a href="#main-content" className="skip-link">
        {t.skipToMain}
      </a>

      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col w-64 shrink-0 vx-chrome border-r vx-divider sticky top-0 h-screen p-4"
      >
        <div className="px-2 py-2.5 mb-4">
          <VoxsightLogo nightMode={isNightMode} />
          <p className="text-xs vx-text-muted mt-2">{t.appTagline}</p>
        </div>

        <nav className="flex-1 overflow-y-auto space-y-1">
          {navItems.map(({ id, label, icon: Icon, shortcut }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                aria-current={active ? 'page' : undefined}
                title={`${label} (${shortcut})`}
                className={`vx-btn-press w-full flex items-center gap-3 min-h-[44px] px-4 rounded-full text-sm font-semibold cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#17161C] text-white shadow-sm'
                    : 'vx-text-secondary hover:text-[#17161C] hover:bg-[#FFFFFF]/80'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4E48E]' : 'text-[#676273]'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-3 mt-3 border-t vx-divider px-2 space-y-2.5">
          <div className="text-xs vx-text-muted space-y-0.5">
            <p className="font-extrabold text-[#39483B] truncate">
              {appData.profile.preferredName || (authEmail ? authEmail : 'Guest (local mode)')}
            </p>
            <p>{authEmail ? 'Signed in (Supabase)' : 'Unauthenticated local mode'}</p>
          </div>
          <button
            type="button"
            onClick={handleRequestLogout}
            className="w-full flex items-center justify-center gap-2 min-h-[40px] px-3 rounded-2xl bg-[#FFFFFF] border border-[#D4C9B6] text-xs font-bold vx-text-secondary hover:text-[#843D2D] hover:bg-[#FAEEEA] hover:border-[#D9AB9F] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu backdrop"
            className="vx-backdrop-enter fixed inset-0 bg-[#17161C]/40 backdrop-blur-[2px] cursor-pointer"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="vx-popup-enter relative z-10 w-72 max-w-[85vw] h-full vx-chrome border-r vx-divider p-4 flex flex-col">
            <div className="flex items-center justify-between px-1 pb-4 mb-2 border-b vx-divider">
              <VoxsightLogo compact nightMode={isNightMode} />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center vx-text-secondary hover:bg-[#EEE9F2] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto space-y-1">
              {navItems.map(({ id, label, icon: Icon }) => {
                const active = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`vx-btn-press w-full flex items-center gap-3 min-h-[46px] px-4 rounded-full text-sm font-semibold cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#17161C] text-white shadow-sm'
                        : 'vx-text-secondary hover:bg-[#EEE9F2]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4E48E]' : 'text-[#676273]'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                handleRequestLogout();
              }}
              className="mt-3 flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-full bg-[#FDEBEC] border border-[#F0C0C0] text-sm font-semibold text-[#8F2D32] cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 vx-chrome border-b vx-divider">
          <div className="px-4 sm:px-6 min-h-[56px] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden min-w-[40px] min-h-[40px] rounded-full bg-[#FFFFFF]/90 border border-[#E8DCE0] flex items-center justify-center text-[#1C161E] hover:bg-[#F4E9EE] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="lg:hidden">
                <VoxsightLogo compact hideLabelOnMobile nightMode={isNightMode} />
              </div>
            </div>

            <AudioControlBar
              speech={speech}
              language={language}
              speechRate={appData.audioSettings.speechRate}
              continuousMode={voice.continuousMode}
              listeningState={voice.listeningState}
              nightMode={isNightMode}
              onToggleNightMode={() => handleToggleNightMode(!isNightMode)}
              onToggleContinuousVoice={handleToggleContinuousVoice}
              onVoiceHelp={speakCommandHelp}
              onChangeLanguage={(lang) =>
                handleUpdatePreferences(
                  { language: lang },
                  lang === 'hi' ? 'भाषा हिंदी में बदल दी गई।' : 'Language changed to English.'
                )
              }
              onChangeRate={(rate) => handleUpdateAudio({ speechRate: rate })}
              onAnnounce={(msg) => announce(msg, { forceSpeak: true })}
            />
          </div>

          {/* Sleek top swipeable quick-navigation rail for mobile/tablet (replaces bottom bar) */}
          <nav
            aria-label="Quick navigation"
            className="lg:hidden border-t vx-divider px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto vx-no-scrollbar"
          >
            {(
              [
                { id: 'home' as NavView, label: t.navHome, icon: Home },
                { id: 'everyday' as NavView, label: language === 'hi' ? 'दैनिक' : 'Everyday', icon: Compass },
                { id: 'reading' as NavView, label: language === 'hi' ? 'पढ़ें' : 'Read', icon: BookOpen },
                { id: 'shopping' as NavView, label: language === 'hi' ? 'शॉप' : 'Shop', icon: ShoppingBag },
                { id: 'clothing' as NavView, label: language === 'hi' ? 'रंग' : 'Colours', icon: Shirt },
                { id: 'currency' as NavView, label: 'INR', icon: Banknote },
                { id: 'settings' as NavView, label: language === 'hi' ? 'सेटिंग्स' : 'Settings', icon: Settings },
                { id: 'account' as NavView, label: language === 'hi' ? 'खाता' : 'Account', icon: User },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`vx-btn-press inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#17161C] text-white shadow-xs'
                      : 'vx-text-secondary hover:text-[#17161C] hover:bg-[#FFFFFF]/70'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#D4E48E]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-24 lg:pb-12 focus:outline-none"
        >
          <div key={activeView} className="vx-popup-enter">
          {activeView === 'home' && (
            <HomeView
              preferredName={appData.profile.preferredName}
              onboardingCompleted={appData.profile.onboardingCompleted}
              language={language}
              pipAnimations={pipAnimationsEnabled}
              nightMode={isNightMode}
              camera={camera}
              live={live}
              voice={voice}
              speech={speech}
              activeMode={activeMode}
              isAnalyzing={isAnalyzing}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              scanHistory={appData.scanHistory}
              pendingShoppingCount={pendingShoppingCount}
              savedProducts={appData.savedProducts}
              hasImageInMemory={hasImageInMemory}
              followUpMessages={followUpMessages}
              isAskingFollowUp={isAskingFollowUp}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={handleAnalyzeImage}
              onStartLiveAssistance={handleStartLiveAssistance}
              onPauseLiveAnalysis={handlePauseLiveAnalysis}
              onResumeLiveAnalysis={handleResumeLiveAnalysis}
              onWhatCanYouSee={handleWhatCanYouSee}
              onCheckSceneChanges={handleCheckSceneChanges}
              onAskFollowUp={handleAskFollowUp}
              onSaveProductFromResult={handleSaveProductFromResult}
              onAddShoppingFromResult={handleAddShoppingFromResult}
              onVoiceCommandSubmit={handleVoiceCommand}
              onToggleNightMode={handleToggleNightMode}
              onToggleFlashlight={handleToggleFlashlight}
              onToggleCamera={camera.isActive ? async () => turnOffCamera() : turnOnCamera}
              onToggleMic={handleToggleContinuousVoice}
              onNavigate={navigate}
              onOpenOnboarding={() => setOnboardingOpen(true)}
              onAnnounce={(msg) => announce(msg, { forceSpeak: false })}
            />
          )}

          {(activeView === 'everyday' ||
            activeView === 'reading' ||
            activeView === 'clothing' ||
            activeView === 'currency') && (
            <AssistantModeView
              mode={activeView}
              language={language}
              pipAnimations={pipAnimationsEnabled}
              nightMode={isNightMode}
              camera={camera}
              live={live}
              speech={speech}
              isAnalyzing={isAnalyzing}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              scanHistory={appData.scanHistory}
              hasImageInMemory={hasImageInMemory}
              followUpMessages={followUpMessages}
              isAskingFollowUp={isAskingFollowUp}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={(payload) =>
                handleAnalyzeImage({ ...payload, modeOverride: activeView })
              }
              onStartLiveAssistance={handleStartLiveAssistance}
              onPauseLiveAnalysis={handlePauseLiveAnalysis}
              onResumeLiveAnalysis={handleResumeLiveAnalysis}
              onWhatCanYouSee={handleWhatCanYouSee}
              onCheckSceneChanges={handleCheckSceneChanges}
              onToggleFlashlight={handleToggleFlashlight}
              onAskFollowUp={handleAskFollowUp}
              onVoiceFollowUp={(handler) => void voice.startListening(handler)}
              onAnnounce={(msg) => announce(msg, { forceSpeak: false })}
            />
          )}

          {activeView === 'shopping' && (
            <SmartShoppingView
              language={language}
              pipAnimations={pipAnimationsEnabled}
              nightMode={isNightMode}
              camera={camera}
              live={live}
              speech={speech}
              items={appData.shoppingItems}
              savedProducts={appData.savedProducts}
              favoriteBrands={appData.preferences.favoriteBrands}
              favoriteCategories={appData.preferences.favoriteCategories}
              budgetRange={appData.preferences.budgetRange}
              isAnalyzing={isAnalyzing}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              hasImageInMemory={hasImageInMemory}
              followUpMessages={followUpMessages}
              isAskingFollowUp={isAskingFollowUp}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={(payload) =>
                handleAnalyzeImage({ ...payload, modeOverride: 'shopping' })
              }
              onStartLiveAssistance={handleStartLiveAssistance}
              onPauseLiveAnalysis={handlePauseLiveAnalysis}
              onResumeLiveAnalysis={handleResumeLiveAnalysis}
              onWhatCanYouSee={handleWhatCanYouSee}
              onCheckSceneChanges={handleCheckSceneChanges}
              onToggleFlashlight={handleToggleFlashlight}
              onAskFollowUp={handleAskFollowUp}
              onVoiceFollowUp={(handler) => void voice.startListening(handler)}
              onAddItem={handleAddShoppingItem}
              onToggleItem={handleToggleShoppingItem}
              onDeleteItem={handleDeleteShoppingItem}
              onClearChecked={handleClearChecked}
              onSaveProductManual={handleSaveProduct}
              onSaveProductFromResult={handleSaveProductFromResult}
              onAddShoppingFromResult={handleAddShoppingFromResult}
              onDeleteSavedProduct={handleDeleteSavedProduct}
              onAddSavedProductToList={(prod) =>
                handleAddShoppingItem({
                  name: prod.name,
                  quantity: '1',
                  category: prod.category || 'Groceries',
                  notes: [prod.brand, prod.priceText].filter(Boolean).join(' · '),
                })
              }
              onAnnounce={(msg) => announce(msg, { forceSpeak: false })}
            />
          )}

          {activeView === 'preferences' && (
            <PreferencesView
              preferences={appData.preferences}
              language={language}
              onUpdatePreferences={handleUpdatePreferences}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              audioSettings={appData.audioSettings}
              preferences={appData.preferences}
              language={language}
              speech={speech}
              voiceRecognitionSupported={voice.supported}
              aiConfigured={aiConfigured}
              serverOk={serverOk}
              appData={appData}
              diagnostics={live.diagnostics}
              detectorStatus={live.detectorStatus}
              onUpdateAudio={handleUpdateAudio}
              onUpdatePreferences={handleUpdatePreferences}
              onNavigate={(v) => navigate(v)}
              onRequestLogout={handleRequestLogout}
              onClearHistory={handleClearHistory}
              onResetWorkspace={handleResetWorkspace}
              onAnnounce={(msg) => announce(msg, { forceSpeak: true })}
            />
          )}

          {activeView === 'account' && (
            <AccountView
              profile={appData.profile}
              language={language}
              pipAnimations={pipAnimationsEnabled}
              syncStatusMessage={syncStatusMessage}
              onUpdateProfile={handleUpdateProfile}
              onApplyPreset={handleApplyPreset}
              onOpenOnboarding={() => setOnboardingOpen(true)}
              onRequestLogout={handleRequestLogout}
              onAnnounce={(msg) => announce(msg, { forceSpeak: true })}
            />
          )}
          </div>
        </main>

        <FloatingPipHomeButton
          nightMode={isNightMode}
          animate={pipAnimationsEnabled}
          pipState={
            analysisError || voice.error || camera.error
              ? 'error'
              : isAnalyzing || live.isSamplingFrame || isAskingFollowUp
                ? 'thinking'
                : voice.isListening || voice.continuousMode
                  ? 'listening'
                  : speech.isSpeaking
                    ? 'speaking'
                    : 'idle'
          }
          label={
            language === 'hi'
              ? 'मेंढक की आवाज़ के साथ होम स्क्रीन पर लौटें'
              : 'Tap Pip to play a frog sound and return to Home'
          }
          onGoHome={() => {
            navigate('home');
            smoothScrollToTop();
            announce(
              language === 'hi' ? 'रिबिट! होम स्क्रीन पर लौट रहे हैं।' : 'Ribbit! Returning home.',
              { forceSpeak: false }
            );
          }}
        />
      </div>

      {/* 8-step Pip-Guided Onboarding */}
      <OnboardingModal
        open={onboardingOpen}
        initialProfile={appData.profile}
        initialPreferences={appData.preferences}
        initialAudio={appData.audioSettings}
        speech={speech}
        voice={voice}
        pipAnimations={pipAnimationsEnabled}
        onRegisterVoiceHandler={registerVoiceHandler}
        onComplete={({ profilePatch, preferencesPatch, audioPatch }) => {
          const nextProfile = { ...appData.profile, ...profilePatch };
          const nextPreferences = { ...appData.preferences, ...preferencesPatch };
          const nextAudio = { ...appData.audioSettings, ...audioPatch };
          setAppData((prev) => ({
            ...prev,
            profile: nextProfile,
            preferences: nextPreferences,
            audioSettings: nextAudio,
          }));
          if (authUserId) {
            void syncProfileAndPreferencesToSupabase(
              authUserId,
              nextProfile,
              nextPreferences,
              nextAudio,
              authEmail
            ).then((res) => {
              setSyncStatusMessage(
                res.ok
                  ? 'Onboarding profile saved to Supabase.'
                  : `Could not save onboarding profile: ${res.error ?? 'Check supabase/schema.sql'}`
              );
            });
          }
          setOnboardingOpen(false);
          dashboardIntroSpokenRef.current = true;
          const nextLang = preferencesPatch.language ?? language;
          const name = profilePatch.preferredName || appData.profile.preferredName;
          const greeting = name
            ? nextLang === 'hi'
              ? `वापस स्वागत है, ${name}। मैं आपकी मदद के लिए तैयार हूँ। आप अपने आस-पास का विवरण, टेक्स्ट पढ़ने, उत्पादों की पहचान, रंग या खरीदारी के बारे में कह सकते हैं।`
              : `Welcome back, ${name}. I'm ready to help you. You can ask me to describe your surroundings, read text, identify products, recognise colours or help with shopping.`
            : "Your preferences are saved. I'm ready to help you. Say describe my surroundings, read this, open shopping assistant, or turn on camera.";
          announce(greeting, { forceSpeak: true });
        }}
        onClose={() => {
          setOnboardingOpen(false);
        }}
      />

      {/* Voice & Keyboard Logout Confirmation */}
      <LogoutConfirmModal
        open={logoutConfirmOpen}
        pipAnimations={pipAnimationsEnabled}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => {
          setLogoutConfirmOpen(false);
          announce('Log out cancelled.', { forceSpeak: true });
        }}
      />
    </div>
  );
}
