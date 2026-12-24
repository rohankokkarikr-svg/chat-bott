import { Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { tokenizeCode } from '../../utils/syntaxHighlight';

const TOKEN_CLASSES = {
  comment: 'text-neutral-500 italic',
  string: 'text-emerald-300',
  keyword: 'text-violet-300 font-medium',
  number: 'text-amber-300',
  plain: 'text-neutral-100',
};

function isSafeHref(href) {
  if (!href || typeof href !== 'string') return false;
  const normalized = href.trim().toLowerCase();
  return (
    normalized.startsWith('https://') ||
    normalized.startsWith('http://') ||
    normalized.startsWith('mailto:')
  );
}

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const language = match ? match[1] : 'code';
  const codeText = String(children).replace(/\n$/, '');
  const tokens = useMemo(() => tokenizeCode(codeText), [codeText]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-neutral-800 bg-[#0f1118] text-neutral-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-neutral-800/90 bg-[#171a24] px-3.5 py-2 text-xs">
        <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
          {language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono">
        <code>
          {tokens.map((token, idx) =>
            token.type === 'plain' ? (
              token.text
            ) : (
              <span key={idx} className={TOKEN_CLASSES[token.type]}>
                {token.text}
              </span>
            )
          )}
        </code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }) {
  return (
    <div className="nexa-markdown text-sm leading-7 text-neutral-800 dark:text-neutral-200 space-y-3">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-semibold text-neutral-900 dark:text-white mt-4 mb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-semibold text-neutral-900 dark:text-white mt-4 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-white mt-3 mb-1.5">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-xs font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300 mt-3 mb-1">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-violet-500 bg-violet-500/8 dark:bg-violet-500/10 rounded-r-xl px-3.5 py-2 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => {
            if (!isSafeHref(href)) {
              return <span className="underline text-neutral-500">{children}</span>;
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-violet-600 dark:hover:text-violet-400"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-neutral-100 dark:bg-[#1b1e29] text-neutral-700 dark:text-neutral-200">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-neutral-200 dark:border-neutral-800 px-3 py-2 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-neutral-200/70 dark:border-neutral-800/70 px-3 py-2">
              {children}
            </td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...props }) => {
            const text = String(children);
            const isBlock = Boolean(className) || text.includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code
                className="rounded-md bg-neutral-200/75 dark:bg-[#232735] px-1.5 py-0.5 font-mono text-[0.84em] text-violet-700 dark:text-violet-300"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
