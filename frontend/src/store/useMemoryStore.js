import { create } from 'zustand';
import {
  approveMemoryApi,
  createKnowledgeSnippetApi,
  deleteKnowledgeSnippetApi,
  deleteMemoryApi,
  fetchKnowledgeSnippetsApi,
  fetchMemoriesApi,
  searchKnowledgeSemanticApi,
  syncMemoriesToPineconeApi,
  updateMemoryApi,
  updateMemorySettingsApi,
} from '../services/memoryApi.js';

export const useMemoryStore = create((set, get) => ({
  memories: [],
  memoryEnabled: true,
  vectorDbStatus: null,
  hasLoaded: false,
  loading: false,
  saving: false,
  syncingMemories: false,
  syncNotice: null,
  updatingId: null,
  error: null,
  pendingProposal: null,
  proposalSaving: false,
  proposalNotice: null,

  // Knowledge snippets backed by Pinecone semantic RAG
  knowledgeSnippets: [],
  knowledgeLoaded: false,
  knowledgeLoading: false,
  knowledgeSaving: false,
  knowledgeDeletingId: null,
  knowledgeSearching: false,
  knowledgeResults: null,

  clearError: () => set({ error: null }),
  clearProposalNotice: () => set({ proposalNotice: null }),
  clearSyncNotice: () => set({ syncNotice: null }),
  clearKnowledgeResults: () => set({ knowledgeResults: null }),

  setPendingProposal: (proposal) => {
    if (!proposal || !proposal.content) return;
    set({
      pendingProposal: {
        category: proposal.category || 'preference',
        content: proposal.content,
        reason: proposal.reason || 'Suggested long-term memory',
        sourceConversationId: proposal.sourceConversationId || null,
      },
      proposalNotice: null,
    });
  },

  dismissProposal: () => set({ pendingProposal: null, proposalNotice: null }),

  resetOnSignOut: () =>
    set({
      memories: [],
      memoryEnabled: true,
      vectorDbStatus: null,
      hasLoaded: false,
      loading: false,
      saving: false,
      syncingMemories: false,
      syncNotice: null,
      updatingId: null,
      error: null,
      pendingProposal: null,
      proposalSaving: false,
      proposalNotice: null,
      knowledgeSnippets: [],
      knowledgeLoaded: false,
      knowledgeLoading: false,
      knowledgeSaving: false,
      knowledgeDeletingId: null,
      knowledgeSearching: false,
      knowledgeResults: null,
    }),

  loadMemories: async ({ accessToken }) => {
    if (!accessToken) return { ok: false };
    set({ loading: true, error: null });
    try {
      const data = await fetchMemoriesApi({ accessToken });
      set({
        memories: Array.isArray(data.memories) ? data.memories : [],
        memoryEnabled: typeof data.memoryEnabled === 'boolean' ? data.memoryEnabled : true,
        vectorDbStatus: data.vectorDb || null,
        hasLoaded: true,
        loading: false,
      });
      return { ok: true };
    } catch (err) {
      set({
        loading: false,
        error: err?.message || 'Failed to load saved memories.',
      });
      return { ok: false };
    }
  },

  syncMemoriesToPinecone: async ({ accessToken }) => {
    if (!accessToken || get().syncingMemories) return { ok: false };
    set({ syncingMemories: true, syncNotice: null, error: null });
    try {
      const data = await syncMemoriesToPineconeApi({ accessToken });
      set({
        syncingMemories: false,
        syncNotice: data.skipped
          ? 'Pinecone is not configured yet; using keyword fallback.'
          : `Synced ${data.syncedCount ?? 0} of ${data.totalMemories ?? 0} memories into Pinecone.`,
      });
      return { ok: true, ...data };
    } catch (err) {
      set({
        syncingMemories: false,
        error: err?.message || 'Failed to sync memories to Pinecone.',
      });
      return { ok: false };
    }
  },

  loadKnowledgeSnippets: async ({ accessToken, silent = false } = {}) => {
    if (!accessToken) return { ok: false };
    if (!silent) set({ knowledgeLoading: true, error: null });
    try {
      const data = await fetchKnowledgeSnippetsApi({ accessToken });
      set({
        knowledgeSnippets: Array.isArray(data.snippets) ? data.snippets : [],
        vectorDbStatus: data.vectorDb || get().vectorDbStatus,
        knowledgeLoaded: true,
        knowledgeLoading: false,
      });
      return { ok: true };
    } catch (err) {
      set({
        knowledgeLoading: false,
        ...(!silent
          ? { error: err?.message || 'Failed to load knowledge snippets.' }
          : {}),
      });
      return { ok: false };
    }
  },

  createKnowledgeSnippet: async ({ accessToken, title, content, tags }) => {
    if (!accessToken || get().knowledgeSaving) return { ok: false };
    set({ knowledgeSaving: true, error: null });
    try {
      const data = await createKnowledgeSnippetApi({
        accessToken,
        title,
        content,
        tags,
      });
      const snippet = data.snippet;
      set((state) => ({
        knowledgeSnippets: snippet
          ? [snippet, ...state.knowledgeSnippets]
          : state.knowledgeSnippets,
        knowledgeSaving: false,
      }));
      return { ok: true, snippet };
    } catch (err) {
      const message = err?.message || 'Failed to save knowledge snippet.';
      set({ knowledgeSaving: false, error: message });
      return { ok: false, error: message };
    }
  },

  deleteKnowledgeSnippet: async ({ accessToken, snippetId }) => {
    if (!accessToken || !snippetId) return { ok: false };
    set({ knowledgeDeletingId: snippetId, error: null });
    try {
      await deleteKnowledgeSnippetApi({ accessToken, snippetId });
      set((state) => ({
        knowledgeDeletingId: null,
        knowledgeSnippets: state.knowledgeSnippets.filter((s) => s.id !== snippetId),
      }));
      return { ok: true };
    } catch (err) {
      set({
        knowledgeDeletingId: null,
        error: err?.message || 'Failed to delete knowledge snippet.',
      });
      return { ok: false };
    }
  },

  searchKnowledgeSemantic: async ({ accessToken, query, topK = 6 }) => {
    if (!accessToken || !query?.trim()) return { ok: false };
    set({ knowledgeSearching: true, error: null });
    try {
      const data = await searchKnowledgeSemanticApi({
        accessToken,
        query: query.trim(),
        topK,
      });
      set({
        knowledgeSearching: false,
        knowledgeResults: {
          query: query.trim(),
          matches: Array.isArray(data.matches) ? data.matches : [],
          memories: Array.isArray(data.memories) ? data.memories : [],
          retrievalMode: data.retrievalMode || null,
        },
      });
      return { ok: true, data };
    } catch (err) {
      set({
        knowledgeSearching: false,
        error: err?.message || 'Semantic search failed.',
      });
      return { ok: false };
    }
  },

  approvePendingProposal: async ({ accessToken, editedContent, editedCategory }) => {
    const proposal = get().pendingProposal;
    if (!proposal || !accessToken || get().proposalSaving) return { ok: false };

    const contentToSave = (editedContent ?? proposal.content ?? '').trim();
    const categoryToSave = editedCategory || proposal.category || 'preference';
    if (!contentToSave) {
      set({ error: 'Memory content cannot be empty.' });
      return { ok: false };
    }

    set({ proposalSaving: true, error: null });
    try {
      const data = await approveMemoryApi({
        accessToken,
        category: categoryToSave,
        content: contentToSave,
        sourceConversationId: proposal.sourceConversationId || null,
      });

      const saved = data.memory;
      set((state) => ({
        memories: saved
          ? [saved, ...state.memories.filter((m) => m.id !== saved.id)]
          : state.memories,
        pendingProposal: null,
        proposalSaving: false,
        proposalNotice: 'Saved to your long-term memory.',
      }));
      return { ok: true, memory: saved };
    } catch (err) {
      set({
        proposalSaving: false,
        error: err?.message || 'Unable to save proposed memory.',
      });
      return { ok: false };
    }
  },

  createManualMemory: async ({ accessToken, category, content }) => {
    if (!accessToken || get().saving) return { ok: false };
    const trimmed = typeof content === 'string' ? content.trim() : '';
    if (!trimmed) {
      set({ error: 'Please write what you want Nexa AI to remember.' });
      return { ok: false };
    }

    set({ saving: true, error: null });
    try {
      const data = await approveMemoryApi({
        accessToken,
        category: category || 'preference',
        content: trimmed,
        sourceConversationId: null,
      });

      const saved = data.memory;
      set((state) => ({
        memories: saved ? [saved, ...state.memories] : state.memories,
        saving: false,
      }));
      return { ok: true, memory: saved };
    } catch (err) {
      const message = err?.message || 'Unable to save memory.';
      set({ saving: false, error: message });
      return { ok: false, error: message };
    }
  },

  updateMemory: async ({ accessToken, memoryId, content, category, isActive }) => {
    if (!accessToken || !memoryId) return { ok: false };
    set({ updatingId: memoryId, error: null });
    try {
      const data = await updateMemoryApi({
        accessToken,
        memoryId,
        content,
        category,
        isActive,
      });

      const updated = data.memory;
      set((state) => ({
        updatingId: null,
        memories: state.memories.map((m) => (m.id === memoryId && updated ? updated : m)),
      }));
      return { ok: true, memory: updated };
    } catch (err) {
      set({
        updatingId: null,
        error: err?.message || 'Unable to update memory.',
      });
      return { ok: false };
    }
  },

  deleteMemory: async ({ accessToken, memoryId }) => {
    if (!accessToken || !memoryId) return { ok: false };
    set({ updatingId: memoryId, error: null });
    try {
      await deleteMemoryApi({ accessToken, memoryId });
      set((state) => ({
        updatingId: null,
        memories: state.memories.filter((m) => m.id !== memoryId),
      }));
      return { ok: true };
    } catch (err) {
      set({
        updatingId: null,
        error: err?.message || 'Unable to delete memory.',
      });
      return { ok: false };
    }
  },

  toggleMemoryEnabled: async ({ accessToken, enabled }) => {
    if (!accessToken) return { ok: false };
    set({ saving: true, error: null });
    try {
      const data = await updateMemorySettingsApi({
        accessToken,
        memoryEnabled: enabled,
      });
      const nextEnabled =
        typeof data.memoryEnabled === 'boolean' ? data.memoryEnabled : Boolean(enabled);

      set((state) => ({
        memoryEnabled: nextEnabled,
        saving: false,
        pendingProposal: nextEnabled ? state.pendingProposal : null,
      }));
      return { ok: true, memoryEnabled: nextEnabled };
    } catch (err) {
      set({
        saving: false,
        error: err?.message || 'Unable to update memory setting.',
      });
      return { ok: false };
    }
  },
}));
