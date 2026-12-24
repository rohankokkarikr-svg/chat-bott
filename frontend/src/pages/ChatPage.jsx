import { AlertCircle, BookOpen, FileText, Layers, Loader2, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MessageComposer } from '../components/chat/MessageComposer';
import { MessageList } from '../components/chat/MessageList';
import { WelcomeScreen } from '../components/chat/WelcomeScreen';
import { MemoryProposalBanner } from '../components/memory/MemoryProposalBanner';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import { useDocumentStore } from '../store/useDocumentStore';
import { useMemoryStore } from '../store/useMemoryStore';
import { useUiStore } from '../store/useUiStore';

export function ChatPage() {
  const composerInputRef = useRef(null);
  const loadedDocsTokenRef = useRef(null);

  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;

  const setComposerDraft = useUiStore((s) => s.setComposerDraft);
  const consumePendingAttachments = useUiStore((s) => s.consumePendingAttachments);
  const searchModeEnabled = useUiStore((s) => s.searchModeEnabled);
  const knowledgeModeEnabled = useUiStore((s) => s.knowledgeModeEnabled);
  const toggleKnowledgeMode = useUiStore((s) => s.toggleKnowledgeMode);
  const settings = useUiStore((s) => s.settings);

  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const conversations = useChatStore((s) => s.conversations);
  const activeContextState = useChatStore((s) => s.activeContextState);
  const documentByConversation = useChatStore((s) => s.documentByConversation);
  const setConversationDocumentId = useChatStore((s) => s.setConversationDocumentId);
  const messages = useChatStore((s) => s.messages);
  const messagesLoading = useChatStore((s) => s.messagesLoading);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const chatError = useChatStore((s) => s.error);
  const lastFailedSend = useChatStore((s) => s.lastFailedSend);
  const clearError = useChatStore((s) => s.clearError);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const retryLastMessage = useChatStore((s) => s.retryLastMessage);
  const regenerateResponse = useChatStore((s) => s.regenerateResponse);
  const submitMessageFeedback = useChatStore((s) => s.submitMessageFeedback);
  const stopGeneration = useChatStore((s) => s.stopGeneration);

  const documents = useDocumentStore((s) => s.documents);
  const loadDocuments = useDocumentStore((s) => s.loadDocuments);
  const knowledgeSnippets = useMemoryStore((s) => s.knowledgeSnippets);
  const knowledgeLoaded = useMemoryStore((s) => s.knowledgeLoaded);
  const loadKnowledgeSnippets = useMemoryStore((s) => s.loadKnowledgeSnippets);

  const selectedDocumentId =
    documentByConversation[activeConversationId || '__draft__'] || '';
  const setSelectedDocumentId = (id) => setConversationDocumentId(id);

  const readyDocuments = documents.filter((d) => !d.status || d.status === 'ready');
  const selectedDocument =
    readyDocuments.find((doc) => doc.id === selectedDocumentId) || null;
  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || null;
  const effectivePersonality =
    activeConversation?.personality || settings.personality;

  useEffect(() => {
    if (!accessToken) {
      loadedDocsTokenRef.current = null;
      return;
    }
    if (loadedDocsTokenRef.current !== accessToken) {
      loadedDocsTokenRef.current = accessToken;
      if (documents.length === 0) {
        loadDocuments({ accessToken, silent: true });
      }
      if (!knowledgeLoaded) {
        loadKnowledgeSnippets({ accessToken, silent: true });
      }
    }
  }, [accessToken, documents.length, knowledgeLoaded, loadDocuments, loadKnowledgeSnippets]);

  const buildSystemInstruction = () => {
    const base = `You are Nexa AI acting in "${effectivePersonality}" mode. Keep your response length "${settings.responseLength}" and reply in ${settings.language} unless the user asks otherwise. Use clean Markdown with headings, lists, tables, and fenced code blocks where helpful.`;
    return settings.customInstructions?.trim()
      ? `${base}\n\nUser custom instructions: ${settings.customInstructions.trim()}`
      : base;
  };

  const handlePickPrompt = (promptText) => {
    setComposerDraft(promptText);
    window.requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  };

  const handleSendLiveMessage = async (draftText) => {
    const attachments = consumePendingAttachments();
    setComposerDraft('');
    const useDocContext =
      !searchModeEnabled && attachments.length === 0 && Boolean(selectedDocument);

    await sendMessage({
      rawMessage: draftText,
      imageAttachments: attachments,
      accessToken,
      searchMode: searchModeEnabled,
      knowledgeMode: knowledgeModeEnabled,
      documentId: useDocContext ? selectedDocument.id : null,
      documentName: useDocContext ? selectedDocument.file_name : null,
      personality: effectivePersonality,
      systemInstruction: buildSystemInstruction(),
    });
  };

  const handleRegenerateMessage = async (messageId) => {
    await regenerateResponse({
      accessToken,
      messageId,
      systemInstruction: buildSystemInstruction(),
    });
  };

  return (
    <div className="flex flex-1 flex-col min-h-0">
      {messagesLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-4 text-xs text-neutral-500 dark:text-neutral-400">
          <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
          <span>Loading conversation messages...</span>
        </div>
      ) : messages.length > 0 ? (
        <MessageList
          messages={messages}
          onRegenerate={handleRegenerateMessage}
          canRegenerate={!isStreaming && Boolean(activeConversationId)}
          onRateMessage={(messageId, rating) =>
            submitMessageFeedback({ accessToken, messageId, rating })
          }
          canRate={!isStreaming && Boolean(activeConversationId)}
        />
      ) : (
        <WelcomeScreen onPickPrompt={handlePickPrompt} />
      )}

      {chatError && (
        <div className="px-3 sm:px-4 pb-1">
          <div
            role="alert"
            className="mx-auto max-w-3xl flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span className="break-words">{chatError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {lastFailedSend && !isStreaming && (
                <button
                  type="button"
                  onClick={() => retryLastMessage({ accessToken })}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600/15 hover:bg-red-600/25 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-200 transition cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={clearError}
                aria-label="Dismiss error"
                className="text-red-500 hover:text-red-700 dark:hover:text-red-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!searchModeEnabled &&
        (readyDocuments.length > 0 ||
          knowledgeSnippets.length > 0 ||
          activeContextState?.hasSummary ||
          (activeContextState?.topics?.length || 0) > 1) && (
        <div className="px-3 sm:px-4 pb-1.5">
          <div className="mx-auto max-w-3xl flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800/80 bg-white/80 dark:bg-[#14161e]/80 px-3 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              {readyDocuments.length > 0 && (
                <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300 min-w-0">
                  <FileText className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <label htmlFor="chat-doc-context" className="font-medium shrink-0">
                    Short-term PDF context:
                  </label>
                  <select
                    id="chat-doc-context"
                    value={selectedDocument ? selectedDocument.id : ''}
                    onChange={(e) => setSelectedDocumentId(e.target.value)}
                    disabled={isStreaming}
                    className="max-w-[200px] sm:max-w-xs truncate rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#101219] px-2 py-1 text-xs text-neutral-800 dark:text-neutral-100 outline-none focus:border-violet-500"
                  >
                    <option value="">None (standard chat)</option>
                    {readyDocuments.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.file_name}
                      </option>
                    ))}
                  </select>
                  {selectedDocument && (
                    <button
                      type="button"
                      onClick={() => setSelectedDocumentId('')}
                      className="text-[11px] font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      Detach
                    </button>
                  )}
                </div>
              )}

              {knowledgeSnippets.length > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={knowledgeModeEnabled}
                  disabled={isStreaming}
                  onClick={toggleKnowledgeMode}
                  title="Automatically retrieve relevant Pinecone knowledge snippets in chat"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    knowledgeModeEnabled
                      ? 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>
                    Knowledge RAG: {knowledgeModeEnabled ? `On (${knowledgeSnippets.length})` : 'Off'}
                  </span>
                </button>
              )}

              {(activeContextState?.hasSummary ||
                (activeContextState?.topics?.length || 0) > 1) && (
                <span
                  title={activeContextState?.summary || 'Multi-topic thread context preserved'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/25 bg-blue-500/8 px-2.5 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {activeContextState?.hasSummary
                      ? `Compacted (${activeContextState.summarizedCount} turns)`
                      : `${activeContextState.topics.length} topics kept`}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      <MemoryProposalBanner />

      <MessageComposer
        inputRef={composerInputRef}
        onSend={handleSendLiveMessage}
        onStop={stopGeneration}
        isStreaming={isStreaming}
      />
    </div>
  );
}
