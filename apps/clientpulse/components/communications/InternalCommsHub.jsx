'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import {
  MessageSquare,
  Search,
  ExternalLink,
  RefreshCw,
  Users,
  Inbox,
  Plus,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { api } from '@/api/client';
import { InternalCommsThread } from './InternalCommsThread';
import { formatDateTime } from '@/utils/formatters';

function getRoleChip(role, isDark) {
  switch (role) {
    case 'Admin':
    case 'Manager':
    case 'Leadership':
      return isDark
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Team Lead':
      return isDark
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Account Manager':
      return isDark
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
        : 'bg-sky-50 text-sky-700 border-sky-200';
    default:
      return isDark
        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
        : 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

export function InternalCommsHub({ initialClientId = null }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [threads, setThreads] = useState([]);
  const [allMessages, setAllMessages] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('feed'); // 'feed' | 'threads' | 'unread'
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [newClientSearch, setNewClientSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState(
    initialClientId ? Number(initialClientId) : null
  );

  const loadThreads = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.get('/internal-comms');
        const list = data?.threads || [];
        const feed = data?.all_messages || [];
        setThreads(list);
        setAllMessages(feed);
        setUnreadTotal(data?.unread_total || 0);

        setSelectedClientId((prev) => {
          if (prev && list.some((t) => Number(t.client_id) === Number(prev))) {
            return prev;
          }
          if (initialClientId && list.some((t) => Number(t.client_id) === Number(initialClientId))) {
            return Number(initialClientId);
          }
          const firstActive = list.find((t) => t.message_count > 0);
          return firstActive?.client_id || list[0]?.client_id || null;
        });
      } catch (err) {
        console.error('Failed to load internal comms hub:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [initialClientId]
  );

  useEffect(() => {
    loadThreads({ silent: false });
  }, [loadThreads]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadThreads({ silent: true });
    }, 4000);
    return () => clearInterval(timer);
  }, [loadThreads]);

  const activeThreads = useMemo(
    () => threads.filter((t) => t.message_count > 0),
    [threads]
  );

  const filteredFeed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMessages.filter((m) => {
      if (viewMode === 'unread' && !m.is_unread) return false;
      if (!q) return true;
      return (
        String(m.client_name || '').toLowerCase().includes(q) ||
        String(m.sender_name || '').toLowerCase().includes(q) ||
        String(m.recipient_name || '').toLowerCase().includes(q) ||
        String(m.message || '').toLowerCase().includes(q)
      );
    });
  }, [allMessages, viewMode, search]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = viewMode === 'unread' ? activeThreads.filter((t) => t.unread_count > 0) : activeThreads;
    return base.filter((t) => {
      if (!q) return true;
      return (
        String(t.client_name || '').toLowerCase().includes(q) ||
        String(t.csm_name || '').toLowerCase().includes(q) ||
        String(t.am_name || '').toLowerCase().includes(q) ||
        String(t.last_message?.message || '').toLowerCase().includes(q)
      );
    });
  }, [activeThreads, viewMode, search]);

  const pickerClients = useMemo(() => {
    const q = newClientSearch.trim().toLowerCase();
    return threads
      .filter((t) => {
        if (!q) return true;
        return (
          String(t.client_name || '').toLowerCase().includes(q) ||
          String(t.csm_name || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [threads, newClientSearch]);

  const selectedThread = useMemo(
    () => threads.find((t) => Number(t.client_id) === Number(selectedClientId)) || null,
    [threads, selectedClientId]
  );

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-bold flex items-center gap-2.5 ${isDark ? 'text-white' : 'text-surface-900'}`}>
            <div className="w-9 h-9 rounded-xl bg-primary-500/15 border border-primary-500/30 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-primary-500" />
            </div>
            Internal Communication
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-700'}`}>
              {allMessages.length} {allMessages.length === 1 ? 'message' : 'messages'}
            </span>
            {unreadTotal > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500 text-white">
                {unreadTotal} unread
              </span>
            )}
          </h1>
          <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Team conversations by client account
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewPicker((v) => !v)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Client Message
          </button>
          <button
            type="button"
            onClick={() => loadThreads({ silent: false })}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDark
                ? 'bg-surface-900 border-surface-700 text-surface-200 hover:bg-surface-800'
                : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-100'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Quick Start New Client Communication Selector */}
      {showNewPicker && (
        <div
          className={`p-4 rounded-xl border space-y-3 ${
            isDark ? 'bg-surface-900 border-primary-500/40' : 'bg-white border-primary-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-surface-900'}`}>
              <Send className="w-3.5 h-3.5 text-primary-500" />
              Select any client account to open or start an internal thread ({threads.length} accessible clients)
            </span>
            <button
              type="button"
              onClick={() => setShowNewPicker(false)}
              className={`p-1 rounded-lg cursor-pointer ${isDark ? 'text-surface-400 hover:bg-surface-800' : 'text-surface-500 hover:bg-surface-100'}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
            <input
              type="text"
              value={newClientSearch}
              onChange={(e) => setNewClientSearch(e.target.value)}
              placeholder="Search client name or CSM..."
              className={`w-full pl-8 pr-3 py-2 text-xs rounded-lg border outline-none ${
                isDark
                  ? 'bg-surface-800 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500'
                  : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-primary-500'
              }`}
            />
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
            {pickerClients.map((c) => (
              <button
                key={c.client_id}
                type="button"
                onClick={() => {
                  setSelectedClientId(c.client_id);
                  setShowNewPicker(false);
                  setNewClientSearch('');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  Number(selectedClientId) === Number(c.client_id)
                    ? 'bg-primary-600 text-white border-primary-500'
                    : isDark
                      ? 'bg-surface-800 border-surface-700 text-surface-200 hover:border-primary-500/50'
                      : 'bg-surface-50 border-surface-200 text-surface-800 hover:border-primary-400'
                }`}
              >
                <span className="font-semibold">{c.client_name}</span>
                {c.message_count > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-primary-500/25 text-primary-300 font-bold">
                    {c.message_count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Split Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: All Communications Feed / Active Threads */}
        <div
          className={`lg:col-span-5 rounded-xl border flex flex-col overflow-hidden ${
            isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'
          }`}
        >
          <div className={`p-3.5 border-b space-y-3 ${isDark ? 'border-surface-800' : 'border-surface-200'}`}>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client, sender, or message text..."
                className={`w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-none ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500'
                    : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-primary-500'
                }`}
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'feed', label: `All Communications (${allMessages.length})` },
                { id: 'threads', label: `By Client (${activeThreads.length})` },
                { id: 'unread', label: `Unread (${unreadTotal})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-primary-600 text-white'
                      : isDark
                        ? 'bg-surface-800 text-surface-400 hover:text-surface-200'
                        : 'bg-surface-100 text-surface-600 hover:text-surface-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[620px] divide-y divide-surface-200/60 dark:divide-surface-800/80">
            {loading && allMessages.length === 0 && threads.length === 0 ? (
              <div className="p-8 text-center text-xs text-surface-500">Loading communications...</div>
            ) : viewMode === 'threads' ? (
              filteredThreads.length === 0 ? (
                <div className="p-10 text-center text-xs text-surface-500 space-y-2">
                  <Inbox className="w-7 h-7 mx-auto opacity-45" />
                  <p className="font-semibold">No active client threads yet</p>
                  <p>Click &ldquo;New Client Message&rdquo; above or click the chat icon on any client&apos;s page to start a conversation.</p>
                </div>
              ) : (
                filteredThreads.map((t) => {
                  const isSelected = Number(t.client_id) === Number(selectedClientId);
                  return (
                    <button
                      key={t.client_id}
                      type="button"
                      onClick={() => setSelectedClientId(t.client_id)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? isDark
                            ? 'bg-primary-500/15 border-l-2 border-l-primary-500'
                            : 'bg-primary-50 border-l-2 border-l-primary-600'
                          : isDark
                            ? 'hover:bg-surface-800/60'
                            : 'hover:bg-surface-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold truncate ${isDark ? 'text-white' : 'text-surface-900'}`}>
                              {t.client_name}
                            </span>
                            {t.unread_count > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white shrink-0">
                                {t.unread_count} new
                              </span>
                            )}
                          </div>
                          <div className={`text-[11px] mt-0.5 truncate ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                            CSM: {t.csm_name || 'Unassigned'} {t.am_name ? `• AM: ${t.am_name}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                            isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-700'
                          }`}
                        >
                          {t.message_count} {t.message_count === 1 ? 'msg' : 'msgs'}
                        </span>
                      </div>

                      {t.last_message && (
                        <div className="mt-2 space-y-0.5">
                          <p className={`text-xs line-clamp-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                            <span className="font-semibold">{t.last_message.sender_name}:</span>{' '}
                            {t.last_message.message}
                          </p>
                          <p className={`text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                            {formatDateTime(t.last_message.created_at)}
                          </p>
                        </div>
                      )}
                    </button>
                  );
                })
              )
            ) : filteredFeed.length === 0 ? (
              <div className="p-10 text-center text-xs text-surface-500 space-y-2">
                <Inbox className="w-7 h-7 mx-auto opacity-45" />
                <p className="font-semibold">
                  {viewMode === 'unread' ? 'No unread internal messages' : 'No internal communications recorded yet'}
                </p>
                <p>
                  {viewMode === 'unread'
                    ? 'You are caught up on all client communication threads.'
                    : 'Click "New Client Message" above or click the communication icon on any account page to start messaging.'}
                </p>
              </div>
            ) : (
              filteredFeed.map((msg) => {
                const isSelected = Number(msg.client_id) === Number(selectedClientId);
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => setSelectedClientId(msg.client_id)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? isDark
                          ? 'bg-primary-500/15 border-l-2 border-l-primary-500'
                          : 'bg-primary-50 border-l-2 border-l-primary-600'
                        : isDark
                          ? 'hover:bg-surface-800/60'
                          : 'hover:bg-surface-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary-500/15 text-primary-400 border border-primary-500/30 truncate max-w-[165px]">
                          {msg.client_name}
                        </span>
                        {msg.is_unread && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="Unread" />
                        )}
                        {msg.parent_id && (
                          <span className={`text-[10px] px-1.5 py-0.2 rounded ${isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-600'}`}>
                            Reply
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] shrink-0 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                        {formatDateTime(msg.created_at)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                        {msg.sender_name}
                      </span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-full border ${getRoleChip(msg.sender_role, isDark)}`}>
                        {msg.sender_role || 'Member'}
                      </span>
                      {msg.recipient_name && (
                        <span className={`text-[10px] flex items-center gap-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          <UserCheck className="w-3 h-3 opacity-70" />
                          {msg.recipient_name}
                        </span>
                      )}
                    </div>

                    <p className={`text-xs line-clamp-2 leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                      {msg.message}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Live Thread View */}
        <div className="lg:col-span-7 flex flex-col">
          {selectedThread ? (
            <InternalCommsThread
              clientId={selectedThread.client_id}
              clientName={selectedThread.client_name}
              csmName={selectedThread.csm_name}
              amName={selectedThread.am_name}
              onThreadUpdated={() => loadThreads({ silent: true })}
              headerActions={
                <button
                  type="button"
                  onClick={() => navigate(`/client/${selectedThread.client_id}?comms=1`)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'border-surface-700 text-primary-300 hover:bg-surface-800'
                      : 'border-surface-200 text-primary-600 hover:bg-primary-50'
                  }`}
                >
                  Open Client Page
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              }
            />
          ) : (
            <div
              className={`rounded-xl border p-12 text-center ${
                isDark ? 'bg-surface-900 border-surface-800 text-surface-400' : 'bg-white border-surface-200 text-surface-500'
              }`}
            >
              <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold">Select a communication or click &ldquo;New Client Message&rdquo;</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
