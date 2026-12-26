import { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Menu,
  Pill,
  RotateCcw,
  ScanEye,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Square,
  User,
  X,
} from 'lucide-react';
import { useCameraStream } from './hooks/useCameraStream';
import { useSpeechEngine } from './hooks/useSpeechEngine';
import { useVoiceRecognition } from './hooks/useVoiceRecognition';
import {
  createActivityEntry,
  localVoxsightRepository,
} from './services/storageRepository';
import { analyzeImageWithServer, fetchServerHealth } from './services/visionApi';
import {
  computeRootFontSizePercent,
  formatShoppingListSpeech,
  formatSpokenResult,
  parseVoiceCommand,
  VISION_MODE_META,
  type AudioSettings,
  type NavView,
  type UserPreferences,
  type UserProfile,
  type VisionMode,
  type VoxsightAppData,
} from './utils/voxsightLogic';
import { VoxsightLogo } from './components/VoxsightLogo';
import { HomeView } from './components/views/HomeView';
import { VisualAssistantView } from './components/views/VisualAssistantView';
import { SmartShoppingView } from './components/views/SmartShoppingView';
import { MedicineReaderView } from './components/views/MedicineReaderView';
import { PreferencesView } from './components/views/PreferencesView';
import { SettingsView } from './components/views/SettingsView';
import { ProfileView } from './components/views/ProfileView';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof Home; shortcut: string }> = [
  { id: 'home', label: 'Home', icon: Home, shortcut: 'Alt+1' },
  { id: 'assistant', label: 'Visual Assistant', icon: ScanEye, shortcut: 'Alt+2' },
  { id: 'shopping', label: 'Smart Shopping', icon: ShoppingBag, shortcut: 'Alt+3' },
  { id: 'medicine', label: 'Medicine Reader', icon: Pill, shortcut: 'Alt+4' },
  { id: 'preferences', label: 'My Preferences', icon: SlidersHorizontal, shortcut: 'Alt+5' },
  { id: 'settings', label: 'Settings', icon: Settings, shortcut: 'Alt+6' },
  { id: 'profile', label: 'Profile', icon: User, shortcut: 'Alt+7' },
];

