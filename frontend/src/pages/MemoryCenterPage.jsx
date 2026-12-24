import {
  AlertCircle,
  BookOpen,
  Brain,
  Check,
  Database,
  Loader2,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useMemoryStore } from '../store/useMemoryStore';

const MEMORY_CATEGORIES = [
  { value: 'preference', label: 'Preference', badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' },
  { value: 'style', label: 'Response Style', badgeClass: 'bg-blue-500/12 text-blue-700 dark:text-blue-300' },
  { value: 'goal', label: 'Goal', badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  { value: 'learning_interest', label: 'Learning Interest', badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  { value: 'fact', label: 'Background Context', badgeClass: 'bg-neutral-500/12 text-neutral-700 dark:text-neutral-300' },
];

function getCategoryMeta(value) {
  return (
    MEMORY_CATEGORIES.find((cat) => cat.value === value) || {
      value: 'preference',
      label: 'Preference',
      badgeClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
    }
  );
}

function formatDate(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function MemoryCenterPage() {
  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;

  const memories = useMemoryStore((s) => s.memories);
  const memoryEnabled = useMemoryStore((s) => s.memoryEnabled);
  const vectorDbStatus = useMemoryStore((s) => s.vectorDbStatus);
  const loading = useMemoryStore((s) => s.loading);
  const saving = useMemoryStore((s) => s.saving);
  const syncingMemories = useMemoryStore((s) => s.syncingMemories);
  const syncNotice = useMemoryStore((s) => s.syncNotice);
  const updatingId = useMemoryStore((s) => s.updatingId);
  const error = useMemoryStore((s) => s.error);
  const clearError = useMemoryStore((s) => s.clearError);
  const clearSyncNotice = useMemoryStore((s) => s.clearSyncNotice);
  const loadMemories = useMemoryStore((s) => s.loadMemories);
  const syncMemoriesToPinecone = useMemoryStore((s) => s.syncMemoriesToPinecone);
  const createManualMemory = useMemoryStore((s) => s.createManualMemory);
  const updateMemory = useMemoryStore((s) => s.updateMemory);
  const deleteMemory = useMemoryStore((s) => s.deleteMemory);
  const toggleMemoryEnabled = useMemoryStore((s) => s.toggleMemoryEnabled);

  const knowledgeSnippets = useMemoryStore((s) => s.knowledgeSnippets);
  const knowledgeLoading = useMemoryStore((s) => s.knowledgeLoading);
  const knowledgeSaving = useMemoryStore((s) => s.knowledgeSaving);
  const knowledgeDeletingId = useMemoryStore((s) => s.knowledgeDeletingId);
  const knowledgeSearching = useMemoryStore((s) => s.knowledgeSearching);
  const knowledgeResults = useMemoryStore((s) => s.knowledgeResults);
  const loadKnowledgeSnippets = useMemoryStore((s) => s.loadKnowledgeSnippets);
  const createKnowledgeSnippet = useMemoryStore((s) => s.createKnowledgeSnippet);
  const deleteKnowledgeSnippet = useMemoryStore((s) => s.deleteKnowledgeSnippet);
  const searchKnowledgeSemantic = useMemoryStore((s) => s.searchKnowledgeSemantic);
  const clearKnowledgeResults = useMemoryStore((s) => s.clearKnowledgeResults);

  const [activeTab, setActiveTab] = useState('memories');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newCategory, setNewCategory] = useState('preference');
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState('preference');

  const [snippetTitle, setSnippetTitle] = useState('');
  const [snippetTags, setSnippetTags] = useState('');
  const [snippetContent, setSnippetContent] = useState('');
  const [semanticQuery, setSemanticQuery] = useState('');

  useEffect(() => {
    if (accessToken) {
      loadMemories({ accessToken });
      loadKnowledgeSnippets({ accessToken });
    }
  }, [accessToken, loadKnowledgeSnippets, loadMemories]);

  const activeCount = useMemo(
    () => memories.filter((item) => item.is_active !== false).length,
    [memories]
  );

  const filteredMemories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return memories.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (query && !String(item.content || '').toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [memories, categoryFilter, searchQuery]);

  const handleAddMemory = async (e) => {
    e.preventDefault();
    const res = await createManualMemory({
      accessToken,
      category: newCategory,
      content: newContent,
    });
    if (res.ok) {
      setNewContent('');
    }
  };

  const handleAddKnowledge = async (e) => {
    e.preventDefault();
    const tags = snippetTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await createKnowledgeSnippet({
      accessToken,
      title: snippetTitle,
      content: snippetContent,
      tags,
    });
    if (res.ok) {
      setSnippetTitle('');
      setSnippetTags('');
      setSnippetContent('');
    }
  };

  const handleSemanticSearch = async (e) => {
    e.preventDefault();
    if (!semanticQuery.trim()) return;
    await searchKnowledgeSemantic({
      accessToken,
      query: semanticQuery,
    });
  };

  const handleStartEdit = (mem) => {
    setEditingId(mem.id);
    setEditContent(mem.content || '');
    setEditCategory(mem.category || 'preference');
  };

  const handleSaveEdit = async (memoryId) => {
    if (!editContent.trim()) return;
    const res = await updateMemory({
      accessToken,
      memoryId,
      content: editContent.trim(),
      category: editCategory,
    });
    if (res.ok) {
      setEditingId(null);
      setEditContent('');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-6 animate-nexa-fade-up">
        {/* Page Header + Master Memory Toggle */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Brain className="h-5 w-5 text-violet-500" />
              <h2 className="text-xl font-semibold text-neutral-900 dark:text-white">
                Memory &amp; Knowledge Center
              </h2>
              <span className="rounded-full bg-neutral-200/80 dark:bg-neutral-800 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                {activeCount} active / {memories.length} memories • {knowledgeSnippets.length} snippets
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  vectorDbStatus?.configured
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                }`}
              >
                <Database className="h-3 w-3" />
                <span>
                  {vectorDbStatus?.configured
                    ? `Pinecone RAG (${vectorDbStatus.indexName || 'connected'})`
                    : 'Pinecone Not Configured'}
                </span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              Manage approved long-term memories and personal knowledge snippets indexed in Pinecone for semantic retrieval in chat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {memories.length > 0 && (
              <button
                type="button"
                disabled={syncingMemories}
                onClick={() => syncMemoriesToPinecone({ accessToken })}
                title="Re-sync all saved memories into Pinecone semantic index"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] px-3.5 py-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingMemories ? 'animate-spin text-violet-500' : ''}`} />
                <span>{syncingMemories ? 'Syncing...' : 'Sync Index'}</span>
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              disabled={saving}
              onClick={() => toggleMemoryEnabled({ accessToken, enabled: !memoryEnabled })}
              className={`inline-flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                memoryEnabled
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              }`}
            >
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  memoryEnabled ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span>{memoryEnabled ? 'Memory Enabled' : 'Memory Disabled'}</span>
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-neutral-200/80 dark:border-neutral-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('memories')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'memories'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-white dark:bg-[#14161e] border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-violet-500/40'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Long-Term Memories ({memories.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('knowledge')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'knowledge'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-white dark:bg-[#14161e] border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-violet-500/40'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Knowledge Base RAG ({knowledgeSnippets.length})</span>
          </button>
        </div>

        {syncNotice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={clearSyncNotice}
              aria-label="Dismiss sync notice"
              className="cursor-pointer opacity-80 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Short-Term vs Long-Term Transparency Card */}
        <section className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>How Your Context &amp; Privacy Work</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-neutral-200/70 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#101219] p-3 space-y-1">
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                Short-Term Context (Per Conversation)
              </p>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Uses only your active conversation&apos;s recent messages and any PDF document context attached for that chat.
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200/70 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#101219] p-3 space-y-1">
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                Long-Term Memory (Approval Required)
              </p>
              <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Only saves preferences, goals, learning interests, and styles you explicitly approve. Passwords, API keys, tokens, and sensitive PII are never stored.
              </p>
            </div>
          </div>

          {!memoryEnabled && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              Long-term memory is currently disabled. Nexa AI will not propose new memories or include saved memories in chat responses until you re-enable it.
            </div>
          )}
        </section>

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss memory error"
              className="text-red-500 hover:opacity-75 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Add Approved Memory Manually (Memories Tab) */}
        {activeTab === 'memories' && (
          <>
            <form
              onSubmit={handleAddMemory}
              className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 sm:p-5 space-y-3"
            >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <Plus className="h-4 w-4 text-violet-500" />
            <span>Add Approved Memory</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              aria-label="New memory category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-100 outline-none focus:border-violet-500"
            >
              {MEMORY_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              maxLength={500}
              placeholder="e.g., Always explain backend concepts with JavaScript examples"
              aria-label="New memory content"
              className="flex-1 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
            />

            <button
              type="submit"
              disabled={saving || !newContent.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Save Memory</span>
            </button>
          </div>
        </form>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-violet-600 text-white'
                  : 'bg-neutral-200/70 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300/70 dark:hover:bg-neutral-700'
              }`}
            >
              All ({memories.length})
            </button>
            {MEMORY_CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  categoryFilter === cat.value
                    ? 'bg-violet-600 text-white'
                    : 'bg-neutral-200/70 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300/70 dark:hover:bg-neutral-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter memories..."
              aria-label="Filter saved memories"
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] pl-8 pr-3 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
            />
          </div>
        </div>

        {/* Saved Memories List */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2.5 text-xs text-neutral-500 dark:text-neutral-400">
            <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
            <span>Loading your Memory Center...</span>
          </div>
        ) : filteredMemories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/50 dark:bg-[#14161e]/60 p-8 text-center space-y-2">
            <Brain className="h-7 w-7 text-neutral-400 mx-auto" />
            <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
              {memories.length === 0
                ? 'No saved memories yet'
                : 'No memories match the selected filter'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
              When you share preferences, goals, or response styles in chat, Nexa AI will ask before saving them here—or you can add one above anytime.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMemories.map((mem) => {
              const cat = getCategoryMeta(mem.category);
              const isRowBusy = updatingId === mem.id;
              const isEditingThis = editingId === mem.id;
              const isActive = mem.is_active !== false;

              return (
                <div
                  key={mem.id}
                  className={`rounded-2xl border bg-white dark:bg-[#14161e] p-4 transition-colors ${
                    isActive
                      ? 'border-neutral-200/90 dark:border-neutral-800/90'
                      : 'border-neutral-200/60 dark:border-neutral-800/50 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          isActive
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {isActive ? 'Active' : 'Paused'}
                      </span>
                      {mem.created_at && (
                        <span className="text-[11px] text-neutral-400">
                          Saved {formatDate(mem.created_at)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() =>
                          updateMemory({
                            accessToken,
                            memoryId: mem.id,
                            isActive: !isActive,
                          })
                        }
                        title={isActive ? 'Pause memory' : 'Resume memory'}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:border-violet-500/50 cursor-pointer disabled:opacity-50"
                      >
                        {isActive ? (
                          <>
                            <PauseCircle className="h-3.5 w-3.5 text-amber-500" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() =>
                          isEditingThis ? setEditingId(null) : handleStartEdit(mem)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-800 px-2.5 py-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:border-violet-500/50 cursor-pointer disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{isEditingThis ? 'Cancel' : 'Edit'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => deleteMemory({ accessToken, memoryId: mem.id })}
                        aria-label="Delete memory"
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/5 px-2.5 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer disabled:opacity-50"
                      >
                        {isRowBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <div className="mt-3 space-y-2.5">
                      <select
                        aria-label="Edit memory category"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#101219] px-2.5 py-1 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
                      >
                        {MEMORY_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={2}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        maxLength={500}
                        aria-label="Edit memory content"
                        className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isRowBusy || !editContent.trim()}
                          onClick={() => handleSaveEdit(mem.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save changes</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-sm text-neutral-800 dark:text-neutral-100 leading-relaxed">
                      {mem.content}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}

        {/* Knowledge Base Snippets Tab (Pinecone Semantic RAG) */}
        {activeTab === 'knowledge' && (
          <div className="space-y-5">
            {/* Add Knowledge Snippet Form */}
            <form
              onSubmit={handleAddKnowledge}
              className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <BookOpen className="h-4 w-4 text-violet-500" />
                  <span>Add Knowledge Snippet to Pinecone RAG</span>
                </div>
                <span className="text-[11px] text-neutral-400">
                  Indexed semantically for automatic retrieval in Chat
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={snippetTitle}
                  onChange={(e) => setSnippetTitle(e.target.value)}
                  maxLength={120}
                  placeholder="Snippet title (e.g., API Architecture Notes)"
                  aria-label="Knowledge snippet title"
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
                />
                <input
                  type="text"
                  value={snippetTags}
                  onChange={(e) => setSnippetTags(e.target.value)}
                  placeholder="Optional tags, comma-separated (e.g., backend, deploy)"
                  aria-label="Knowledge snippet tags"
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
                />
              </div>

              <textarea
                rows={4}
                value={snippetContent}
                onChange={(e) => setSnippetContent(e.target.value)}
                maxLength={25000}
                placeholder="Paste documentation, project conventions, study notes, or reference context. Passwords and API tokens are automatically blocked."
                aria-label="Knowledge snippet content"
                className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-400">
                  {snippetContent.length.toLocaleString()} / 25,000 chars
                </span>
                <button
                  type="submit"
                  disabled={
                    knowledgeSaving ||
                    snippetTitle.trim().length < 2 ||
                    snippetContent.trim().length < 10
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-500 px-4 py-2 text-xs font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {knowledgeSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>{knowledgeSaving ? 'Indexing in Pinecone...' : 'Save & Index Snippet'}</span>
                </button>
              </div>
            </form>

            {/* Live Semantic Search Tester */}
            <div className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <Sparkles className="h-4 w-4 text-blue-500" />
                  <span>Test Semantic RAG Retrieval (Pinecone)</span>
                </div>
                {knowledgeResults && (
                  <button
                    type="button"
                    onClick={clearKnowledgeResults}
                    className="text-[11px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    Clear results
                  </button>
                )}
              </div>

              <form onSubmit={handleSemanticSearch} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={semanticQuery}
                  onChange={(e) => setSemanticQuery(e.target.value)}
                  placeholder="Ask a semantic query across your saved knowledge snippets & memories..."
                  aria-label="Semantic RAG test query"
                  className="flex-1 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={knowledgeSearching || !semanticQuery.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/15 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {knowledgeSearching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>Search Pinecone</span>
                </button>
              </form>

              {knowledgeResults && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                      Matched Knowledge Snippets ({knowledgeResults.matches.length})
                    </p>
                    {knowledgeResults.matches.length === 0 ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        No matching knowledge snippets retrieved for &ldquo;{knowledgeResults.query}&rdquo;.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {knowledgeResults.matches.map((hit) => (
                          <div
                            key={hit.id}
                            className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-neutral-900 dark:text-white">
                                {hit.title}
                              </span>
                              {hit.similarity !== null && (
                                <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-mono text-violet-700 dark:text-violet-300">
                                  score {hit.similarity}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                              {hit.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {knowledgeResults.memories.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-neutral-200/70 dark:border-neutral-800">
                      <p className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                        Relevant Active Memories ({knowledgeResults.memories.length} •{' '}
                        {knowledgeResults.retrievalMode || 'semantic'})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {knowledgeResults.memories.map((mem) => (
                          <span
                            key={mem.id}
                            className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-2.5 py-1 text-[11px] text-neutral-700 dark:text-neutral-200"
                          >
                            [{mem.category}] {mem.content}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Saved Knowledge Snippets List */}
            {knowledgeLoading ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-neutral-500">
                <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
                <span>Loading knowledge snippets...</span>
              </div>
            ) : knowledgeSnippets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/50 dark:bg-[#14161e]/60 p-8 text-center space-y-2">
                <BookOpen className="h-7 w-7 text-neutral-400 mx-auto" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  No knowledge snippets indexed yet
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
                  Add notes, coding standards, or study facts above. Nexa AI indexes them in Pinecone and automatically retrieves relevant passages during Chat.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {knowledgeSnippets.map((snippet) => {
                  const deleting = knowledgeDeletingId === snippet.id;
                  return (
                    <div
                      key={snippet.id}
                      className="rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                              {snippet.title}
                            </h3>
                            <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              Pinecone Indexed
                            </span>
                            {snippet.createdAt && (
                              <span className="text-[11px] text-neutral-400">
                                Saved {formatDate(snippet.createdAt)}
                              </span>
                            )}
                          </div>
                          {snippet.tags?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {snippet.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() =>
                            deleteKnowledgeSnippet({ accessToken, snippetId: snippet.id })
                          }
                          aria-label={`Delete ${snippet.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/5 px-2.5 py-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer disabled:opacity-50"
                        >
                          {deleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>Delete</span>
                        </button>
                      </div>

                      {snippet.preview && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                          {snippet.preview}
                          {snippet.preview.length >= 260 ? '...' : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
