import type {
  ActivityEntry,
  AudioSettings,
  SavedProduct,
  ShoppingItem,
  UserPreferences,
  UserProfile,
  VisionAnalysisResult,
  VoxsightAppData,
} from '../utils/voxsightLogic';
import { getSupabaseClient } from './supabaseClient';

const STORAGE_KEY = 'voxsight_workspace_v2';

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  verbosity: 'detailed',
  readingPriority: 'safety',
  allergenAlerts: [],
  describeColors: true,
  favoriteBrands: [],
  favoriteCategories: [],
  budgetRange: '',
  shoppingNotes: '',
  textScale: 100,
  highContrast: false,
  thickFocusRing: true,
  reducedMotion: false,
  storeScanHistory: true,
  pipAnimations: true,
  nightMode: false,
  detectionMode: 'balanced',
  audioBehavior: 'balanced',
  commentaryMuted: false,
  voiceEngine: 'natural-ai',
  neuralVoice: 'Kore',
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  voiceURI: '',
  speechRate: 1.0,
  speechPitch: 1.0,
  autoSpeak: true,
  cameraFacing: 'environment',
};

export const DEFAULT_PROFILE: UserProfile = {
  preferredName: '',
  onboardingCompleted: false,
  assistanceProfile: 'balanced',
  emergencyContactName: '',
  emergencyContactPhone: '',
};

/** Clean empty starting state — no fake names or sample identities. */
export function createCleanAppData(): VoxsightAppData {
  return {
    shoppingItems: [],
    savedProducts: [],
    activityLog: [],
    scanHistory: [],
    preferences: {
      ...DEFAULT_PREFERENCES,
      allergenAlerts: [],
      favoriteBrands: [],
      favoriteCategories: [],
    },
    audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
    profile: { ...DEFAULT_PROFILE },
  };
}

function mergeWithDefaults(raw: unknown): VoxsightAppData {
  const clean = createCleanAppData();
  if (!raw || typeof raw !== 'object') return clean;
  const obj = raw as Partial<VoxsightAppData>;

  return {
    shoppingItems: Array.isArray(obj.shoppingItems) ? obj.shoppingItems : [],
    savedProducts: Array.isArray(obj.savedProducts) ? obj.savedProducts : [],
    activityLog: Array.isArray(obj.activityLog) ? obj.activityLog : [],
    scanHistory: Array.isArray(obj.scanHistory) ? obj.scanHistory : [],
    preferences: {
      ...clean.preferences,
      ...(obj.preferences && typeof obj.preferences === 'object' ? obj.preferences : {}),
      allergenAlerts: Array.isArray(obj.preferences?.allergenAlerts)
        ? obj.preferences.allergenAlerts
        : [],
      favoriteBrands: Array.isArray(obj.preferences?.favoriteBrands)
        ? obj.preferences.favoriteBrands
        : [],
      favoriteCategories: Array.isArray(obj.preferences?.favoriteCategories)
        ? obj.preferences.favoriteCategories
        : [],
    },
    audioSettings: {
      ...clean.audioSettings,
      ...(obj.audioSettings && typeof obj.audioSettings === 'object' ? obj.audioSettings : {}),
    },
    profile: {
      ...clean.profile,
      ...(obj.profile && typeof obj.profile === 'object' ? obj.profile : {}),
    },
  };
}

export const localRepository = {
  load(): VoxsightAppData {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return createCleanAppData();
      return mergeWithDefaults(JSON.parse(saved));
    } catch {
      return createCleanAppData();
    }
  },
  save(data: VoxsightAppData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage unavailable or full.
    }
  },
  clearHistory(data: VoxsightAppData): VoxsightAppData {
    const next: VoxsightAppData = {
      ...data,
      activityLog: [],
      scanHistory: [],
    };
    this.save(next);
    return next;
  },
  resetAll(): VoxsightAppData {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error.
    }
    return createCleanAppData();
  },
};

