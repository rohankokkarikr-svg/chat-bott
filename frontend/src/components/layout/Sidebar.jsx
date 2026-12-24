import {
  AlertCircle,
  Bookmark,
  Brain,
  Check,
  Compass,
  FileText,
  Folder,
  FolderPlus,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import { useUiStore } from '../../store/useUiStore';
import { groupConversationsByDate } from '../../utils/conversationGroups';
import { getUserDisplay } from '../../utils/userDisplay';
import ConfirmModal from '../common/ConfirmModal';
import { NexaLogo } from '../common/NexaLogo';
import { ThemeToggle } from '../common/ThemeToggle';

function formatRelativeDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function Sidebar() {
  const navigate = useNavigate();

  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const signOut = useAuthStore((s) => s.signOut);
  const authLoading = useAuthStore((s) => s.authLoading);
  const userProfile = getUserDisplay(user);
  const isAdmin = useAdminStore((s) => s.isAdmin);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);

  const conversations = useChatStore((s) => s.conversations);
  const folders = useChatStore((s) => s.folders);
  const activeFolderId = useChatStore((s) => s.activeFolderId);
  const folderError = useChatStore((s) => s.folderError);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const searchQuery = useChatStore((s) => s.searchQuery);
  const listLoading = useChatStore((s) => s.listLoading);
  const listError = useChatStore((s) => s.listError);
  const setSearchQuery = useChatStore((s) => s.setSearchQuery);
  const setActiveFolderId = useChatStore((s) => s.setActiveFolderId);
  const loadConversations = useChatStore((s) => s.loadConversations);
  const loadFolders = useChatStore((s) => s.loadFolders);
  const createFolder = useChatStore((s) => s.createFolder);
  const deleteFolder = useChatStore((s) => s.deleteFolder);
  const moveConversationToFolder = useChatStore((s) => s.moveConversationToFolder);
  const openConversation = useChatStore((s) => s.openConversation);
  const startNewChat = useChatStore((s) => s.startNewChat);
  const renameConversation = useChatStore((s) => s.renameConversation);
  const toggleFavorite = useChatStore((s) => s.toggleFavorite);
  const deleteConversation = useChatStore((s) => s.deleteConversation);
  const resetAllOnSignOut = useChatStore((s) => s.resetAllOnSignOut);

  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#7c3aed');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const accessToken = session?.access_token;

  useEffect(() => {
    if (!accessToken) return;
    loadFolders({ accessToken });
  }, [accessToken, loadFolders]);

  useEffect(() => {
    if (!accessToken) return;
    const timer = window.setTimeout(() => {
      loadConversations({ accessToken, search: searchQuery });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [accessToken, searchQuery, loadConversations]);

  const savedCount = conversations.filter((conv) => conv.is_favorite).length;

  const visibleConversations = conversations.filter((conv) => {
    if (activeFolderId === 'favorites') return Boolean(conv.is_favorite);
    if (activeFolderId === 'none') return !conv.folder_id;
    if (activeFolderId && activeFolderId !== 'all') {
      return conv.folder_id === activeFolderId;
    }
    return true;
  });

  const groupedConversations = groupConversationsByDate(visibleConversations);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingItem(true);
    if (pendingDelete.type === 'folder') {
      await deleteFolder({ accessToken, folderId: pendingDelete.id });
    } else {
      await deleteConversation({ accessToken, conversationId: pendingDelete.id });
    }
    setDeletingItem(false);
    setPendingDelete(null);
  };

  const folderMap = new Map(folders.map((f) => [f.id, f]));

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    const res = await createFolder({
      accessToken,
      name: newFolderName,
      color: newFolderColor,
    });
    if (res?.ok) {
      setNewFolderName('');
      setShowNewFolder(false);
    }
  };

  const handleNewChat = () => {
    startNewChat();
    setMobileSidebarOpen(false);
    navigate('/');
  };

  const handleSelectConversation = async (id) => {
    if (editingId === id) return;
    setMobileSidebarOpen(false);
    navigate('/');
    await openConversation({ accessToken, conversationId: id });
  };

  const startEditing = (conv) => {
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const submitRename = async (conversationId) => {
    const result = await renameConversation({
      accessToken,
      conversationId,
      title: editingTitle,
    });
    if (result?.ok) {
      cancelEditing();
    }
  };

  const navLinkClass = ({ isActive }) =>
    `flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-violet-600/12 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
        : 'text-neutral-600 hover:bg-neutral-200/60 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1f232e] dark:hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#f1f2f7] dark:bg-[#13151c] border-r border-neutral-200/80 dark:border-neutral-800/80">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-neutral-200/70 dark:border-neutral-800/70">
        <button
          type="button"
          onClick={handleNewChat}
          className="text-left focus:outline-none cursor-pointer"
        >
          <NexaLogo size={36} subtitle="AI Workspace" />
        </button>

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Collapse sidebar"
          className="hidden lg:inline-flex items-center justify-center rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1f232e] dark:hover:text-neutral-100 transition-colors cursor-pointer"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex items-center justify-center rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-200/70 dark:text-neutral-400 dark:hover:bg-[#1f232e] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary New Chat + Search */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2.5 text-sm font-medium text-white shadow-sm shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 active:scale-[0.99] transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#191c25] pl-8 pr-8 py-2 text-xs text-neutral-800 dark:text-neutral-200 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Navigation links */}
      <nav aria-label="Workspace views" className="px-3 pb-2 space-y-1">
        <NavLink
          to="/tools"
          onClick={() => setMobileSidebarOpen(false)}
          className={navLinkClass}
        >
          <span className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-blue-500" />
            <span>Explore AI Tools</span>
          </span>
        </NavLink>

        <NavLink
          to="/documents"
          onClick={() => setMobileSidebarOpen(false)}
          className={navLinkClass}
        >
          <span className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-emerald-500" />
            <span>PDF Analyzer</span>
          </span>
        </NavLink>

        <NavLink
          to="/saved"
          onClick={() => setMobileSidebarOpen(false)}
          className={navLinkClass}
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="h-4 w-4 text-violet-500" />
            <span>Saved Chats</span>
          </span>
          <span className="rounded-full bg-neutral-200/80 dark:bg-neutral-800 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
            {savedCount}
          </span>
        </NavLink>

        <NavLink
          to="/memory"
          onClick={() => setMobileSidebarOpen(false)}
          className={navLinkClass}
        >
          <span className="flex items-center gap-2.5">
            <Brain className="h-4 w-4 text-amber-500" />
            <span>Memory Center</span>
          </span>
        </NavLink>
      </nav>

      {/* Folders filter bar */}
      <div className="px-3 pt-1 pb-2 border-t border-neutral-200/70 dark:border-neutral-800/70 space-y-2">
        <div className="flex items-center justify-between px-1 pt-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Folders
          </span>
          <button
            type="button"
            onClick={() => setShowNewFolder((v) => !v)}
            title="New conversation folder"
            aria-label="New conversation folder"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-500/10 cursor-pointer"
          >
            <FolderPlus className="h-3 w-3" />
            <span>New</span>
          </button>
        </div>

        {showNewFolder && (
          <form onSubmit={handleCreateFolder} className="space-y-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#191c25] p-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              maxLength={40}
              placeholder="Folder name..."
              aria-label="New folder name"
              className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#13151c] px-2 py-1 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
            />
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {['#7c3aed', '#3b82f6', '#10b981', '#f59e0b', '#ec4899'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    onClick={() => setNewFolderColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-3.5 w-3.5 rounded-full cursor-pointer ${
                      newFolderColor === hex ? 'ring-2 ring-offset-1 ring-neutral-900 dark:ring-white' : ''
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="rounded-lg bg-violet-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
              >
                Add
              </button>
            </div>
            {folderError && (
              <p className="text-[10px] text-red-500">{folderError}</p>
            )}
          </form>
        )}

        <div className="flex flex-wrap gap-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'favorites', label: 'Favorites' },
            { id: 'none', label: 'Unfiled' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFolderId(tab.id)}
              className={`rounded-lg px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                activeFolderId === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-neutral-200/70 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300/70 dark:hover:bg-neutral-700'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {folders.map((folder) => (
            <div key={folder.id} className="group inline-flex items-center">
              <button
                type="button"
                onClick={() => setActiveFolderId(folder.id)}
                className={`inline-flex items-center gap-1 rounded-l-lg px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeFolderId === folder.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-neutral-200/70 dark:bg-neutral-800/80 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-300/70 dark:hover:bg-neutral-700'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: folder.color || '#7c3aed' }}
                />
                <span className="max-w-[90px] truncate">{folder.name}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setPendingDelete({
                    type: 'folder',
                    id: folder.id,
                    title: folder.name,
                  })
                }
                aria-label={`Delete folder ${folder.name}`}
                title="Delete folder"
                className="rounded-r-lg bg-neutral-200/70 dark:bg-neutral-800/80 px-1 py-0.5 text-[10px] text-neutral-400 hover:text-red-500 cursor-pointer"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Recent conversations from Supabase */}
      <div className="flex-1 overflow-y-auto px-3 pt-2 pb-3">
        <div className="flex items-center justify-between px-2 mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Recent Chats ({visibleConversations.length})
          </span>
          <button
            type="button"
            onClick={() => loadConversations({ accessToken, search: searchQuery })}
            title="Refresh conversations"
            aria-label="Refresh conversations"
            className="rounded-md p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${listLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {listError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{listError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadConversations({ accessToken, search: searchQuery })}
              className="font-medium underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : listLoading && conversations.length === 0 ? (
          <div className="space-y-2 px-1">
            <div className="h-10 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
            <div className="h-10 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
            <div className="h-10 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/70 animate-pulse" />
          </div>
        ) : visibleConversations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
            {searchQuery.trim()
              ? 'No matching conversations found.'
              : activeFolderId !== 'all'
                ? 'No conversations in this filter yet.'
                : 'No saved conversations yet. Send a message to start one.'}
          </div>
        ) : (
          <div className="space-y-3">
            {groupedConversations.map((group) => (
              <div key={group.label}>
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  {group.label}
                </p>
                <ul className="space-y-1">
                  {group.items.map((conv) => {
                    const isSelected = conv.id === activeConversationId;
                    const isEditing = editingId === conv.id;
                    const assignedFolder = conv.folder_id ? folderMap.get(conv.folder_id) : null;

                    return (
                      <li key={conv.id} className="group relative">
                        {isEditing ? (
                          <div className="flex items-center gap-1 rounded-xl border border-violet-500 bg-white dark:bg-[#1e222d] px-2 py-1.5">
                            <input
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') submitRename(conv.id);
                                if (e.key === 'Escape') cancelEditing();
                              }}
                              autoFocus
                              aria-label="Conversation title"
                              className="min-w-0 flex-1 bg-transparent text-xs text-neutral-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => submitRename(conv.id)}
                              aria-label="Save title"
                              className="rounded-md p-1 text-emerald-500 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditing}
                              aria-label="Cancel rename"
                              className="rounded-md p-1 text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSelectConversation(conv.id)}
                              className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 pr-20 text-left text-xs transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-white dark:bg-[#1e222d] text-neutral-900 dark:text-white shadow-xs border border-neutral-200/80 dark:border-neutral-700/70'
                                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-[#1b1e28]'
                              }`}
                            >
                              <MessageSquare
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isSelected
                                    ? 'text-violet-500'
                                    : 'text-neutral-400 dark:text-neutral-500'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium">{conv.title}</p>
                                <div className="flex items-center gap-1.5 truncate text-[10px] text-neutral-400 dark:text-neutral-500">
                                  <span>{formatRelativeDate(conv.last_message_at || conv.updated_at)}</span>
                                  {assignedFolder && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-neutral-200/70 dark:bg-neutral-800 px-1.5 py-0.2 text-[9px] text-neutral-600 dark:text-neutral-300">
                                      <span
                                        className="h-1.5 w-1.5 rounded-full"
                                        style={{ backgroundColor: assignedFolder.color || '#7c3aed' }}
                                      />
                                      <span className="truncate max-w-[65px]">{assignedFolder.name}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>

                            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                              {folders.length > 0 && (
                                <div className="relative flex items-center" title="Move to folder">
                                  <Folder className="pointer-events-none h-3 w-3 text-neutral-400" />
                                  <select
                                    aria-label={`Assign folder for ${conv.title}`}
                                    value={conv.folder_id || ''}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) =>
                                      moveConversationToFolder({
                                        accessToken,
                                        conversationId: conv.id,
                                        folderId: e.target.value || null,
                                      })
                                    }
                                    className="w-4 h-5 opacity-0 cursor-pointer absolute inset-0"
                                  >
                                    <option value="">Unfiled</option>
                                    {folders.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditing(conv);
                                }}
                                title="Rename chat"
                                aria-label="Rename chat"
                                className="rounded-lg p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200 dark:hover:text-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavorite({ accessToken, conversationId: conv.id });
                                }}
                                title={conv.is_favorite ? 'Remove from saved' : 'Save chat'}
                                aria-label={conv.is_favorite ? 'Remove from saved' : 'Save chat'}
                                className={`rounded-lg p-1 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer ${
                                  conv.is_favorite
                                    ? 'text-violet-500'
                                    : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                                }`}
                              >
                                <Bookmark
                                  className="h-3.5 w-3.5"
                                  fill={conv.is_favorite ? 'currentColor' : 'none'}
                                />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPendingDelete({
                                    type: 'conversation',
                                    id: conv.id,
                                    title: conv.title,
                                  });
                                }}
                                title="Delete chat"
                                aria-label="Delete chat"
                                className="rounded-lg p-1 text-neutral-400 hover:text-red-500 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Settings & Authenticated User Profile Footer */}
      <div className="border-t border-neutral-200/80 dark:border-neutral-800/80 p-3 space-y-2">
        {isAdmin && (
          <NavLink
            to="/admin"
            onClick={() => setMobileSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-violet-600/12 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                  : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-[#1f232e]'
              }`
            }
          >
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>Admin Dashboard</span>
          </NavLink>
        )}

        <div className="flex items-center justify-between gap-2">
          <NavLink
            to="/settings"
            onClick={() => setMobileSidebarOpen(false)}
            className={({ isActive }) =>
              `flex-1 flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-violet-600/12 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                  : 'text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-[#1f232e]'
              }`
            }
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </NavLink>

          <ThemeToggle compact />
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-white/80 dark:bg-[#191c25] px-2.5 py-2">
          <NavLink
            to="/settings"
            onClick={() => setMobileSidebarOpen(false)}
            className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-90 transition-opacity"
          >
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-600 to-blue-500 flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {userProfile.initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                {userProfile.displayName}
              </p>
              <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                {userProfile.email}
              </p>
            </div>
          </NavLink>

          <button
            type="button"
            disabled={authLoading}
            onClick={async () => {
              resetAllOnSignOut();
              await signOut();
              setMobileSidebarOpen(false);
              navigate('/login');
            }}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-200/70 hover:text-red-500 dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out overflow-hidden ${
          sidebarOpen ? 'w-[280px]' : 'w-0'
        }`}
      >
        <div className="w-[280px] h-full">{sidebarContent}</div>
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[285px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.type === 'folder' ? 'Delete folder?' : 'Delete conversation?'}
        description={
          pendingDelete?.type === 'folder'
            ? `Delete folder "${pendingDelete?.title}"? Conversations inside will remain unfiled.`
            : `Permanently delete "${pendingDelete?.title}" and all its messages? This cannot be undone.`
        }
        confirmLabel={pendingDelete?.type === 'folder' ? 'Delete folder' : 'Delete chat'}
        destructive
        isBusy={deletingItem}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
