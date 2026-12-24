import { create } from 'zustand';
import { fetchSettingsApi, updateSettingsApi } from '../services/settingsApi.js';

const THEME_STORAGE_KEY = 'nexa-ai-theme';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

function applyThemeClass(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
}

function revokeAttachmentUrls(attachments = []) {
  attachments.forEach((item) => {
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
  });
}

const initialTheme = getInitialTheme();
applyThemeClass(initialTheme);

export const useUiStore = create((set, get) => ({
  theme: initialTheme,
  sidebarOpen: true,
  mobileSidebarOpen: false,

  // Message composer UI state
  composerDraft: '',
  searchModeEnabled: false,
  knowledgeModeEnabled: true,
  voiceListening: false,
  pendingAttachments: [],
  toasts: [],

  // Persisted personalization settings (synced with Supabase `user_settings`)
  settings: {
    personality: 'General Assistant',
    responseLength: 'Balanced',
    language: 'English',
    customInstructions: '',
    voiceEnabled: true,
  },
  settingsLoaded: false,
  settingsLoading: false,
  settingsSaving: false,
  settingsError: null,
  settingsSavedAt: null,

  setTheme: (theme) => {
    applyThemeClass(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    applyThemeClass(next);
    set({ theme: next });
  },

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),

  setComposerDraft: (composerDraft) => set({ composerDraft }),
  toggleSearchMode: () =>
    set((state) => ({ searchModeEnabled: !state.searchModeEnabled })),
  toggleKnowledgeMode: () =>
    set((state) => ({ knowledgeModeEnabled: !state.knowledgeModeEnabled })),
  setVoiceListening: (voiceListening) => set({ voiceListening }),

  addPendingAttachment: (attachment) =>
    set((state) => ({
      pendingAttachments: [...state.pendingAttachments, attachment],
    })),

  removePendingAttachment: (id) =>
    set((state) => {
      const removed = state.pendingAttachments.filter((item) => item.id === id);
      revokeAttachmentUrls(removed);
      return {
        pendingAttachments: state.pendingAttachments.filter((item) => item.id !== id),
      };
    }),

  clearPendingAttachments: () => {
    revokeAttachmentUrls(get().pendingAttachments);
    set({ pendingAttachments: [] });
  },

  consumePendingAttachments: () => {
    const current = get().pendingAttachments;
    set({ pendingAttachments: [] });
    return current;
  },

  updateSettings: (partial) =>
    set((state) => ({
      settings: { ...state.settings, ...partial },
    })),

  clearSettingsError: () => set({ settingsError: null }),

  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const normalized =
      typeof toast === 'string'
        ? { id, type: 'info', message: toast }
        : {
            id,
            type: toast?.type || 'info',
            message: toast?.message || '',
          };
    if (!normalized.message) return id;

    set((state) => ({
      toasts: [...state.toasts.slice(-3), normalized],
    }));

    if (typeof window !== 'undefined') {
      const durationMs = toast?.durationMs ?? (normalized.type === 'error' ? 5000 : 3200);
      window.setTimeout(() => {
        get().dismissToast(id);
      }, durationMs);
    }
    return id;
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  resetSettingsOnSignOut: () =>
    set({
      settings: {
        personality: 'General Assistant',
        responseLength: 'Balanced',
        language: 'English',
        customInstructions: '',
        voiceEnabled: true,
      },
      settingsLoaded: false,
      settingsLoading: false,
      settingsSaving: false,
      settingsError: null,
      settingsSavedAt: null,
    }),

  loadUserSettings: async ({ accessToken, silent = false } = {}) => {
    if (!accessToken) return { ok: false };
    set((state) => ({
      settingsLoading: true,
      settingsError: silent ? state.settingsError : null,
    }));

    try {
      const data = await fetchSettingsApi({ accessToken });
      const remote = data.settings;
      if (remote) {
        if (remote.theme === 'dark' || remote.theme === 'light') {
          applyThemeClass(remote.theme);
        }
        set((state) => ({
          theme: remote.theme === 'dark' || remote.theme === 'light' ? remote.theme : state.theme,
          settings: {
            personality: remote.aiPersonality || 'General Assistant',
            responseLength: remote.responseLength || 'Balanced',
            language: remote.preferredLanguage || 'English',
            customInstructions: remote.customInstructions || '',
            voiceEnabled:
              typeof remote.voiceEnabled === 'boolean' ? remote.voiceEnabled : true,
          },
          settingsLoaded: true,
          settingsLoading: false,
        }));
      } else {
        set({ settingsLoaded: true, settingsLoading: false });
      }
      return { ok: true };
    } catch (err) {
      set((state) => ({
        settingsLoading: false,
        settingsError: silent ? state.settingsError : err?.message || 'Failed to load settings.',
      }));
      return { ok: false };
    }
  },

  saveUserSettings: async ({ accessToken, partial } = {}) => {
    if (!partial || typeof partial !== 'object') return { ok: false };

    // Apply immediately in local UI state
    if (partial.theme === 'dark' || partial.theme === 'light') {
      applyThemeClass(partial.theme);
      set({ theme: partial.theme });
    }

    const mappedFrontend = {};
    if (partial.personality !== undefined) mappedFrontend.personality = partial.personality;
    if (partial.responseLength !== undefined) mappedFrontend.responseLength = partial.responseLength;
    if (partial.language !== undefined) mappedFrontend.language = partial.language;
    if (partial.customInstructions !== undefined) {
      mappedFrontend.customInstructions = partial.customInstructions;
    }
    if (partial.voiceEnabled !== undefined) mappedFrontend.voiceEnabled = partial.voiceEnabled;

    if (Object.keys(mappedFrontend).length > 0) {
      set((state) => ({
        settings: { ...state.settings, ...mappedFrontend },
      }));
    }

    if (!accessToken) {
      return { ok: true, localOnly: true };
    }

    const payload = {};
    if (partial.theme !== undefined) payload.theme = partial.theme;
    if (partial.personality !== undefined) payload.aiPersonality = partial.personality;
    if (partial.responseLength !== undefined) payload.responseLength = partial.responseLength;
    if (partial.language !== undefined) payload.preferredLanguage = partial.language;
    if (partial.customInstructions !== undefined) {
      payload.customInstructions = partial.customInstructions;
    }
    if (partial.voiceEnabled !== undefined) payload.voiceEnabled = partial.voiceEnabled;

    set({ settingsSaving: true, settingsError: null });
    try {
      const data = await updateSettingsApi({ accessToken, settings: payload });
      const remote = data.settings;
      if (remote) {
        if (remote.theme === 'dark' || remote.theme === 'light') {
          applyThemeClass(remote.theme);
        }
        set((state) => ({
          theme: remote.theme === 'dark' || remote.theme === 'light' ? remote.theme : state.theme,
          settings: {
            personality: remote.aiPersonality || state.settings.personality,
            responseLength: remote.responseLength || state.settings.responseLength,
            language: remote.preferredLanguage || state.settings.language,
            customInstructions: remote.customInstructions ?? state.settings.customInstructions,
            voiceEnabled:
              typeof remote.voiceEnabled === 'boolean'
                ? remote.voiceEnabled
                : state.settings.voiceEnabled,
          },
          settingsSaving: false,
          settingsLoaded: true,
          settingsSavedAt: Date.now(),
        }));
      } else {
        set({ settingsSaving: false, settingsSavedAt: Date.now() });
      }
      return { ok: true };
    } catch (err) {
      set({
        settingsSaving: false,
        settingsError: err?.message || 'Unable to save settings.',
      });
      return { ok: false, error: err?.message };
    }
  },
}));