/** Optional real Supabase loader/saver invoked ONLY when Supabase Auth session is active. */
export async function loadFromSupabase(userId: string): Promise<Partial<VoxsightAppData> | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const [profileRes, prefsRes, shopRes, prodRes, histRes] = await Promise.all([
    supabase.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('preferences').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('shopping_items').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('saved_products').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('scan_history').select('*').eq('user_id', userId).order('analyzed_at', { ascending: false }).limit(30),
  ]);

  if (profileRes.error && prefsRes.error) {
    throw new Error(profileRes.error.message || prefsRes.error.message);
  }

  const result: Partial<VoxsightAppData> = {};

  if (profileRes.data) {
    result.profile = {
      fullName: profileRes.data.full_name ?? '',
      preferredName: profileRes.data.preferred_name ?? '',
      onboardingCompleted: Boolean(profileRes.data.onboarding_completed),
      assistanceProfile: profileRes.data.assistance_profile ?? 'balanced',
      emergencyContactName: '',
      emergencyContactPhone: '',
    };
  }

  if (prefsRes.data || profileRes.data) {
    const p = profileRes.data;
    const pr = prefsRes.data;
    result.preferences = {
      language: pr?.preferred_language === 'hi' || p?.preferred_language === 'hi' ? 'hi' : 'en',
      verbosity:
        pr?.verbosity === 'concise' || p?.description_preference === 'concise'
          ? 'concise'
          : 'detailed',
      readingPriority: pr?.reading_priority ?? 'safety',
      allergenAlerts: pr?.allergen_alerts ?? [],
      describeColors: Boolean(pr?.describe_colors ?? true),
      favoriteBrands: pr?.favorite_brands ?? p?.favourite_brands ?? [],
      favoriteCategories: pr?.favorite_categories ?? p?.favourite_categories ?? [],
      budgetRange: pr?.budget_range ?? '',
      shoppingNotes: pr?.shopping_notes ?? p?.shopping_preferences ?? '',
      textScale: pr?.text_scale ?? 100,
      highContrast: Boolean(pr?.high_contrast),
      thickFocusRing: Boolean(pr?.thick_focus_ring ?? true),
      reducedMotion: Boolean(pr?.reduced_motion),
      storeScanHistory: Boolean(pr?.store_scan_history ?? true),
      pipAnimations: Boolean(pr?.pip_animations ?? true),
      nightMode: Boolean(pr?.night_mode ?? false),
      detectionMode:
        pr?.detection_mode === 'quick' || pr?.detection_mode === 'detailed'
          ? pr.detection_mode
          : 'balanced',
      audioBehavior:
        pr?.audio_behavior === 'minimal' || pr?.audio_behavior === 'descriptive'
          ? pr.audio_behavior
          : 'balanced',
      commentaryMuted: Boolean(pr?.commentary_muted ?? false),
      voiceEngine: pr?.voice_engine === 'browser' ? 'browser' : 'natural-ai',
      neuralVoice:
        pr?.neural_voice === 'Zephyr' ||
        pr?.neural_voice === 'Puck' ||
        pr?.neural_voice === 'Charon' ||
        pr?.neural_voice === 'Fenrir'
          ? pr.neural_voice
          : 'Kore',
    };
    result.audioSettings = {
      voiceURI: pr?.preferred_voice_uri ?? '',
      speechRate: Number(pr?.speech_speed ?? p?.speech_speed ?? 1.0),
      speechPitch: Number(pr?.speech_pitch ?? 1.0),
      autoSpeak: Boolean(pr?.auto_speak ?? true),
      cameraFacing: pr?.camera_facing === 'user' ? 'user' : 'environment',
    };
  }

  if (Array.isArray(shopRes.data)) {
    result.shoppingItems = shopRes.data.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: r.quantity ?? '1',
      category: r.category ?? 'Groceries',
      notes: r.notes ?? '',
      checked: Boolean(r.checked),
      createdAt: r.created_at,
    }));
  }

  if (Array.isArray(prodRes.data)) {
    result.savedProducts = prodRes.data.map((r) => ({
      id: r.id,
      name: r.name,
      brand: r.brand ?? '',
      category: r.category ?? 'Groceries',
      priceText: r.price_text ?? '',
      barcode: r.barcode ?? '',
      notes: r.notes ?? '',
      createdAt: r.created_at,
    }));
  }

  if (Array.isArray(histRes.data)) {
    result.scanHistory = histRes.data.map((r) => ({
      id: r.id,
      mode: r.mode,
      model: r.model ?? 'gemini-helium',
      analyzedAt: r.analyzed_at,
      title: r.title,
      spokenSummary: r.spoken_summary,
      detailedDescription: r.detailed_description ?? '',
      confidenceNote: r.confidence_note ?? '',
      warnings: r.warnings ?? [],
      detectedItems: r.detected_items ?? [],
      structuredFields: Array.isArray(r.structured_fields) ? r.structured_fields : [],
      textChunks: r.text_chunks ?? [],
      customQuestion: r.custom_question ?? undefined,
      barcodeValue: r.barcode_value ?? undefined,
      language: profileRes.data?.preferred_language === 'hi' ? 'hi' : 'en',
    }));
  }

  return result;
}