export default function App() {
  const [appData, setAppData] = useState<VoxsightAppData>(() => localVoxsightRepository.load());
  const [activeView, setActiveView] = useState<NavView>('home');
  const [activeMode, setActiveMode] = useState<VisionMode>('scene');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const camera = useCameraStream(appData.audioSettings.cameraFacing);
  const speech = useSpeechEngine(appData.audioSettings);

  const persistAppData = useCallback((updater: (prev: VoxsightAppData) => VoxsightAppData) => {
    setAppData((prev) => {
      const next = updater(prev);
      localVoxsightRepository.save(next);
      return next;
    });
  }, []);

  const announce = useCallback(
    (message: string, shouldSpeak = false) => {
      setAnnouncement(message);
      if (shouldSpeak) {
        speech.speak(message);
      }
    },
    [speech]
  );

  // Sync accessibility attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = computeRootFontSizePercent(appData.preferences.textScale);
    root.dataset.contrast = appData.preferences.highContrast ? 'high' : 'normal';
    root.dataset.focus = appData.preferences.thickFocusRing ? 'thick' : 'normal';
    root.dataset.motion = appData.preferences.reducedMotion ? 'reduced' : 'default';
  }, [appData.preferences]);

  // Check real server health for Gemini API configuration
  useEffect(() => {
    let active = true;
    void fetchServerHealth().then((status) => {
      if (active) setAiConfigured(status.aiConfigured);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleNavigate = useCallback(
    (view: NavView, mode?: VisionMode) => {
      setActiveView(view);
      setAnalysisError(null);
      if (mode) {
        setActiveMode(mode);
      } else if (view === 'medicine') {
        setActiveMode('medicine');
      } else if (view === 'shopping') {
        setActiveMode('shopping');
      }
      setMobileMenuOpen(false);
      const navLabel = NAV_ITEMS.find((item) => item.id === view)?.label ?? view;
      setAnnouncement(`Opened ${navLabel}.`);
      window.scrollTo({ top: 0, behavior: appData.preferences.reducedMotion ? 'auto' : 'smooth' });
    },
    [appData.preferences.reducedMotion]
  );

  const handleAnalyzeImage = useCallback(
    async (payload: {
      base64: string;
      mimeType: string;
      previewUrl: string;
      sourceLabel: 'Live camera frame' | 'Uploaded photo';
      question?: string;
    }) => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      const modeToUse: VisionMode =
        activeView === 'medicine'
          ? 'medicine'
          : activeView === 'shopping'
            ? 'shopping'
            : activeMode;

      setAnnouncement(`Analyzing ${payload.sourceLabel.toLowerCase()} with ${VISION_MODE_META[modeToUse].label}.`);

      try {
        const result = await analyzeImageWithServer({
          mode: modeToUse,
          imageBase64: payload.base64,
          mimeType: payload.mimeType,
          question: payload.question,
          preferences: {
            verbosity: appData.preferences.verbosity,
            readingPriority: appData.preferences.readingPriority,
            preferredCurrency: appData.preferences.preferredCurrency,
            allergenAlerts: appData.preferences.allergenAlerts,
            describeColors: appData.preferences.describeColors,
          },
        });

        persistAppData((prev) => ({
          ...prev,
          scanHistory: [result, ...prev.scanHistory].slice(0, 30),
          activityLog: [
            createActivityEntry({
              type: 'scan',
              mode: result.mode,
              title: result.title,
              summary: result.spokenSummary,
              source: 'live-ai',
            }),
            ...prev.activityLog,
          ].slice(0, 50),
        }));

        const spoken = formatSpokenResult(result);
        setAnnouncement(spoken);
        speech.speak(spoken);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Visual analysis could not be completed. Please try again.';
        setAnalysisError(message);
        setAnnouncement(`Analysis error: ${message}`);
        speech.speak(message, { force: true });
      } finally {
        setIsAnalyzing(false);
      }
    },
    [activeMode, activeView, appData.preferences, persistAppData, speech]
  );

  const handleVoiceCommand = useCallback(
    (transcript: string) => {
      const intent = parseVoiceCommand(transcript);
      persistAppData((prev) => ({
        ...prev,
        activityLog: [
          createActivityEntry({
            type: 'voice',
            title: `Command: “${transcript}”`,
            summary:
              intent.type === 'navigate'
                ? `Switched to ${NAV_ITEMS.find((i) => i.id === intent.view)?.label ?? intent.view}`
                : intent.type === 'action'
                  ? `Triggered action: ${intent.action.replace(/-/g, ' ')}`
                  : 'Command received. Open camera or upload a photo to ask visual questions.',
            source: 'browser-voice',
          }),
          ...prev.activityLog,
        ].slice(0, 50),
      }));

      if (intent.type === 'navigate') {
        handleNavigate(intent.view, intent.visionMode);
        speech.speak(
          `Opened ${NAV_ITEMS.find((i) => i.id === intent.view)?.label ?? intent.view}.`
        );
      } else if (intent.type === 'action') {
        if (intent.action === 'repeat-audio') {
          if (!speech.repeatLast()) {
            announce('There is no previous spoken instruction to repeat yet.');
          }
        } else if (intent.action === 'stop-audio') {
          speech.stop();
          announce('Audio playback stopped.');
        } else if (intent.action === 'start-camera') {
          void camera.startCamera().then((ok) => {
            announce(ok ? 'Camera started.' : 'Could not start camera.', true);
          });
        } else if (intent.action === 'stop-camera') {
          camera.stopCamera();
          announce('Camera stopped.', true);
        } else if (intent.action === 'read-shopping') {
          const readout = formatShoppingListSpeech(appData.shoppingItems);
          announce(readout);
          speech.speak(readout, { force: true });
        } else if (intent.action === 'capture-analyze') {
          if (camera.isActive) {
            const frame = camera.captureFrame();
            if (frame) {
              void handleAnalyzeImage({
                ...frame,
                sourceLabel: 'Live camera frame',
              });
            }
          } else {
            announce('Camera is currently off. Start the camera or upload a photo first.', true);
          }
        }
      } else if (intent.question) {
        announce(
          `To answer “${intent.question}”, start your camera or upload a photo in the workspace and press Analyze.`,
          true
        );
      }
    },
    [announce, appData.shoppingItems, camera, handleAnalyzeImage, handleNavigate, persistAppData, speech]
  );

  const voice = useVoiceRecognition(handleVoiceCommand);

  // Global keyboard shortcuts (Alt+1..7, Alt+R, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        } else if (speech.isSpeaking) {
          speech.stop();
          setAnnouncement('Audio stopped.');
        }
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const keyLower = e.key.toLowerCase();
        if (keyLower === 'r') {
          e.preventDefault();
          speech.repeatLast();
          return;
        }
        const digit = Number(e.key);
        if (digit >= 1 && digit <= NAV_ITEMS.length) {
          e.preventDefault();
          handleNavigate(NAV_ITEMS[digit - 1].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNavigate, mobileMenuOpen, speech]);

  const handleAddShoppingItem = (item: {
    name: string;
    quantity: string;
    category: string;
    notes: string;
  }) => {
    persistAppData((prev) => ({
      ...prev,
      shoppingItems: [
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...item,
          checked: false,
          isSample: false,
          createdAt: new Date().toISOString(),
        },
        ...prev.shoppingItems,
      ],
      activityLog: [
        createActivityEntry({
          type: 'shopping',
          title: `Added ${item.name}`,
          summary: `${item.quantity} · ${item.category}`,
          source: 'user-action',
        }),
        ...prev.activityLog,
      ].slice(0, 50),
    }));
    announce(`Added ${item.name} to your shopping list.`);
  };

  const handleToggleShoppingItem = (id: string) => {
    persistAppData((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((i) =>
        i.id === id ? { ...i, checked: !i.checked } : i
      ),
    }));
  };

  const handleDeleteShoppingItem = (id: string) => {
    const target = appData.shoppingItems.find((i) => i.id === id);
    persistAppData((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((i) => i.id !== id),
    }));
    if (target) announce(`Removed ${target.name} from shopping list.`);
  };

  const handleClearChecked = () => {
    persistAppData((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((i) => !i.checked),
    }));
    announce('Cleared checked shopping items.');
  };

  const handleUpdatePreferences = (patch: Partial<UserPreferences>) => {
    persistAppData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  };

  const handleUpdateAudioSettings = (patch: Partial<AudioSettings>) => {
    persistAppData((prev) => ({
      ...prev,
      audioSettings: { ...prev.audioSettings, ...patch },
    }));
  };

  const handleUpdateProfile = (patch: Partial<UserProfile>) => {
    persistAppData((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch, isSampleLocalProfile: false },
    }));
  };

  const handleApplyPreset = (
    preset: UserProfile['assistanceProfile'],
    prefPatch: Partial<UserPreferences>
  ) => {
    persistAppData((prev) => ({
      ...prev,
      profile: { ...prev.profile, assistanceProfile: preset },
      preferences: { ...prev.preferences, ...prefPatch },
    }));
  };

  const latestResult = appData.scanHistory[0] ?? null;
  const pendingShoppingCount = appData.shoppingItems.filter((i) => !i.checked).length;
  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#0B101B] text-[#F1F5F9]">
      {/* Skip link for screen reader & keyboard users */}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Polite screen-reader live announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 vx-chrome border-r sticky top-0 h-screen"
      >
        <div className="h-16 px-6 flex items-center border-b vx-divider shrink-0">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="cursor-pointer rounded-lg py-1"
            aria-label="VOXSIGHT Home"
          >
            <VoxsightLogo />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#3B82F6]/20 text-white border border-[#3B82F6]/50'
                    : 'vx-text-secondary hover:bg-[#192338] hover:text-white border border-transparent'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${active ? 'text-[#22D3EE]' : 'vx-text-muted'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t vx-divider space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!speech.repeatLast()) {
                announce('No spoken instruction recorded yet.');
              }
            }}
            disabled={!speech.lastSpokenText}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#131B2C] border border-slate-700/60 flex items-center justify-center gap-2 text-sm font-semibold text-[#F1F5F9] hover:bg-[#192338] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
            <span>Repeat Last Audio</span>
          </button>
          <p className="text-xs vx-text-muted text-center">
            Alt+R repeat · Esc stop speech
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Mobile navigation"
            className="relative z-10 w-72 max-w-[85vw] vx-chrome border-r h-full flex flex-col p-4"
          >
            <div className="flex items-center justify-between pb-4 mb-3 border-b vx-divider">
              <VoxsightLogo compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#F1F5F9] hover:bg-[#192338] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[48px] px-4 rounded-xl flex items-center gap-3 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#3B82F6]/20 text-white border border-[#3B82F6]/50'
                        : 'vx-text-secondary hover:bg-[#192338] hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${active ? 'text-[#22D3EE]' : 'vx-text-muted'}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky top bar (<= 64px, fits mobile 15% cap easily) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 vx-chrome border-b px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 rounded-xl flex items-center justify-center text-[#F1F5F9] hover:bg-[#192338] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="lg:hidden">
              <VoxsightLogo compact />
            </div>
            <p className="hidden lg:block text-sm font-medium vx-text-secondary whitespace-nowrap truncate">
              <span className="vx-text-muted">VOXSIGHT</span>
              <span className="mx-2 vx-text-muted" aria-hidden="true">/</span>
              <span className="text-[#F1F5F9] font-semibold">{activeNavMeta.label}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {speech.isSpeaking ? (
              <button
                type="button"
                onClick={speech.stop}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-red-950/55 border border-red-400/50 text-sm font-semibold text-red-100 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Audio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!speech.repeatLast()) {
                    speech.speak(
                      `You are on ${activeNavMeta.label}. Start your camera or upload a photo to begin.`,
                      { force: true }
                    );
                  }
                }}
                aria-label="Repeat last spoken instruction"
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-[#131B2C] border border-slate-700/60 text-sm font-semibold text-[#F1F5F9] hover:bg-[#192338] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
                <span className="hidden sm:inline">Repeat</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable main workspace */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 focus:outline-none"
        >
          {activeView === 'home' && (
            <HomeView
              greetingName={appData.profile.greetingName}
              camera={camera}
              voice={voice}
              activeMode={activeMode}
              isAnalyzing={isAnalyzing}
              isSpeaking={speech.isSpeaking}
              lastSpokenText={speech.lastSpokenText}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              activityLog={appData.activityLog}
              pendingShoppingCount={pendingShoppingCount}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={handleAnalyzeImage}
              onVoiceCommandSubmit={handleVoiceCommand}
              onNavigate={handleNavigate}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onRepeatLast={() => {
                if (!speech.repeatLast()) announce('Nothing spoken yet.');
              }}
              onStopSpeaking={speech.stop}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'assistant' && (
            <VisualAssistantView
              camera={camera}
              activeMode={activeMode}
              onSelectMode={setActiveMode}
              isAnalyzing={isAnalyzing}
              isSpeaking={speech.isSpeaking}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              scanHistory={appData.scanHistory}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={handleAnalyzeImage}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onStopSpeaking={speech.stop}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'shopping' && (
            <SmartShoppingView
              camera={camera}
              items={appData.shoppingItems}
              allergenAlerts={appData.preferences.allergenAlerts}
              preferredCurrency={appData.preferences.preferredCurrency}
              isAnalyzing={isAnalyzing}
              isSpeaking={speech.isSpeaking}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={handleAnalyzeImage}
              onAddItem={handleAddShoppingItem}
              onToggleItem={handleToggleShoppingItem}
              onDeleteItem={handleDeleteShoppingItem}
              onClearChecked={handleClearChecked}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onStopSpeaking={speech.stop}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'medicine' && (
            <MedicineReaderView
              camera={camera}
              allergenAlerts={appData.preferences.allergenAlerts}
              isAnalyzing={isAnalyzing}
              isSpeaking={speech.isSpeaking}
              aiConfigured={aiConfigured}
              analysisError={analysisError}
              latestResult={latestResult}
              scanHistory={appData.scanHistory}
              onClearError={() => setAnalysisError(null)}
              onAnalyzeImage={handleAnalyzeImage}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onStopSpeaking={speech.stop}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'preferences' && (
            <PreferencesView
              preferences={appData.preferences}
              onUpdatePreferences={handleUpdatePreferences}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              audioSettings={appData.audioSettings}
              speech={speech}
              voiceRecognitionSupported={voice.supported}
              aiConfigured={aiConfigured}
              appData={appData}
              onUpdateAudioSettings={handleUpdateAudioSettings}
              onClearHistory={() => {
                setAppData((prev) => localVoxsightRepository.clearHistory(prev));
                announce('Cleared scan and activity history.');
              }}
              onResetAll={() => {
                setAppData(localVoxsightRepository.resetAll());
                announce('Workspace reset to default local state.');
              }}
              onAnnounce={(msg) => announce(msg)}
            />
          )}

          {activeView === 'profile' && (
            <ProfileView
              profile={appData.profile}
              onUpdateProfile={handleUpdateProfile}
              onApplyPreset={handleApplyPreset}
              onAnnounce={(msg) => announce(msg)}
            />
          )}
        </main>

        <footer className="border-t vx-divider px-4 sm:px-6 lg:px-8 py-5 text-xs vx-text-muted flex flex-wrap items-center justify-between gap-2">
          <span>VOXSIGHT · Accessible Visual Assistant</span>
          <span>Local browser storage active · Firebase Auth & Firestore ready</span>
        </footer>
      </div>
    </div>
  );
}
