import { Moon, Sun } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUiStore } from '../../store/useUiStore';

export function ThemeToggle({ compact = false }) {
  const accessToken = useAuthStore((s) => s.session?.access_token);
  const theme = useUiStore((s) => s.theme);
  const saveUserSettings = useUiStore((s) => s.saveUserSettings);
  const isDark = theme === 'dark';

  const handleToggle = () => {
    const nextTheme = isDark ? 'light' : 'dark';
    saveUserSettings({ accessToken, partial: { theme: nextTheme } });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#191c25] px-2.5 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-400 transition-colors cursor-pointer"
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 text-violet-600" />
      )}
      {!compact && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
