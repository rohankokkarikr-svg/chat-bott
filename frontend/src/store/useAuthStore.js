import { create } from 'zustand';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { extractRecoveryCredentials, isRecoveryRedirectUrl } from '../utils/authUrl';

let authSubscription = null;

function formatAuthError(error, fallbackMessage) {
  if (!error) return fallbackMessage;
  const msg = error.message || fallbackMessage;
  if (msg.toLowerCase().includes('email not confirmed')) {
    return 'Please verify your email address before logging in. You can resend the confirmation email below.';
  }
  if (msg.toLowerCase().includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  return msg;
}

export const useAuthStore = create((set) => ({
  user: null,
  session: null,
  initializing: true,
  authLoading: false,
  errorMessage: '',
  successMessage: '',
  passwordRecoveryReady: false,

  clearFeedback: () => set({ errorMessage: '', successMessage: '' }),

  /**
   * Initializes the active Supabase session and subscribes to auth state changes.
   * Safe to call on app mount; returns an unsubscribe cleanup function.
   */
  initializeAuth: () => {
    if (!isSupabaseConfigured || !supabase) {
      set({
        user: null,
        session: null,
        initializing: false,
      });
      return () => {};
    }

    const recoveryUrlDetected = isRecoveryRedirectUrl();

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) {
          set({
            user: null,
            session: null,
            initializing: false,
            errorMessage: formatAuthError(error, 'Failed to restore authentication session.'),
          });
          return;
        }
        set((state) => ({
          session: data.session ?? null,
          user: data.session?.user ?? null,
          initializing: false,
          passwordRecoveryReady:
            state.passwordRecoveryReady ||
            (Boolean(data.session) && recoveryUrlDetected),
        }));
      })
      .catch(() => {
        set({
          user: null,
          session: null,
          initializing: false,
          errorMessage: 'Unable to reach Supabase authentication service.',
        });
      });

    if (authSubscription) {
      authSubscription.unsubscribe();
      authSubscription = null;
    }

    const { data: listenerData } = supabase.auth.onAuthStateChange(
      (event, session) => {
        set((state) => ({
          session: session ?? null,
          user: session?.user ?? null,
          initializing: false,
          passwordRecoveryReady:
            event === 'PASSWORD_RECOVERY'
              ? true
              : event === 'SIGNED_OUT'
                ? false
                : state.passwordRecoveryReady,
        }));
      }
    );

    authSubscription = listenerData?.subscription ?? null;

    return () => {
      if (authSubscription) {
        authSubscription.unsubscribe();
        authSubscription = null;
      }
    };
  },

  verifyRecoveryFromUrl: async () => {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured yet.' };
    }

    const creds = extractRecoveryCredentials();
    if (creds.errorDescription) {
      return { ok: false, error: creds.errorDescription };
    }

    // Check if Supabase auto-detection already established the recovery session
    try {
      const { data: existing } = await supabase.auth.getSession();
      if (existing?.session) {
        set({
          session: existing.session,
          user: existing.session.user ?? null,
          initializing: false,
          passwordRecoveryReady: true,
        });
        return { ok: true };
      }
    } catch {
      // Continue with explicit recovery parameter handling below
    }

    // Support Supabase email template OTP / token_hash format (`?token_hash=...&type=recovery`)
    if (creds.tokenHash && creds.type === 'recovery') {
      try {
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: creds.tokenHash,
          type: 'recovery',
        });
        if (error) {
          return {
            ok: false,
            error: formatAuthError(error, 'This password reset link is invalid or has expired.'),
          };
        }
        if (data?.session) {
          set({
            session: data.session,
            user: data.session.user ?? null,
            initializing: false,
            passwordRecoveryReady: true,
          });
          return { ok: true };
        }
      } catch {
        return { ok: false, error: 'Network error while verifying password reset link.' };
      }
    }

    // Support PKCE authorization code (`?code=...`) if detectSessionInUrl has not exchanged it yet
    if (creds.code) {
      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(creds.code);
        if (error) {
          return {
            ok: false,
            error: formatAuthError(error, 'This password reset link is invalid or has expired.'),
          };
        }
        if (data?.session) {
          set({
            session: data.session,
            user: data.session.user ?? null,
            initializing: false,
            passwordRecoveryReady: true,
          });
          return { ok: true };
        }
      } catch {
        return { ok: false, error: 'Network error while verifying password reset link.' };
      }
    }

    // Fallback for implicit hash (`#access_token=...&refresh_token=...`)
    if (creds.accessToken && creds.refreshToken) {
      try {
        const { data, error } = await supabase.auth.setSession({
          access_token: creds.accessToken,
          refresh_token: creds.refreshToken,
        });
        if (error) {
          return {
            ok: false,
            error: formatAuthError(error, 'This password reset link is invalid or has expired.'),
          };
        }
        if (data?.session) {
          set({
            session: data.session,
            user: data.session.user ?? null,
            initializing: false,
            passwordRecoveryReady: true,
          });
          return { ok: true };
        }
      } catch {
        return { ok: false, error: 'Network error while verifying password reset link.' };
      }
    }

    return { ok: false, error: '' };
  },

  signUp: async ({ fullName, email, password }) => {
    if (!supabase) {
      set({
        errorMessage: 'Supabase is not configured yet. Add your credentials to frontend/.env first.',
      });
      return { ok: false };
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) {
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Could not create your account.'),
        });
        return { ok: false };
      }

      // Supabase returns an obfuscated user with empty identities if the email already exists
      // while email confirmation is enabled.
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        set({
          authLoading: false,
          errorMessage:
            'An account with this email may already exist. Try signing in or resetting your password.',
        });
        return { ok: false };
      }

      if (data.session) {
        set({
          authLoading: false,
          session: data.session,
          user: data.session.user,
          successMessage: 'Account created successfully! Redirecting to Nexa AI...',
        });
        return { ok: true, requiresEmailVerification: false };
      }

      set({
        authLoading: false,
        successMessage:
          'Account created! Please check your email inbox and click the verification link before signing in.',
      });
      return { ok: true, requiresEmailVerification: true };
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while creating your account. Please try again.',
      });
      return { ok: false };
    }
  },

  signIn: async ({ email, password }) => {
    if (!supabase) {
      set({
        errorMessage: 'Supabase is not configured yet. Add your credentials to frontend/.env first.',
      });
      return { ok: false };
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        const isUnconfirmed = error.message
          ?.toLowerCase()
          .includes('email not confirmed');
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Unable to sign in.'),
        });
        return { ok: false, unconfirmedEmail: isUnconfirmed };
      }

      set({
        authLoading: false,
        session: data.session,
        user: data.user,
        successMessage: 'Signed in successfully.',
      });
      return { ok: true };
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while signing in. Please try again.',
      });
      return { ok: false };
    }
  },

  resendVerificationEmail: async (email) => {
    if (!supabase) return { ok: false };
    if (!email.trim()) {
      set({ errorMessage: 'Enter your email address first to resend verification.' });
      return { ok: false };
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) {
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Could not resend verification email.'),
        });
        return { ok: false };
      }

      set({
        authLoading: false,
        successMessage: 'Verification email sent! Please check your inbox and spam folder.',
      });
      return { ok: true };
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while resending verification email.',
      });
      return { ok: false };
    }
  },

  sendPasswordReset: async (email) => {
    if (!supabase) {
      set({
        errorMessage: 'Supabase is not configured yet. Add your credentials to frontend/.env first.',
      });
      return { ok: false };
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Failed to send password reset email.'),
        });
        return { ok: false };
      }

      set({
        authLoading: false,
        successMessage:
          'If an account exists for that email, a password reset link has been sent.',
      });
      return { ok: true };
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while sending password reset email.',
      });
      return { ok: false };
    }
  },

  updatePassword: async (newPassword) => {
    if (!supabase) {
      set({
        errorMessage: 'Supabase is not configured yet.',
      });
      return { ok: false };
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Could not update password.'),
        });
        return { ok: false };
      }

      set({
        authLoading: false,
        passwordRecoveryReady: false,
        successMessage: 'Password updated successfully! You can now continue to Nexa AI.',
      });
      return { ok: true };
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while updating password.',
      });
      return { ok: false };
    }
  },

  signOut: async () => {
    if (!supabase) {
      set({ user: null, session: null });
      return;
    }

    set({ authLoading: true, errorMessage: '', successMessage: '' });

    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        set({
          authLoading: false,
          errorMessage: formatAuthError(error, 'Failed to sign out cleanly.'),
        });
        return;
      }

      set({
        user: null,
        session: null,
        authLoading: false,
        passwordRecoveryReady: false,
        successMessage: 'You have been signed out.',
      });
    } catch {
      set({
        authLoading: false,
        errorMessage: 'Network error while signing out.',
      });
    }
  },
}));
