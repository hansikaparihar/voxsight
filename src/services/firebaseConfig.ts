/**
 * Firebase Integration Readiness Layer
 *
 * VOXSIGHT is structured to swap from the active LocalStorage adapter to
 * Firebase Authentication + Cloud Firestore without rewriting UI components.
 *
 * No credentials are hardcoded here. To enable cloud sync later, connect
 * Firebase in your environment and provide a Firestore adapter matching
 * `VoxsightRepository` in `src/services/storageRepository.ts`.
 */

export interface FirebaseIntegrationStatus {
  configured: boolean;
  authMode: 'local-only' | 'firebase-auth';
  databaseMode: 'local-storage' | 'cloud-firestore';
  plannedCollections: string[];
  requiredEnvKeys: string[];
}

export const FIREBASE_PLANNED_COLLECTIONS = [
  'users/{uid}/profile',
  'users/{uid}/preferences',
  'users/{uid}/audioSettings',
  'users/{uid}/shoppingItems',
  'users/{uid}/scanHistory',
  'users/{uid}/activityLog',
];

export const FIREBASE_REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
];

export function getFirebaseIntegrationStatus(): FirebaseIntegrationStatus {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const configured = Boolean(apiKey && projectId);

  return {
    configured,
    authMode: configured ? 'firebase-auth' : 'local-only',
    databaseMode: configured ? 'cloud-firestore' : 'local-storage',
    plannedCollections: FIREBASE_PLANNED_COLLECTIONS,
    requiredEnvKeys: FIREBASE_REQUIRED_ENV_KEYS,
  };
}
