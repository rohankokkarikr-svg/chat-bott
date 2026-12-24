import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { NexaLogo } from '../common/NexaLogo';
import { ThemeToggle } from '../common/ThemeToggle';

const WORKSPACE_HIGHLIGHTS = [
  {
    icon: Sparkles,
    accent: 'text-violet-500 bg-violet-500/12 border-violet-500/20',
    title: 'Real-Time Gemini Streaming',
    description:
      'Token-by-token AI responses, personalized assistant modes, and clean Markdown formatting.',
  },
  {
    icon: FileText,
    accent: 'text-emerald-500 bg-emerald-500/12 border-emerald-500/20',
    title: 'PDF RAG & Multimodal Vision',
    description:
      'Ask questions grounded in uploaded PDFs with page citations or analyze images safely.',
  },
  {
    icon: Globe,
    accent: 'text-blue-500 bg-blue-500/12 border-blue-500/20',
    title: 'Verified Live Web Search',
    description:
      'Search live web sources with clickable citations and prompt-injection isolation.',
  },
  {
    icon: ShieldCheck,
    accent: 'text-amber-500 bg-amber-500/12 border-amber-500/20',
    title: 'Transparent User-Approved Memory',
    description:
      'Row-level database isolation ensures your chats and approved memories stay strictly private.',
  },
];

export function AuthLayout({
  title,
  subtitle,
  errorMessage,
  successMessage,
  showAuthTabs = false,
  children,
}) {
  const location = useLocation();
  const isLoginTab = location.pathname === '/login';
  const isSignupTab = location.pathname === '/signup';

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#f8f8fb] dark:bg-[#0c0d12] text-neutral-900 dark:text-neutral-100 flex">
      {/* Ambient radial accents & subtle architectural grid */}
      <div
        className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-violet-600/12 dark:bg-violet-600/18 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-blue-600/12 dark:bg-blue-600/16 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 min-h-dvh">
        {/* Left desktop brand & capabilities panel */}
        <aside className="hidden lg:flex lg:col-span-6 flex-col justify-between p-10 xl:p-12 border-r border-neutral-200/70 dark:border-neutral-800/70">
          <div className="space-y-10">
            <NexaLogo size={46} subtitle="AI Workspace Platform" />

            <div className="space-y-4 max-w-lg">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/8 px-3 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Unified AI Chat, Search, PDFs &amp; Productivity</span>
              </div>

              <h2 className="text-3xl xl:text-4xl font-semibold tracking-tight text-neutral-900 dark:text-white leading-[1.18]">
                Think faster, research deeper, and organize every workflow in one place.
              </h2>

              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Built for developers, students, researchers, and teams—combining live Gemini streaming, Pinecone vector retrieval, and transparent privacy controls.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 max-w-lg">
              {WORKSPACE_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800/80 bg-white/70 dark:bg-[#13151e]/80 p-3.5 backdrop-blur-xs"
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${item.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 pt-6">
            <Lock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>
              Protected by Supabase JWT authentication and PostgreSQL Row Level Security.
            </span>
          </div>
        </aside>

        {/* Right authentication card panel */}
        <div className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-8 xl:p-10">
          <header className="mx-auto w-full max-w-[440px] flex items-center justify-between gap-3">
            <div className="lg:hidden">
              <NexaLogo size={36} subtitle="AI Workspace" />
            </div>
            <div className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-neutral-200/80 dark:border-neutral-800 bg-white/75 dark:bg-[#14161e]/85 px-3 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>Secure Authentication</span>
            </div>
            <ThemeToggle compact />
          </header>

          <main className="mx-auto w-full max-w-[440px] my-6 animate-nexa-fade-up">
            <div className="rounded-3xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white/95 dark:bg-[#14161e]/95 backdrop-blur-md p-6 sm:p-8 shadow-2xl shadow-black/5 dark:shadow-black/50 space-y-5">
              {showAuthTabs && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1.5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-100/80 dark:bg-[#0e1017] p-1"
                >
                  <Link
                    to="/login"
                    role="tab"
                    aria-selected={isLoginTab}
                    className={`rounded-xl py-2 text-center text-xs font-semibold transition-all ${
                      isLoginTab
                        ? 'bg-white dark:bg-[#1b1f2b] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    role="tab"
                    aria-selected={isSignupTab}
                    className={`rounded-xl py-2 text-center text-xs font-semibold transition-all ${
                      isSignupTab
                        ? 'bg-white dark:bg-[#1b1f2b] text-neutral-900 dark:text-white shadow-xs'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                  >
                    Create Account
                  </Link>
                </div>
              )}

              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-neutral-900 dark:text-white">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>

              {!isSupabaseConfigured && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    <span>Supabase configuration needed</span>
                  </div>
                  <p className="leading-relaxed">
                    Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to{' '}
                    <code className="font-mono">frontend/.env</code>, then restart the dev server.
                  </p>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
                >
                  <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{successMessage}</span>
                </div>
              )}

              {children}
            </div>
          </main>

          <footer className="mx-auto w-full max-w-[440px] flex items-center justify-between text-[11px] text-neutral-400 dark:text-neutral-500">
            <span>Nexa AI Workspace</span>
            <span>Private &amp; Encrypted Auth</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
