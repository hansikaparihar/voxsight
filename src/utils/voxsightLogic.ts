export type NavView =
  | 'home'
  | 'assistant'
  | 'shopping'
  | 'medicine'
  | 'preferences'
  | 'settings'
  | 'profile';

export type VisionMode =
  | 'scene'
  | 'objects'
  | 'medicine'
  | 'shopping'
  | 'currency'
  | 'colors';

export type VerbosityLevel = 'concise' | 'balanced' | 'detailed';
export type ReadingPriority = 'safety' | 'text' | 'objects';
export type TextScaleOption = 100 | 112 | 125 | 140;

export interface StructuredField {
  label: string;
  value: string;
}

export interface AnalysisPreferencesInput {
  verbosity: VerbosityLevel;
  readingPriority: ReadingPriority;
  preferredCurrency: string;
  allergenAlerts: string[];
  describeColors: boolean;
}

export interface VisionAnalysisResult {
  id: string;
  mode: VisionMode;
  model: string;
  analyzedAt: string;
  title: string;
  spokenSummary: string;
  detailedDescription: string;
  confidenceNote: string;
  warnings: string[];
  detectedItems: string[];
  structuredFields: StructuredField[];
  customQuestion?: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: string;
  notes: string;
  checked: boolean;
  isSample?: boolean;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  type: 'scan' | 'voice' | 'shopping' | 'preference';
  mode?: VisionMode;
  title: string;
  summary: string;
  timestamp: string;
  source: 'live-ai' | 'user-action' | 'browser-voice';
}

export interface AudioSettings {
  voiceURI: string;
  speechRate: number;
  speechPitch: number;
  autoSpeak: boolean;
  cameraFacing: 'environment' | 'user';
}

export interface UserPreferences extends AnalysisPreferencesInput {
  textScale: TextScaleOption;
  highContrast: boolean;
  thickFocusRing: boolean;
  reducedMotion: boolean;
  confirmBeforeDelete: boolean;
}

export interface UserProfile {
  displayName: string;
  greetingName: string;
  assistanceProfile: 'screen-reader' | 'low-vision' | 'balanced';
  emergencyContactName: string;
  emergencyContactPhone: string;
  preferredLanguageLabel: string;
  isSampleLocalProfile: boolean;
}

export interface VoxsightAppData {
  shoppingItems: ShoppingItem[];
  activityLog: ActivityEntry[];
  scanHistory: VisionAnalysisResult[];
  preferences: UserPreferences;
  audioSettings: AudioSettings;
  profile: UserProfile;
}

export const VISION_MODE_META: Record<
  VisionMode,
  {
    label: string;
    shortLabel: string;
    description: string;
    samplePromptHint: string;
  }
> = {
  scene: {
    label: 'Understand Surroundings',
    shortLabel: 'Surroundings',
    description: 'Describe room layout, pathways, doorways, lighting, and obstacles ahead.',
    samplePromptHint: 'e.g. Stairs, doors, or clear path?',
  },
  objects: {
    label: 'Identify Everyday Objects',
    shortLabel: 'Objects',
    description: 'Locate and explain items on a desk, counter, shelf, or in your hand.',
    samplePromptHint: 'e.g. Where are my keys or mug?',
  },
  medicine: {
    label: 'Read Text & Medicine Labels',
    shortLabel: 'Medicine Label',
    description: 'Extract medication name, active ingredients, directions, warnings, and expiry date.',
    samplePromptHint: 'e.g. Read dosage and expiry date',
  },
  shopping: {
    label: 'Smart Shopping & Products',
    shortLabel: 'Product Scan',
    description: 'Read product brand, size, price tags, nutrition facts, and allergen alerts.',
    samplePromptHint: 'e.g. Check price or allergens',
  },
  currency: {
    label: 'Currency Recognition',
    shortLabel: 'Currency',
    description: 'Identify visible banknotes or coins, count denominations, and note uncertainty.',
    samplePromptHint: 'e.g. Total value of these bills?',
  },
  colors: {
    label: 'Describe Colours & Objects',
    shortLabel: 'Colours',
    description: 'Explain garment, fabric, and object colors, patterns, and contrast clearly.',
    samplePromptHint: 'e.g. Do these two colors match?',
  },
};

export const VALID_VISION_MODES: VisionMode[] = [
  'scene',
  'objects',
  'medicine',
  'shopping',
  'currency',
  'colors',
];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB decoded upper limit

export function isValidVisionMode(value: unknown): value is VisionMode {
  return typeof value === 'string' && VALID_VISION_MODES.includes(value as VisionMode);
}

