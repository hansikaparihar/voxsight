import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import type { AppLanguage } from '../../utils/i18n';
import {
  validateEmailFormat,
  validatePasswordMatch,
  validatePasswordStrength,
  type UserProfile,
} from '../../utils/voxsightLogic';
import { PipMascot } from '../PipMascot';

interface AccountViewProps {
  profile: UserProfile;
  language: AppLanguage;
  pipAnimations?: boolean;
  syncStatusMessage: string | null;
  onUpdateProfile: (patch: Partial<UserProfile>, spokenNote?: string) => void;
  onApplyPreset: (preset: UserProfile['assistanceProfile']) => void;
  onOpenOnboarding: () => void;
  onRequestLogout: () => void;
  onAnnounce: (msg: string) => void;
}

const PRESETS: Array<{
  id: UserProfile['assistanceProfile'];
  title: string;
  summary: string;
}> = [
  {
    id: 'screen-reader',
    title: 'Screen-reader first',
    summary: 'Auto-speak on, concise summaries, safety priority, thick focus outline.',
  },
  {
    id: 'low-vision',
    title: 'Low-vision boost',
    summary: '125% text scale, high contrast, thick focus outline, slower 0.9× speech.',
  },
  {
    id: 'balanced',
    title: 'Balanced everyday',
    summary: '100% text scale, detailed descriptions, natural 1.0× speech speed.',
  },
];

