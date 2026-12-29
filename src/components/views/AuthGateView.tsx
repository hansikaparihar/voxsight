import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  smoothScrollToId,
  smoothScrollToTop,
  useScrollChoreography,
} from '../../hooks/useScrollReveal';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import type { VoiceListeningState } from '../../hooks/useVoiceRecognition';
import {
  derivePipState,
  parseAuthVoiceCommand,
  validateEmailFormat,
  validatePasswordMatch,
  validatePasswordStrength,
} from '../../utils/voxsightLogic';
import {
  DecorativeSky,
  IllustrationFrame,
  SoundWaveGraphic,
  VOXSIGHT_ART,
} from '../IllustratedGraphics';
import {
  ObsidianProgressCard,
  ScrollProgressBar,
  ScrollReveal,
} from '../MotionPrimitives';
import { FloatingPipHomeButton } from '../FloatingPipHomeButton';
import { PIP_DIALOGUE, PipMascot } from '../PipMascot';
import { VoxsightLogo } from '../VoxsightLogo';

interface AuthGateViewProps {
  speech: UseSpeechEngineReturn;
  voiceSupported: boolean;
  voiceListeningState: VoiceListeningState;
  continuousMode: boolean;
  voiceTranscript: string;
  voiceError: string | null;
  pipAnimations?: boolean;
  nightMode?: boolean;
  onActivateVoice: () => Promise<boolean>;
  onRetryVoice: () => Promise<boolean>;
  onStopVoice: () => void;
  onRegisterVoiceHandler: (handler: ((text: string) => void) | null) => void;
  onEnterLocalMode: () => void;
  onAnnounce: (msg: string, forceSpeak?: boolean) => void;
}

const WELCOME_MESSAGE =
  'Welcome to VOXSIGHT, your personal visual assistant. Activate voice assistance to navigate using your voice.';

