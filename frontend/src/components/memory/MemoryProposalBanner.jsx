import { Brain, Check, CheckCircle2, Loader2, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useMemoryStore } from '../../store/useMemoryStore';

const CATEGORY_OPTIONS = [
  { value: 'preference', label: 'Preference' },
  { value: 'style', label: 'Response Style' },
  { value: 'goal', label: 'Goal' },
  { value: 'learning_interest', label: 'Learning Interest' },
  { value: 'fact', label: 'Background Context' },
];

export function MemoryProposalBanner() {
  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;

  const pendingProposal = useMemoryStore((s) => s.pendingProposal);
  const proposalSaving = useMemoryStore((s) => s.proposalSaving);
  const proposalNotice = useMemoryStore((s) => s.proposalNotice);
  const approvePendingProposal = useMemoryStore((s) => s.approvePendingProposal);
  const dismissProposal = useMemoryStore((s) => s.dismissProposal);
  const clearProposalNotice = useMemoryStore((s) => s.clearProposalNotice);

  const [editingKey, setEditingKey] = useState(null);
  const [draftContent, setDraftContent] = useState('');
  const [draftCategory, setDraftCategory] = useState('preference');

  const proposalKey = pendingProposal
    ? `${pendingProposal.category || 'preference'}:${pendingProposal.content || ''}`
    : '';
  const isEditing = Boolean(proposalKey) && editingKey === proposalKey;

  if (!pendingProposal && !proposalNotice) {
    return null;
  }

  if (!pendingProposal && proposalNotice) {
    return (
      <div className="px-3 sm:px-4 pb-1.5">
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 animate-nexa-fade-up">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>{proposalNotice}</span>
            <Link
              to="/memory"
              className="font-medium underline hover:text-emerald-600 dark:hover:text-emerald-100 shrink-0"
            >
              View Memory Center
            </Link>
          </div>
          <button
            type="button"
            onClick={clearProposalNotice}
            aria-label="Dismiss memory confirmation"
            className="text-emerald-600 dark:text-emerald-300 hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const displayCategory = isEditing ? draftCategory : pendingProposal.category;
  const categoryLabel =
    CATEGORY_OPTIONS.find((item) => item.value === displayCategory)?.label || 'Preference';

  const handleToggleEdit = () => {
    if (isEditing) {
      setEditingKey(null);
      return;
    }
    setDraftContent(pendingProposal.content || '');
    setDraftCategory(pendingProposal.category || 'preference');
    setEditingKey(proposalKey);
  };

  const handleApprove = async () => {
    await approvePendingProposal({
      accessToken,
      editedContent: isEditing ? draftContent : pendingProposal.content,
      editedCategory: isEditing ? draftCategory : pendingProposal.category,
    });
    setEditingKey(null);
  };

  return (
    <div className="px-3 sm:px-4 pb-1.5">
      <div
        role="region"
        aria-label="Memory approval proposal"
        className="mx-auto max-w-3xl rounded-2xl border border-violet-500/35 bg-violet-500/10 dark:bg-violet-500/12 px-4 py-3 shadow-sm animate-nexa-fade-up"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
              <Brain className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Remember this for future chats?
                </span>
                <span className="rounded-full bg-violet-600/15 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                  {categoryLabel}
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Nothing is saved without your approval
                </span>
              </div>

              {isEditing ? (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Memory category"
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#14161e] px-2.5 py-1 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    maxLength={500}
                    aria-label="Edit proposed memory"
                    className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#14161e] px-3 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
                  />
                </div>
              ) : (
                <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">
                  &ldquo;{pendingProposal.content}&rdquo;
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={proposalSaving}
              onClick={handleToggleEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300/80 dark:border-neutral-700 bg-white/80 dark:bg-[#14161e] px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              <span>{isEditing ? 'Done editing' : 'Edit'}</span>
            </button>

            <button
              type="button"
              disabled={proposalSaving}
              onClick={dismissProposal}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300/80 dark:border-neutral-700 bg-white/80 dark:bg-[#14161e] px-2.5 py-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Don&apos;t save</span>
            </button>

            <button
              type="button"
              disabled={proposalSaving || (isEditing && !draftContent.trim())}
              onClick={handleApprove}
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-blue-500 px-3 py-1.5 text-[11px] font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {proposalSaving ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Check className="h-3 w-3" />
              )}
              <span>Approve & Save</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