export function AccountView({
  profile,
  language,
  pipAnimations = true,
  syncStatusMessage,
  onUpdateProfile,
  onApplyPreset,
  onOpenOnboarding,
  onRequestLogout,
  onAnnounce,
}: AccountViewProps) {
  const isHi = language === 'hi';
  const { user, loading: authLoading, supabaseStatus, signIn, signUp } = useAuth();

  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [fullNameDraft, setFullNameDraft] = useState(profile.fullName ?? '');
  const [nameDraft, setNameDraft] = useState(profile.preferredName);
  const [emNameDraft, setEmNameDraft] = useState(profile.emergencyContactName);
  const [emPhoneDraft, setEmPhoneDraft] = useState(profile.emergencyContactPhone);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);

    if (!supabaseStatus.configured) {
      setAuthError(
        'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real accounts.'
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!validateEmailFormat(cleanEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    if (authTab === 'signup') {
      const strength = validatePasswordStrength(password);
      if (!strength.valid) {
        setAuthError(strength.error);
        return;
      }
      if (!validatePasswordMatch(password, confirmPassword)) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (authTab === 'login') {
        const res = await signIn(cleanEmail, password);
        if (!res.ok) {
          setAuthError(res.error ?? 'Sign in failed.');
          onAnnounce('Sign in failed. Please check your credentials.');
        } else {
          setPassword('');
          setAuthMessage('Signed in successfully. Syncing your preferences.');
          onAnnounce('Signed in to your VOXSIGHT account.');
        }
      } else {
        const res = await signUp(cleanEmail, password, fullNameDraft);
        if (!res.ok) {
          setAuthError(res.error ?? 'Account creation failed.');
          onAnnounce('Account creation failed.');
        } else {
          setPassword('');
          setConfirmPassword('');
          setAuthMessage(
            res.message ?? 'Account created. Check your email inbox to confirm your address.'
          );
          onAnnounce(
            res.needsEmailConfirmation
              ? 'Account created. Check your email to confirm your address.'
              : 'Account created and signed in.'
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(
      {
        fullName: fullNameDraft.trim(),
        preferredName: nameDraft.trim(),
        emergencyContactName: emNameDraft.trim(),
        emergencyContactPhone: emPhoneDraft.trim(),
      },
      isHi ? 'प्रोफ़ाइल सहेजी गई।' : 'Profile details saved.'
    );
  };

  return (
    <div className="space-y-6">
      <section className="vx-surface rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <PipMascot
            state="idle"
            size="md"
            animate={pipAnimations}
            label="Pip companion on your profile"
          />
          <div>
            <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-extrabold text-[#39483B]">
              {isHi ? 'खाता और प्रोफ़ाइल' : 'Account & Profile'}
            </h1>
            <p className="mt-1 text-base vx-text-secondary max-w-2xl leading-relaxed">
              {isHi
                ? 'अपनी व्यक्तिगत प्रोफ़ाइल संपादित करें, Pip के साथ सेटअप शुरू करें या Supabase खाते से सिंक करें।'
                : 'Manage your personal profile, re-run Pip’s guided setup, or sync across devices with Supabase Auth.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenOnboarding}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-auto"
        >
          <Sparkles className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
          <span>{profile.onboardingCompleted ? 'Re-run Onboarding' : 'Start Onboarding'}</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Real Supabase Auth panel */}
        <section
          aria-labelledby="auth-heading"
          className="lg:col-span-6 vx-surface rounded-3xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="auth-heading" className="text-lg font-extrabold text-[#39483B]">
                Cloud authentication (Supabase)
              </h2>
              <p className="text-sm vx-text-muted mt-0.5">
                Passwords are never spoken aloud, stored locally, or saved in transcripts.
              </p>
            </div>
            {supabaseStatus.configured ? (
              <ShieldCheck className="w-5 h-5 text-[#39483B] shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#5B4917] shrink-0" aria-hidden="true" />
            )}
          </div>

          {!supabaseStatus.configured ? (
            <div
              role="note"
              className="rounded-2xl bg-[#F9F2DC] border border-[#DEC981] p-4 space-y-3"
            >
              <p className="text-sm font-bold text-[#5B4917]">
                Supabase authentication is not configured yet
              </p>
              <p className="text-sm text-[#5B4917] leading-relaxed">
                VOXSIGHT does not simulate logins. Add your Supabase environment variables and run{' '}
                <code className="font-mono text-xs bg-white/85 border border-[#DEC981] px-1.5 py-0.5 rounded">
                  supabase/schema.sql
                </code>{' '}
                to enable real accounts and sync.
              </p>
            </div>
          ) : authLoading ? (
            <p className="text-sm vx-text-muted py-4">Checking authentication session...</p>
          ) : user?.email ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] p-4 flex items-start gap-3">
                <UserCheck className="w-5 h-5 text-[#39483B] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#2D392F]">Signed in as</p>
                  <p className="text-base font-extrabold text-[#39483B] break-all">{user.email}</p>
                  <p className="text-xs vx-text-secondary mt-0.5">
                    {user.email_confirmed_at
                      ? 'Email verified'
                      : 'Email verification pending — check your inbox'}
                  </p>
                  {syncStatusMessage && (
                    <p className="text-xs font-semibold text-[#2D392F] mt-1.5">
                      {syncStatusMessage}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onRequestLogout}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#FAEEEA] border border-[#D9AB9F] text-sm font-bold text-[#843D2D] hover:bg-[#F7DFE3] cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="inline-flex p-1 rounded-2xl bg-[#EFE8DA] border border-[#E1D8C8]"
              >
                {(
                  [
                    ['login', 'Log In'],
                    ['signup', 'Sign Up'],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={authTab === tab}
                    onClick={() => {
                      setAuthTab(tab);
                      setAuthError(null);
                      setAuthMessage(null);
                    }}
                    className={`min-h-[38px] px-4 rounded-xl text-sm font-bold cursor-pointer ${
                      authTab === tab
                        ? 'bg-[#FFFFFF] text-[#39483B] border border-[#E1D8C8] shadow-xs'
                        : 'vx-text-secondary hover:text-[#39483B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3.5" autoComplete="on" noValidate>
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-sm font-semibold vx-text-secondary mb-1"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-semibold vx-text-secondary mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        authTab === 'signup' ? 'Min 8 chars, letters & numbers' : 'Enter password'
                      }
                      className="w-full min-h-[46px] pl-3.5 pr-12 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center vx-text-secondary hover:bg-[#EFE8DB] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {authTab === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-sm font-semibold vx-text-secondary mb-1"
                    >
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
                    />
                  </div>
                )}

                {authError && (
                  <p
                    role="alert"
                    className="text-sm text-[#843D2D] bg-[#FAEEEA] border border-[#D9AB9F] rounded-2xl p-3"
                  >
                    {authError}
                  </p>
                )}

                {authMessage && (
                  <p
                    role="status"
                    className="text-sm text-[#2D392F] bg-[#EEF2E9] border border-[#B8C5A8] rounded-2xl p-3 flex items-start gap-2"
                  >
                    <CheckCircle2
                      className="w-4 h-4 shrink-0 mt-0.5 text-[#39483B]"
                      aria-hidden="true"
                    />
                    <span>{authMessage}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] px-5 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] disabled:opacity-55 cursor-pointer"
                >
                  {submitting
                    ? 'Please wait...'
                    : authTab === 'login'
                      ? 'Log In'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          )}
        </section>

        {/* Personal Profile & Presets */}
        <section
          aria-labelledby="profile-heading"
          className="lg:col-span-6 vx-surface rounded-3xl p-6 space-y-5"
        >
          <div>
            <h2 id="profile-heading" className="text-lg font-extrabold text-[#39483B]">
              Personal profile
            </h2>
            <p className="text-sm vx-text-muted mt-0.5">
              Saved locally and automatically synced to your Supabase profile when signed in.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="profile-fullname"
                  className="block text-sm font-semibold vx-text-secondary mb-1"
                >
                  Full name
                </label>
                <input
                  id="profile-fullname"
                  type="text"
                  value={fullNameDraft}
                  onChange={(e) => setFullNameDraft(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-sm font-semibold vx-text-secondary mb-1"
                >
                  Preferred name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="e.g. Asha"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F] placeholder:text-[#7E7566]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="em-name"
                  className="block text-sm font-semibold vx-text-secondary mb-1"
                >
                  Emergency contact name (optional)
                </label>
                <input
                  id="em-name"
                  type="text"
                  value={emNameDraft}
                  onChange={(e) => setEmNameDraft(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
                />
              </div>
              <div>
                <label
                  htmlFor="em-phone"
                  className="block text-sm font-semibold vx-text-secondary mb-1"
                >
                  Emergency phone (local only)
                </label>
                <input
                  id="em-phone"
                  type="tel"
                  value={emPhoneDraft}
                  onChange={(e) => setEmPhoneDraft(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] tabular-nums placeholder:text-[#7E7566]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer"
            >
              Save Profile
            </button>
          </form>

          <div className="pt-4 border-t vx-divider space-y-3">
            <h3 className="text-sm font-extrabold text-[#39483B]">Quick accessibility presets</h3>
            <div className="grid grid-cols-1 gap-2.5">
              {PRESETS.map((preset) => {
                const active = profile.assistanceProfile === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    aria-pressed={active}
                    className={`text-left p-3.5 rounded-2xl border-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#EEF2E9] border-[#39483B]'
                        : 'bg-[#FAF7F0] border-[#E1D8C8] hover:bg-[#EFE8DA]'
                    }`}
                  >
                    <span className="block text-sm font-bold text-[#39483B]">{preset.title}</span>
                    <span className="block text-xs vx-text-muted mt-0.5">{preset.summary}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