export function validateImagePayload(
  base64Data: unknown,
  mimeType: unknown
): { valid: true } | { valid: false; error: string } {
  if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIME_TYPES.includes(mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Unsupported image format. Please use a JPEG, PNG, or WebP photo.',
    };
  }
  if (typeof base64Data !== 'string' || base64Data.trim().length < 24) {
    return {
      valid: false,
      error: 'No valid image data was received. Please capture a frame or upload a photo.',
    };
  }
  const clean = base64Data.trim();
  const estimatedBytes = Math.floor((clean.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image is too large (maximum 6 MB). Please resize the image or capture from camera.',
    };
  }
  return { valid: true };
}

export function buildAnalysisPrompt(
  mode: VisionMode,
  prefs: AnalysisPreferencesInput,
  customQuestion?: string
): string {
  const verbosityGuide: Record<VerbosityLevel, string> = {
    concise: 'Keep spokenSummary under 2 short sentences focusing only on the most critical details.',
    balanced: 'Keep spokenSummary to 2–4 clear natural sentences covering key facts and placement.',
    detailed: 'Give a thorough, structured spokenSummary with spatial positions, text, and helpful context.',
  };

  const priorityGuide: Record<ReadingPriority, string> = {
    safety: 'Prioritize obstacles, hazards, warnings, and expiration/safety information first.',
    text: 'Prioritize printed text, numbers, labels, and signs verbatim before background description.',
    objects: 'Prioritize object identity, count, relative position, and layout first.',
  };

  const modeTask: Record<VisionMode, string> = {
    scene:
      'Describe the surroundings for safe orientation. Note pathways, doorways, stairs, furniture, lighting conditions, and any potential obstacles with clock-face or left/center/right directions.',
    objects:
      'Identify the everyday objects visible in the frame. State their names, approximate count, positions relative to the center, and distinguishing features.',
    medicine:
      'Carefully transcribe any printed text, medication label, or prescription bottle. Extract: Medication Name, Active Ingredients, Strength, Dosage Instructions, Warnings, Expiry Date, and Manufacturer if legible. Clearly mark anything illegible as "Unreadable" and include a warning reminder to verify with a pharmacist or doctor.',
    shopping:
      `Identify the grocery or retail product(s) shown. Read the brand, product name, package size/weight, visible price tag (note currency relative to ${prefs.preferredCurrency}), key nutrition highlights, and ingredients if readable.`,
    currency:
      `Identify all visible banknotes and coins. Specify each currency type, denomination, front/back side if clear, and total sum ONLY if every bill/coin is clearly readable. Default reference currency preference is ${prefs.preferredCurrency}. If glare, folds, or cropping block accuracy, explicitly state that verification is needed.`,
    colors:
      'Describe the exact colors, shades (light/dark/muted/bright), patterns, textures, and matching contrast of the main objects or clothing visible. Note if lighting warmth or shadows may distort color perception.',
  };

  const lines = [
    `Task mode: ${VISION_MODE_META[mode].label}.`,
    modeTask[mode],
    verbosityGuide[prefs.verbosity],
    priorityGuide[prefs.readingPriority],
  ];

  if (prefs.describeColors && mode !== 'colors') {
    lines.push('Include helpful color descriptors for key objects when clearly visible.');
  }

  if (prefs.allergenAlerts.length > 0 && (mode === 'shopping' || mode === 'medicine')) {
    lines.push(
      `Check carefully for these user allergen alerts: ${prefs.allergenAlerts.join(', ')}. If any match or might be present (or if ingredients cannot be read to confirm), add an explicit warning.`
    );
  }

  if (customQuestion && customQuestion.trim().length > 0) {
    lines.push(`Answer the user's specific question directly: "${customQuestion.trim()}"`);
  }

  return lines.join('\n');
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/[*_`#>]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatSpokenResult(result: {
  title: string;
  spokenSummary: string;
  warnings: string[];
  confidenceNote: string;
}): string {
  const parts: string[] = [];
  if (result.title) {
    parts.push(stripMarkdownForSpeech(result.title) + '.');
  }
  if (result.spokenSummary) {
    parts.push(stripMarkdownForSpeech(result.spokenSummary));
  }
  if (result.warnings.length > 0) {
    parts.push('Warning: ' + result.warnings.map(stripMarkdownForSpeech).join(' '));
  }
  if (result.confidenceNote) {
    parts.push(stripMarkdownForSpeech(result.confidenceNote));
  }
  return parts.join(' ').trim();
}

export type ShoppingFilter = 'all' | 'pending' | 'checked';

export function filterShoppingItems(
  items: ShoppingItem[],
  query: string,
  filter: ShoppingFilter
): ShoppingItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === 'pending' && item.checked) return false;
    if (filter === 'checked' && !item.checked) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.notes.toLowerCase().includes(q)
    );
  });
}

export type ParsedVoiceIntent =
  | { type: 'navigate'; view: NavView; visionMode?: VisionMode }
  | { type: 'action'; action: 'start-camera' | 'stop-camera' | 'capture-analyze' | 'repeat-audio' | 'stop-audio' | 'read-shopping' }
  | { type: 'question'; question: string };

export function parseVoiceCommand(rawTranscript: string): ParsedVoiceIntent {
  const text = rawTranscript.trim().toLowerCase();
  if (!text) {
    return { type: 'question', question: '' };
  }

  if (/\b(repeat|say that again|read again|last message|last instruction)\b/.test(text)) {
    return { type: 'action', action: 'repeat-audio' };
  }
  if (/\b(stop talking|be quiet|silence|stop speaking|stop audio|mute)\b/.test(text)) {
    return { type: 'action', action: 'stop-audio' };
  }
  if (/\b(stop camera|turn off camera|close camera)\b/.test(text)) {
    return { type: 'action', action: 'stop-camera' };
  }
  if (/\b(start camera|turn on camera|open camera)\b/.test(text)) {
    return { type: 'action', action: 'start-camera' };
  }
  if (/\b(capture|take photo|scan now|analyze now|what do you see)\b/.test(text)) {
    return { type: 'action', action: 'capture-analyze' };
  }
  if (/\b(read (my )?shopping list|what('s| is) on my list)\b/.test(text)) {
    return { type: 'action', action: 'read-shopping' };
  }

  if (/\b(medicine|medication|pill|prescription|dosage|expiry|label)\b/.test(text)) {
    return { type: 'navigate', view: 'medicine', visionMode: 'medicine' };
  }
  if (/\b(shopping|grocery|groceries|list|product|barcode|price)\b/.test(text)) {
    return { type: 'navigate', view: 'shopping', visionMode: 'shopping' };
  }
  if (/\b(currency|money|bill|bills|banknote|coin|cash|dollar|euro|rupee)\b/.test(text)) {
    return { type: 'navigate', view: 'assistant', visionMode: 'currency' };
  }
  if (/\b(color|colour|colors|colours|shirt|match|shade)\b/.test(text)) {
    return { type: 'navigate', view: 'assistant', visionMode: 'colors' };
  }
  if (/\b(surroundings|room|around me|path|door|stairs|obstacle)\b/.test(text)) {
    return { type: 'navigate', view: 'assistant', visionMode: 'scene' };
  }
  if (/\b(object|objects|keys|find|identify)\b/.test(text)) {
    return { type: 'navigate', view: 'assistant', visionMode: 'objects' };
  }
  if (/\b(preference|preferences|allergen|dietary|font size|text size|contrast)\b/.test(text)) {
    return { type: 'navigate', view: 'preferences' };
  }
  if (/\b(setting|settings|voice|speech speed|rate|volume)\b/.test(text)) {
    return { type: 'navigate', view: 'settings' };
  }
  if (/\b(profile|account|emergency contact|firebase)\b/.test(text)) {
    return { type: 'navigate', view: 'profile' };
  }
  if (/\b(home|dashboard|start page)\b/.test(text)) {
    return { type: 'navigate', view: 'home' };
  }

  return { type: 'question', question: rawTranscript.trim() };
}

export function formatRelativeTimestamp(isoString: string, nowMs = Date.now()): string {
  const then = Date.parse(isoString);
  if (Number.isNaN(then)) return 'Unknown time';
  const diffSec = Math.max(0, Math.floor((nowMs - then) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function computeRootFontSizePercent(scale: TextScaleOption): string {
  return `${scale}%`;
}

export function formatShoppingListSpeech(items: ShoppingItem[]): string {
  const pending = items.filter((i) => !i.checked);
  if (items.length === 0) {
    return 'Your shopping list is empty.';
  }
  if (pending.length === 0) {
    return `All ${items.length} items on your shopping list are checked off.`;
  }
  const summary = pending
    .map((item) => (item.quantity ? `${item.quantity} ${item.name}` : item.name))
    .join(', ');
  return `You have ${pending.length} pending ${pending.length === 1 ? 'item' : 'items'} on your shopping list: ${summary}.`;
}
