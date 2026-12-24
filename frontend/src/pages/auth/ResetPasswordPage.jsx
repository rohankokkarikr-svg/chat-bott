import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { extractAuthUrlError, extractRecoveryCredentials } from '../../utils/authUrl';

export function ResetPasswordPage() {
  const navigate = useNavigate();

  const session = useAuthStore((s) => s.session);
  const initializing = useAuthStore((s) => s.initializing);
  const passwordRecoveryReady = useAuthStore((s) => s.passwordRecoveryReady);
  const verifyRecoveryFromUrl = useAuthStore((s) => s.verifyRecoveryFromUrl);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const authLoading = useAuthStore((s) => s.authLoading);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const successMessage = useAuthStore((s) => s.successMessage);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState(() => extractAuthUrlError());
  const [verifyingLink, setVerifyingLink] = useState(() => {
    const creds = extractRecoveryCredentials();
    return Boolean(
      !creds.errorDescription &&
        (creds.tokenHash || creds.code || (creds.accessToken && creds.refreshToken))
    );
  });
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    clearFeedback();
    if (!verifyingLink) return undefined;

    let cancelled = false;
    verifyRecoveryFromUrl().then((result) => {
      if (cancelled) return;
      setVerifyingLink(false);
      if (!result?.ok && result?.error) {
        setLocalError(result.error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [clearFeedback, verifyRecoveryFromUrl, verifyingLink]);

  const canUpdatePassword = Boolean(session || passwordRecoveryReady);
  const isCheckingSession = initializing || verifyingLink;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (newPassword.length < 6) {
      setLocalError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    const result = await updatePassword(newPassword);
    if (result.ok) {
      setUpdated(true);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Complete your password recovery for Nexa AI."
      errorMessage={localError || errorMessage}
      successMessage={successMessage}
    >
      {isCheckingSession ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-neutral-500">
          <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
          <span>Verifying recovery link...</span>
        </div>
      ) : updated ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('/', { replace: true })}
            className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:from-violet-500 hover:to-blue-500 cursor-pointer"
          >
            Continue to Nexa AI
          </button>
        </div>
      ) : !canUpdatePassword ? (
        <div className="space-y-4 text-xs text-neutral-600 dark:text-neutral-300">
          <p className="leading-relaxed">
            Open the password reset link sent to your email to verify this recovery session, or
            request a new reset link below.
          </p>
          <div className="flex items-center justify-between gap-2">
            <Link
              to="/forgot-password"
              className="rounded-xl bg-violet-600 px-3.5 py-2 font-medium text-white hover:bg-violet-500"
            >
              Request new reset link
            </Link>
            <Link
              to="/login"
              className="font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-password"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              New password
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                disabled={!isSupabaseConfigured || authLoading}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] pl-3.5 pr-10 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Confirm new password
            </label>
            <input
              id="reset-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              disabled={!isSupabaseConfigured || authLoading}
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-3.5 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!isSupabaseConfigured || authLoading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {authLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Updating password...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
