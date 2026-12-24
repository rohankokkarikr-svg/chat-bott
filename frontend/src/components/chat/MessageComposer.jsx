import {
  ArrowUp,
  FileText,
  Globe,
  ImagePlus,
  Mic,
  MicOff,
  Paperclip,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSpeechToText } from '../../hooks/useSpeechToText';
import { useAuthStore } from '../../store/useAuthStore';
import { useDocumentStore } from '../../store/useDocumentStore';
import { useUiStore } from '../../store/useUiStore';

const ALLOWED_CLIENT_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const MAX_CLIENT_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_CLIENT_IMAGES = 4;

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageComposer({
  inputRef,
  onSend,
  onStop,
  isStreaming = false,
}) {
  const navigate = useNavigate();
  const localRef = useRef(null);
  const textareaRef = inputRef || localRef;
  const docInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const [imageError, setImageError] = useState('');

  const session = useAuthStore((s) => s.session);
  const uploadPdf = useDocumentStore((s) => s.uploadPdf);
  const uploadingPdf = useDocumentStore((s) => s.uploading);

  const composerDraft = useUiStore((s) => s.composerDraft);
  const setComposerDraft = useUiStore((s) => s.setComposerDraft);
  const searchModeEnabled = useUiStore((s) => s.searchModeEnabled);
  const toggleSearchMode = useUiStore((s) => s.toggleSearchMode);
  const settings = useUiStore((s) => s.settings);
  const pendingAttachments = useUiStore((s) => s.pendingAttachments);
  const addPendingAttachment = useUiStore((s) => s.addPendingAttachment);
  const removePendingAttachment = useUiStore((s) => s.removePendingAttachment);

  const {
    isListening,
    interimText,
    speechError,
    clearSpeechError,
    languageTag,
    toggleListening,
    stopListening,
  } = useSpeechToText({
    language: settings.language,
    draft: composerDraft,
    setDraft: setComposerDraft,
  });

  // Auto-resize textarea height cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [composerDraft, textareaRef]);

  const handleFilesSelected = async (e, kind) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setImageError('');

    if (kind === 'pdf') {
      const pdfFile = files[0];
      if (session?.access_token) {
        const result = await uploadPdf({
          accessToken: session.access_token,
          file: pdfFile,
        });
        if (result?.ok) {
          navigate('/documents');
        }
      } else {
        navigate('/documents');
      }
      return;
    }

    const currentCount = pendingAttachments.length;
    if (currentCount + files.length > MAX_CLIENT_IMAGES) {
      setImageError(`You can attach up to ${MAX_CLIENT_IMAGES} images per message.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_CLIENT_IMAGE_TYPES.has(file.type)) {
        setImageError('Only PNG, JPEG, WebP, and GIF images are supported.');
        continue;
      }
      if (file.size > MAX_CLIENT_IMAGE_BYTES) {
        setImageError(`"${file.name}" exceeds the 8 MB image size limit.`);
        continue;
      }
      addPendingAttachment({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        kind: 'image',
        sizeLabel: formatBytes(file.size),
        previewUrl: URL.createObjectURL(file),
        file,
      });
    }
  };

  const handleSend = () => {
    if (isStreaming) return;
    if (!composerDraft.trim() && pendingAttachments.length === 0) return;
    if (isListening) stopListening();
    setImageError('');
    clearSpeechError();
    onSend?.(composerDraft);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend =
    (composerDraft.trim().length > 0 || pendingAttachments.length > 0) &&
    !isStreaming;

  return (
    <div className="shrink-0 px-3 sm:px-4 pb-4 pt-2 bg-gradient-to-t from-[#f8f8fb] via-[#f8f8fb]/95 to-transparent dark:from-[#0c0d12] dark:via-[#0c0d12]/95">
      <div className="mx-auto max-w-3xl">
        {imageError && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs text-red-700 dark:text-red-300">
            <span>{imageError}</span>
            <button
              type="button"
              onClick={() => setImageError('')}
              aria-label="Dismiss image error"
              className="cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {speechError && (
          <div
            role="alert"
            className="mb-2 flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200"
          >
            <span>{speechError}</span>
            <button
              type="button"
              onClick={clearSpeechError}
              aria-label="Dismiss voice error"
              className="cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {isListening && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs text-violet-700 dark:text-violet-300">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              <span className="font-medium shrink-0">
                Listening ({languageTag})...
              </span>
              {interimText ? (
                <span className="truncate italic text-neutral-600 dark:text-neutral-300">
                  &ldquo;{interimText}&rdquo;
                </span>
              ) : (
                <span className="text-neutral-500 dark:text-neutral-400">
                  Speak clearly; you can edit text before sending.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={stopListening}
              className="font-medium underline cursor-pointer shrink-0"
            >
              Stop mic
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] shadow-lg shadow-black/5 dark:shadow-black/30 focus-within:border-violet-500/60 transition-colors">
          {/* Pending attachment & image previews */}
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3.5 pt-3">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="relative group flex items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-700/80 bg-neutral-50 dark:bg-[#1b1f2b] p-1.5 pr-7 text-xs"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-10 w-10 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-lg bg-violet-500/15 flex items-center justify-center text-violet-500">
                      <FileText className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="max-w-[140px] truncate font-medium text-neutral-800 dark:text-neutral-200">
                      {att.name}
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      {att.sizeLabel} • Preview
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePendingAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="absolute right-1.5 top-1.5 rounded-full p-0.5 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700 dark:hover:bg-neutral-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Textarea */}
          <div className="px-3.5 pt-3 pb-1">
            <textarea
              ref={textareaRef}
              rows={1}
              value={composerDraft}
              onChange={(e) => setComposerDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isStreaming
                  ? 'Nexa AI is generating a response...'
                  : searchModeEnabled
                    ? 'Ask Nexa AI with live Tavily Web Search...'
                    : 'Message Nexa AI... (Enter to send, Shift+Enter for new line)'
              }
              aria-label="Message Nexa AI"
              className="w-full resize-none bg-transparent text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none max-h-[180px]"
            />
          </div>

          {/* Action toolbar */}
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-1">
              {/* Hidden file inputs */}
              <input
                ref={docInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => handleFilesSelected(e, 'pdf')}
              />
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={(e) => handleFilesSelected(e, 'image')}
              />

              <button
                type="button"
                disabled={uploadingPdf}
                onClick={() => docInputRef.current?.click()}
                title="Upload PDF to PDF Analyzer"
                aria-label="Upload PDF"
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1f2330] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Paperclip className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {uploadingPdf ? 'Uploading...' : 'Attach PDF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Upload image (PNG, JPEG, WebP, GIF up to 8 MB)"
                aria-label="Upload image"
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1f2330] transition-colors cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                <span className="hidden sm:inline">Image</span>
              </button>

              <button
                type="button"
                onClick={toggleListening}
                aria-pressed={isListening}
                title={
                  isListening
                    ? 'Stop voice recognition'
                    : `Speak message (${languageTag}, browser support required)`
                }
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/35'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1f2330]'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">
                  {isListening ? 'Listening' : 'Voice'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleSearchMode}
                aria-pressed={searchModeEnabled}
                title="Toggle live Web Search (Tavily Research Mode)"
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  searchModeEnabled
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/35'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1f2330]'
                }`}
              >
                <Globe className="h-4 w-4" />
                <span>Search</span>
              </button>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={() => onStop?.()}
                aria-label="Stop generating"
                title="Stop generating"
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/90 hover:bg-red-500 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={!canSend}
                aria-label="Send message"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-xl transition-all ${
                  canSend
                    ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-sm shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 cursor-pointer'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 cursor-not-allowed'
                }`}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-neutral-400 dark:text-neutral-500">
          Nexa AI can make mistakes. Verify important information.
        </p>
      </div>
    </div>
  );
}
