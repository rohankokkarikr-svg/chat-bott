import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MarkdownRenderer } from '../components/chat/MarkdownRenderer';
import ConfirmModal from '../components/common/ConfirmModal';
import { useAuthStore } from '../store/useAuthStore';
import { useDocumentStore } from '../store/useDocumentStore';
import { useUiStore } from '../store/useUiStore';

const MAX_CLIENT_PDF_BYTES = 20 * 1024 * 1024;

function formatFileSize(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentsPage() {
  const fileInputRef = useRef(null);
  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;

  const documents = useDocumentStore((s) => s.documents);
  const activeDocumentId = useDocumentStore((s) => s.activeDocumentId);
  const qaByDocument = useDocumentStore((s) => s.qaByDocument);
  const loadingList = useDocumentStore((s) => s.loadingList);
  const uploading = useDocumentStore((s) => s.uploading);
  const summarizingId = useDocumentStore((s) => s.summarizingId);
  const isAsking = useDocumentStore((s) => s.isAsking);
  const error = useDocumentStore((s) => s.error);

  const loadDocuments = useDocumentStore((s) => s.loadDocuments);
  const uploadPdf = useDocumentStore((s) => s.uploadPdf);
  const deleteDocument = useDocumentStore((s) => s.deleteDocument);
  const summarizeDocument = useDocumentStore((s) => s.summarizeDocument);
  const askDocument = useDocumentStore((s) => s.askDocument);
  const stopAsking = useDocumentStore((s) => s.stopAsking);
  const setActiveDocumentId = useDocumentStore((s) => s.setActiveDocumentId);
  const clearError = useDocumentStore((s) => s.clearError);

  const [questionDraft, setQuestionDraft] = useState('');
  const [localError, setLocalError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const pushToast = useUiStore((s) => s.pushToast);

  const handleConfirmDeleteDoc = async () => {
    if (!pendingDeleteDoc) return;
    setDeletingDoc(true);
    const ok = await deleteDocument({ accessToken, documentId: pendingDeleteDoc.id });
    setDeletingDoc(false);
    setPendingDeleteDoc(null);
    if (ok !== false) {
      pushToast({ type: 'success', message: `Deleted "${pendingDeleteDoc.file_name}".` });
    }
  };

  useEffect(() => {
    if (accessToken) {
      loadDocuments({ accessToken });
    }
  }, [accessToken, loadDocuments]);

  const activeDoc = documents.find((d) => d.id === activeDocumentId) || null;
  const activeQa = activeDoc ? qaByDocument[activeDoc.id] || [] : [];

  const handleFileChange = async (e) => {
    setLocalError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setLocalError('Please choose a valid .pdf file.');
      return;
    }

    if (file.size > MAX_CLIENT_PDF_BYTES) {
      setLocalError('PDF file must be 20 MB or smaller.');
      return;
    }

    await uploadPdf({ accessToken, file });
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!activeDoc || !questionDraft.trim() || isAsking) return;
    const text = questionDraft;
    setQuestionDraft('');
    await askDocument({
      accessToken,
      documentId: activeDoc.id,
      question: text,
    });
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const displayedError = localError || error;

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-5 animate-nexa-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-neutral-900 dark:text-white">
              PDF Analyzer & Document RAG
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              Upload PDFs to private Supabase Storage, extract page-numbered embeddings, summarize topics, and ask grounded questions.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white shadow-sm shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 disabled:opacity-60 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Indexing PDF...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  <span>Upload PDF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{displayedError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError('');
                clearError();
              }}
              aria-label="Dismiss error"
              className="text-red-500 hover:text-red-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Document List */}
          <section className="lg:col-span-4 rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Your Documents ({documents.length})
              </h3>
              <button
                type="button"
                onClick={() => loadDocuments({ accessToken })}
                aria-label="Refresh documents"
                className="rounded-lg p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingList && documents.length === 0 ? (
              <div className="space-y-2">
                <div className="h-14 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
                <div className="h-14 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
              </div>
            ) : documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 p-6 text-center space-y-2">
                <FileText className="mx-auto h-7 w-7 text-neutral-400" />
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
                  No PDFs uploaded yet
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Upload a small PDF (up to 20 MB) to generate embeddings and ask questions.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {documents.map((doc) => {
                  const selected = doc.id === activeDoc?.id;
                  return (
                    <li
                      key={doc.id}
                      className={`group flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                        selected
                          ? 'border-violet-500 bg-violet-500/8'
                          : 'border-neutral-200/80 dark:border-neutral-800 hover:border-violet-500/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveDocumentId(doc.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="h-8 w-8 rounded-lg bg-violet-500/15 flex items-center justify-center text-violet-500 shrink-0">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                            {doc.file_name}
                          </p>
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            {doc.page_count || '?'} pages • {formatFileSize(doc.file_size_bytes)}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPendingDeleteDoc(doc)}
                        title="Delete PDF"
                        aria-label={`Delete ${doc.file_name}`}
                        className="rounded-lg p-1.5 text-neutral-400 hover:text-red-500 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Active Document Summary & Q&A */}
          <section className="lg:col-span-8 space-y-4">
            {!activeDoc ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/60 dark:bg-[#14161e]/60 p-12 text-center space-y-2">
                <BookOpen className="mx-auto h-9 w-9 text-violet-500/80" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  Select or upload a PDF document to analyze
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Nexa AI extracts page-numbered chunks and answers strictly from retrieved passages.
                </p>
              </div>
            ) : (
              <>
                {/* Summary & Topics Card */}
                <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-neutral-900 dark:text-white">
                        {activeDoc.file_name}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {activeDoc.page_count} pages • {activeDoc.embedding_model} ({activeDoc.embedding_dimensions}d)
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={summarizingId === activeDoc.id}
                      onClick={() =>
                        summarizeDocument({
                          accessToken,
                          documentId: activeDoc.id,
                          forceRefresh: Boolean(activeDoc.summary),
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/15 disabled:opacity-50 cursor-pointer"
                    >
                      {summarizingId === activeDoc.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Analyzing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {activeDoc.summary ? 'Refresh Summary' : 'Summarize & Extract Topics'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {activeDoc.key_topics?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeDoc.key_topics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}

                  {activeDoc.summary && (
                    <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#191c25] p-3.5">
                      <MarkdownRenderer content={activeDoc.summary} />
                    </div>
                  )}
                </div>

                {/* Grounded Q&A Panel */}
                <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Ask Questions About This PDF
                  </h4>

                  {activeQa.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Ask anything about <strong>{activeDoc.file_name}</strong>. Nexa AI retrieves relevant chunks via Pinecone vector search and includes page references.
                    </p>
                  ) : (
                    <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                      {activeQa.map((item) =>
                        item.role === 'user' ? (
                          <div key={item.id} className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-violet-600/12 border border-violet-500/25 px-3.5 py-2.5 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
                              {item.content}
                            </div>
                          </div>
                        ) : (
                          <div
                            key={item.id}
                            className="rounded-2xl rounded-tl-sm border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#181b24] p-3.5 space-y-2.5"
                          >
                            {item.isStreaming && !item.content ? (
                              <div className="flex items-center gap-2 text-xs text-blue-500">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Retrieving chunks and answering...</span>
                              </div>
                            ) : (
                              <MarkdownRenderer content={item.content} />
                            )}

                            {!item.isStreaming && item.pageReferences?.length > 0 && (
                              <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                                  Page references:
                                </span>
                                {item.pageReferences.map((ref) => (
                                  <span
                                    key={ref.pageNumber}
                                    title={ref.snippet}
                                    className="rounded-md bg-violet-500/12 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300"
                                  >
                                    Page {ref.pageNumber}
                                  </span>
                                ))}

                                <button
                                  type="button"
                                  onClick={() => handleCopy(item.id, item.content)}
                                  className="ml-auto inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                                >
                                  {copiedId === item.id ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-500" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}

                  <form onSubmit={handleAsk} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={questionDraft}
                      onChange={(e) => setQuestionDraft(e.target.value)}
                      placeholder="Ask a question grounded in this PDF..."
                      disabled={isAsking}
                      className="flex-1 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-3.5 py-2.5 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none"
                    />

                    {isAsking ? (
                      <button
                        type="button"
                        onClick={stopAsking}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/90 px-3.5 py-2.5 text-xs font-medium text-white hover:bg-red-500 cursor-pointer"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!questionDraft.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2.5 text-xs font-medium text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Ask</span>
                      </button>
                    )}
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDeleteDoc)}
        title="Delete document?"
        description={
          pendingDeleteDoc
            ? `Permanently delete "${pendingDeleteDoc.file_name}" and its Pinecone vector chunks? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete PDF"
        destructive
        isBusy={deletingDoc}
        onCancel={() => setPendingDeleteDoc(null)}
        onConfirm={handleConfirmDeleteDoc}
      />
    </div>
  );
}
