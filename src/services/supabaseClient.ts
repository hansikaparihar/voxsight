import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseStatus {
  configured: boolean;
  urlPresent: boolean;
  urlValid: boolean;
  anonKeyPresent: boolean;
  requiredEnvKeys: string[];
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const SUPABASE_REQUIRED_ENV_KEYS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'];

function isValidSupabaseUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getSupabaseStatus(): SupabaseStatus {
  const urlPresent = Boolean(SUPABASE_URL);
  const urlValid = isValidSupabaseUrl(SUPABASE_URL);
  const anonKeyPresent = Boolean(SUPABASE_ANON_KEY);
  return {
    configured: Boolean(urlValid && anonKeyPresent),
    urlPresent,
    urlValid,
    anonKeyPresent,
    requiredEnvKeys: SUPABASE_REQUIRED_ENV_KEYS,
  };
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isValidSupabaseUrl(SUPABASE_URL) || !SUPABASE_ANON_KEY) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
