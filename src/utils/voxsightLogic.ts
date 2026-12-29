export type AppLanguage = 'en' | 'hi';

export type NavView =
  | 'home'
  | 'everyday'
  | 'reading'
  | 'shopping'
  | 'clothing'
  | 'currency'
  | 'preferences'
  | 'settings'
  | 'account';

export type VisionMode =
  | 'everyday'
  | 'reading'
  | 'shopping'
  | 'clothing'
  | 'currency';

export type VerbosityLevel = 'concise' | 'detailed';
export type ReadingPriority = 'safety' | 'text' | 'objects';
export type TextScaleOption = 100 | 112 | 125 | 140;

export interface StructuredField {
  label: string;
  value: string;
}

import type { AudioBehaviorMode, NeuralVoiceName, VoiceEngineMode } from './audioIntelligence';
import type { DetectionMode } from './visionPipeline';

export interface AnalysisPreferencesInput {
  language: AppLanguage;
  verbosity: VerbosityLevel;
  readingPriority: ReadingPriority;
  allergenAlerts: string[];
  describeColors: boolean;
  favoriteBrands: string[];
  favoriteCategories: string[];
  budgetRange: string;
  nightMode?: boolean;
  lowLightHint?: boolean;
  detectionMode?: DetectionMode;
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
  textChunks: string[];
  customQuestion?: string;
  barcodeValue?: string;
  language: AppLanguage;
}

export interface FollowUpMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  confidenceNote?: string;
  supportedByImage?: boolean;
  timestamp: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: string;
  notes: string;
  checked: boolean;
  createdAt: string;
}

export interface SavedProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  priceText: string;
  barcode: string;
  notes: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  type: 'scan' | 'voice' | 'shopping' | 'product' | 'followup' | 'preference';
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
  storeScanHistory: boolean;
  shoppingNotes: string;
  pipAnimations: boolean;
  nightMode: boolean;
  detectionMode: DetectionMode;
  audioBehavior: AudioBehaviorMode;
  commentaryMuted: boolean;
  voiceEngine: VoiceEngineMode;
  neuralVoice: NeuralVoiceName;
}

export interface UserProfile {
  fullName?: string;
  preferredName: string;
  onboardingCompleted: boolean;
  assistanceProfile: 'screen-reader' | 'low-vision' | 'balanced';
  emergencyContactName: string;
  emergencyContactPhone: string;
}

export interface VoxsightAppData {
  shoppingItems: ShoppingItem[];
  savedProducts: SavedProduct[];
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
    labelHi: string;
    shortLabel: string;
    shortLabelHi: string;
    description: string;
    descriptionHi: string;
    promptHint: string;
    promptHintHi: string;
  }
> = {
  everyday: {
    label: 'Everyday Assistant',
    labelHi: 'दैनिक सहायक',
    shortLabel: 'Everyday',
    shortLabelHi: 'दैनिक',
    description:
      'Identify household objects, describe visible surroundings, and explain relative object positions.',
    descriptionHi:
      'घरेलू वस्तुओं की पहचान करें, आस-पास के दृश्य का विवरण सुनें और वस्तुओं की सापेक्ष स्थिति जानें।',
    promptHint: 'e.g. Where is the water bottle?',
    promptHintHi: 'उदा. पानी की बोतल कहाँ रखी है?',
  },
  reading: {
    label: 'Reading Assistant',
    labelHi: 'रीडिंग सहायक',
    shortLabel: 'Reading',
    shortLabelHi: 'रीडिंग',
    description:
      'Read medicine labels, expiry dates, receipts, menus, signs, and documents in manageable audio chunks.',
    descriptionHi:
      'दवाइयों के लेबल, एक्सपायरी डेट, रसीद, मेन्यू और दस्तावेज़ छोटे-छोटे ऑडियो हिस्सों में सुनें।',
    promptHint: 'e.g. Read dosage and expiry date',
    promptHintHi: 'उदा. खुराक और एक्सपायरी डेट पढ़ें',
  },
  shopping: {
    label: 'Smart Shopping',
    labelHi: 'स्मार्ट शॉपिंग',
    shortLabel: 'Shopping',
    shortLabelHi: 'शॉपिंग',
    description:
      'Recognise products, packaging, visible prices, allergens, and scan barcodes or QR codes where supported.',
    descriptionHi:
      'उत्पाद, पैकेजिंग, कीमत और एलर्जन पढ़ें और बारकोड या QR कोड स्कैन करें।',
    promptHint: 'e.g. Brand, price, or allergens?',
    promptHintHi: 'उदा. ब्रांड, कीमत या एलर्जन जांचें',
  },
  clothing: {
    label: 'Colour & Clothing Assistant',
    labelHi: 'कपड़े और रंग सहायक',
    shortLabel: 'Clothing',
    shortLabelHi: 'कपड़े और रंग',
    description:
      'Identify visible colours, patterns, designs, outfit styles, and compare items side by side.',
    descriptionHi:
      'दिख रहे रंग, पैटर्न, डिज़ाइन और कपड़ों के स्टाइल का विवरण सुनें और तुलना करें।',
    promptHint: 'e.g. Do these two items match?',
    promptHintHi: 'उदा. क्या ये दोनों रंग मेल खाते हैं?',
  },
  currency: {
    label: 'Indian Currency Assistant',
    labelHi: 'भारतीय मुद्रा सहायक',
    shortLabel: 'Currency',
    shortLabelHi: 'मुद्रा',
    description:
      'Dedicated mode for Indian rupee banknotes and coins. Clearly communicates uncertainty whenever unclear.',
    descriptionHi:
      'भारतीय रुपये के नोट और सिक्कों की पहचान के लिए। अस्पष्ट होने पर अनिश्चितता साफ़ बताता है।',
    promptHint: 'e.g. Which rupee notes are visible?',
    promptHintHi: 'उदा. कौन से रुपये के नोट दिख रहे हैं?',
  },
};

