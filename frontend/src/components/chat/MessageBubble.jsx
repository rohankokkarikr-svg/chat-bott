import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { useSpeechStore } from '../../store/useSpeechStore';
import { useUiStore } from '../../store/useUiStore';
import { NexaLogo } from '../common/NexaLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function MessageBubble({
  message,
  onRegenerate,
  canRegenerate = false,
  onRate,
  canRate = false,
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const preferredLanguage = useUiStore((s) => s.settings.language);
  const speakingMessageId = useSpeechStore((s) => s.speakingMessageId);
  const ttsStatus = useSpeechStore((s) => s.ttsStatus);
  const ttsError = useSpeechStore((s) => s.ttsError);
  const speakMessage = useSpeechStore((s) => s.speakMessage);
  const pauseSpeaking = useSpeechStore((s) => s.pauseSpeaking);
  const resumeSpeaking = useSpeechStore((s) => s.resumeSpeaking);
  const stopSpeaking = useSpeechStore((s) => s.stopSpeaking);

  const isThisSpeaking = speakingMessageId === message.id && ttsStatus !== 'idle';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const webCitations = Array.isArray(message.citations)
    ? message.citations.filter((src) => isSafeHttpUrl(src?.url))
    : [];
  const pdfCitations = Array.isArray(message.citations)
    ? message.citations.filter(
        (src) => !isSafeHttpUrl(src?.url) && (src?.pageNumber || src?.title || src?.snippet)
      )
    : [];
  const hasKnowledgeCitations = pdfCitations.some(
    (src) => src?.sourceType === 'knowledge'
  );
  const totalCitations = webCitations.length + pdfCitations.length;

  if (isUser) {
    return (
      <div className="flex justify-end animate-nexa-fade-up">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm border border-violet-500/25 bg-violet-600/10 dark:bg-violet-500/15 px-4 py-3 shadow-xs">
          {message.searchRequested && (
            <div className="mb-2 inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
              <Globe className="h-3 w-3" />
              <span>Web Search Toggled</span>
            </div>
          )}

          {message.attachments?.length > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {message.attachments.map((att) =>
                att.kind === 'image' && att.previewUrl ? (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#14161e]"
                  >
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="h-24 w-32 object-cover"
                    />
                    <p className="truncate px-2 py-1 text-[10px] text-neutral-500 max-w-[128px]">
                      {att.name}
                    </p>
                  </div>
                ) : att.kind === 'image' ? (
                  <div
                    key={att.id || att.documentId || att.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-[#14161e] px-2.5 py-1.5 text-xs text-neutral-700 dark:text-neutral-200"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-blue-500" />
                    <span className="max-w-[150px] truncate">{att.name}</span>
                  </div>
                ) : (
                  <div
                    key={att.id || att.documentId || att.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white/80 dark:bg-[#14161e] px-2.5 py-1.5 text-xs text-neutral-700 dark:text-neutral-200"
                  >
                    <FileText className="h-3.5 w-3.5 text-violet-500" />
                    <span className="max-w-[150px] truncate">{att.name}</span>
                  </div>
                )
              )}
            </div>
          )}

          <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
            {message.content}
          </p>
          <p className="mt-1.5 text-right text-[10px] text-neutral-400">
            {message.timestamp}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3.5 animate-nexa-fade-up">
      <div className="mt-0.5 shrink-0">
        <NexaLogo size={28} showWordmark={false} />
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Nexa AI
            </span>
            {message.mode === 'search' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                <Globe className="h-3 w-3" />
                <span>Web Research</span>
              </span>
            )}
            {message.mode === 'vision' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/12 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                <ImageIcon className="h-3 w-3" />
                <span>Image Vision</span>
              </span>
            )}
            {message.mode === 'pdf' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <FileText className="h-3 w-3" />
                <span>PDF Context</span>
              </span>
            )}
            {hasKnowledgeCitations && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/12 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                <BookOpen className="h-3 w-3" />
                <span>Knowledge RAG</span>
              </span>
            )}
            {message.model && (
              <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                {message.model}
              </span>
            )}
            {message.isStreaming && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/12 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>
                  {message.content
                    ? 'Streaming...'
                    : message.mode === 'search'
                      ? 'Searching the web...'
                      : message.mode === 'vision'
                        ? 'Analyzing image...'
                        : 'Thinking...'}
                </span>
              </span>
            )}
            {message.wasStopped && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                Stopped
              </span>
            )}
            {message.hasError && (
              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-300">
                Interrupted
              </span>
            )}
            {isThisSpeaking && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <Volume2 className="h-3 w-3" />
                <span>{ttsStatus === 'paused' ? 'Audio Paused' : 'Speaking...'}</span>
              </span>
            )}
          </div>
          <span className="text-[10px] text-neutral-400">{message.timestamp}</span>
        </div>

        {message.isStreaming && !message.content ? (
          <div className="space-y-2 py-1" aria-live="polite">
            <div className="h-3 w-3/4 rounded-md bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
            <div className="h-3 w-1/2 rounded-md bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
          </div>
        ) : (
          <div>
            <MarkdownRenderer content={message.content} />
            {message.isStreaming && (
              <span
                className="inline-block ml-1 h-3.5 w-1.5 align-middle rounded-xs bg-violet-500 animate-pulse"
                aria-hidden="true"
              />
            )}
          </div>
        )}

        {/* Clickable web citations and PDF page references */}
        {!message.isStreaming && totalCitations > 0 && (
          <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Sources ({totalCitations})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {webCitations.map((src, idx) => (
                <a
                  key={src.url || idx}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#191c26] px-3 py-2 text-left hover:border-blue-500/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                      [{src.index || idx + 1}] {src.title || src.domain}
                    </p>
                    <p className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                      {src.domain || src.url}
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-neutral-400 group-hover:text-blue-500 shrink-0 mt-0.5" />
                </a>
              ))}
              {pdfCitations.map((src, idx) => (
                <div
                  key={`${src.title || 'pdf'}-${src.pageNumber || idx}-${idx}`}
                  className="flex items-start gap-2 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#191c26] px-3 py-2 text-left"
                >
                  {src.sourceType === 'knowledge' ? (
                    <BookOpen className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-neutral-800 dark:text-neutral-100">
                      {src.title || `Page ${src.pageNumber}`}
                    </p>
                    {src.snippet && (
                      <p className="line-clamp-2 text-[10px] text-neutral-500 dark:text-neutral-400">
                        {src.snippet}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!message.isStreaming &&
          message.mode === 'search' &&
          (!message.citations || message.citations.length === 0) && (
            <p className="mt-2.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              No live web sources matched this query; any context above reflects general AI knowledge.
            </p>
          )}

        {/* Message action controls */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!message.content}
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1e222e] dark:hover:text-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>

          {canRegenerate && (
            <button
              type="button"
              disabled={message.isStreaming}
              onClick={() => onRegenerate?.(message.id)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1e222e] dark:hover:text-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          )}

          {canRate && onRate && !message.isStreaming && (
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Helpful response"
                aria-pressed={message.feedbackRating === 1}
                onClick={() => onRate(message.id, 1)}
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  message.feedbackRating === 1
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-[#1e222e] dark:hover:text-neutral-200'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Unhelpful response"
                aria-pressed={message.feedbackRating === -1}
                onClick={() => onRate(message.id, -1)}
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  message.feedbackRating === -1
                    ? 'bg-red-500/12 text-red-600 dark:text-red-400'
                    : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-[#1e222e] dark:hover:text-neutral-200'
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {!isThisSpeaking ? (
            <button
              type="button"
              disabled={message.isStreaming || !message.content}
              onClick={() =>
                speakMessage({
                  messageId: message.id,
                  text: message.content,
                  language: preferredLanguage,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1e222e] dark:hover:text-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Listen</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={ttsStatus === 'paused' ? resumeSpeaking : pauseSpeaking}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-500/10 px-2 py-1 text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 cursor-pointer"
              >
                {ttsStatus === 'paused' ? (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stopSpeaking}
                className="inline-flex items-center gap-1 rounded-lg bg-red-500/10 px-2 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            </div>
          )}

          {ttsError && speakingMessageId === null && (
            <span className="ml-auto text-[11px] text-violet-600 dark:text-violet-400">
              {ttsError}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
