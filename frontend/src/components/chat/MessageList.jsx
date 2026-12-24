import { ArrowDown } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageBubble } from './MessageBubble';

export function MessageList({
  messages,
  onRegenerate,
  canRegenerate = false,
  onRateMessage,
  canRate = false,
}) {
  const scrollContainerRef = useRef(null);
  const bottomRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const lastMessage = messages[messages.length - 1];
  const lastContentLength = lastMessage?.content?.length || 0;
  const isStreamingLast = Boolean(lastMessage?.isStreaming);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 96;
    stickToBottomRef.current = isNearBottom;
    setShowScrollButton(!isNearBottom);
  }, []);

  const scrollToLatest = useCallback((behavior = 'smooth') => {
    stickToBottomRef.current = true;
    setShowScrollButton(false);
    bottomRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    if (stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({
        behavior: isStreamingLast ? 'auto' : 'smooth',
      });
    }
  }, [messages.length, lastContentLength, isStreamingLast]);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-6"
      >
        <div className="mx-auto max-w-3xl space-y-6">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onRegenerate={onRegenerate}
              canRegenerate={canRegenerate}
              onRate={onRateMessage}
              canRate={canRate}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {showScrollButton && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button
            type="button"
            onClick={() => scrollToLatest('smooth')}
            aria-label="Scroll to latest message"
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-neutral-200/90 dark:border-neutral-700/90 bg-white/95 dark:bg-[#191c25]/95 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 shadow-md backdrop-blur-xs hover:border-violet-500/50 transition cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5 text-violet-500" />
            <span>Latest</span>
          </button>
        </div>
      )}
    </div>
  );
}
