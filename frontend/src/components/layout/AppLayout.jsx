import { Menu, PanelLeftOpen, Plus, Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import { useDocumentStore } from '../../store/useDocumentStore';
import { useMemoryStore } from '../../store/useMemoryStore';
import { useSpeechStore } from '../../store/useSpeechStore';
import { useUiStore } from '../../store/useUiStore';
import { NexaLogo } from '../common/NexaLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { Sidebar } from './Sidebar';

const ROUTE_TITLES = {
  '/': 'Workspace Chat',
  '/tools': 'Explore AI Tools',
  '/documents': 'PDF Analyzer',
  '/saved': 'Saved Chats',
  '/memory': 'Memory Center',
  '/admin': 'Admin Dashboard',
  '/settings': 'Settings & Profile',
};

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  const userId = useAuthStore((s) => s.user?.id);
  const accessToken = useAuthStore((s) => s.session?.access_token);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const loadUserSettings = useUiStore((s) => s.loadUserSettings);
  const resetSettingsOnSignOut = useUiStore((s) => s.resetSettingsOnSignOut);
  const checkAdminAccess = useAdminStore((s) => s.checkAdminAccess);
  const resetAdminOnSignOut = useAdminStore((s) => s.resetOnSignOut);
  const startNewChat = useChatStore((s) => s.startNewChat);
  const resetAllOnSignOut = useChatStore((s) => s.resetAllOnSignOut);
  const resetDocsOnSignOut = useDocumentStore((s) => s.resetOnSignOut);
  const resetMemoryOnSignOut = useMemoryStore((s) => s.resetOnSignOut);
  const stopSpeaking = useSpeechStore((s) => s.stopSpeaking);
  const settings = useUiStore((s) => s.settings);

  useEffect(() => {
    if (!userId) {
      resetAllOnSignOut();
      resetDocsOnSignOut();
      resetMemoryOnSignOut();
      resetSettingsOnSignOut();
      resetAdminOnSignOut();
      stopSpeaking();
      return;
    }
    if (accessToken) {
      loadUserSettings({ accessToken, silent: true });
      checkAdminAccess({ accessToken });
    }
  }, [
    userId,
    accessToken,
    loadUserSettings,
    checkAdminAccess,
    resetAllOnSignOut,
    resetDocsOnSignOut,
    resetMemoryOnSignOut,
    resetSettingsOnSignOut,
    resetAdminOnSignOut,
    stopSpeaking,
  ]);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Nexa AI';

  const handleQuickNewChat = () => {
    startNewChat();
    navigate('/');
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#f8f8fb] dark:bg-[#0c0d12] text-neutral-900 dark:text-neutral-100">
      <Sidebar />

      <div className="flex flex-1 flex-col min-w-0 h-full">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-neutral-200/80 dark:border-neutral-800/80 bg-white/75 dark:bg-[#0c0d12]/80 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 p-2 text-neutral-600 dark:text-neutral-300 hover:border-violet-500/50 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Desktop reopen sidebar button when collapsed */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Expand sidebar"
                className="hidden lg:inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 p-2 text-neutral-600 dark:text-neutral-300 hover:border-violet-500/50 cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <div className="lg:hidden">
              <NexaLogo size={28} showWordmark={false} />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {pageTitle}
              </h1>
              <p className="hidden sm:block text-[11px] text-neutral-500 dark:text-neutral-400">
                {settings.personality} • {settings.responseLength} • Gemini Streaming
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3 w-3" />
              Persistent History
            </span>

            <button
              type="button"
              onClick={handleQuickNewChat}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>

            <div className="lg:hidden">
              <ThemeToggle compact />
            </div>
          </div>
        </header>

        {/* Active route view */}
        <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
