import { useState } from 'react';
import { Check, CloudOff, User } from 'lucide-react';
import {
  FIREBASE_PLANNED_COLLECTIONS,
  getFirebaseIntegrationStatus,
} from '../../services/firebaseConfig';
import type { UserPreferences, UserProfile } from '../../utils/voxsightLogic';

const PROFILE_AVATAR_URL = '/src/assets/images/voxsight_profile_avatar_1798306508716.jpg';

interface ProfileViewProps {
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onApplyPreset: (preset: UserProfile['assistanceProfile'], prefPatch: Partial<UserPreferences>) => void;
  onAnnounce: (message: string) => void;
}

const PRESETS: Array<{
  id: UserProfile['assistanceProfile'];
  title: string;
  summary: string;
  prefPatch: Partial<UserPreferences>;
}> = [
  {
    id: 'screen-reader',
    title: 'Screen reader first',
    summary: 'Concise descriptions, safety priority, thick focus outlines, reduced motion.',
    prefPatch: {
      verbosity: 'concise',
      readingPriority: 'safety',
      thickFocusRing: true,
      reducedMotion: true,
    },
  },
  {
    id: 'low-vision',
    title: 'High-legibility low vision',
    summary: '125% text scale, high contrast surfaces, balanced descriptions, thick focus rings.',
    prefPatch: {
      textScale: 125,
      highContrast: true,
      thickFocusRing: true,
      verbosity: 'balanced',
    },
  },
  {
    id: 'balanced',
    title: 'Balanced audio & visual',
    summary: 'Standard 100% scale, detailed descriptions, natural color mentions enabled.',
    prefPatch: {
      textScale: 100,
      highContrast: false,
      verbosity: 'detailed',
      describeColors: true,
    },
  },
];

export function ProfileView({
  profile,
  onUpdateProfile,
  onApplyPreset,
  onAnnounce,
}: ProfileViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [greetingName, setGreetingName] = useState(profile.greetingName);
  const [emergencyName, setEmergencyName] = useState(profile.emergencyContactName);
  const [emergencyPhone, setEmergencyPhone] = useState(profile.emergencyContactPhone);

  const firebaseStatus = getFirebaseIntegrationStatus();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      displayName: displayName.trim() || 'VOXSIGHT User',
      greetingName: greetingName.trim() || displayName.trim().split(' ')[0] || 'Friend',
      emergencyContactName: emergencyName.trim(),
      emergencyContactPhone: emergencyPhone.trim(),
    });
    setSavedFeedback(true);
    onAnnounce('Profile changes saved locally.');
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
          Profile
        </h1>
        <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
          Manage your personal accessibility profile and quick-start presets. Currently stored
          locally until Firebase Authentication is connected.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 vx-surface rounded-2xl p-6 space-y-6"
        >
          <div className="flex items-center gap-4 pb-5 border-b vx-divider">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#0B101B] border border-slate-600/40 shrink-0 flex items-center justify-center">
              {!avatarFailed ? (
                <img
                  src={PROFILE_AVATAR_URL}
                  alt={`Profile portrait for ${profile.displayName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-8 h-8 text-[#A78BFA]" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#F1F5F9]">{profile.displayName}</h2>
              <p className="text-sm vx-text-muted mt-0.5">
                {profile.isSampleLocalProfile
                  ? 'Sample local profile · Stored in browser'
                  : 'Local profile · Stored in browser'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-display-name" className="block text-sm font-semibold vx-text-secondary mb-1.5">
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9]"
              />
            </div>
            <div>
              <label htmlFor="profile-greeting-name" className="block text-sm font-semibold vx-text-secondary mb-1.5">
                Welcome greeting name
              </label>
              <input
                id="profile-greeting-name"
                type="text"
                value={greetingName}
                onChange={(e) => setGreetingName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9]"
              />
            </div>
          </div>

          <div className="pt-2 border-t vx-divider space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9]">Emergency contact note</h3>
              <p className="text-sm vx-text-muted mt-0.5">
                Optional reference saved only on this device for quick access.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="emergency-name" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Contact name
                </label>
                <input
                  id="emergency-name"
                  type="text"
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] placeholder:text-[#8FA2BC]"
                />
              </div>
              <div>
                <label htmlFor="emergency-phone" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Phone number
                </label>
                <input
                  id="emergency-phone"
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] tabular-nums placeholder:text-[#8FA2BC]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-xl bg-[#3B82F6] text-white font-semibold text-base hover:bg-[#2563EB] transition-colors cursor-pointer"
            >
              <span>Save Profile</span>
            </button>
            {savedFeedback && (
              <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#22D3EE]">
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Saved locally</span>
              </span>
            )}
          </div>
        </form>

        {/* Firebase Integration Readiness Card */}
        <aside className="lg:col-span-5 vx-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-xl bg-[#0B101B] border border-slate-700/60 flex items-center justify-center shrink-0">
              <CloudOff className="w-5 h-5 text-[#A78BFA]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F1F5F9]">Cloud sync & Firebase Auth</h2>
              <p className="text-sm vx-text-muted mt-0.5">
                {firebaseStatus.configured
                  ? 'Firebase environment variables detected'
                  : 'Placeholder — Not connected yet'}
              </p>
            </div>
          </div>

          <p className="text-sm vx-text-secondary leading-relaxed">
            VOXSIGHT uses a swappable repository interface so your profile, preferences, shopping
            list, and scan history can move cleanly to Firebase Authentication and Cloud Firestore
            without rewriting the interface.
          </p>

          <div>
            <p className="text-xs font-semibold vx-text-muted mb-2">Planned Firestore paths</p>
            <ul className="space-y-1.5 font-mono text-xs vx-text-secondary bg-[#0B101B] border border-slate-700/50 rounded-xl p-3.5">
              {FIREBASE_PLANNED_COLLECTIONS.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            disabled
            aria-disabled="true"
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold vx-text-muted cursor-not-allowed"
          >
            Sign in with Firebase (Not connected)
          </button>
        </aside>
      </div>

      {/* Accessibility Presets */}
      <section aria-labelledby="presets-heading" className="space-y-4">
        <h2 id="presets-heading" className="text-xl font-bold text-[#F1F5F9]">
          Quick accessibility presets
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PRESETS.map((preset) => {
            const active = profile.assistanceProfile === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onApplyPreset(preset.id, preset.prefPatch);
                  onAnnounce(`Applied ${preset.title} accessibility preset.`);
                }}
                aria-pressed={active}
                className={`text-left rounded-2xl p-5 border transition-colors cursor-pointer space-y-2 ${
                  active
                    ? 'bg-[#192540] border-[#22D3EE]'
                    : 'vx-surface hover:bg-[#192338]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#F1F5F9]">{preset.title}</span>
                  {active && (
                    <span className="text-xs font-semibold text-[#22D3EE]">Active</span>
                  )}
                </div>
                <p className="text-sm vx-text-secondary leading-relaxed">{preset.summary}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