export const VALID_VISION_MODES: VisionMode[] = [
  'everyday',
  'reading',
  'shopping',
  'clothing',
  'currency',
];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

export function isValidVisionMode(value: unknown): value is VisionMode {
  return typeof value === 'string' && VALID_VISION_MODES.includes(value as VisionMode);
}

export function validateImagePayload(
  base64Data: unknown,
  mimeType: unknown
): { valid: true } | { valid: false; error: string } {
  if (
    typeof mimeType !== 'string' ||
    !ALLOWED_IMAGE_MIME_TYPES.includes(mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
  ) {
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
  const estimatedBytes = Math.floor((base64Data.trim().length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image is too large (maximum 6 MB). Please capture a frame or choose a smaller photo.',
    };
  }
  return { valid: true };
}

export function buildNightModePromptDirective(lowLightHint?: boolean): string {
  const parts = [
    'NIGHT MODE IS ACTIVE (LOW-LIGHT CAUTION PROTOCOL):',
    '- The user may be in a dimly lit, outdoor evening, or nighttime environment.',
    '- Be noticeably more cautious, calm, concise, and transparent about visibility limits.',
    '- Explicitly mention poor lighting, darkness, glare, or shadows whenever they affect recognition.',
    '- Clearly distinguish objects you can confidently identify from things/areas you cannot identify confidently.',
    '- NEVER guess about partially visible, blurry, or shadowed objects. Say it is unclear instead.',
    '- Prioritise the most relevant environmental information first, and avoid overwhelming the user with unnecessary details.',
    '- Give concise, timely spoken phrasing (for example: "The lighting is low. I can identify a chair ahead, but the area near the doorway is unclear. Please proceed carefully.").',
    '- NEVER claim to detect hazards reliably, measure exact distances, guarantee safe navigation, or replace a cane, guide dog, or other mobility aid.',
    '- Do not make alarming statements.',
  ];
  if (lowLightHint) {
    parts.push(
      '- Frame luminance estimate indicates low light or darkness. Acknowledge the poor lighting clearly in your spoken summary.'
    );
  }
  return parts.join('\n');
}

export function buildAnalysisPrompt(
  mode: VisionMode,
  prefs: AnalysisPreferencesInput,
  options?: { customQuestion?: string; barcodeValue?: string }
): string {
  const languageDirective =
    prefs.language === 'hi'
      ? 'Respond in natural, clear, conversational Hindi (Devanagari script) suitable for listening aloud. Keep technical names or printed brand/medicine names recognizable alongside Hindi explanation.'
      : 'Respond in clear, calm, natural English suitable for listening aloud.';

  const verbosityGuide: Record<VerbosityLevel, string> = {
    concise:
      'Keep spokenSummary concise (1–2 warm, natural sentences with only the most useful facts). Avoid robotic openers like "Object detected" or "Analysis complete".',
    detailed:
      'Provide a calm, well-structured spokenSummary covering layout, visible details, and relative positions without repetitive fillers.',
  };

  const priorityGuide: Record<ReadingPriority, string> = {
    safety: 'Prioritize cautions, expiry dates, and safety warnings first.',
    text: 'Prioritize exact printed text, numbers, labels, and signs first.',
    objects: 'Prioritize object identity, count, and relative placement first.',
  };

  const modeTask: Record<VisionMode, string> = {
    everyday:
      'Describe the visible surroundings and everyday household objects in the photograph. Clearly state each object’s visible position relative to other objects (e.g., left of, right of, behind, in front of, on top of). Do NOT pretend to measure exact metric distances or claim real-time navigation safety.',
    reading:
      'Carefully transcribe visible printed text including medicine labels, expiry dates, dosage instructions, receipts, menus, signs, or documents. Split the transcribed content into short, listenable paragraphs inside `textChunks` so the user can step through or repeat one section at a time. Mark unreadable text explicitly as "Unreadable" instead of guessing. For medicine labels, always include a warning to verify dosage with a pharmacist or doctor.',
    shopping:
      'Identify visible grocery/retail products, brand names, packaging details, net weight, visible price tags, and ingredient highlights. Highlight matches with user favourite brands/categories/budget when relevant. If ingredients or prices are cropped or unreadable, state that clearly.',
    clothing:
      'Identify the visible colours, shades (light/dark/bright/muted), patterns (solid, striped, floral, checked, etc.), fabric impression if obvious, and visible style of each clothing item. If multiple clothing items are shown, compare them clearly based only on visible characteristics. Mention if lighting warmth may shift colour appearance.',
    currency:
      'This is a dedicated Indian Currency (INR) recognition mode. Examine visible Indian rupee banknotes or coins (e.g. ₹10, ₹20, ₹50, ₹100, ₹200, ₹500, ₹2000, ₹1/₹2/₹5/₹10/₹20 coins). Look at colour, visible denomination numerals, Mahatma Gandhi portrait side, RBI text, or coin size/embossing. NEVER claim a denomination is verified unless the numeral or defining features are clearly visible in the photo. Always communicate uncertainty openly if folded, blurry, overlapping, dimly lit, or partially cropped.',
  };

  const lines = [
    languageDirective,
    `Task mode: ${VISION_MODE_META[mode].label}.`,
    modeTask[mode],
    verbosityGuide[prefs.verbosity],
    priorityGuide[prefs.readingPriority],
  ];

  if (prefs.describeColors && mode !== 'clothing') {
    lines.push('Include concise colour cues for key objects when clearly visible.');
  }

  if (prefs.allergenAlerts.length > 0 && (mode === 'shopping' || mode === 'reading')) {
    lines.push(
      `Check carefully for these user allergen alerts: ${prefs.allergenAlerts.join(', ')}. Warn explicitly if present, potentially present, or if the label cannot be read completely enough to confirm.`
    );
  }

  if (mode === 'shopping') {
    if (prefs.favoriteBrands.length > 0) {
      lines.push(`User favourite brands: ${prefs.favoriteBrands.join(', ')}.`);
    }
    if (prefs.favoriteCategories.length > 0) {
      lines.push(`User favourite categories: ${prefs.favoriteCategories.join(', ')}.`);
    }
    if (prefs.budgetRange) {
      lines.push(`User typical budget preference: ${prefs.budgetRange}.`);
    }
  }

  if (options?.barcodeValue) {
    lines.push(
      `A barcode/QR code was detected locally in the browser with value: "${options.barcodeValue}". Include it in structuredFields and note that offline barcode lookup is not guaranteed without a product database.`
    );
  }

  if (prefs.nightMode) {
    lines.push(buildNightModePromptDirective(prefs.lowLightHint));
  }

  if (options?.customQuestion?.trim()) {
    lines.push(`Answer the user's specific question directly: "${options.customQuestion.trim()}"`);
  }

  return lines.join('\n');
}

export function buildFollowUpPrompt(
  question: string,
  prefs: AnalysisPreferencesInput,
  history: Array<{ role: 'user' | 'assistant'; text: string }>
): string {
  const languageDirective =
    prefs.language === 'hi'
      ? 'Answer in clear, natural Hindi (Devanagari script) meant to be spoken aloud.'
      : 'Answer in clear, natural English meant to be spoken aloud.';

  const recentTurns = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'VOXSIGHT'}: ${m.text}`)
    .join('\n');

  return [
    languageDirective,
    'Answer the follow-up question strictly using what is visible in the attached image.',
    'Do not repeat the entire scene description from previous turns — answer only what the user asked concisely and warmly.',
    'Do not invent, assume, or measure exact distances in metres/feet. Use relative positions like "on the right side of the notebook" only when clearly visible.',
    'If the image does not clearly support an answer, set supportedByImage to false, explain gently what is unclear, and offer "Would you like me to take a closer look?" when helpful.',
    prefs.nightMode ? buildNightModePromptDirective(prefs.lowLightHint) : '',
    recentTurns ? `Recent conversation:\n${recentTurns}` : '',
    `Follow-up question: "${question.trim()}"`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildLiveFramePrompt(params: {
  mode: VisionMode;
  prefs: AnalysisPreferencesInput;
  previousSceneSummary?: string;
  previousDetectedItems?: string[];
  localDetections?: string[];
  recentHistory?: string;
  question?: string;
}): string {
  const languageDirective =
    params.prefs.language === 'hi'
      ? 'Respond in warm, natural, calm Hindi (Devanagari script) suitable to speak aloud immediately.'
      : 'Respond in warm, calm, natural conversational English suitable to speak aloud immediately.';

  const verbosityDirective =
    params.prefs.verbosity === 'concise' || params.prefs.detectionMode === 'quick'
      ? 'Keep sceneSummary to 1 natural sentence (max 18 words). Avoid robotic prefixes like "Object detected" or "Analysis complete".'
      : 'Keep sceneSummary to 1-2 calm, natural sentences focusing on what matters most and relative placement.';

  const lines = [
    languageDirective,
    `Active visual mode: ${VISION_MODE_META[params.mode].label}.`,
    'This is ONE sampled frame from a live camera feed (NOT native continuous video).',
    verbosityDirective,
    'Speak like a calm, considerate companion: say "There\'s a table with a bottle and a cup on it." instead of "Three objects have been identified."',
    'If a label, price, or detail is too blurry or small to read, say so gently and offer "Would you like me to take a closer look?" when appropriate.',
    'Describe only clearly visible objects, colours, text, or relative layout. Never invent items or claim exact distance measurement or collision avoidance.',
  ];

  if (params.localDetections && params.localDetections.length > 0) {
    lines.push(
      `Fast local detector already spotted: ${params.localDetections.slice(0, 6).join(', ')}. Complement this with context, relationships, text, or unfamiliar details rather than repeating a bare object list.`
    );
  }
  if (params.previousSceneSummary) {
    lines.push(`Previous analysed frame summary: "${params.previousSceneSummary}"`);
  }
  if (params.previousDetectedItems && params.previousDetectedItems.length > 0) {
    lines.push(`Previous visible objects: ${params.previousDetectedItems.join(', ')}.`);
  }
  if (params.recentHistory) {
    lines.push(`Recent context:\n${params.recentHistory}`);
  }

  lines.push(
    'Compare honestly against the previous summary if provided. Set hasMeaningfulChange to true ONLY if a clearly visible object appeared, disappeared, moved noticeably, or key visible text changed. Minor lighting flicker or tiny camera tilt is NOT a meaningful change.'
  );

  if (params.prefs.nightMode) {
    lines.push(buildNightModePromptDirective(params.prefs.lowLightHint));
  }

  if (params.question?.trim()) {
    lines.push(`Answer this specific user question directly in sceneSummary without repeating the entire room: "${params.question.trim()}"`);
  }

  return lines.join('\n');
}

export function splitTextIntoAudioChunks(text: string, maxChars = 220): string[] {
  const cleaned = stripMarkdownForSpeech(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (!current) {
      current = trimmed;
    } else if (current.length + 1 + trimmed.length <= maxChars) {
      current = `${current} ${trimmed}`;
    } else {
      chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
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
  if (result.title) parts.push(`${stripMarkdownForSpeech(result.title)}.`);
  if (result.spokenSummary) parts.push(stripMarkdownForSpeech(result.spokenSummary));
  if (result.warnings.length > 0) {
    parts.push('Warning: ' + result.warnings.map(stripMarkdownForSpeech).join(' '));
  }
  if (result.confidenceNote) {
    parts.push(stripMarkdownForSpeech(result.confidenceNote));
  }
  return parts.join(' ').trim();
}

export function redactSensitiveText(text: string): string {
  // Strictly redact user password/passcode/OTP/PIN values while allowing harmless UI guidance prompts.
  if (
    /\b(my\s+)?(password|passcode|otp|pin code)\s*(is|=|:|\s+\d)\s*\S+/i.test(text) ||
    /\b(password|passcode)\s+is\b/i.test(text)
  ) {
    return '[Sensitive detail omitted for privacy]';
  }
  return text;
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
  | { type: 'navigate'; view: NavView; visionMode?: VisionMode; autoAnalyze?: boolean }
  | {
      type: 'action';
      action:
        | 'start-camera'
        | 'stop-camera'
        | 'switch-camera'
        | 'start-live-assistance'
        | 'pause-live-analysis'
        | 'resume-live-analysis'
        | 'analyze-latest-frame'
        | 'check-scene-changes'
        | 'capture-analyze'
        | 'retake-photo'
        | 'clear-context'
        | 'repeat-audio'
        | 'pause-audio'
        | 'resume-audio'
        | 'stop-audio'
        | 'stop-listening'
        | 'slow-down-speech'
        | 'speed-up-speech'
        | 'set-language-hi'
        | 'set-language-en'
        | 'read-shopping'
        | 'add-last-to-shopping'
        | 'show-saved-products'
        | 'start-onboarding'
        | 'go-back'
        | 'request-logout'
        | 'confirm-logout'
        | 'cancel-logout'
        | 'night-mode-on'
        | 'night-mode-off'
        | 'flashlight-on'
        | 'flashlight-off'
        | 'mute-commentary'
        | 'unmute-commentary'
        | 'audio-minimal'
        | 'audio-balanced'
        | 'audio-descriptive'
        | 'detection-quick'
        | 'detection-balanced'
        | 'detection-detailed'
        | 'look-again'
        | 'describe-place'
        | 'what-around-me'
        | 'what-in-front'
        | 'voice-help';
    }
  | { type: 'add-item'; itemName: string }
  | { type: 'followup'; question: string };

export function parseSpokenEmail(rawTranscript: string): string | null {
  const cleaned = rawTranscript
    .trim()
    .toLowerCase()
    .replace(/^(my email is|email is|it is|email)\s+/i, '')
    .replace(/\s+at the rate\s+/g, '@')
    .replace(/\s+at\s+/g, '@')
    .replace(/\s+dot\s+/g, '.')
    .replace(/\s+underscore\s+/g, '_')
    .replace(/\s+dash\s+|\s+hyphen\s+/g, '-')
    .replace(/\s+/g, '')
    .replace(/[.,;!?]+$/g, '');

  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function validateEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validatePasswordStrength(
  password: string
): { valid: true } | { valid: false; error: string } {
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      error: 'Password must include at least one letter and one number.',
    };
  }
  return { valid: true };
}

export function validatePasswordMatch(password: string, confirmPassword: string): boolean {
  return password.length > 0 && password === confirmPassword;
}

export type AuthVoiceIntent =
  | { type: 'login' }
  | { type: 'go-login' }
  | { type: 'signup' }
  | { type: 'forgot' }
  | { type: 'repeat' }
  | { type: 'clear-email' }
  | { type: 'stop-listening' }
  | { type: 'local-mode' }
  | { type: 'password-blocked' }
  | { type: 'email'; value: string }
  | { type: 'unknown'; text: string };

export function parseAuthVoiceCommand(rawTranscript: string): AuthVoiceIntent {
  const text = rawTranscript.trim();
  if (!text) return { type: 'unknown', text: '' };

  if (/\b(forgot password|reset password|पासवर्ड भूल)\b/i.test(text)) {
    return { type: 'forgot' };
  }
  if (/\b(password|passcode|pin code|otp)\b/i.test(text)) {
    return { type: 'password-blocked' };
  }
  if (/\b(stop listening|pause listening|disable voice|turn off mic|सुनना बंद)\b/i.test(text)) {
    return { type: 'stop-listening' };
  }
  if (/\b(repeat|say that again|instructions|दोहरा|फिर से बता)\b/i.test(text)) {
    return { type: 'repeat' };
  }
  if (/\b(go to sign ?up|create an account|create account|sign ?up|register|नया खाता)\b/i.test(text)) {
    return { type: 'signup' };
  }
  if (/\b(go to log ?in|switch to log ?in|back to log ?in)\b/i.test(text)) {
    return { type: 'go-login' };
  }
  if (/\b(clear email|erase email|change email|ईमेल हटा)\b/i.test(text)) {
    return { type: 'clear-email' };
  }
  if (/\b(local mode|continue as guest|guest mode|use without account|without account)\b/i.test(text)) {
    return { type: 'local-mode' };
  }
  if (/\b(log ?in|sign ?in|submit|लॉग ?इन)\b/i.test(text)) {
    return { type: 'login' };
  }
  const email = parseSpokenEmail(text);
  if (email) {
    return { type: 'email', value: email };
  }
  return { type: 'unknown', text };
}

export type OnboardingVoiceIntent =
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'repeat' }
  | { type: 'skip' }
  | { type: 'change' }
  | { type: 'cancel' }
  | { type: 'answer'; value: string };

export function parseOnboardingVoiceCommand(rawTranscript: string): OnboardingVoiceIntent {
  const text = rawTranscript.trim();
  const normalized = text.toLowerCase().replace(/[.!?,]+$/g, '').trim();

  if (/^(next|continue|save|finish|done|आगे|अगला|सहेजें)$/.test(normalized)) {
    return { type: 'next' };
  }
  if (/^(go back|back|previous|पीछे|पिछला)$/.test(normalized)) {
    return { type: 'back' };
  }
  if (/^(repeat|say again|repeat question|दोहराएं|फिर से)$/.test(normalized)) {
    return { type: 'repeat' };
  }
  if (/^(skip|skip this|pass|छोड़ें)$/.test(normalized)) {
    return { type: 'skip' };
  }
  if (/^(change my answer|change answer|change|clear|edit|बदलें)$/.test(normalized)) {
    return { type: 'change' };
  }
  if (/^(cancel|exit|close|quit|रद्द करें)$/.test(normalized)) {
    return { type: 'cancel' };
  }
  return { type: 'answer', value: text };
}

export function parseVoiceCommand(rawTranscript: string): ParsedVoiceIntent {
  const text = rawTranscript.trim();
  const lower = text.toLowerCase();
  if (!lower) return { type: 'followup', question: '' };

  // Continuous listening & logout confirmation controls
  if (/\b(stop listening|pause listening|disable voice|turn off mic|सुनना बंद)\b/i.test(text)) {
    return { type: 'action', action: 'stop-listening' };
  }
  if (/\b(confirm log ?out|yes,? log ?out|confirm sign ?out|yes,? sign ?out)\b/i.test(text)) {
    return { type: 'action', action: 'confirm-logout' };
  }
  if (/\b(cancel log ?out|don'?t log ?out|stay signed in|keep me signed in)\b/i.test(text)) {
    return { type: 'action', action: 'cancel-logout' };
  }
  if (/\b(log ?out|sign ?out|लॉग ?आउट)\b/i.test(text)) {
    return { type: 'action', action: 'request-logout' };
  }
  if (/\b(what can i say|voice commands|help|commands list|मदद)\b/i.test(text)) {
    return { type: 'action', action: 'voice-help' };
  }

  // Audio commentary & behavior voice commands (check BEFORE generic "mute" stop-audio!)
  if (/\b(mute commentary|quiet mode|stop narrating|stay quiet|shush|be quieter|less talking)\b/i.test(text)) {
    return { type: 'action', action: 'mute-commentary' };
  }
  if (/\b(unmute commentary|resume commentary|start narrating|speak updates)\b/i.test(text)) {
    return { type: 'action', action: 'unmute-commentary' };
  }
  if (/\b(minimal audio|minimal speech|minimal mode|speak less)\b/i.test(text)) {
    return { type: 'action', action: 'audio-minimal' };
  }
  if (/\b(balanced audio|balanced speech|balanced mode)\b/i.test(text)) {
    return { type: 'action', action: 'audio-balanced' };
  }
  if (/\b(descriptive audio|descriptive mode|continuous narration|describe more)\b/i.test(text)) {
    return { type: 'action', action: 'audio-descriptive' };
  }

  // Audio playback, natural interruption & speech speed commands
  if (/\b(read that again|repeat|say that again|last message|दोहरा|फिर से पढ़)\b/i.test(text)) {
    return { type: 'action', action: 'repeat-audio' };
  }
  if (/\b(pause audio|pause reading|pause speech|रोको|पॉज़)\b/i.test(text)) {
    return { type: 'action', action: 'pause-audio' };
  }
  if (/\b(resume audio|resume reading|continue reading|जारी रख)\b/i.test(text)) {
    return { type: 'action', action: 'resume-audio' };
  }
  if (
    /\b(stop talking|be quiet|silence|stop speaking|stop audio|mute|never mind|hold on|hang on|wait|enough)\b/i.test(
      text
    ) ||
    /^(stop|quiet)[.!?]*$/i.test(text) ||
    /(चुप|रुको|बस|शांत)/.test(text)
  ) {
    return { type: 'action', action: 'stop-audio' };
  }
  if (/\b(speak more slowly|speak slower|slow down|slower|धीरे बोल)\b/i.test(text)) {
    return { type: 'action', action: 'slow-down-speech' };
  }
  if (/\b(speak faster|speed up|faster|तेज़ बोल)\b/i.test(text)) {
    return { type: 'action', action: 'speed-up-speech' };
  }

  // Language switching
  if (/\b(change( my)? language to hindi|switch to hindi|speak hindi|hindi mode|हिंदी)\b/i.test(text)) {
    return { type: 'action', action: 'set-language-hi' };
  }
  if (/\b(change( my)? language to english|switch to english|speak english|english mode|अंग्रेज़ी)\b/i.test(text)) {
    return { type: 'action', action: 'set-language-en' };
  }

  // Night Mode & flashlight controls (check BEFORE camera/navigation intents)
  if (
    /\b(turn off night mode|exit night mode|disable night mode|deactivate night mode|leave night mode|night mode off|return to normal mode|switch to normal mode|back to normal mode|normal mode|day mode)\b/i.test(
      text
    ) ||
    /(नाइट मोड बंद|सामान्य मोड)/.test(text)
  ) {
    return { type: 'action', action: 'night-mode-off' };
  }
  if (
    /\b(turn on night mode|switch to night mode|activate night mode|enable night mode|enter night mode|start night mode|night mode on|going outside.*night mode|night mode)\b/i.test(
      text
    ) ||
    /(नाइट मोड चालू|नाइट मोड)/.test(text)
  ) {
    return { type: 'action', action: 'night-mode-on' };
  }
  if (
    /\b(turn off (the )?(flashlight|torch)|flashlight off|torch off|disable (the )?(flashlight|torch))\b/i.test(
      text
    ) ||
    /(फ्लैशलाइट बंद|टॉर्च बंद)/.test(text)
  ) {
    return { type: 'action', action: 'flashlight-off' };
  }
  if (
    /\b(turn on (the )?(flashlight|torch)|flashlight on|torch on|enable (the )?(flashlight|torch))\b/i.test(
      text
    ) ||
    /(फ्लैशलाइट चालू|टॉर्च चालू)/.test(text)
  ) {
    return { type: 'action', action: 'flashlight-on' };
  }

  // Detection mode voice controls
  if (/\b(quick mode|fast mode|quick detection)\b/i.test(text)) {
    return { type: 'action', action: 'detection-quick' };
  }
  if (/\b(detailed mode|deep mode|detailed detection)\b/i.test(text)) {
    return { type: 'action', action: 'detection-detailed' };
  }

  // Live camera & periodic visual analysis controls (check BEFORE generic navigation)
  if (/\b(turn off camera|stop camera|close camera|camera off|कैमरा बंद)\b/i.test(text)) {
    return { type: 'action', action: 'stop-camera' };
  }
  if (/\b(turn on camera|start camera|open camera|camera on|कैमरा शुरू|कैमरा चालू)\b/i.test(text)) {
    return { type: 'action', action: 'start-camera' };
  }
  if (/\b(switch camera|flip camera|change camera|rear camera|front camera|कैमरा बदल)\b/i.test(text)) {
    return { type: 'action', action: 'switch-camera' };
  }
  if (/\b(pause visual analysis|pause live assistance|pause live analysis|pause analysis|विश्लेषण रोक)\b/i.test(text)) {
    return { type: 'action', action: 'pause-live-analysis' };
  }
  if (/\b(resume visual analysis|resume live assistance|resume live analysis|resume analysis|विश्लेषण जारी)\b/i.test(text)) {
    return { type: 'action', action: 'resume-live-analysis' };
  }
  if (/\b(start live assistance|start live analysis|live assistance|live mode|लाइव सहायता)\b/i.test(text)) {
    return { type: 'action', action: 'start-live-assistance' };
  }
  if (/\b(has anything changed|what has changed|what changed|any changes|anything changed|कुछ बदला)\b/i.test(text)) {
    return { type: 'action', action: 'check-scene-changes' };
  }
  if (/\b(look again|check again|scan again|refresh view|फिर से देख)\b/i.test(text)) {
    return { type: 'action', action: 'look-again' };
  }
  if (/\b(what('s| is) around me|what is around|around me|describe my surroundings|आस-पास)\b/i.test(text)) {
    return { type: 'action', action: 'what-around-me' };
  }
  if (/\b(what('s| is) in front of me|what is in front|in front of me|मेरे सामने)\b/i.test(text)) {
    return { type: 'action', action: 'what-in-front' };
  }
  if (/\b(describe this place|what place is this|where am i)\b/i.test(text)) {
    return { type: 'action', action: 'describe-place' };
  }
  if (/\b(what can you see|what do you see|tell me what you see|क्या दिख रहा है)\b/i.test(text)) {
    return { type: 'action', action: 'analyze-latest-frame' };
  }
  if (/\b(take another picture|take another photo|retake|new picture|new photo|दूसरी तस्वीर)\b/i.test(text)) {
    return { type: 'action', action: 'retake-photo' };
  }
  if (/\b(clear context|forget image|new scan|reset scan)\b/i.test(text)) {
    return { type: 'action', action: 'clear-context' };
  }
  if (/\b(capture image|capture photo|capture|take photo|take picture|analy[sz]e this image|analy[sz]e image|analy[sz]e photo|scan now|तस्वीर लो|स्कैन)\b/i.test(text)) {
    return { type: 'action', action: 'capture-analyze' };
  }

  // Shopping actions
  if (/\b(add this to my shopping list|add this product|save this to shopping list)\b/i.test(text)) {
    return { type: 'action', action: 'add-last-to-shopping' };
  }
  const addNamedMatch = text.match(/^add\s+(.+?)\s+to\s+(?:my\s+)?shopping\s+list\.?$/i);
  if (addNamedMatch && addNamedMatch[1]?.trim()) {
    return { type: 'add-item', itemName: addNamedMatch[1].trim() };
  }
  if (/\b(show( me)? my saved products|saved products|favourite products|पसंदीदा उत्पाद)\b/i.test(text)) {
    return { type: 'action', action: 'show-saved-products' };
  }
  if (/\b(open (my )?shopping list|read (my )?shopping list|what('s| is) on my list|खरीदारी सूची)\b/i.test(text)) {
    return { type: 'action', action: 'read-shopping' };
  }

  // Onboarding
  if (/\b(personalise|personalize|onboarding|setup profile)\b/i.test(text)) {
    return { type: 'action', action: 'start-onboarding' };
  }

  // Vision mode requests
  if (/\b(open reading assistant|reading assistant|read this label|read this|medicine|medication|receipt|menu|expiry|label|document|लेबल|दवा|एक्सपायरी|यह पढ़)\b/i.test(text)) {
    return { type: 'navigate', view: 'reading', visionMode: 'reading' };
  }
  if (/\b(describe my surroundings|surroundings|around me|what object is in front|in front of me|room|आस-पास|मेरे सामने)\b/i.test(text)) {
    return { type: 'navigate', view: 'everyday', visionMode: 'everyday' };
  }
  if (/\b(identify the colou?r|what colou?r is this|colou?r mode|clothing|outfit|shirt|match|pattern|रंग|कपड़े)\b/i.test(text)) {
    return { type: 'navigate', view: 'clothing', visionMode: 'clothing' };
  }
  if (/\b(currency|rupee|rupees|inr|banknote|cash|note|coin|रुपया|रुपये|नोट|मुद्रा)\b/i.test(text)) {
    return { type: 'navigate', view: 'currency', visionMode: 'currency' };
  }
  if (/\b(open shopping assistant|shopping assistant|shopping|grocery|groceries|list|product|barcode|qr|price|शॉपिंग|खरीदारी)\b/i.test(text)) {
    return { type: 'navigate', view: 'shopping', visionMode: 'shopping' };
  }

  // Standard navigation
  if (/\b(go back|previous page|previous screen|back|पीछे जा)\b/i.test(text)) {
    return { type: 'action', action: 'go-back' };
  }
  if (/\b(preference|preferences|allergen|budget|brand|प्राथमिकता)\b/i.test(text)) {
    return { type: 'navigate', view: 'preferences' };
  }
  if (/\b(open settings|setting|settings|voice settings|speech speed|सेटिंग्स)\b/i.test(text)) {
    return { type: 'navigate', view: 'settings' };
  }
  if (/\b(account|profile|sign in|log in|sign up|खाता)\b/i.test(text)) {
    return { type: 'navigate', view: 'account' };
  }
  if (/\b(go home|home|dashboard|होम)\b/i.test(text)) {
    return { type: 'navigate', view: 'home' };
  }

  // Otherwise treat as contextual follow-up question about the latest image!
  return { type: 'followup', question: text };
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

export function formatShoppingListSpeech(items: ShoppingItem[], lang: AppLanguage = 'en'): string {
  const pending = items.filter((i) => !i.checked);
  if (items.length === 0) {
    return lang === 'hi' ? 'आपकी खरीदारी सूची खाली है।' : 'Your shopping list is empty.';
  }
  if (pending.length === 0) {
    return lang === 'hi'
      ? `आपकी खरीदारी सूची की सभी ${items.length} वस्तुएं हो चुकी हैं।`
      : `All ${items.length} items on your shopping list are checked off.`;
  }
  const summary = pending
    .map((item) => (item.quantity ? `${item.quantity} ${item.name}` : item.name))
    .join(', ');
  return lang === 'hi'
    ? `आपकी सूची में ${pending.length} बाकी वस्तुएं हैं: ${summary}।`
    : `You have ${pending.length} pending ${pending.length === 1 ? 'item' : 'items'} on your shopping list: ${summary}.`;
}

export function getTimeOfDayGreeting(
  preferredName: string,
  lang: AppLanguage = 'en',
  hour: number = new Date().getHours()
): string {
  const cleanName = preferredName.trim();
  if (lang === 'hi') {
    const salutation =
      hour < 12 ? 'सुप्रभात' : hour < 17 ? 'नमस्कार' : 'शुभ संध्या';
    return cleanName ? `${salutation}, ${cleanName}!` : `${salutation}!`;
  }
  const salutation =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return cleanName ? `${salutation}, ${cleanName}!` : `${salutation}!`;
}

export interface PipStateInputs {
  isError?: boolean;
  isListening?: boolean;
  isThinking?: boolean;
  isSpeaking?: boolean;
  isSuccess?: boolean;
}

export function derivePipState(
  inputs: PipStateInputs
): 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error' {
  if (inputs.isError) return 'error';
  if (inputs.isThinking) return 'thinking';
  if (inputs.isListening) return 'listening';
  if (inputs.isSpeaking) return 'speaking';
  if (inputs.isSuccess) return 'success';
  return 'idle';
}

