import { create } from 'zustand';
import { streamChatMessage } from '../services/chatApi.js';
import {
  deleteConversationApi,
  fetchConversationByIdApi,
  fetchConversationsApi,
  streamRegenerateMessageApi,
  submitMessageFeedbackApi,
  updateConversationApi,
} from '../services/conversationApi.js';
import {
  createFolderApi,
  deleteFolderApi,
  fetchFoldersApi,
  updateFolderApi,
} from '../services/folderApi.js';
import { useMemoryStore } from './useMemoryStore.js';
import { useUiStore } from './useUiStore.js';

function formatTimestamp(isoString) {
  if (!isoString) {
    return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function mapDbMessage(msg, fallbackAttachments = []) {
  const dbAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
  const mergedAttachments = dbAttachments.map((att, idx) => ({
    id: att.id || `${msg.id}-att-${idx}`,
    ...att,
    previewUrl: att.previewUrl || fallbackAttachments[idx]?.previewUrl || null,
  }));

  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    mode: msg.mode || 'chat',
    citations: Array.isArray(msg.citations) ? msg.citations : [],
    attachments:
      mergedAttachments.length > 0 ? mergedAttachments : fallbackAttachments,
    searchRequested: msg.role === 'user' && msg.mode === 'search',
    model: msg.model_used || null,
    timestamp: formatTimestamp(msg.created_at),
    isStreaming: false,
    wasStopped: false,
    hasError: false,
  };
}

function upsertConversationAtTop(list, conversation) {
  if (!conversation?.id) return list;
  const filtered = list.filter((c) => c.id !== conversation.id);
  return [conversation, ...filtered];
}

function inferAttachedDocId(messages = [], contextState = null) {
  if (contextState?.lastDocumentId) return contextState.lastDocumentId;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const atts = Array.isArray(messages[i]?.attachments) ? messages[i].attachments : [];
    const pdf = atts.find((att) => att?.kind === 'pdf' && att?.documentId);
    if (pdf?.documentId) return pdf.documentId;
  }
  return '';
}

