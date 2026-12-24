import { ArrowRight, Bookmark, Folder, MessageSquare, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';

export function SavedChatsPage() {
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  const accessToken = session?.access_token;

  const conversations = useChatStore((s) => s.conversations);
  const folders = useChatStore((s) => s.folders);
  const listLoading = useChatStore((s) => s.listLoading);
  const openConversation = useChatStore((s) => s.openConversation);
  const toggleFavorite = useChatStore((s) => s.toggleFavorite);
  const moveConversationToFolder = useChatStore((s) => s.moveConversationToFolder);
  const deleteConversation = useChatStore((s) => s.deleteConversation);

  const [selectedView, setSelectedView] = useState('favorites');

  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const visibleConversations =
    selectedView === 'favorites'
      ? conversations.filter((conv) => conv.is_favorite)
      : conversations.filter((conv) => conv.folder_id === selectedView);

  const handleOpen = async (id) => {
    navigate('/');
    await openConversation({ accessToken, conversationId: id });
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-4xl space-y-5 animate-nexa-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-neutral-900 dark:text-white">
              Saved &amp; Organized Chats
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
              Browse bookmarked conversations and custom conversation folders.
            </p>
          </div>
          <span className="rounded-full bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-700 dark:text-violet-300">
            {visibleConversations.length} shown
          </span>
        </div>

        {/* View filter pills: Favorites + Custom Folders */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedView('favorites')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              selectedView === 'favorites'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] text-neutral-700 dark:text-neutral-300'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Favorites ({conversations.filter((c) => c.is_favorite).length})</span>
          </button>

          {folders.map((folder) => {
            const count = conversations.filter((c) => c.folder_id === folder.id).length;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setSelectedView(folder.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  selectedView === folder.id
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: folder.color || '#7c3aed' }}
                />
                <span>
                  {folder.name} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {listLoading && conversations.length === 0 ? (
          <div className="space-y-3">
            <div className="h-18 rounded-2xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
            <div className="h-18 rounded-2xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
          </div>
        ) : visibleConversations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/60 dark:bg-[#14161e]/60 p-10 text-center space-y-3">
            <Bookmark className="mx-auto h-8 w-8 text-neutral-400" />
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
              {selectedView === 'favorites'
                ? 'No saved favorite chats yet'
                : 'No chats filed inside this folder'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Use the bookmark or folder actions next to any conversation in the sidebar.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500 cursor-pointer"
            >
              <span>Return to Chat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleConversations.map((conv) => {
              const assignedFolder = conv.folder_id ? folderMap.get(conv.folder_id) : null;
              return (
                <div
                  key={conv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 hover:border-violet-500/45 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 h-9 w-9 rounded-xl bg-violet-500/10 flex items-center justify-center text-violet-500 shrink-0">
                      <MessageSquare className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-neutral-900 dark:text-white">
                          {conv.title}
                        </h3>
                        {assignedFolder && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
                            <Folder className="h-2.5 w-2.5" style={{ color: assignedFolder.color }} />
                            <span>{assignedFolder.name}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Updated {new Date(conv.last_message_at || conv.updated_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {folders.length > 0 && (
                      <select
                        aria-label={`Folder for ${conv.title}`}
                        value={conv.folder_id || ''}
                        onChange={(e) =>
                          moveConversationToFolder({
                            accessToken,
                            conversationId: conv.id,
                            folderId: e.target.value || null,
                          })
                        }
                        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#191c25] px-2.5 py-1.5 text-xs text-neutral-700 dark:text-neutral-200 outline-none focus:border-violet-500"
                      >
                        <option value="">No folder</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpen(conv.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleFavorite({ accessToken, conversationId: conv.id })
                      }
                      title={conv.is_favorite ? 'Remove bookmark' : 'Bookmark chat'}
                      className={`inline-flex items-center gap-1 rounded-xl border border-neutral-200 dark:border-neutral-800 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-[#1d212d] cursor-pointer ${
                        conv.is_favorite
                          ? 'text-violet-600 dark:text-violet-400'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      <Bookmark
                        className="h-3.5 w-3.5"
                        fill={conv.is_favorite ? 'currentColor' : 'none'}
                      />
                      <span>{conv.is_favorite ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        deleteConversation({ accessToken, conversationId: conv.id })
                      }
                      title="Delete chat"
                      aria-label="Delete chat"
                      className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-1.5 text-neutral-400 hover:text-red-500 hover:border-red-500/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