export async function syncProfileAndPreferencesToSupabase(
  userId: string,
  profile: UserProfile,
  prefs: UserPreferences,
  audio: AudioSettings,
  email?: string | null
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };

  const [profileRes, prefsRes] = await Promise.all([
    supabase.from('user_profiles').upsert({
      user_id: userId,
      email: email ?? '',
      full_name: profile.fullName ?? '',
      preferred_name: profile.preferredName,
      preferred_language: prefs.language,
      speech_speed: audio.speechRate,
      description_preference: prefs.verbosity,
      reading_priority: prefs.readingPriority,
      describe_colors: prefs.describeColors,
      allergen_alerts: prefs.allergenAlerts,
      shopping_preferences: prefs.shoppingNotes,
      favourite_categories: prefs.favoriteCategories,
      favourite_brands: prefs.favoriteBrands,
      budget_range: prefs.budgetRange,
      onboarding_completed: profile.onboardingCompleted,
      assistance_profile: profile.assistanceProfile,
      updated_at: new Date().toISOString(),
    }),
    supabase.from('preferences').upsert({
      user_id: userId,
      preferred_language: prefs.language,
      speech_speed: audio.speechRate,
      speech_pitch: audio.speechPitch,
      preferred_voice_uri: audio.voiceURI,
      auto_speak: audio.autoSpeak,
      verbosity: prefs.verbosity,
      reading_priority: prefs.readingPriority,
      describe_colors: prefs.describeColors,
      allergen_alerts: prefs.allergenAlerts,
      favorite_categories: prefs.favoriteCategories,
      favorite_brands: prefs.favoriteBrands,
      budget_range: prefs.budgetRange,
      shopping_notes: prefs.shoppingNotes,
      text_scale: prefs.textScale,
      high_contrast: prefs.highContrast,
      thick_focus_ring: prefs.thickFocusRing,
      reduced_motion: prefs.reducedMotion,
      camera_facing: audio.cameraFacing,
      store_scan_history: prefs.storeScanHistory,
      pip_animations: prefs.pipAnimations,
      night_mode: prefs.nightMode,
      detection_mode: prefs.detectionMode,
      audio_behavior: prefs.audioBehavior,
      commentary_muted: prefs.commentaryMuted,
      voice_engine: prefs.voiceEngine,
      neural_voice: prefs.neuralVoice,
      updated_at: new Date().toISOString(),
    }),
  ]);

  if (profileRes.error) return { ok: false, error: profileRes.error.message };
  if (prefsRes.error) {
    // Graceful retry if user's existing Supabase schema predates newly added preference columns.
    const msg = prefsRes.error.message.toLowerCase();
    const optionalCols = [
      ['pip_animations', prefs.pipAnimations],
      ['night_mode', prefs.nightMode],
      ['detection_mode', prefs.detectionMode],
      ['audio_behavior', prefs.audioBehavior],
      ['commentary_muted', prefs.commentaryMuted],
      ['voice_engine', prefs.voiceEngine],
      ['neural_voice', prefs.neuralVoice],
    ] as const;
    if (optionalCols.some(([col]) => msg.includes(col))) {
      const retryPayload: Record<string, unknown> = {
        user_id: userId,
        preferred_language: prefs.language,
        speech_speed: audio.speechRate,
        speech_pitch: audio.speechPitch,
        preferred_voice_uri: audio.voiceURI,
        auto_speak: audio.autoSpeak,
        verbosity: prefs.verbosity,
        reading_priority: prefs.readingPriority,
        describe_colors: prefs.describeColors,
        allergen_alerts: prefs.allergenAlerts,
        favorite_categories: prefs.favoriteCategories,
        favorite_brands: prefs.favoriteBrands,
        budget_range: prefs.budgetRange,
        shopping_notes: prefs.shoppingNotes,
        text_scale: prefs.textScale,
        high_contrast: prefs.highContrast,
        thick_focus_ring: prefs.thickFocusRing,
        reduced_motion: prefs.reducedMotion,
        camera_facing: audio.cameraFacing,
        store_scan_history: prefs.storeScanHistory,
        updated_at: new Date().toISOString(),
      };
      for (const [col, val] of optionalCols) {
        if (!msg.includes(col)) retryPayload[col] = val;
      }
      const retry = await supabase.from('preferences').upsert(retryPayload);
      if (retry.error) return { ok: false, error: retry.error.message };
      return { ok: true };
    }
    return { ok: false, error: prefsRes.error.message };
  }
  return { ok: true };
}

export async function syncShoppingItemUpsert(userId: string, item: ShoppingItem): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from('shopping_items').upsert({
    id: item.id,
    user_id: userId,
    name: item.name,
    quantity: item.quantity,
    category: item.category,
    notes: item.notes,
    checked: item.checked,
    updated_at: new Date().toISOString(),
  });
}

export async function syncShoppingItemDelete(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from('shopping_items').delete().eq('user_id', userId).eq('id', id);
}

export async function syncSavedProductUpsert(userId: string, product: SavedProduct): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from('saved_products').upsert({
    id: product.id,
    user_id: userId,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price_text: product.priceText,
    barcode: product.barcode,
    notes: product.notes,
  });
}

export async function syncSavedProductDelete(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from('saved_products').delete().eq('user_id', userId).eq('id', id);
}

export function createActivityEntry(
  partial: Omit<ActivityEntry, 'id' | 'timestamp'>
): ActivityEntry {
  return {
    ...partial,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
}

export function createScanRecord(
  payload: Omit<VisionAnalysisResult, 'id'>
): VisionAnalysisResult {
  return {
    ...payload,
    id: crypto.randomUUID ? crypto.randomUUID() : `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
}

export function createClientId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