export const useChatStore = create((set, get) => ({
  conversations: [],
  folders: [],
  activeFolderId: 'all',
  activeConversationId: null,
  activeContextState: null,
  documentByConversation: {},
  messages: [],
  searchQuery: '',

  listLoading: false,
  foldersLoading: false,
  messagesLoading: false,
  listError: null,
  folderError: null,

  isStreaming: false,
  loadingPhase: '',
  error: null,
  lastFailedSend: null,
  abortController: null,
  openRequestSeq: 0,
  activeStreamId: 0,

  clearError: () => set({ error: null, folderError: null, lastFailedSend: null }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveFolderId: (activeFolderId) => set({ activeFolderId }),

  setConversationDocumentId: (documentId) =>
    set((state) => {
      const key = state.activeConversationId || '__draft__';
      return {
        documentByConversation: {
          ...state.documentByConversation,
          [key]: documentId || '',
        },
      };
    }),

  resetAllOnSignOut: () => {
    const controller = get().abortController;
    if (controller) controller.abort();
    set((state) => ({
      conversations: [],
      folders: [],
      activeFolderId: 'all',
      activeConversationId: null,
      activeContextState: null,
      documentByConversation: {},
      messages: [],
      searchQuery: '',
      listLoading: false,
      foldersLoading: false,
      messagesLoading: false,
      listError: null,
      folderError: null,
      isStreaming: false,
      loadingPhase: '',
      error: null,
      lastFailedSend: null,
      abortController: null,
      openRequestSeq: state.openRequestSeq + 1,
      activeStreamId: state.activeStreamId + 1,
    }));
  },

  startNewChat: () => {
    const controller = get().abortController;
    if (controller) controller.abort();
    useUiStore.getState().clearPendingAttachments();
    useUiStore.getState().setComposerDraft('');
    useMemoryStore.getState().dismissProposal();

    set((state) => {
      const nextDocs = { ...state.documentByConversation };
      delete nextDocs.__draft__;
      return {
        activeConversationId: null,
        activeContextState: null,
        documentByConversation: nextDocs,
        messages: [],
        messagesLoading: false,
        isStreaming: false,
        loadingPhase: '',
        error: null,
        lastFailedSend: null,
        abortController: null,
        openRequestSeq: state.openRequestSeq + 1,
        activeStreamId: state.activeStreamId + 1,
      };
    });
  },

  stopGeneration: () => {
    const controller = get().abortController;
    if (controller) {
      controller.abort();
    }
    set((state) => ({
      isStreaming: false,
      loadingPhase: '',
      abortController: null,
      messages: state.messages.map((msg) =>
        msg.isStreaming ? { ...msg, isStreaming: false, wasStopped: true } : msg
      ),
    }));
  },

  loadConversations: async ({ accessToken, search } = {}) => {
    if (!accessToken) return;
    const activeSearch = search !== undefined ? search : get().searchQuery;
    set({ listLoading: true, listError: null });

    try {
      const data = await fetchConversationsApi({
        accessToken,
        search: activeSearch,
      });
      set({
        conversations: data.conversations || [],
        listLoading: false,
      });
    } catch (err) {
      set({
        listLoading: false,
        listError: err?.message || 'Could not load conversation history.',
      });
    }
  },

  openConversation: async ({ accessToken, conversationId }) => {
    if (!accessToken || !conversationId) return;

    const controller = get().abortController;
    if (controller) controller.abort();

    if (get().activeConversationId !== conversationId) {
      useUiStore.getState().clearPendingAttachments();
      useMemoryStore.getState().dismissProposal();
    }

    const requestId = get().openRequestSeq + 1;

    set((state) => ({
      activeConversationId: conversationId,
      activeContextState: null,
      messagesLoading: true,
      error: null,
      lastFailedSend: null,
      isStreaming: false,
      loadingPhase: '',
      abortController: null,
      openRequestSeq: requestId,
      activeStreamId: state.activeStreamId + 1,
    }));

    try {
      const data = await fetchConversationByIdApi({
        accessToken,
        conversationId,
      });

      // Ignore stale responses if the user switched chats again before fetch settled
      if (get().openRequestSeq !== requestId) return;

      const resolvedId = data.conversation?.id || conversationId;
      const mappedMessages = (data.messages || []).map((msg) => mapDbMessage(msg));
      const restoredDocId = inferAttachedDocId(mappedMessages, data.contextState || null);

      set((state) => ({
        activeConversationId: resolvedId,
        activeContextState: data.contextState || null,
        documentByConversation:
          state.documentByConversation[resolvedId] !== undefined
            ? state.documentByConversation
            : {
                ...state.documentByConversation,
                [resolvedId]: restoredDocId,
              },
        conversations: data.conversation
          ? state.conversations.some((c) => c.id === data.conversation.id)
            ? state.conversations.map((c) =>
                c.id === data.conversation.id ? data.conversation : c
              )
            : [data.conversation, ...state.conversations]
          : state.conversations,
        messages: mappedMessages,
        messagesLoading: false,
      }));
    } catch (err) {
      if (get().openRequestSeq !== requestId) return;
      set({
        messagesLoading: false,
        error: err?.message || 'Failed to open conversation.',
      });
    }
  },

  renameConversation: async ({ accessToken, conversationId, title }) => {
    const trimmed = title.trim();
    if (!trimmed) return { ok: false, error: 'Title cannot be empty.' };

    try {
      const data = await updateConversationApi({
        accessToken,
        conversationId,
        title: trimmed,
      });
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === conversationId ? data.conversation : c
        ),
      }));
      return { ok: true };
    } catch (err) {
      set({ error: err?.message || 'Failed to rename conversation.' });
      return { ok: false };
    }
  },

  toggleFavorite: async ({ accessToken, conversationId }) => {
    const target = get().conversations.find((c) => c.id === conversationId);
    if (!target) return;

    try {
      const data = await updateConversationApi({
        accessToken,
        conversationId,
        isFavorite: !target.is_favorite,
      });
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === conversationId ? data.conversation : c
        ),
      }));
    } catch (err) {
      set({ error: err?.message || 'Failed to update saved status.' });
    }
  },

  deleteConversation: async ({ accessToken, conversationId }) => {
    try {
      await deleteConversationApi({ accessToken, conversationId });
      set((state) => {
        const isDeletingActive = state.activeConversationId === conversationId;
        return {
          conversations: state.conversations.filter((c) => c.id !== conversationId),
          activeConversationId: isDeletingActive ? null : state.activeConversationId,
          messages: isDeletingActive ? [] : state.messages,
        };
      });
      useUiStore.getState().pushToast?.({ type: 'success', message: 'Conversation deleted.' });
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Failed to delete conversation.';
      set({ error: msg });
      useUiStore.getState().pushToast?.({ type: 'error', message: msg });
      return { ok: false };
    }
  },

  submitMessageFeedback: async ({ accessToken, messageId, rating }) => {
    const conversationId = get().activeConversationId;
    if (!accessToken || !conversationId || !messageId) return { ok: false };
    if (rating !== 1 && rating !== -1) return { ok: false };

    const previousRating =
      get().messages.find((m) => m.id === messageId)?.feedbackRating ?? null;

    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId ? { ...m, feedbackRating: rating } : m
      ),
    }));

    try {
      await submitMessageFeedbackApi({
        accessToken,
        conversationId,
        messageId,
        rating,
      });
      useUiStore.getState().pushToast?.({
        type: 'success',
        message: 'Thanks for your feedback.',
      });
      return { ok: true };
    } catch (err) {
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === messageId ? { ...m, feedbackRating: previousRating } : m
        ),
      }));
      useUiStore.getState().pushToast?.({
        type: 'error',
        message: err?.message || 'Could not save feedback.',
      });
      return { ok: false };
    }
  },

  loadFolders: async ({ accessToken } = {}) => {
    if (!accessToken) return { ok: false };
    set({ foldersLoading: true, folderError: null });
    try {
      const data = await fetchFoldersApi({ accessToken });
      set({
        folders: Array.isArray(data.folders) ? data.folders : [],
        foldersLoading: false,
      });
      return { ok: true };
    } catch (err) {
      set({
        foldersLoading: false,
        folderError: err?.message || 'Failed to load folders.',
      });
      return { ok: false };
    }
  },

  createFolder: async ({ accessToken, name, color }) => {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) {
      set({ folderError: 'Folder name cannot be empty.' });
      return { ok: false };
    }
    set({ folderError: null });
    try {
      const data = await createFolderApi({ accessToken, name: trimmed, color });
      if (data.folder) {
        set((state) => ({
          folders: [...state.folders, data.folder],
        }));
      }
      return { ok: true, folder: data.folder };
    } catch (err) {
      const message = err?.message || 'Failed to create folder.';
      set({ folderError: message });
      return { ok: false, error: message };
    }
  },

  renameFolder: async ({ accessToken, folderId, name, color }) => {
    set({ folderError: null });
    try {
      const data = await updateFolderApi({ accessToken, folderId, name, color });
      if (data.folder) {
        set((state) => ({
          folders: state.folders.map((f) => (f.id === folderId ? data.folder : f)),
        }));
      }
      return { ok: true, folder: data.folder };
    } catch (err) {
      const message = err?.message || 'Failed to update folder.';
      set({ folderError: message });
      return { ok: false, error: message };
    }
  },

  deleteFolder: async ({ accessToken, folderId }) => {
    set({ folderError: null });
    try {
      await deleteFolderApi({ accessToken, folderId });
      set((state) => ({
        folders: state.folders.filter((f) => f.id !== folderId),
        activeFolderId: state.activeFolderId === folderId ? 'all' : state.activeFolderId,
        conversations: state.conversations.map((c) =>
          c.folder_id === folderId ? { ...c, folder_id: null } : c
        ),
      }));
      return { ok: true };
    } catch (err) {
      const message = err?.message || 'Failed to delete folder.';
      set({ folderError: message });
      return { ok: false, error: message };
    }
  },

  moveConversationToFolder: async ({ accessToken, conversationId, folderId }) => {
    set({ error: null });
    try {
      const data = await updateConversationApi({
        accessToken,
        conversationId,
        folderId: folderId || null,
      });
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === conversationId ? data.conversation : c
        ),
      }));
      return { ok: true, conversation: data.conversation };
    } catch (err) {
      set({ error: err?.message || 'Failed to move conversation to folder.' });
      return { ok: false };
    }
  },

  sendMessage: async ({
    rawMessage,
    imageAttachments = [],
    accessToken,
    systemInstruction,
    searchMode = false,
    knowledgeMode = true,
    documentId = null,
    documentName = null,
    personality = null,
  }) => {
    if (get().isStreaming) return { ok: false };

    const trimmed = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    const hasImages = Array.isArray(imageAttachments) && imageAttachments.length > 0;
    if (!trimmed && !hasImages) {
      set({ error: 'Please enter a message or attach an image before sending.' });
      return { ok: false };
    }

    if (!accessToken) {
      set({ error: 'Your session is missing or expired. Please sign in again.' });
      return { ok: false };
    }

    const nowLabel = formatTimestamp();
    const tempUserMsgId = `temp-user-${Date.now()}`;
    const tempAssistantMsgId = `temp-assistant-${Date.now() + 1}`;
    const controller = new AbortController();
    const currentConvId = get().activeConversationId;
    const myStreamId = get().activeStreamId + 1;
    const effectiveDocumentId = !hasImages && !searchMode ? documentId : null;
    const mode = hasImages
      ? 'vision'
      : searchMode
        ? 'search'
        : effectiveDocumentId
          ? 'pdf'
          : 'chat';

    const previewAttachments = hasImages
      ? imageAttachments.map((att) => ({
          id: att.id,
          name: att.name,
          kind: 'image',
          sizeLabel: att.sizeLabel,
          previewUrl: att.previewUrl || null,
        }))
      : effectiveDocumentId
        ? [
            {
              id: effectiveDocumentId,
              documentId: effectiveDocumentId,
              name: documentName || 'Attached PDF',
              kind: 'pdf',
            },
          ]
        : [];

    const userMessage = {
      id: tempUserMsgId,
      role: 'user',
      content: trimmed || 'Analyze uploaded image(s)',
      mode,
      attachments: previewAttachments,
      searchRequested: Boolean(searchMode && !hasImages),
      timestamp: nowLabel,
    };

    const assistantMessage = {
      id: tempAssistantMsgId,
      role: 'assistant',
      content: '',
      mode,
      citations: [],
      timestamp: nowLabel,
      isStreaming: true,
      wasStopped: false,
      provider: null,
      model: null,
    };

    set((state) => ({
      messages: [...state.messages, userMessage, assistantMessage],
      isStreaming: true,
      loadingPhase: hasImages ? 'analyzing' : searchMode ? 'searching' : 'connecting',
      error: null,
      lastFailedSend: null,
      abortController: controller,
      activeStreamId: myStreamId,
    }));

    try {
      const activeFolder = get().activeFolderId;
      const targetFolderId =
        !currentConvId &&
        activeFolder &&
        activeFolder !== 'all' &&
        activeFolder !== 'favorites' &&
        activeFolder !== 'none'
          ? activeFolder
          : null;

      await streamChatMessage({
        message: trimmed,
        images: imageAttachments.map((att) => att.file).filter(Boolean),
        conversationId: currentConvId,
        searchMode: Boolean(searchMode && !hasImages),
        knowledgeMode: Boolean(knowledgeMode && !searchMode && !hasImages),
        documentId: effectiveDocumentId,
        folderId: targetFolderId,
        personality,
        accessToken,
        systemInstruction,
        signal: controller.signal,
        onMeta: (meta) => {
          if (get().activeStreamId !== myStreamId) return;
          set((state) => {
            const newConvId = meta?.conversation?.id || state.activeConversationId;
            let nextDocMap = state.documentByConversation;
            if (!state.activeConversationId && meta?.conversation?.id) {
              const draftDocId = state.documentByConversation.__draft__ || effectiveDocumentId || '';
              nextDocMap = {
                ...state.documentByConversation,
                [meta.conversation.id]: draftDocId,
              };
              delete nextDocMap.__draft__;
            }

            return {
              loadingPhase: 'streaming',
              activeConversationId: newConvId,
              documentByConversation: nextDocMap,
              conversations: meta?.conversation
                ? upsertConversationAtTop(state.conversations, meta.conversation)
                : state.conversations,
              messages: state.messages.map((msg) => {
                if (msg.id === tempUserMsgId && meta?.userMessage) {
                  return mapDbMessage(meta.userMessage, previewAttachments);
                }
                if (msg.id === tempAssistantMsgId) {
                  return {
                    ...msg,
                    mode: meta?.mode || msg.mode,
                    citations: Array.isArray(meta?.citations)
                      ? meta.citations
                      : msg.citations,
                    provider: meta?.provider || null,
                    model: meta?.model || null,
                  };
                }
                return msg;
              }),
            };
          });
        },
        onToken: (text) => {
          if (!text || get().activeStreamId !== myStreamId) return;
          set((state) => ({
            loadingPhase: 'streaming',
            messages: state.messages.map((msg) =>
              msg.id === tempAssistantMsgId
                ? { ...msg, content: msg.content + text }
                : msg
            ),
          }));
        },
        onDone: (donePayload) => {
          if (get().activeStreamId !== myStreamId) return;
          set((state) => ({
            isStreaming: false,
            loadingPhase: '',
            abortController: null,
            activeContextState: donePayload?.contextState || state.activeContextState,
            messages: state.messages.map((msg) => {
              if (msg.id !== tempAssistantMsgId) return msg;
              return donePayload?.assistantMessage
                ? mapDbMessage(donePayload.assistantMessage)
                : { ...msg, isStreaming: false };
            }),
          }));
          if (donePayload?.memoryProposal) {
            useMemoryStore.getState().setPendingProposal(donePayload.memoryProposal);
          }
        },
      });

      if (get().activeStreamId === myStreamId && get().isStreaming) {
        set((state) => ({
          isStreaming: false,
          loadingPhase: '',
          abortController: null,
          messages: state.messages.map((msg) =>
            msg.id === tempAssistantMsgId ? { ...msg, isStreaming: false } : msg
          ),
        }));
      }

      return { ok: true };
    } catch (err) {
      if (get().activeStreamId !== myStreamId) {
        return { ok: false, aborted: true };
      }
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        set((state) => ({
          isStreaming: false,
          loadingPhase: '',
          abortController: null,
          messages: state.messages.map((msg) =>
            msg.id === tempAssistantMsgId
              ? { ...msg, isStreaming: false, wasStopped: true }
              : msg
          ),
        }));
        return { ok: false, aborted: true };
      }

      const errorText = err?.message || 'Unable to generate an AI response.';
      set((state) => {
        const target = state.messages.find((m) => m.id === tempAssistantMsgId);
        const hasPartialText = Boolean(target?.content?.trim());

        return {
          isStreaming: false,
          loadingPhase: '',
          abortController: null,
          error: errorText,
          lastFailedSend: {
            tempUserMsgId,
            tempAssistantMsgId,
            payload: {
              rawMessage,
              imageAttachments,
              accessToken,
              systemInstruction,
              searchMode,
              knowledgeMode,
              documentId,
              documentName,
              personality,
            },
          },
          messages: hasPartialText
            ? state.messages.map((msg) =>
                msg.id === tempAssistantMsgId
                  ? { ...msg, isStreaming: false, hasError: true }
                  : msg
              )
            : state.messages.filter((msg) => msg.id !== tempAssistantMsgId),
        };
      });

      return { ok: false, error: errorText };
    }
  },

  retryLastMessage: async ({ accessToken } = {}) => {
    const failed = get().lastFailedSend;
    if (!failed?.payload || get().isStreaming) return { ok: false };

    set((state) => ({
      error: null,
      lastFailedSend: null,
      messages: state.messages.filter(
        (m) =>
          m.id !== failed.tempUserMsgId && m.id !== failed.tempAssistantMsgId
      ),
    }));

    return get().sendMessage({
      ...failed.payload,
      accessToken: accessToken || failed.payload.accessToken,
    });
  },

  regenerateResponse: async ({ accessToken, messageId, systemInstruction }) => {
    const conversationId = get().activeConversationId;
    if (!conversationId || get().isStreaming || !accessToken) return { ok: false };

    const originalMessage = get().messages.find((m) => m.id === messageId);
    if (!originalMessage || originalMessage.role !== 'assistant') return { ok: false };

    const controller = new AbortController();

    set((state) => ({
      isStreaming: true,
      loadingPhase: 'connecting',
      error: null,
      abortController: controller,
      messages: state.messages.map((msg) =>
        msg.id === messageId
          ? { ...msg, content: '', isStreaming: true, wasStopped: false, hasError: false }
          : msg
      ),
    }));

    try {
      await streamRegenerateMessageApi({
        accessToken,
        conversationId,
        messageId,
        systemInstruction,
        signal: controller.signal,
        onMeta: (meta) => {
          set((state) => ({
            loadingPhase: 'streaming',
            messages: state.messages.map((msg) =>
              msg.id === messageId
                ? { ...msg, model: meta?.model || msg.model }
                : msg
            ),
          }));
        },
        onToken: (text) => {
          if (!text) return;
          set((state) => ({
            loadingPhase: 'streaming',
            messages: state.messages.map((msg) =>
              msg.id === messageId
                ? { ...msg, content: msg.content + text }
                : msg
            ),
          }));
        },
        onDone: (donePayload) => {
          set((state) => ({
            isStreaming: false,
            loadingPhase: '',
            abortController: null,
            messages: state.messages.map((msg) => {
              if (msg.id !== messageId) return msg;
              return donePayload?.assistantMessage
                ? mapDbMessage(donePayload.assistantMessage)
                : { ...msg, isStreaming: false };
            }),
          }));
        },
      });

      return { ok: true };
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        set((state) => ({
          isStreaming: false,
          loadingPhase: '',
          abortController: null,
          messages: state.messages.map((msg) =>
            msg.id === messageId ? { ...msg, isStreaming: false, wasStopped: true } : msg
          ),
        }));
        return { ok: false, aborted: true };
      }

      const errorText = err?.message || 'Failed to regenerate response.';
      set((state) => {
        const currentTarget = state.messages.find((m) => m.id === messageId);
        const hasNewPartial = Boolean(currentTarget?.content?.trim());

        return {
          isStreaming: false,
          loadingPhase: '',
          abortController: null,
          error: errorText,
          messages: state.messages.map((msg) => {
            if (msg.id !== messageId) return msg;
            // Restore original content if pre-stream failed before receiving tokens
            return hasNewPartial
              ? { ...msg, isStreaming: false, hasError: true }
              : { ...originalMessage, isStreaming: false };
          }),
        };
      });

      return { ok: false, error: errorText };
    }
  },
}));
