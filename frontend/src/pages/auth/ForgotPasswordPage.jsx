import { ArrowLeft, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';

export function ForgotPasswordPage() {
  const sendPasswordReset = useAuthStore((s) => s.sendPasswordReset);
  const authLoading = useAuthStore((s) => s.authLoading);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const successMessage = useAuthStore((s) => s.successMessage);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);

  const [email, setEmail] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    clearFeedback();
  }, [clearFeedback]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (!email.trim()) {
      setLocalError('Please enter the email address associated with your account.');
      return;
    }

    await sendPasswordReset(email);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we will send you a recovery link."
      errorMessage={localError || errorMessage}
      successMessage={successMessage}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            disabled={!isSupabaseConfigured || authLoading}
            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-3.5 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={!isSupabaseConfigured || authLoading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          {authLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Sending reset link...</span>
            </>
          ) : (
            <span>Send Reset Link</span>
          )}
        </button>
      </form>

      <div className="text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Sign In</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
