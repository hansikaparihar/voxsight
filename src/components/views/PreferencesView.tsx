import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { AppLanguage } from '../../utils/i18n';
import type {
  ReadingPriority,
  TextScaleOption,
  UserPreferences,
  VerbosityLevel,
} from '../../utils/voxsightLogic';

interface PreferencesViewProps {
  preferences: UserPreferences;
  language: AppLanguage;
  onUpdatePreferences: (patch: Partial<UserPreferences>, spokenNote?: string) => void;
}

const COMMON_ALLERGENS = [
  'Peanuts',
  'Tree nuts',
  'Milk',
  'Eggs',
  'Gluten',
  'Soy',
  'Shellfish',
  'Sesame',
];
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
const TEXT_SCALES: Array<{ value: TextScaleOption; label: string }> = [
  { value: 100, label: '100% Standard' },
  { value: 112, label: '112% Comfortable' },
  { value: 125, label: '125% Large' },
  { value: 140, label: '140% Extra Large' },
];

export function PreferencesView({
  preferences,
  language,
  onUpdatePreferences,
}: PreferencesViewProps) {
  const [allergenInput, setAllergenInput] = useState('');
  const [brandInput, setBrandInput] = useState('');

  const isHi = language === 'hi';

  const toggleAllergen = (name: string) => {
    const exists = preferences.allergenAlerts.includes(name);
    const next = exists
      ? preferences.allergenAlerts.filter((a) => a !== name)
      : [...preferences.allergenAlerts, name];
    onUpdatePreferences(
      { allergenAlerts: next },
      exists
        ? isHi
          ? `${name} एलर्जन अलर्ट हटाया गया।`
          : `Removed ${name} allergen alert.`
        : isHi
          ? `${name} एलर्जन अलर्ट जोड़ा गया।`
          : `Added ${name} allergen alert.`
    );
  };

  const handleAddCustomAllergen = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = allergenInput.trim();
    if (!cleaned) return;
    if (!preferences.allergenAlerts.some((a) => a.toLowerCase() === cleaned.toLowerCase())) {
      onUpdatePreferences(
        { allergenAlerts: [...preferences.allergenAlerts, cleaned] },
        isHi ? `${cleaned} एलर्जन अलर्ट जोड़ा गया।` : `Added ${cleaned} allergen alert.`
      );
    }
    setAllergenInput('');
  };

  const toggleCategory = (cat: string) => {
    const exists = preferences.favoriteCategories.includes(cat);
    const next = exists
      ? preferences.favoriteCategories.filter((c) => c !== cat)
      : [...preferences.favoriteCategories, cat];
    onUpdatePreferences({ favoriteCategories: next });
  };

  const handleAddBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = brandInput.trim();
    if (!cleaned) return;
    if (!preferences.favoriteBrands.some((b) => b.toLowerCase() === cleaned.toLowerCase())) {
      onUpdatePreferences(
        { favoriteBrands: [...preferences.favoriteBrands, cleaned] },
        isHi ? `${cleaned} पसंदीदा ब्रांड में जोड़ा गया।` : `Added ${cleaned} to favourite brands.`
      );
    }
    setBrandInput('');
  };

  const removeBrand = (brand: string) => {
    onUpdatePreferences({
      favoriteBrands: preferences.favoriteBrands.filter((b) => b !== brand),
    });
  };

  return (
    <div className="space-y-6">
      <section className="vx-surface rounded-3xl p-6 sm:p-7">
        <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-extrabold text-[#39483B]">
          {isHi ? 'मेरी प्राथमिकताएं' : 'My Preferences'}
        </h1>
        <p className="mt-1.5 text-base vx-text-secondary max-w-2xl leading-relaxed">
          {isHi
            ? 'भाषा, विवरण का स्तर, एलर्जन अलर्ट, खरीदारी की पसंद और दृश्य पहुँच सेटिंग्स चुनें।'
            : 'Personalise language, description style, allergen checks, shopping preferences, display accessibility, and scan history privacy.'}
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Language & Descriptions */}
        <section
          aria-labelledby="pref-ai-heading"
          className="vx-surface rounded-3xl p-6 space-y-5"
        >
          <h2 id="pref-ai-heading" className="text-lg font-extrabold text-[#39483B]">
            {isHi ? 'भाषा और ऑडियो विवरण' : 'Language & descriptions'}
          </h2>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              {isHi ? 'पसंदीदा भाषा' : 'Preferred language'}
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['en', 'English', 'UI, prompts, and speech'],
                  ['hi', 'हिंदी (Hindi)', 'इंटरफ़ेस, जांच और ऑडियो'],
                ] as const
              ).map(([code, title, desc]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences(
                      { language: code },
                      code === 'hi' ? 'भाषा हिंदी में बदली गई।' : 'Language switched to English.'
                    )
                  }
                  aria-pressed={preferences.language === code}
                  className={`text-left p-3.5 rounded-2xl border-2 cursor-pointer transition-colors ${
                    preferences.language === code
                      ? 'bg-[#EEF2E9] border-[#39483B] text-[#40392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  <span className="block text-sm font-bold text-[#39483B]">{title}</span>
                  <span className="block text-xs vx-text-muted mt-0.5">{desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              {isHi ? 'विवरण की लंबाई' : 'Description detail'}
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['concise', isHi ? 'संक्षिप्त' : 'Concise', '1–2 crisp sentences first'],
                  ['detailed', isHi ? 'विस्तृत' : 'Detailed', 'Layout, positions, and printed cues'],
                ] as Array<[VerbosityLevel, string, string]>
              ).map(([value, label, desc]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences(
                      { verbosity: value },
                      isHi ? `विवरण ${label} सेट किया गया।` : `Description detail set to ${value}.`
                    )
                  }
                  aria-pressed={preferences.verbosity === value}
                  className={`text-left p-3.5 rounded-2xl border-2 cursor-pointer transition-colors ${
                    preferences.verbosity === value
                      ? 'bg-[#EEF2E9] border-[#565D41] text-[#40392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  <span className="block text-sm font-bold text-[#39483B]">{label}</span>
                  <span className="block text-xs vx-text-muted mt-0.5">{desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold vx-text-secondary">
              {isHi ? 'पढ़ने की प्राथमिकता' : 'Reading priority'}
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['safety', isHi ? 'सुरक्षा पहले' : 'Safety first'],
                  ['text', isHi ? 'पाठ पहले' : 'Text first'],
                  ['objects', isHi ? 'वस्तुएं पहले' : 'Objects first'],
                ] as Array<[ReadingPriority, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences(
                      { readingPriority: value },
                      `Reading priority set to ${label}.`
                    )
                  }
                  aria-pressed={preferences.readingPriority === value}
                  className={`min-h-[44px] px-3 rounded-2xl border-2 text-sm font-bold cursor-pointer ${
                    preferences.readingPriority === value
                      ? 'bg-[#EEF2E9] border-[#39483B] text-[#2D392F]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="pt-3 border-t vx-divider flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-[#39483B]">
                {isHi ? 'रंगों का विवरण शामिल करें' : 'Include colour descriptions'}
              </p>
              <p className="text-xs vx-text-muted mt-0.5">
                Mention visible colours when analysing everyday scenes and packaging.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.describeColors}
              aria-label="Include colour descriptions"
              onClick={() =>
                onUpdatePreferences(
                  { describeColors: !preferences.describeColors },
                  preferences.describeColors ? 'Colour cues disabled.' : 'Colour cues enabled.'
                )
              }
              className={`min-w-[68px] min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                preferences.describeColors
                  ? 'bg-[#39483B] border-[#39483B] text-white'
                  : 'bg-[#EFE8DA] border-[#C9BDA8] vx-text-secondary'
              }`}
            >
              {preferences.describeColors ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>

        {/* Display Accessibility & Privacy */}
        <section
          aria-labelledby="pref-display-heading"
          className="vx-surface rounded-3xl p-6 space-y-5"
        >
          <h2 id="pref-display-heading" className="text-lg font-extrabold text-[#39483B]">
            {isHi ? 'डिस्प्ले पहुँच और गोपनीयता' : 'Display accessibility & privacy'}
          </h2>

          <div className="space-y-2.5">
            <label
              htmlFor="pref-text-scale"
              className="block text-sm font-semibold vx-text-secondary"
            >
              {isHi ? 'टेक्स्ट का आकार' : 'Text size scale'}
            </label>
            <select
              id="pref-text-scale"
              value={preferences.textScale}
              onChange={(e) => {
                const scale = Number(e.target.value) as TextScaleOption;
                onUpdatePreferences({ textScale: scale }, `Text size set to ${scale} percent.`);
              }}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-base text-[#40392F]"
            >
              {TEXT_SCALES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-[#E1D8C8] border-t vx-divider">
            {(
              [
                [
                  'highContrast',
                  isHi ? 'उच्च कंट्रास्ट मोड' : 'High contrast mode',
                  'Stronger borders and crisp white surface contrast for low-vision clarity.',
                ],
                [
                  'thickFocusRing',
                  isHi ? 'मोटा कीबोर्ड फ़ोकस बॉर्डर' : 'Thicker keyboard focus outline',
                  'Shows a 3 px outline around the focused button, link, or input.',
                ],
                [
                  'reducedMotion',
                  isHi ? 'एनीमेशन कम करें' : 'Reduce motion',
                  'Disables transitions and subtle movement across the interface.',
                ],
                [
                  'pipAnimations',
                  isHi ? 'Pip एनीमेशन' : 'Pip animations',
                  'Controls Pip’s gentle breathing, blinking, listening ripples, and subtle transitions.',
                ],
                [
                  'storeScanHistory',
                  isHi ? 'टेक्स्ट-आधारित स्कैन इतिहास सहेजें' : 'Save text-only scan history',
                  'Saves spoken summaries only — raw camera images are never stored.',
                ],
              ] as const
            ).map(([key, title, desc]) => {
              const checked = preferences[key];
              return (
                <div key={key} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[#39483B]">{title}</p>
                    <p className="text-xs vx-text-muted mt-0.5 leading-relaxed">{desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={title}
                    onClick={() =>
                      onUpdatePreferences(
                        { [key]: !checked },
                        `${title} ${checked ? 'off' : 'on'}.`
                      )
                    }
                    className={`min-w-[68px] min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                      checked
                        ? 'bg-[#39483B] border-[#39483B] text-white'
                        : 'bg-[#EFE8DA] border-[#C9BDA8] vx-text-secondary'
                    }`}
                  >
                    {checked ? 'ON' : 'OFF'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Allergen Alerts */}
        <section
          aria-labelledby="pref-allergens-heading"
          className="vx-surface rounded-3xl p-6 space-y-4"
        >
          <div>
            <h2 id="pref-allergens-heading" className="text-lg font-extrabold text-[#39483B]">
              {isHi ? 'एलर्जन अलर्ट' : 'Allergen alerts'}
            </h2>
            <p className="text-sm vx-text-muted mt-1 leading-relaxed">
              VOXSIGHT checks Reading and Smart Shopping photos for these allergens and flags when
              ingredient text is unclear or cut off.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {COMMON_ALLERGENS.map((allergen) => {
              const active = preferences.allergenAlerts.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  aria-pressed={active}
                  className={`min-h-[40px] px-3.5 rounded-2xl border-2 text-sm font-bold cursor-pointer ${
                    active
                      ? 'bg-[#F9F2DC] border-[#D7B55B] text-[#5B4917]'
                      : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                  }`}
                >
                  {active ? `Alert: ${allergen}` : allergen}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddCustomAllergen} className="flex gap-2">
            <label htmlFor="custom-allergen" className="sr-only">
              Add custom allergen
            </label>
            <input
              id="custom-allergen"
              type="text"
              value={allergenInput}
              onChange={(e) => setAllergenInput(e.target.value)}
              placeholder="Add custom allergen..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </form>

          {preferences.allergenAlerts.some((a) => !COMMON_ALLERGENS.includes(a)) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t vx-divider">
              {preferences.allergenAlerts
                .filter((a) => !COMMON_ALLERGENS.includes(a))
                .map((custom) => (
                  <button
                    key={custom}
                    type="button"
                    onClick={() => toggleAllergen(custom)}
                    aria-label={`Remove allergen ${custom}`}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-2xl bg-[#F9F2DC] border border-[#D7B55B] text-sm font-bold text-[#5B4917] cursor-pointer"
                  >
                    <span>{custom}</span>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
            </div>
          )}
        </section>

        {/* Shopping Preferences */}
        <section
          aria-labelledby="pref-shopping-heading"
          className="vx-surface rounded-3xl p-6 space-y-5"
        >
          <div>
            <h2 id="pref-shopping-heading" className="text-lg font-extrabold text-[#39483B]">
              {isHi ? 'खरीदारी की पसंद' : 'Shopping preferences'}
            </h2>
            <p className="text-sm vx-text-muted mt-1 leading-relaxed">
              Used to highlight preferred categories, brands, and budget fit in Smart Shopping.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold vx-text-secondary">Favourite categories</p>
            <div className="flex flex-wrap gap-2">
              {SHOPPING_CATEGORIES.map((cat) => {
                const selected = preferences.favoriteCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-pressed={selected}
                    className={`min-h-[40px] px-3.5 rounded-2xl border-2 text-xs sm:text-sm font-bold cursor-pointer ${
                      selected
                        ? 'bg-[#EEF2E9] border-[#39483B] text-[#2D392F]'
                        : 'bg-[#FAF7F0] border-[#E1D8C8] vx-text-secondary hover:bg-[#EFE8DA]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <label
              htmlFor="pref-brand-input"
              className="block text-sm font-semibold vx-text-secondary"
            >
              Favourite brands
            </label>
            <form onSubmit={handleAddBrand} className="flex gap-2">
              <input
                id="pref-brand-input"
                type="text"
                value={brandInput}
                onChange={(e) => setBrandInput(e.target.value)}
                placeholder="Add a brand name..."
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
            {preferences.favoriteBrands.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {preferences.favoriteBrands.map((brand) => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => removeBrand(brand)}
                    aria-label={`Remove brand ${brand}`}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] cursor-pointer"
                  >
                    <span>{brand}</span>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pref-budget"
                className="block text-sm font-semibold vx-text-secondary mb-1"
              >
                Typical budget range
              </label>
              <input
                id="pref-budget"
                type="text"
                value={preferences.budgetRange}
                onChange={(e) => onUpdatePreferences({ budgetRange: e.target.value })}
                placeholder="e.g. Under ₹500 per item"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
            <div>
              <label
                htmlFor="pref-notes"
                className="block text-sm font-semibold vx-text-secondary mb-1"
              >
                Shopping notes
              </label>
              <input
                id="pref-notes"
                type="text"
                value={preferences.shoppingNotes}
                onChange={(e) => onUpdatePreferences({ shoppingNotes: e.target.value })}
                placeholder="e.g. Prefer low-sodium packs"
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
