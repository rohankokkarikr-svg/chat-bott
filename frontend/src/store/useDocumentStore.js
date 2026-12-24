import { create } from 'zustand';
import {
  deleteDocumentApi,
  fetchDocumentsApi,
  streamAskDocumentApi,
  summarizeDocumentApi,
  uploadPdfApi,
} from '../services/documentApi';

export const useDocumentStore = create((set, get) => ({
  documents: [],
  activeDocumentId: null,
  qaByDocument: {},
  loadingList: false,
  uploading: false,
  summarizingId: null,
  isAsking: false,
  error: null,
  abortController: null,

  clearError: () => set({ error: null }),
  setActiveDocumentId: (id) => set({ activeDocumentId: id, error: null }),

  resetOnSignOut: () => {
    const controller = get().abortController;
    if (controller) controller.abort();
    set({
      documents: [],
      activeDocumentId: null,
      qaByDocument: {},
      loadingList: false,
      uploading: false,
      summarizingId: null,
      isAsking: false,
      error: null,
      abortController: null,
    });
  },

  stopAsking: () => {
    const controller = get().abortController;
    if (controller) controller.abort();
    set({ isAsking: false, abortController: null });
  },

  loadDocuments: async ({ accessToken, silent = false }) => {
    if (!accessToken) return;
    set((state) => ({
      loadingList: true,
      error: silent ? state.error : null,
    }));
    try {
      const data = await fetchDocumentsApi({ accessToken });
      const list = data.documents || [];
      set((state) => ({
        documents: list,
        activeDocumentId:
          state.activeDocumentId && list.some((d) => d.id === state.activeDocumentId)
            ? state.activeDocumentId
            : list[0]?.id || null,
        loadingList: false,
      }));
    } catch (err) {
      set((state) => ({
        loadingList: false,
        error: silent
          ? state.error
          : err?.message || 'Failed to load uploaded documents.',
      }));
    }
  },

  uploadPdf: async ({ accessToken, file }) => {
    if (!file) return { ok: false };
    set({ uploading: true, error: null });
    try {
      const data = await uploadPdfApi({ accessToken, file });
      const doc = data.document;
      set((state) => ({
        documents: doc ? [doc, ...state.documents] : state.documents,
        activeDocumentId: doc?.id || state.activeDocumentId,
        uploading: false,
      }));
      return { ok: true, document: doc, chunksIndexed: data.chunksIndexed };
    } catch (err) {
      const message = err?.message || 'Failed to upload PDF.';
      set({ uploading: false, error: message });
      return { ok: false, error: message };
    }
  },

  deleteDocument: async ({ accessToken, documentId }) => {
    set({ error: null });
    try {
      await deleteDocumentApi({ accessToken, documentId });
      set((state) => {
        const remaining = state.documents.filter((d) => d.id !== documentId);
        const nextQa = { ...state.qaByDocument };
        delete nextQa[documentId];
        return {
          documents: remaining,
          qaByDocument: nextQa,
          activeDocumentId:
            state.activeDocumentId === documentId
              ? remaining[0]?.id || null
              : state.activeDocumentId,
        };
      });
      return { ok: true };
    } catch (err) {
      set({ error: err?.message || 'Failed to delete document.' });
      return { ok: false };
    }
  },

  summarizeDocument: async ({ accessToken, documentId, forceRefresh = false }) => {
    if (!accessToken || !documentId) return;
    set({ summarizingId: documentId, error: null });
    try {
      const data = await summarizeDocumentApi({
        accessToken,
        documentId,
        forceRefresh,
      });
      set((state) => ({
        summarizingId: null,
        documents: state.documents.map((doc) =>
          doc.id === documentId && data.document ? data.document : doc
        ),
      }));
    } catch (err) {
      set({
        summarizingId: null,
        error: err?.message || 'Failed to summarize document.',
      });
    }
  },

  askDocument: async ({ accessToken, documentId, question, systemInstruction }) => {
    if (get().isAsking) return { ok: false };
    const trimmed = typeof question === 'string' ? question.trim() : '';
    if (!trimmed || !documentId || !accessToken) {
      set({ error: 'Please select a document and enter a question.' });
      return { ok: false };
    }

    const controller = new AbortController();
    const userId = `pdf-q-${Date.now()}`;
    const answerId = `pdf-a-${Date.now() + 1}`;
    const prevList = get().qaByDocument[documentId] || [];

    set((state) => ({
      isAsking: true,
      error: null,
      abortController: controller,
      qaByDocument: {
        ...state.qaByDocument,
        [documentId]: [
          ...prevList,
          { id: userId, role: 'user', content: trimmed },
          {
            id: answerId,
            role: 'assistant',
            content: '',
            pageReferences: [],
            isStreaming: true,
            model: null,
          },
        ],
      },
    }));

    const updateAnswer = (updater) => {
      set((state) => ({
        qaByDocument: {
          ...state.qaByDocument,
          [documentId]: (state.qaByDocument[documentId] || []).map((item) =>
            item.id === answerId ? updater(item) : item
          ),
        },
      }));
    };

    try {
      await streamAskDocumentApi({
        accessToken,
        documentId,
        question: trimmed,
        systemInstruction,
        signal: controller.signal,
        onMeta: (meta) => {
          updateAnswer((item) => ({
            ...item,
            model: meta?.model || null,
            pageReferences: Array.isArray(meta?.pageReferences)
              ? meta.pageReferences
              : [],
          }));
        },
        onToken: (text) => {
          if (!text) return;
          updateAnswer((item) => ({
            ...item,
            content: item.content + text,
          }));
        },
        onDone: () => {
          updateAnswer((item) => ({ ...item, isStreaming: false }));
          set({ isAsking: false, abortController: null });
        },
      });

      if (get().isAsking) {
        updateAnswer((item) => ({ ...item, isStreaming: false }));
        set({ isAsking: false, abortController: null });
      }
      return { ok: true };
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        updateAnswer((item) => ({ ...item, isStreaming: false }));
        set({ isAsking: false, abortController: null });
        return { ok: false, aborted: true };
      }

      updateAnswer((item) => ({ ...item, isStreaming: false }));
      set({
        isAsking: false,
        abortController: null,
        error: err?.message || 'Failed to answer document question.',
      });
      return { ok: false };
    }
  },
}));
