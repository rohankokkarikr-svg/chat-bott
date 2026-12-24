import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, MailCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import { extractAuthUrlError } from '../../utils/authUrl';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const signIn = useAuthStore((s) => s.signIn);
  const resendVerificationEmail = useAuthStore((s) => s.resendVerificationEmail);
  const authLoading = useAuthStore((s) => s.authLoading);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const successMessage = useAuthStore((s) => s.successMessage);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState(() => extractAuthUrlError());
  const [needsVerification, setNeedsVerification] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/';

  useEffect(() => {
    clearFeedback();
  }, [clearFeedback]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    setNeedsVerification(false);

    if (!email.trim() || !password) {
      setLocalError('Please enter both your email and password.');
      return;
    }

    const result = await signIn({ email, password });
    if (result.ok) {
      navigate(redirectTo, { replace: true });
      return;
    }

    if (result.unconfirmedEmail) {
      setNeedsVerification(true);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to your Nexa AI workspace."
      errorMessage={localError || errorMessage}
      successMessage={successMessage}
      showAuthTabs
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              disabled={!isSupabaseConfigured || authLoading}
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-[#191c25] pl-10 pr-3.5 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none transition-all disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              disabled={!isSupabaseConfigured || authLoading}
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-[#191c25] pl-10 pr-10 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none transition-all disabled:opacity-60"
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

        <button
          type="submit"
          disabled={!isSupabaseConfigured || authLoading}
          className="group w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          {authLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign In to Workspace</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      {needsVerification && isSupabaseConfigured && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/8 p-3.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-neutral-700 dark:text-neutral-300">
            Need a new verification link?
          </span>
          <button
            type="button"
            disabled={authLoading}
            onClick={() => resendVerificationEmail(email)}
            className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
          >
            <MailCheck className="h-3.5 w-3.5" />
            <span>Resend email</span>
          </button>
        </div>
      )}

      <p className="pt-1 text-center text-xs text-neutral-500 dark:text-neutral-400">
        New to Nexa AI?{' '}
        <Link
          to="/signup"
          className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
        >
          Create a free account
        </Link>
      </p>
    </AuthLayout>
  );
}