export function AuthGateView({
  speech,
  voiceSupported,
  voiceListeningState,
  continuousMode,
  voiceTranscript,
  voiceError,
  pipAnimations = true,
  nightMode = false,
  onActivateVoice,
  onRetryVoice,
  onStopVoice,
  onRegisterVoiceHandler,
  onEnterLocalMode,
  onAnnounce,
}: AuthGateViewProps) {
  const {
    supabaseStatus,
    isPasswordRecovery,
    signIn,
    signUp,
    requestPasswordReset,
    resendVerificationEmail,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);
  const introSpokenRef = useRef(false);
  const scroll = useScrollChoreography();

  useEffect(() => {
    if (introSpokenRef.current) return;
    introSpokenRef.current = true;
    speech.speak(WELCOME_MESSAGE, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchMode = useCallback((nextMode: 'login' | 'signup' | 'forgot') => {
    setMode(nextMode);
    setError(null);
    setMessage(null);
    setCanResendVerification(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, []);

  const speakInstructions = useCallback(() => {
    if (isPasswordRecovery) {
      speech.speak(
        'Enter and confirm your new password using the keyboard, then select Update Password.',
        { force: true }
      );
      return;
    }
    if (!supabaseStatus.configured) {
      speech.speak(
        'Cloud authentication is not configured yet on this server. To test VOXSIGHT right now without an account, select Continue without an account, or say continue in local mode. Say repeat to hear this again.',
        { force: true }
      );
      return;
    }
    if (mode === 'forgot') {
      speech.speak(
        'Password reset mode. Say your email address or enter it manually, then activate Send Reset Link.',
        { force: true }
      );
      return;
    }
    if (mode === 'signup') {
      speech.speak(
        'Create account mode. Enter your name if you like, say or type your email address, then type and confirm a password using your keyboard.',
        { force: true }
      );
      return;
    }
    speech.speak(
      'Please say your email address or enter it manually. Now enter your password using your keyboard — for your safety, passwords are never spoken aloud or stored in voice transcripts. Would you like me to repeat the instructions? You can say login when you are ready.',
      { force: true }
    );
  }, [isPasswordRecovery, mode, speech, supabaseStatus.configured]);

  const handleSubmit = useCallback(
    async (overrideMode?: 'login' | 'signup' | 'forgot') => {
      setError(null);
      setMessage(null);

      if (isPasswordRecovery) {
        const strength = validatePasswordStrength(password);
        if (!strength.valid) {
          setError(strength.error);
          onAnnounce(strength.error, true);
          passwordRef.current?.focus();
          return;
        }
        if (!validatePasswordMatch(password, confirmPassword)) {
          const msg = 'Passwords do not match. Please re-enter both fields.';
          setError(msg);
          onAnnounce(msg, true);
          confirmRef.current?.focus();
          return;
        }
        setSubmitting(true);
        const res = await updatePassword(password);
        setSubmitting(false);
        if (!res.ok) {
          const msg = res.error ?? 'Could not update password.';
          setError(msg);
          onAnnounce(msg, true);
        } else {
          setPassword('');
          setConfirmPassword('');
          setMessage(res.message ?? 'Password updated. You can now use VOXSIGHT.');
          onAnnounce('Your password has been updated.', true);
        }
        return;
      }

      const targetMode = overrideMode ?? mode;

      if (!supabaseStatus.configured) {
        const msg =
          'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real login, or choose Continue without an account for local preview.';
        setError(msg);
        onAnnounce(msg, true);
        return;
      }

      const cleanEmail = email.trim();
      if (!cleanEmail) {
        const msg = 'Please enter or say your email address first.';
        setError(msg);
        onAnnounce(msg, true);
        emailRef.current?.focus();
        return;
      }
      if (!validateEmailFormat(cleanEmail)) {
        const msg = 'Please enter a valid email address, such as name@example.com.';
        setError(msg);
        onAnnounce(msg, true);
        emailRef.current?.focus();
        return;
      }

      if (targetMode === 'forgot') {
        setSubmitting(true);
        const res = await requestPasswordReset(cleanEmail);
        setSubmitting(false);
        if (!res.ok) {
          const msg = res.error ?? 'Could not send reset email.';
          setError(msg);
          onAnnounce(msg, true);
        } else {
          const msg =
            res.message ?? 'If that email is registered, a password reset link has been sent.';
          setMessage(msg);
          onAnnounce(msg, true);
        }
        return;
      }

      if (!password) {
        const msg =
          'Now enter your password manually using the password field. Say login when ready.';
        setError(msg);
        onAnnounce(msg, true);
        passwordRef.current?.focus();
        return;
      }

      if (targetMode === 'signup') {
        const strength = validatePasswordStrength(password);
        if (!strength.valid) {
          setError(strength.error);
          onAnnounce(strength.error, true);
          passwordRef.current?.focus();
          return;
        }
        if (!validatePasswordMatch(password, confirmPassword)) {
          const msg = 'Passwords do not match. Please enter the same password in both fields.';
          setError(msg);
          onAnnounce(msg, true);
          confirmRef.current?.focus();
          return;
        }
      }

      setSubmitting(true);
      try {
        if (targetMode === 'login') {
          const res = await signIn(cleanEmail, password);
          if (!res.ok) {
            const msg = res.error ?? 'Incorrect login details.';
            setError(msg);
            setCanResendVerification(Boolean(res.needsEmailConfirmation));
            onAnnounce(msg, true);
          } else {
            setPassword('');
            setCanResendVerification(false);
            onAnnounce('Login successful. Opening VOXSIGHT.', true);
          }
        } else {
          const res = await signUp(cleanEmail, password, fullName);
          if (!res.ok) {
            const msg = res.error ?? 'Could not create account.';
            setError(msg);
            onAnnounce(msg, true);
          } else {
            setPassword('');
            setConfirmPassword('');
            if (res.needsEmailConfirmation) {
              const msg =
                res.message ??
                'Account created. Please check your email inbox to confirm your address before logging in.';
              setMessage(msg);
              setCanResendVerification(true);
              onAnnounce(msg, true);
            } else {
              setCanResendVerification(false);
              onAnnounce('Account created and signed in. Opening VOXSIGHT.', true);
            }
          }
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      confirmPassword,
      email,
      fullName,
      isPasswordRecovery,
      mode,
      onAnnounce,
      password,
      requestPasswordReset,
      signIn,
      signUp,
      supabaseStatus.configured,
      updatePassword,
    ]
  );

  // Voice-command dispatcher scoped to the authentication screen
  useEffect(() => {
    const handler = (rawTranscript: string) => {
      const intent = parseAuthVoiceCommand(rawTranscript);
      switch (intent.type) {
        case 'password-blocked':
          onAnnounce(
            'For your privacy, please do not speak your password aloud. Type it safely into the password box instead.',
            true
          );
          passwordRef.current?.focus();
          break;
        case 'stop-listening':
          onStopVoice();
          onAnnounce('Voice listening stopped.', true);
          break;
        case 'repeat':
          speakInstructions();
          break;
        case 'forgot':
          switchMode('forgot');
          onAnnounce('Switched to forgot password. Say or enter your email address.', true);
          break;
        case 'signup':
          switchMode('signup');
          onAnnounce(
            'Switched to create account. Enter your email address, then type and confirm a password.',
            true
          );
          break;
        case 'go-login':
          switchMode('login');
          onAnnounce('Switched to log in. Say your email address or enter it manually.', true);
          break;
        case 'clear-email':
          setEmail('');
          onAnnounce('Email cleared. Please say or enter your email address.', true);
          emailRef.current?.focus();
          break;
        case 'local-mode':
          if (!supabaseStatus.configured) {
            onAnnounce('Continuing in local mode without an account.', true);
            onEnterLocalMode();
          } else {
            onAnnounce('Please sign in with your VOXSIGHT account to continue.', true);
          }
          break;
        case 'login':
          if (mode !== 'login') switchMode('login');
          void handleSubmit('login');
          break;
        case 'email':
          setEmail(intent.value);
          onAnnounce(
            `Email set to ${intent.value}. Now enter your password manually. You can say login when you are ready.`,
            true
          );
          passwordRef.current?.focus();
          break;
        case 'unknown':
          onAnnounce(
            'I did not catch a command. Say your email address, log in, create an account, go to signup, go to login, forgot password, repeat, or stop listening.',
            true
          );
          break;
      }
    };

    onRegisterVoiceHandler(handler);
    return () => onRegisterVoiceHandler(null);
  }, [
    handleSubmit,
    mode,
    onAnnounce,
    onEnterLocalMode,
    onRegisterVoiceHandler,
    onStopVoice,
    speakInstructions,
    supabaseStatus.configured,
    switchMode,
  ]);

  const handleActivateMicClick = async () => {
    if (continuousMode) {
      onStopVoice();
      onAnnounce('Voice listening stopped.', true);
      return;
    }
    const ok = await onActivateVoice();
    if (ok) {
      speakInstructions();
    } else {
      onAnnounce(
        'Voice input could not be started. You can still use your keyboard to enter email and password.',
        true
      );
    }
  };

  const pipState = derivePipState({
    isError: Boolean(error || voiceError),
    isThinking: submitting || voiceListeningState === 'requesting-permission',
    isListening: voiceListeningState === 'listening' || continuousMode,
    isSpeaking: speech.isSpeaking || voiceListeningState === 'speaking',
    isSuccess: Boolean(message),
  });

  const pipLine =
    pipState === 'error'
      ? PIP_DIALOGUE.error
      : pipState === 'thinking'
        ? PIP_DIALOGUE.thinking
        : pipState === 'listening'
          ? PIP_DIALOGUE.listening
          : pipState === 'success'
            ? 'All set! Check your inbox or continue below.'
            : nightMode
              ? PIP_DIALOGUE.nightIdle
              : PIP_DIALOGUE.idle;

  const stateText =
    voiceListeningState === 'listening'
      ? 'Listening for voice commands'
      : voiceListeningState === 'requesting-permission'
        ? 'Requesting microphone permission...'
        : voiceListeningState === 'speaking' || speech.isSpeaking
          ? 'Speaking guidance...'
          : voiceListeningState === 'unsupported'
            ? 'Voice dictation unavailable — keyboard ready'
            : voiceListeningState === 'denied'
              ? 'Microphone permission denied'
              : 'Voice assistance is off';

  return (
    <div className="relative min-h-screen vx-paper-canvas text-[#17161C] flex flex-col overflow-x-clip">
      <ScrollProgressBar nightMode={nightMode} />
      <DecorativeSky density="normal" nightMode={nightMode} />

      <a href="#auth-main" className="skip-link">
        Skip to login form
      </a>

      <header
        className={`sticky top-0 z-30 vx-chrome border-b vx-divider px-4 sm:px-8 h-16 flex items-center justify-between gap-3 ${
          scroll.isScrolled ? 'vx-chrome-scrolled' : ''
        }`}
      >
        <VoxsightLogo nightMode={nightMode} />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => smoothScrollToId('explore-voxsight')}
            className="hidden md:inline-flex items-center min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-semibold vx-text-secondary hover:text-[#17161C] hover:bg-[#FFFFFF]/80 cursor-pointer whitespace-nowrap vx-btn-press"
          >
            Explore features
          </button>
          <button
            type="button"
            onClick={() => speech.speak(WELCOME_MESSAGE, { force: true })}
            aria-label="Play welcome message"
            className="vx-btn-press inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 rounded-full bg-[#FFFFFF] border border-[#E8E2EC] text-xs sm:text-sm font-semibold text-[#17161C] hover:bg-[#F3EFF6] cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Volume2 className="w-4 h-4 text-[#4A4654] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Play Welcome</span>
          </button>
          {speech.isSpeaking && (
            <button
              type="button"
              onClick={speech.stop}
              aria-label="Stop speaking"
              className="vx-popup-enter vx-btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#FDEBEC] border border-[#F0C0C0] text-xs sm:text-sm font-semibold text-[#8F2D32] cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}
        </div>
      </header>

      <main
        id="auth-main"
        className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-16 space-y-14 sm:space-y-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-start">
        {/* Left: Editorial Hero + Frog Pip + Voice Assistance */}
        <section aria-labelledby="welcome-auth-heading" className="lg:col-span-6 space-y-5 vx-page-enter">
          <div className="space-y-2.5">
            <h1
              id="welcome-auth-heading"
              className="text-[clamp(2.1rem,3.8vw,3rem)] font-bold tracking-[-0.03em] text-[#17161C] leading-[1.08]"
            >
              See the world in your own way.
            </h1>
            <p className="text-base sm:text-[17px] vx-text-secondary leading-relaxed max-w-xl">
              Everyday assistance, designed around you.
            </p>
          </div>

          {/* Fluid Editorial Hero Illustration + Frog Pip */}
          <div className="relative rounded-[28px] overflow-hidden vx-surface">
            <IllustrationFrame
              src={VOXSIGHT_ART.heroWorld}
              alt="Sunlit apartment windowsill at golden hour with a matte ceramic coffee mug, tortoiseshell glasses, and potted olive plant beside sheer linen curtains"
              className="w-full h-[215px] sm:h-[260px] vx-art-surface flex items-center justify-center"
              imgClassName={
                nightMode
                  ? 'w-full h-full object-cover object-center brightness-[0.80] sepia-[0.14] contrast-[0.96]'
                  : 'w-full h-full object-cover object-center'
              }
            />
            <div className="px-5 py-3.5 flex items-center gap-3.5 bg-[#FFFFFF]">
              <PipMascot
                state={pipState}
                size="sm"
                animate={pipAnimations}
                nightMode={nightMode}
                label={`Pip frog companion feeling ${pipState}${nightMode ? ' in Night Mode' : ''}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#565D41]">
                  {nightMode ? 'Pip · Night Mode guide' : 'Pip · Your companion'}
                </p>
                <p className="text-sm sm:text-[15px] font-medium text-[#39483B] leading-snug">
                  “{pipLine}”
                </p>
              </div>
              <SoundWaveGraphic
                active={voiceListeningState === 'listening' || speech.isSpeaking}
                tone={nightMode ? 'gold' : voiceListeningState === 'listening' ? 'olive' : 'sage'}
                className="hidden sm:inline-flex shrink-0"
              />
            </div>
          </div>

          {/* Flowing Borderless Voice Assistance Panel */}
          <div className="vx-surface-soft rounded-[28px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium vx-text-muted">Voice status</p>
                <p className="text-sm font-semibold text-[#39483B] mt-0.5">{stateText}</p>
              </div>
              <SoundWaveGraphic
                active={voiceListeningState === 'listening' || speech.isSpeaking}
                tone={continuousMode ? 'sage' : 'olive'}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleActivateMicClick()}
                aria-pressed={continuousMode}
                className={`vx-btn-press flex-1 min-w-[210px] min-h-[52px] px-5 rounded-full flex items-center justify-center gap-2.5 text-[15px] font-semibold cursor-pointer ${
                  continuousMode
                    ? 'bg-[#39483B] text-[#FAF7F0] hover:bg-[#2D392F]'
                    : 'vx-mic-butter'
                }`}
              >
                {continuousMode ? (
                  <>
                    <MicOff className="w-5 h-5" aria-hidden="true" />
                    <span>Stop Voice Assistance</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" aria-hidden="true" />
                    <span>Activate Voice Assistance</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={speakInstructions}
                className="vx-btn-press inline-flex items-center gap-2 min-h-[52px] px-5 rounded-full bg-[#FFFFFF] text-sm font-semibold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
                <span>Repeat</span>
              </button>
            </div>

            {!voiceSupported && (
              <p className="text-sm text-[#5B4917] leading-relaxed">
                Your browser does not support continuous speech recognition. You can use screen
                readers and keyboard input directly on the form.
              </p>
            )}

            {voiceTranscript && (
              <div className="rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] p-3.5">
                <p className="text-xs font-bold text-[#2D392F]">Heard</p>
                <p className="text-sm text-[#40392F] mt-0.5">{voiceTranscript}</p>
              </div>
            )}

            {voiceError && (
              <div
                role="alert"
                className="text-sm text-[#5B4917] bg-[#F9F2DC] border border-[#DEC981] rounded-2xl p-3.5 space-y-2"
              >
                <p>{voiceError}</p>
                {voiceSupported && (
                  <button
                    type="button"
                    onClick={() => void onRetryVoice()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#D7B55B] text-xs font-bold text-[#5B4917] hover:bg-[#FAF0D0] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Microphone</span>
                  </button>
                )}
              </div>
            )}

            <div className="pt-3 border-t vx-divider space-y-1 text-sm vx-text-muted">
              <p className="font-bold vx-text-secondary">Voice commands on this screen</p>
              <p>
                Say your email (e.g. “name at gmail dot com”), “log in”, “create an account”, “go
                to signup”, “go to login”, “forgot password”, or “repeat”.
              </p>
            </div>
          </div>
        </section>

        {/* Right: Pillowy White Auth Card */}
        <section
          aria-labelledby="auth-form-heading"
          className="lg:col-span-6 vx-surface vx-stagger-2 rounded-[30px] p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="auth-form-heading" className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#17161C]">
                {isPasswordRecovery
                  ? 'Set a new password'
                  : mode === 'login'
                    ? 'Log in to VOXSIGHT'
                    : mode === 'signup'
                      ? 'Create your account'
                      : 'Reset your password'}
              </h2>
              <p className="text-sm vx-text-muted mt-1">
                Passwords are never spoken aloud or stored in voice transcripts.
              </p>
            </div>
            {supabaseStatus.configured ? (
              <ShieldCheck className="w-5 h-5 text-[#17161C] shrink-0 mt-1" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#72451A] shrink-0 mt-1" aria-hidden="true" />
            )}
          </div>

          {!supabaseStatus.configured && (
            <div
              role="note"
              className="vx-popup-enter rounded-2xl bg-[#FCF0E2] border border-[#ECCEA8] p-4 space-y-2 text-sm text-[#72451A] leading-relaxed"
            >
              <p className="font-bold">Supabase authentication is not configured yet</p>
              <p>
                VOXSIGHT does not simulate email/password logins. To enable real accounts and sync,
                add{' '}
                <code className="font-mono text-xs bg-white/85 border border-[#ECCEA8] px-1.5 py-0.5 rounded">
                  VITE_SUPABASE_URL
                </code>{' '}
                {supabaseStatus.urlPresent && !supabaseStatus.urlValid
                  ? '(invalid URL format — must start with https://)'
                  : supabaseStatus.urlPresent
                    ? '(set)'
                    : '(missing)'}{' '}
                and{' '}
                <code className="font-mono text-xs bg-white/85 border border-[#ECCEA8] px-1.5 py-0.5 rounded">
                  VITE_SUPABASE_ANON_KEY
                </code>{' '}
                {supabaseStatus.anonKeyPresent ? '(set)' : '(missing)'} to your environment
                variables, restart the server, and run{' '}
                <code className="font-mono text-xs bg-white/85 border border-[#ECCEA8] px-1.5 py-0.5 rounded">
                  supabase/schema.sql
                </code>
                .
              </p>
            </div>
          )}

          {!isPasswordRecovery && (
            <div
              role="tablist"
              aria-label="Account options"
              className="grid grid-cols-3 gap-1.5 p-1.5 rounded-full bg-[#F3EFF6]"
            >
              {(
                [
                  ['login', 'Log In'],
                  ['signup', 'Sign Up'],
                  ['forgot', 'Forgot'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab}
                  onClick={() => switchMode(tab)}
                  className={`vx-btn-press min-h-[42px] rounded-full text-sm font-semibold cursor-pointer ${
                    mode === tab
                      ? 'bg-[#17161C] text-white shadow-sm'
                      : 'vx-text-secondary hover:text-[#17161C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <form
            key={isPasswordRecovery ? 'recovery' : mode}
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
            className="vx-popup-enter space-y-4"
            autoComplete="on"
            noValidate
          >
            {!isPasswordRecovery && mode === 'signup' && (
              <div>
                <label
                  htmlFor="gate-fullname"
                  className="block text-sm font-semibold vx-text-secondary mb-1.5"
                >
                  Full name (optional)
                </label>
                <input
                  id="gate-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="How should Pip greet you?"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5F9] border border-[#E6DFEC] text-base text-[#40392F] placeholder:text-[#7E7566]"
                />
              </div>
            )}

            {!isPasswordRecovery && (
              <div>
                <label
                  htmlFor="gate-email"
                  className="block text-sm font-semibold vx-text-secondary mb-1.5"
                >
                  Email address
                </label>
                <input
                  ref={emailRef}
                  id="gate-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F7F5F9] border border-[#E6DFEC] text-base text-[#40392F] placeholder:text-[#7E7566]"
                />
              </div>
            )}

            {(isPasswordRecovery || mode !== 'forgot') && (
              <div>
                <label
                  htmlFor="gate-password"
                  className="block text-sm font-semibold vx-text-secondary mb-1.5"
                >
                  {isPasswordRecovery ? 'New password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id="gate-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'login' && !isPasswordRecovery ? 'current-password' : 'new-password'
                    }
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => {
                      if (continuousMode) {
                        onStopVoice();
                        onAnnounce('Voice listening paused while entering your password.', true);
                      }
                    }}
                    placeholder={
                      isPasswordRecovery || mode === 'signup'
                        ? 'Min 8 characters with letters & numbers'
                        : 'Enter your password'
                    }
                    className="w-full min-h-[48px] pl-4 pr-12 rounded-2xl bg-[#F7F5F9] border border-[#E6DFEC] text-base text-[#40392F] placeholder:text-[#7E7566]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center vx-text-secondary hover:bg-[#EFE8DB] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(isPasswordRecovery || mode === 'signup') && (
              <div>
                <label
                  htmlFor="gate-confirm-password"
                  className="block text-sm font-semibold vx-text-secondary mb-1.5"
                >
                  Confirm password
                </label>
                <div className="relative">
                  <input
                    ref={confirmRef}
                    id="gate-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full min-h-[48px] pl-4 pr-12 rounded-2xl bg-[#F7F5F9] border border-[#E6DFEC] text-base text-[#40392F] placeholder:text-[#7E7566]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    aria-pressed={showConfirmPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center vx-text-secondary hover:bg-[#EFE8DB] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-sm font-medium text-[#843D2D] bg-[#FAEEEA] border border-[#D9AB9F] rounded-2xl p-3.5 leading-snug"
              >
                {error}
              </p>
            )}

            {message && (
              <div
                role="status"
                className="text-sm font-medium text-[#2D392F] bg-[#EEF2E9] border border-[#B8C5A8] rounded-2xl p-3.5 flex items-start gap-2.5 leading-snug"
              >
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5 text-[#39483B]"
                  aria-hidden="true"
                />
                <span>{message}</span>
              </div>
            )}

            {canResendVerification && !isPasswordRecovery && supabaseStatus.configured && (
              <button
                type="button"
                disabled={resendingVerification || !email.trim()}
                onClick={() => {
                  setResendingVerification(true);
                  setError(null);
                  void resendVerificationEmail(email.trim()).then((res) => {
                    setResendingVerification(false);
                    if (!res.ok) {
                      const msg = res.error ?? 'Could not resend verification email.';
                      setError(msg);
                      onAnnounce(msg, true);
                    } else {
                      const msg = res.message ?? 'Verification email sent.';
                      setMessage(msg);
                      onAnnounce(msg, true);
                    }
                  });
                }}
                className="w-full min-h-[42px] px-4 rounded-2xl bg-[#F8EEE8] border border-[#D9B29E] text-sm font-bold text-[#8A4F36] hover:bg-[#DCEAF7] disabled:opacity-50 cursor-pointer"
              >
                {resendingVerification
                  ? 'Sending verification email...'
                  : 'Resend verification email'}
              </button>
            )}

            <button
              type="submit"
              disabled={submitting || (!supabaseStatus.configured && !isPasswordRecovery)}
              className="vx-btn-press w-full min-h-[52px] px-5 rounded-full bg-[#17161C] text-white text-[15px] font-semibold hover:bg-[#2B2934] disabled:bg-[#EEE9F2] disabled:text-[#676273] disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Please wait...'
                  : isPasswordRecovery
                    ? 'Update Password'
                    : mode === 'login'
                      ? 'Log In'
                      : mode === 'signup'
                        ? 'Create Account'
                        : 'Send Reset Link'}
              </span>
            </button>

            {isPasswordRecovery && (
              <button
                type="button"
                onClick={clearPasswordRecovery}
                className="w-full min-h-[42px] text-sm font-semibold text-[#4A4654] hover:underline cursor-pointer"
              >
                Back to log in
              </button>
            )}
          </form>

          {!isPasswordRecovery && !supabaseStatus.configured && (
            <div className="pt-4 border-t vx-divider space-y-2.5">
              <p className="text-xs vx-text-muted leading-relaxed">
                Unauthenticated preview option: explores onboarding, voice commands, and camera
                analysis locally without simulating an account login.
              </p>
              <button
                type="button"
                onClick={onEnterLocalMode}
                className="vx-btn-press w-full min-h-[46px] px-4 rounded-full bg-[#F3EFF6] border border-[#E6DFEC] text-sm font-semibold text-[#17161C] hover:bg-[#E8E0FA] cursor-pointer"
              >
                Continue without an account (Local mode)
              </button>
            </div>
          )}
        </section>
        </div>

        {/* Scroll-Revealed Feature Showcase (demonstrating smooth TypeScript scroll & pop-up choreography) */}
        <section
          id="explore-voxsight"
          aria-labelledby="explore-heading"
          className="vx-cv-auto space-y-6 pt-4 scroll-mt-24"
        >
          <ScrollReveal variant="rise" className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2
                id="explore-heading"
                className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#17161C]"
              >
                Designed for calm everyday clarity
              </h2>
              <p className="text-sm sm:text-base vx-text-secondary mt-1.5 max-w-2xl">
                Switch effortlessly between live camera guidance, reading, smart shopping, and cautious Night Mode by touch or voice.
              </p>
            </div>
            <p className="text-xs sm:text-sm font-medium vx-text-muted shrink-0">
              English & हिंदी supported
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <ScrollReveal variant="scale" delayIndex={0} className="lg:col-span-5 flex">
              <ObsidianProgressCard
                title="Built for voice-first flow"
                centerValue="6"
                centerLabel="modes"
                percent={100}
                stats={[
                  { label: 'Live camera guidance', value: 'Ready' },
                  { label: 'Languages supported', value: 2 },
                  { label: 'Night Mode safety', value: 'Active' },
                ]}
                className="w-full flex flex-col justify-between"
              />
            </ScrollReveal>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  title: 'Everyday vision',
                  desc: 'Describe surroundings and objects calmly by voice.',
                  art: VOXSIGHT_ART.everyday,
                  alt: 'Editorial photograph of reading glasses, brass keys, fluted water glass, and eucalyptus on sunlit oak',
                  metaColor: 'text-[#5C310F]',
                  metaLabel: 'Scene guidance',
                  cardBg: 'bg-[#FCE4CC]',
                  cardShape: 'rounded-t-[42px] rounded-b-[20px]',
                  imgShape: 'rounded-t-[32px] rounded-b-[14px]',
                },
                {
                  title: 'Read anything',
                  desc: 'Hear labels, mail, menus, and expiry dates aloud.',
                  art: VOXSIGHT_ART.reading,
                  alt: 'Natural-light photograph of an open printed linen book, brass lamp, and magnifying glass',
                  metaColor: 'text-[#6A232D]',
                  metaLabel: 'Text reader',
                  cardBg: 'bg-[#F7D7DC]',
                  cardShape: 'rounded-tl-[36px] rounded-br-[36px] rounded-tr-[16px] rounded-bl-[16px]',
                  imgShape: 'rounded-tl-[26px] rounded-br-[26px] rounded-tr-[10px] rounded-bl-[10px]',
                },
                {
                  title: 'Smart shopping',
                  desc: 'Compare packs, check colours, and spot INR prices.',
                  art: VOXSIGHT_ART.shopping,
                  alt: 'Kitchen counter photograph with a sage woven tote bag of greens, glass lentil and oat jars, and kraft bag',
                  metaColor: 'text-[#311F5B]',
                  metaLabel: 'Shopping list',
                  cardBg: 'bg-[#E3D8F8]',
                  cardShape: 'rounded-[26px]',
                  imgShape: 'rounded-full',
                },
                {
                  title: 'Night Mode',
                  desc: 'Cautious low-light notes with quick flashlight access.',
                  art: VOXSIGHT_ART.list,
                  alt: 'Warm editorial photograph of an open checklist notebook, sage pencil, and stoneware espresso cup',
                  metaColor: 'text-[#243616]',
                  metaLabel: 'Low-light mode',
                  cardBg: 'bg-[#DCE8C8]',
                  cardShape: 'rounded-[24px] rounded-tr-[42px]',
                  imgShape: 'rounded-[16px] rounded-tr-[30px]',
                },
              ].map((item, idx) => (
                <ScrollReveal key={item.title} variant="pop" delayIndex={idx + 1} className="flex">
                  <article
                    className={`vx-card-interactive p-4 flex items-center gap-4 w-full ${item.cardBg} ${item.cardShape}`}
                  >
                    <IllustrationFrame
                      src={item.art}
                      alt={item.alt}
                      className={`w-20 h-20 shrink-0 shadow-xs ${item.imgShape}`}
                      imgClassName="w-full h-full object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className={`text-[11px] font-semibold ${item.metaColor}`}>
                        {item.metaLabel}
                      </p>
                      <h3 className="text-[15px] font-bold text-[#17161C]">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] vx-text-secondary leading-snug">
                        {item.desc}
                      </p>
                    </div>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>
      </main>

      <FloatingPipHomeButton
        nightMode={nightMode}
        animate={pipAnimations}
        pipState={pipState}
        label="Tap Pip to play a frog sound and return to the top of home"
        onGoHome={() => {
          smoothScrollToTop();
          onAnnounce('Ribbit! Back at the top of VOXSIGHT.', false);
        }}
      />
    </div>
  );
}
