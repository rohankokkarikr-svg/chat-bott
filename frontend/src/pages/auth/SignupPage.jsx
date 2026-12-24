import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: '', color: '' };
  if (password.length < 6) {
    return { score: 1, label: 'Minimum 6 characters required', color: 'bg-red-500 text-red-500' };
  }
  let score = 2;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && (/\d/.test(password) || /[^A-Za-z0-9]/.test(password))) {
    score += 1;
  }
  if (score === 2) return { score: 2, label: 'Fair password', color: 'bg-amber-500 text-amber-500' };
  if (score === 3) return { score: 3, label: 'Good password', color: 'bg-blue-500 text-blue-500' };
  return { score: 4, label: 'Strong password', color: 'bg-emerald-500 text-emerald-500' };
}

export function SignupPage() {
  const navigate = useNavigate();

  const signUp = useAuthStore((s) => s.signUp);
  const resendVerificationEmail = useAuthStore((s) => s.resendVerificationEmail);
  const authLoading = useAuthStore((s) => s.authLoading);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const successMessage = useAuthStore((s) => s.successMessage);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [awaitingEmailCheck, setAwaitingEmailCheck] = useState(false);

  useEffect(() => {
    clearFeedback();
  }, [clearFeedback]);

  const strength = getPasswordStrength(password);
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (!fullName.trim()) {
      setLocalError('Please enter your name.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    const result = await signUp({ fullName, email, password });
    if (result.ok && !result.requiresEmailVerification) {
      navigate('/', { replace: true });
      return;
    }
    if (result.ok && result.requiresEmailVerification) {
      setAwaitingEmailCheck(true);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Get started with your personalized AI chat & research workspace."
      errorMessage={localError || errorMessage}
      successMessage={successMessage}
      showAuthTabs
    >
      {awaitingEmailCheck ? (
        <div className="space-y-4 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
          <div className="rounded-2xl border border-violet-500/25 bg-violet-500/8 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-violet-700 dark:text-violet-300">
              <MailCheck className="h-4 w-4" />
              <span>Check your inbox to verify</span>
            </div>
            <p className="text-xs leading-relaxed">
              We sent a verification link to <strong className="text-neutral-900 dark:text-white">{email}</strong>. Open the link in your email to activate your account, then return to sign in.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => resendVerificationEmail(email)}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-3.5 py-2 text-xs font-medium hover:border-violet-500/50 cursor-pointer"
            >
              {authLoading ? 'Sending...' : 'Resend verification email'}
            </button>

            <Link
              to="/login"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:from-violet-500 hover:to-blue-500"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="signup-name"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Full name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Rohan Sharma"
                disabled={!isSupabaseConfigured || authLoading}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-[#191c25] pl-10 pr-3.5 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none transition-all disabled:opacity-60"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-email"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Work or personal email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="signup-email"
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
            <label
              htmlFor="signup-password"
              className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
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

            {password && (
              <div className="space-y-1 pt-0.5">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1 rounded-full transition-colors ${
                        strength.score >= step
                          ? strength.color.split(' ')[0]
                          : 'bg-neutral-200 dark:bg-neutral-800'
                      }`}
                    />
                  ))}
                </div>
                <p className={`text-[11px] font-medium ${strength.color.split(' ')[1]}`}>
                  {strength.label}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="signup-confirm-password"
                className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Confirm password
              </label>
              {passwordsMatch && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3 w-3" />
                  <span>Matches</span>
                </span>
              )}
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="signup-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                disabled={!isSupabaseConfigured || authLoading}
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-[#191c25] pl-10 pr-3.5 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none transition-all disabled:opacity-60"
              />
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
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Create Free Account</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </form>
      )}

      <p className="pt-1 text-center text-xs text-neutral-500 dark:text-neutral-400">
        Already registered?{' '}
        <Link
          to="/login"
          className="font-semibold text-violet-600 dark:text-violet-400 hover:underline"
        >
          Sign in instead
        </Link>
      </p>
    </AuthLayout>
  );
}
