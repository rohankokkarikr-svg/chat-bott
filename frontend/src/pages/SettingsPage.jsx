import {
  AlertCircle,
  Brain,
  Check,
  CheckCircle2,
  Loader2,
  LogOut,
  Moon,
  Sliders,
  Sun,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AI_PERSONALITIES } from '../constants/workspacePresets';
import { useAuthStore } from '../store/useAuthStore';
import { useUiStore } from '../store/useUiStore';
import { getUserDisplay } from '../utils/userDisplay';

const RESPONSE_LENGTHS = ['Concise', 'Balanced', 'Detailed'];
const LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Portuguese',
  'Japanese',
];

export function SettingsPage() {
  const navigate = useNavigate();

  const theme = useUiStore((s) => s.theme);
  const settings = useUiStore((s) => s.settings);
  const settingsLoading = useUiStore((s) => s.settingsLoading);
  const settingsSaving = useUiStore((s) => s.settingsSaving);
  const settingsError = useUiStore((s) => s.settingsError);
  const settingsSavedAt = useUiStore((s) => s.settingsSavedAt);
  const loadUserSettings = useUiStore((s) => s.loadUserSettings);
  const saveUserSettings = useUiStore((s) => s.saveUserSettings);
  const clearSettingsError = useUiStore((s) => s.clearSettingsError);

  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const authLoading = useAuthStore((s) => s.authLoading);
  const errorMessage = useAuthStore((s) => s.errorMessage);
  const profile = getUserDisplay(user);

  const [draftInstructions, setDraftInstructions] = useState(null);
  const instructionsDraft =
    draftInstructions !== null
      ? draftInstructions
      : settings.customInstructions || '';

  useEffect(() => {
    if (accessToken) {
      loadUserSettings({ accessToken });
    }
  }, [accessToken, loadUserSettings]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const handleSaveInstructions = async (e) => {
    e.preventDefault();
    const res = await saveUserSettings({
      accessToken,
      partial: { customInstructions: instructionsDraft },
    });
    if (res?.ok) {
      setDraftInstructions(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-3xl space-y-6 animate-nexa-fade-up">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-neutral-900 dark:text-white">
              Settings &amp; Personalization
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              Manage your authenticated Nexa AI profile, theme, personality, and custom instructions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {settingsLoading || settingsSaving ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/12 px-3 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>{settingsSaving ? 'Saving...' : 'Syncing...'}</span>
              </span>
            ) : settingsSavedAt ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                <span>Saved to account</span>
              </span>
            ) : null}

            <Link
              to="/memory"
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50"
            >
              <Brain className="h-3.5 w-3.5 text-amber-500" />
              <span>Memory Center</span>
            </Link>
          </div>
        </div>

        {settingsError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{settingsError}</span>
            </div>
            <button
              type="button"
              onClick={clearSettingsError}
              aria-label="Dismiss settings error"
              className="text-red-500 hover:opacity-75 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Authenticated Account Card */}
        <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <User className="h-4 w-4 text-violet-500" />
              <span>Authenticated Profile</span>
            </div>

            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                profile.isEmailVerified
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>
                {profile.isEmailVerified ? 'Email verified' : 'Verification pending'}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-600 to-blue-500 flex items-center justify-center text-lg font-semibold text-white shadow-md shadow-violet-600/20 shrink-0">
                {profile.initials}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-semibold text-neutral-900 dark:text-white">
                  {profile.displayName}
                </h3>
                <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {profile.email}
                </p>
                {user?.id && (
                  <p className="mt-0.5 truncate text-[11px] font-mono text-neutral-400">
                    ID: {user.id}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
            >
              {authLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span>Sign Out</span>
            </button>
          </div>

          {errorMessage && (
            <p className="text-xs text-red-600 dark:text-red-400">{errorMessage}</p>
          )}
        </section>

        {/* Theme Appearance */}
        <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
              Appearance Theme
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Switch between Nexa AI charcoal dark mode and off-white light mode.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => saveUserSettings({ accessToken, partial: { theme: 'dark' } })}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-violet-500/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-[#0c0d12] border border-neutral-700 flex items-center justify-center text-amber-400">
                  <Moon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                    Charcoal Dark
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    High contrast with violet accent
                  </p>
                </div>
              </div>
              {theme === 'dark' && <Check className="h-4 w-4 text-violet-500" />}
            </button>

            <button
              type="button"
              onClick={() => saveUserSettings({ accessToken, partial: { theme: 'light' } })}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                theme === 'light'
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-violet-500/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-[#f8f8fb] border border-neutral-300 flex items-center justify-center text-violet-600">
                  <Sun className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                    Off-White Light
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Soft neutral daylight palette
                  </p>
                </div>
              </div>
              {theme === 'light' && <Check className="h-4 w-4 text-violet-500" />}
            </button>
          </div>
        </section>

        {/* Assistant Preferences & Custom Instructions */}
        <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <Sliders className="h-4 w-4 text-blue-500" />
              <span>AI Assistant Personalization</span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.voiceEnabled}
              onClick={() =>
                saveUserSettings({
                  accessToken,
                  partial: { voiceEnabled: !settings.voiceEnabled },
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                settings.voiceEnabled
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Voice {settings.voiceEnabled ? 'On' : 'Off'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              AI Personality
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AI_PERSONALITIES.map((persona) => (
                <button
                  key={persona}
                  type="button"
                  onClick={() =>
                    saveUserSettings({ accessToken, partial: { personality: persona } })
                  }
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.personality === persona
                      ? 'border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-violet-500/40'
                  }`}
                >
                  <span>{persona}</span>
                  {settings.personality === persona && (
                    <Check className="h-3.5 w-3.5 text-violet-500" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Response Length
              </label>
              <div className="flex gap-2">
                {RESPONSE_LENGTHS.map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() =>
                      saveUserSettings({ accessToken, partial: { responseLength: len } })
                    }
                    className={`flex-1 rounded-xl border py-2 text-xs font-medium transition-colors cursor-pointer ${
                      settings.responseLength === len
                        ? 'border-blue-500 bg-blue-500/12 text-blue-600 dark:text-blue-400'
                        : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="nexa-language-select"
                className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Preferred Language
              </label>
              <select
                id="nexa-language-select"
                value={settings.language}
                onChange={(e) =>
                  saveUserSettings({ accessToken, partial: { language: e.target.value } })
                }
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:border-violet-500 focus:outline-none"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Applies across AI replies, productivity tools, and browser speech controls.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveInstructions} className="space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="flex items-center justify-between">
              <label
                htmlFor="nexa-custom-instructions"
                className="text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Custom Instructions
              </label>
              <span className="text-[11px] text-neutral-400">
                {instructionsDraft.length}/1500
              </span>
            </div>
            <textarea
              id="nexa-custom-instructions"
              rows={3}
              maxLength={1500}
              value={instructionsDraft}
              onChange={(e) => setDraftInstructions(e.target.value)}
              placeholder="Tell Nexa AI how you want answers formatted or what role/context to assume across conversations..."
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Applied automatically to new chats and productivity tools.
              </p>
              <button
                type="submit"
                disabled={settingsSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-500 px-3.5 py-2 text-xs font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {settingsSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Save Instructions</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
