import { create } from 'zustand';
import {
  checkAdminProviderHealthApi,
  fetchAdminAccessApi,
  fetchAdminOverviewApi,
} from '../services/adminApi';

export const useAdminStore = create((set, get) => ({
  // Derived exclusively from server-side `/api/admin/access` (never stored in localStorage)
  isAdmin: false,
  roleChecked: false,
  overview: null,
  loading: false,
  probingProvider: false,
  providerProbe: null,
  error: null,
  errorCode: null,
  forbidden: false,

  clearError: () => set({ error: null, errorCode: null }),

  resetOnSignOut: () =>
    set({
      isAdmin: false,
      roleChecked: false,
      overview: null,
      loading: false,
      probingProvider: false,
      providerProbe: null,
      error: null,
      errorCode: null,
      forbidden: false,
    }),

  checkAdminAccess: async ({ accessToken } = {}) => {
    if (!accessToken) {
      set({ isAdmin: false, roleChecked: true });
      return { ok: false, isAdmin: false };
    }
    try {
      const data = await fetchAdminAccessApi({ accessToken });
      const isAdmin = Boolean(data?.isAdmin);
      set({ isAdmin, roleChecked: true });
      return { ok: true, isAdmin };
    } catch {
      set({ isAdmin: false, roleChecked: true });
      return { ok: false, isAdmin: false };
    }
  },

  loadOverview: async ({ accessToken } = {}) => {
    if (!accessToken) return { ok: false };
    set({ loading: true, error: null, errorCode: null, forbidden: false });

    try {
      const data = await fetchAdminOverviewApi({ accessToken });
      set({
        isAdmin: true,
        roleChecked: true,
        overview: data,
        loading: false,
        forbidden: false,
      });
      return { ok: true };
    } catch (err) {
      const isForbidden = err?.status === 403 || err?.code === 'FORBIDDEN';
      set({
        isAdmin: isForbidden ? false : get().isAdmin,
        overview: isForbidden ? null : get().overview,
        loading: false,
        forbidden: isForbidden,
        error: err?.message || 'Unable to load admin metrics.',
        errorCode: err?.code || null,
      });
      return { ok: false, forbidden: isForbidden };
    }
  },

  runProviderHealthCheck: async ({ accessToken } = {}) => {
    if (!accessToken || get().probingProvider) return { ok: false };
    set({ probingProvider: true, error: null, errorCode: null });
    try {
      const data = await checkAdminProviderHealthApi({ accessToken });
      set({
        probingProvider: false,
        providerProbe: data.probe || null,
      });
      return { ok: true, probe: data.probe };
    } catch (err) {
      set({
        probingProvider: false,
        error: err?.message || 'Unable to check AI provider connectivity.',
        errorCode: err?.code || null,
      });
      return { ok: false };
    }
  },
}));
