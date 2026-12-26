import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  ReadingPriority,
  TextScaleOption,
  UserPreferences,
  VerbosityLevel,
} from '../../utils/voxsightLogic';

interface PreferencesViewProps {
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onAnnounce: (message: string) => void;
}

const COMMON_ALLERGENS = ['Peanuts', 'Tree nuts', 'Dairy', 'Gluten', 'Soy', 'Shellfish', 'Eggs'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY'];
const TEXT_SCALES: TextScaleOption[] = [100, 112, 125, 140];

export function PreferencesView({
  preferences,
  onUpdatePreferences,
  onAnnounce,
}: PreferencesViewProps) {
  const [customAllergen, setCustomAllergen] = useState('');

  const toggleAllergen = (name: string) => {
    const exists = preferences.allergenAlerts.some((a) => a.toLowerCase() === name.toLowerCase());
    const next = exists
      ? preferences.allergenAlerts.filter((a) => a.toLowerCase() !== name.toLowerCase())
      : [...preferences.allergenAlerts, name];
    onUpdatePreferences({ allergenAlerts: next });
    onAnnounce(exists ? `Removed ${name} allergen alert.` : `Added ${name} allergen alert.`);
  };

  const handleAddCustomAllergen = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customAllergen.trim();
    if (!cleaned) return;
    if (!preferences.allergenAlerts.some((a) => a.toLowerCase() === cleaned.toLowerCase())) {
      onUpdatePreferences({ allergenAlerts: [...preferences.allergenAlerts, cleaned] });
      onAnnounce(`Added custom allergen alert for ${cleaned}.`);
    }
    setCustomAllergen('');
  };

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
          My Preferences
        </h1>
        <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
          Customize how VOXSIGHT describes the world and adjust visual comfort. Changes apply
          immediately and are saved locally in this browser.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Visual Description Preferences */}
        <section aria-labelledby="desc-prefs-heading" className="vx-surface rounded-2xl p-6 space-y-6">
          <h2 id="desc-prefs-heading" className="text-xl font-bold text-[#F1F5F9]">
            Assistant description style
          </h2>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              Description detail level
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {(['concise', 'balanced', 'detailed'] as VerbosityLevel[]).map((level) => {
                const active = preferences.verbosity === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      onUpdatePreferences({ verbosity: level });
                      onAnnounce(`Description detail set to ${level}.`);
                    }}
                    aria-pressed={active}
                    className={`min-h-[46px] px-3 rounded-xl border text-sm font-semibold capitalize transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3B82F6]/25 border-[#22D3EE] text-[#F1F5F9]'
                        : 'bg-[#0B101B] border-slate-700/60 vx-text-secondary hover:text-white'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              Reading priority
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['safety', 'Safety first'],
                  ['text', 'Printed text'],
                  ['objects', 'Objects & layout'],
                ] as Array<[ReadingPriority, string]>
              ).map(([priority, label]) => {
                const active = preferences.readingPriority === priority;
                return (
                  <button
                    key={priority}
                    type="button"
                    onClick={() => {
                      onUpdatePreferences({ readingPriority: priority });
                      onAnnounce(`Reading priority set to ${label}.`);
                    }}
                    aria-pressed={active}
                    className={`min-h-[46px] px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#3B82F6]/25 border-[#22D3EE] text-[#F1F5F9]'
                        : 'bg-[#0B101B] border-slate-700/60 vx-text-secondary hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="pref-currency" className="block text-sm font-semibold vx-text-secondary mb-2">
              Preferred currency reference
            </label>
            <select
              id="pref-currency"
              value={preferences.preferredCurrency}
              onChange={(e) => {
                onUpdatePreferences({ preferredCurrency: e.target.value });
                onAnnounce(`Preferred currency set to ${e.target.value}.`);
              }}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9]"
            >
              {CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start justify-between gap-4 pt-3 border-t vx-divider cursor-pointer">
            <span>
              <span className="block text-base font-semibold text-[#F1F5F9]">
                Include colour descriptions
              </span>
              <span className="block text-sm vx-text-muted mt-0.5">
                Mention helpful colors and contrast during surroundings and shopping scans.
              </span>
            </span>
            <input
              type="checkbox"
              checked={preferences.describeColors}
              onChange={(e) => {
                onUpdatePreferences({ describeColors: e.target.checked });
                onAnnounce(e.target.checked ? 'Color descriptions enabled.' : 'Color descriptions muted.');
              }}
              className="w-6 h-6 mt-1 accent-[#22D3EE] cursor-pointer shrink-0"
            />
          </label>
        </section>

        {/* Display & Accessibility */}
        <section aria-labelledby="display-prefs-heading" className="vx-surface rounded-2xl p-6 space-y-6">
          <h2 id="display-prefs-heading" className="text-xl font-bold text-[#F1F5F9]">
            Display and readability
          </h2>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              Text size scale
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {TEXT_SCALES.map((scale) => {
                const active = preferences.textScale === scale;
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => {
                      onUpdatePreferences({ textScale: scale });
                      onAnnounce(`Text size set to ${scale} percent.`);
                    }}
                    aria-pressed={active}
                    className={`min-h-[46px] px-2 rounded-xl border text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#A78BFA]/25 border-[#A78BFA] text-[#F1F5F9]'
                        : 'bg-[#0B101B] border-slate-700/60 vx-text-secondary hover:text-white'
                    }`}
                  >
                    {scale}%
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-4 divide-y divide-slate-700/45 border-t vx-divider">
            <label className="flex items-start justify-between gap-4 pt-4 cursor-pointer">
              <span>
                <span className="block text-base font-semibold text-[#F1F5F9]">
                  High-contrast borders & canvas
                </span>
                <span className="block text-sm vx-text-muted mt-0.5">
                  Darker base background and stronger outlines for low-vision clarity.
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.highContrast}
                onChange={(e) => {
                  onUpdatePreferences({ highContrast: e.target.checked });
                  onAnnounce(e.target.checked ? 'High contrast mode on.' : 'High contrast mode off.');
                }}
                className="w-6 h-6 mt-1 accent-[#22D3EE] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 pt-4 cursor-pointer">
              <span>
                <span className="block text-base font-semibold text-[#F1F5F9]">
                  Extra-thick keyboard focus rings
                </span>
                <span className="block text-sm vx-text-muted mt-0.5">
                  Increase focus indicator thickness to 3px for easier keyboard tracking.
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.thickFocusRing}
                onChange={(e) => onUpdatePreferences({ thickFocusRing: e.target.checked })}
                className="w-6 h-6 mt-1 accent-[#22D3EE] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 pt-4 cursor-pointer">
              <span>
                <span className="block text-base font-semibold text-[#F1F5F9]">
                  Reduce interface motion
                </span>
                <span className="block text-sm vx-text-muted mt-0.5">
                  Disable transitions and motion animations throughout the app.
                </span>
              </span>
              <input
                type="checkbox"
                checked={preferences.reducedMotion}
                onChange={(e) => onUpdatePreferences({ reducedMotion: e.target.checked })}
                className="w-6 h-6 mt-1 accent-[#22D3EE] cursor-pointer shrink-0"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Allergen Alerts */}
      <section aria-labelledby="allergen-heading" className="vx-surface rounded-2xl p-6 space-y-5">
        <div>
          <h2 id="allergen-heading" className="text-xl font-bold text-[#F1F5F9]">
            Dietary & allergen alerts
          </h2>
          <p className="text-sm vx-text-muted mt-1">
            Selected allergens are flagged during Smart Shopping and Medicine Reader scans when
            ingredients are legible (or noted if unreadable).
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {COMMON_ALLERGENS.map((name) => {
            const active = preferences.allergenAlerts.some(
              (a) => a.toLowerCase() === name.toLowerCase()
            );
            return (
              <button
                key={name}
                type="button"
                onClick={() => toggleAllergen(name)}
                aria-pressed={active}
                className={`min-h-[44px] px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-950/60 border-amber-400/70 text-amber-100'
                    : 'bg-[#0B101B] border-slate-700/60 vx-text-secondary hover:text-white'
                }`}
              >
                {active ? `Alert on: ${name}` : name}
              </button>
            );
          })}
        </div>

        {/* Custom allergens list */}
        {preferences.allergenAlerts.filter(
          (a) => !COMMON_ALLERGENS.some((c) => c.toLowerCase() === a.toLowerCase())
        ).length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {preferences.allergenAlerts
              .filter((a) => !COMMON_ALLERGENS.some((c) => c.toLowerCase() === a.toLowerCase()))
              .map((custom) => (
                <button
                  key={custom}
                  type="button"
                  onClick={() => toggleAllergen(custom)}
                  aria-label={`Remove custom allergen alert ${custom}`}
                  className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-amber-950/60 border border-amber-400/70 text-sm font-semibold text-amber-100 cursor-pointer"
                >
                  <span>{custom}</span>
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ))}
          </div>
        )}

        <form onSubmit={handleAddCustomAllergen} className="flex flex-col sm:flex-row gap-3 pt-2 max-w-md">
          <label htmlFor="custom-allergen-input" className="sr-only">
            Add custom allergen alert
          </label>
          <input
            id="custom-allergen-input"
            type="text"
            value={customAllergen}
            onChange={(e) => setCustomAllergen(e.target.value)}
            placeholder="Add custom allergen (e.g. Sesame)"
            className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] placeholder:text-[#8FA2BC]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#3B82F6] text-white font-semibold text-sm hover:bg-[#2563EB] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Alert</span>
          </button>
        </form>
      </section>
    </div>
  );
}
