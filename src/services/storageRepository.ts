import type {
  ActivityEntry,
  AudioSettings,
  ShoppingItem,
  UserPreferences,
  UserProfile,
  VisionAnalysisResult,
  VoxsightAppData,
} from '../utils/voxsightLogic';

const STORAGE_KEY = 'voxsight_workspace_v1';

export interface VoxsightRepository {
  readonly adapterName: 'local-storage' | 'cloud-firestore';
  load(): VoxsightAppData;
  save(data: VoxsightAppData): void;
  clearHistory(data: VoxsightAppData): VoxsightAppData;
  resetAll(): VoxsightAppData;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  verbosity: 'balanced',
  readingPriority: 'safety',
  preferredCurrency: 'USD',
  allergenAlerts: ['Peanuts'],
  describeColors: true,
  textScale: 100,
  highContrast: false,
  thickFocusRing: false,
  reducedMotion: false,
  confirmBeforeDelete: true,
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  voiceURI: '',
  speechRate: 1.0,
  speechPitch: 1.0,
  autoSpeak: true,
  cameraFacing: 'environment',
};

export const DEFAULT_PROFILE: UserProfile = {
  displayName: 'Maya Patel',
  greetingName: 'Maya',
  assistanceProfile: 'low-vision',
  emergencyContactName: '',
  emergencyContactPhone: '',
  preferredLanguageLabel: 'English',
  isSampleLocalProfile: true,
};

export const SAMPLE_SHOPPING_ITEMS: ShoppingItem[] = [
  {
    id: 'sample-oat-milk',
    name: 'Unsweetened Oat Milk',
    quantity: '1 carton',
    category: 'Dairy Free',
    notes: 'Check shelf label for allergen-free seal',
    checked: false,
    isSample: true,
    createdAt: '2026-12-26T08:00:00.000Z',
  },
  {
    id: 'sample-bananas',
    name: 'Fresh Bananas',
    quantity: '1 bunch',
    category: 'Produce',
    notes: 'Slightly green preferred',
    checked: false,
    isSample: true,
    createdAt: '2026-12-26T08:05:00.000Z',
  },
  {
    id: 'sample-vitamind',
    name: 'Vitamin D3 1000 IU',
    quantity: '1 bottle',
    category: 'Pharmacy',
    notes: 'Verify expiry date with Medicine Reader',
    checked: false,
    isSample: true,
    createdAt: '2026-12-26T08:10:00.000Z',
  },
  {
    id: 'sample-green-tea',
    name: 'Loose Leaf Green Tea',
    quantity: '1 tin',
    category: 'Pantry',
    notes: 'Sample item — already picked up',
    checked: true,
    isSample: true,
    createdAt: '2026-12-25T17:30:00.000Z',
  },
];

export function createDefaultAppData(): VoxsightAppData {
  return {
    shoppingItems: SAMPLE_SHOPPING_ITEMS.map((item) => ({ ...item })),
    activityLog: [],
    scanHistory: [],
    preferences: { ...DEFAULT_PREFERENCES, allergenAlerts: [...DEFAULT_PREFERENCES.allergenAlerts] },
    audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
    profile: { ...DEFAULT_PROFILE },
  };
}

function mergeWithDefaults(raw: unknown): VoxsightAppData {
  const defaults = createDefaultAppData();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<VoxsightAppData>;

  return {
    shoppingItems: Array.isArray(obj.shoppingItems) ? obj.shoppingItems : defaults.shoppingItems,
    activityLog: Array.isArray(obj.activityLog) ? obj.activityLog : defaults.activityLog,
    scanHistory: Array.isArray(obj.scanHistory) ? obj.scanHistory : defaults.scanHistory,
    preferences: {
      ...defaults.preferences,
      ...(obj.preferences && typeof obj.preferences === 'object' ? obj.preferences : {}),
      allergenAlerts: Array.isArray(obj.preferences?.allergenAlerts)
        ? obj.preferences.allergenAlerts
        : defaults.preferences.allergenAlerts,
    },
    audioSettings: {
      ...defaults.audioSettings,
      ...(obj.audioSettings && typeof obj.audioSettings === 'object' ? obj.audioSettings : {}),
    },
    profile: {
      ...defaults.profile,
      ...(obj.profile && typeof obj.profile === 'object' ? obj.profile : {}),
    },
  };
}

/**
 * Active LocalStorage adapter.
 * To connect Cloud Firestore later, implement `VoxsightRepository` with
 * Firestore reads/writes keyed to `auth.currentUser.uid`.
 */
export const localVoxsightRepository: VoxsightRepository = {
  adapterName: 'local-storage',
  load(): VoxsightAppData {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return createDefaultAppData();
      return mergeWithDefaults(JSON.parse(saved));
    } catch {
      return createDefaultAppData();
    }
  },
  save(data: VoxsightAppData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage quota exceeded or unavailable; ignore gracefully.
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
    const defaults = createDefaultAppData();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    return defaults;
  },
};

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
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
}
