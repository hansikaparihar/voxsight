import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  getSupabaseStatus,
  type SupabaseStatus,
} from '../services/supabaseClient';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
  message?: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isPasswordRecovery: boolean;
  supabaseStatus: SupabaseStatus;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (email: string, password: string, fullName?: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSupabaseAuthError(rawMessage: string, action: 'login' | 'signup' | 'reset' | 'update'): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address has not been verified yet. Please check your inbox for the confirmation link before logging in.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'An account with this email address already exists. Please log in or reset your password.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Unable to reach the authentication server. Please check your internet connection and try again.';
  }
  if (action === 'signup' && lower.includes('password')) {
    return rawMessage || 'Your password does not meet the required security rules.';
  }
  return rawMessage || 'Authentication request could not be completed. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabaseStatus = useMemo(() => getSupabaseStatus(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(supabaseStatus.configured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  // Single centralized Supabase session check & auth state listener
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error:
          'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real accounts.',
      };
    }
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        const unconfirmed = error.message.toLowerCase().includes('email not confirmed');
        return {
          ok: false,
          needsEmailConfirmation: unconfirmed,
          error: mapSupabaseAuthError(error.message, 'login'),
        };
      }
      setIsPasswordRecovery(false);
      return { ok: true, message: 'Signed in successfully.' };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach the authentication server. Please check your internet connection.',
      };
    }
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, fullName?: string): Promise<AuthActionResult> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          ok: false,
          error:
            'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable account creation.',
        };
      }
      try {
        const cleanName = fullName?.trim() || '';
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
            data: cleanName
              ? {
                  full_name: cleanName,
                  preferred_name: cleanName,
                }
              : undefined,
          },
        });
        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error.message, 'signup') };
        }
        // Check for duplicate email when email confirmation is enabled (Supabase returns empty identities)
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            ok: false,
            error:
              'An account with this email address already exists. Please log in or reset your password.',
          };
        }
        if (data.session) {
          return { ok: true, needsEmailConfirmation: false, message: 'Account created and signed in.' };
        }
        return {
          ok: true,
          needsEmailConfirmation: true,
          message:
            'Account created. Please check your email inbox and click the verification link before logging in.',
        };
      } catch {
        return {
          ok: false,
          error: 'Network error while creating your account. Please try again.',
        };
      }
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    const supabase = getSupabaseClient();
    setIsPasswordRecovery(false);
    if (!supabase) {
      setSession(null);
      setUser(null);
      return;
    }
    try {
      await supabase.auth.signOut();
    } finally {
      setSession(null);
      setUser(null);
    }
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error:
          'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable password reset.',
      };
    }
    try {
      const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message, 'reset') };
      }
      return {
        ok: true,
        message: 'If an account matches that email, a password reset link has been sent to your inbox.',
      };
    } catch {
      return {
        ok: false,
        error: 'Network error while sending password reset link. Please try again.',
      };
    }
  }, []);

  const resendVerificationEmail = useCallback(async (email: string): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        ok: false,
        error:
          'Cloud authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to resend verification emails.',
      };
    }
    try {
      const emailRedirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo },
      });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message, 'signup') };
      }
      return {
        ok: true,
        message: 'Verification email sent. Please check your inbox and spam folder.',
      };
    } catch {
      return {
        ok: false,
        error: 'Network error while sending verification email. Please try again.',
      };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, error: 'Cloud authentication is not configured yet.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message, 'update') };
      }
      setIsPasswordRecovery(false);
      return { ok: true, message: 'Your password has been updated successfully.' };
    } catch {
      return {
        ok: false,
        error: 'Network error while updating your password. Please try again.',
      };
    }
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      loading,
      isPasswordRecovery,
      supabaseStatus,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      resendVerificationEmail,
      updatePassword,
      clearPasswordRecovery,
    }),
    [
      clearPasswordRecovery,
      isPasswordRecovery,
      loading,
      requestPasswordReset,
      resendVerificationEmail,
      session,
      signIn,
      signOut,
      signUp,
      supabaseStatus,
      updatePassword,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
