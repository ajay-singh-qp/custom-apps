'use client';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Send,
  Reply,
  MessageSquare,
  RefreshCw,
  Trash2,
  X,
  UserCheck,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Pencil,
  Check,
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/api/client';
import { formatDateTime } from '@/utils/formatters';

function getRoleBadgeClass(role, isDark) {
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

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectMentionedIds(text, people = []) {
  if (!text || !text.includes('@')) return [];
  const lower = String(text).toLowerCase();
  const matched = new Set();

  const firstCounts = new Map();
  for (const p of people) {
    const first = String(p.name || '').trim().split(/\s+/)[0]?.toLowerCase();
    if (first && first.length >= 2) {
      firstCounts.set(first, (firstCounts.get(first) || 0) + 1);
    }
  }

  for (const p of people) {
    const full = String(p.name || '').trim();
    if (!full) continue;
    const fullRx = new RegExp(`@${escapeRegExp(full.toLowerCase())}(?=$|[\\s.,!?:;)\\]])`, 'i');
    if (fullRx.test(lower)) {
      matched.add(Number(p.id));
      continue;
    }
    const first = full.split(/\s+/)[0]?.toLowerCase();
    if (first && first.length >= 2 && firstCounts.get(first) === 1) {
      const firstRx = new RegExp(`@${escapeRegExp(first)}(?=$|[\\s.,!?:;)\\]])`, 'i');
      if (firstRx.test(lower)) {
        matched.add(Number(p.id));
      }
    }
  }
  return Array.from(matched);
}

export function InternalCommsThread({
  clientId,
  clientName,
  csmName: propCsmName,
  amName: propAmName,
  onThreadUpdated,
  headerActions = null,
}) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [clientInfo, setClientInfo] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Bottom composer (new top-level conversations)
  const [draft, setDraft] = useState('');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState([]);
  const [sending, setSending] = useState(false);

  // Inline Slack-style nested reply state
  const [replyTarget, setReplyTarget] = useState(null); // { id, rootId, sender_id, sender_name }
  const [inlineDraft, setInlineDraft] = useState('');
  const [sendingInline, setSendingInline] = useState(false);
  const [collapsedRoots, setCollapsedRoots] = useState(new Set());

  // Inline edit state
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // @mention autocomplete state (shared target: 'main' | 'inline' | 'edit')
  const [mentionTarget, setMentionTarget] = useState('main');
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionAnchorIdx, setMentionAnchorIdx] = useState(0);
  const [mentionHighlight, setMentionHighlight] = useState(0);

  const listEndRef = useRef(null);
  const composerRef = useRef(null);
  const inlineRef = useRef(null);
  const editRef = useRef(null);
  const prevCountRef = useRef(0);
  const onThreadUpdatedRef = useRef(onThreadUpdated);

  useEffect(() => {
    onThreadUpdatedRef.current = onThreadUpdated;
  }, [onThreadUpdated]);

  const markRead = useCallback(async () => {
    if (!clientId) return;
    try {
      const res = await api.patch('/internal-comms', {
        client_id: clientId,
        action: 'mark_read',
      });
      if (res?.marked_read > 0 && onThreadUpdatedRef.current) {
        onThreadUpdatedRef.current();
      }
    } catch {
      // ignore non-fatal mark_read errors
    }
  }, [clientId]);

  const fetchThread = useCallback(
    async ({ silent = false } = {}) => {
      if (!clientId) return;
      if (!silent) setLoading(true);
      try {
        const data = await api.get(`/internal-comms?client_id=${clientId}`);
        const incoming = data?.messages || [];
        setMessages(incoming);
        if (data?.client) setClientInfo(data.client);
        if (data?.participants) setParticipants(data.participants);
        if (!silent) setError(null);

        if (incoming.some((m) => m.is_unread)) {
          await markRead();
        }
      } catch (err) {
        if (!silent) setError(err.message || 'Failed to load messages');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [clientId, markRead]
  );

  // Only clear composer state when switching to a DIFFERENT client
  useEffect(() => {
    prevCountRef.current = 0;
    setReplyTarget(null);
    setInlineDraft('');
    setEditingMsgId(null);
    setEditDraft('');
    setDraft('');
    setSelectedRecipientIds([]);
    setMentionQuery(null);
    setError(null);
    fetchThread({ silent: false });
  }, [clientId, fetchThread]);

  // Real-time background polling (never resets active drafts)
  useEffect(() => {
    if (!clientId) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchThread({ silent: true });
    }, 3500);
    return () => clearInterval(timer);
  }, [clientId, fetchThread]);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      listEndRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  const selectablePeople = useMemo(
    () => participants.filter((p) => Number(p.id) !== Number(user?.id)),
    [participants, user?.id]
  );

  const userById = useMemo(
    () => new Map(participants.map((p) => [Number(p.id), p])),
    [participants]
  );

  const mentionedInDraftIds = useMemo(
    () => detectMentionedIds(draft, selectablePeople),
    [draft, selectablePeople]
  );

  const effectiveTargetIds = useMemo(() => {
    const merged = new Set([
      ...selectedRecipientIds.map(Number),
      ...mentionedInDraftIds.map(Number),
    ]);
    return Array.from(merged).filter((id) => userById.has(id));
  }, [selectedRecipientIds, mentionedInDraftIds, userById]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return selectablePeople
      .filter((p) => !q || String(p.name || '').toLowerCase().includes(q))
      .slice(0, 7);
  }, [mentionQuery, selectablePeople]);

  const updateMentionTrigger = (val, caret, target) => {
    const beforeCaret = val.slice(0, caret);
    const match = beforeCaret.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
    if (match) {
      setMentionTarget(target);
      setMentionQuery(match[1]);
      setMentionAnchorIdx(beforeCaret.lastIndexOf('@'));
      setMentionHighlight(0);
    } else {
      setMentionQuery(null);
    }
  };

  const handleDraftChange = (e) => {
    const val = e.target.value;
    setDraft(val);
    if (error) setError(null);
    updateMentionTrigger(val, e.target.selectionStart ?? val.length, 'main');
  };

  const handleInlineDraftChange = (e) => {
    const val = e.target.value;
    setInlineDraft(val);
    if (error) setError(null);
    updateMentionTrigger(val, e.target.selectionStart ?? val.length, 'inline');
  };

  const handleEditDraftChange = (e) => {
    const val = e.target.value;
    setEditDraft(val);
    if (error) setError(null);
    updateMentionTrigger(val, e.target.selectionStart ?? val.length, 'edit');
  };

  const insertMention = (person) => {
    const isInline = mentionTarget === 'inline';
    const isEdit = mentionTarget === 'edit';
    const currentText = isEdit ? editDraft : isInline ? inlineDraft : draft;
    const refEl = isEdit ? editRef.current : isInline ? inlineRef.current : composerRef.current;
    const caret = refEl?.selectionStart ?? currentText.length;
    const before = currentText.slice(0, mentionAnchorIdx);
    const after = currentText.slice(caret);
    const tagText = `@${person.name} `;
    const nextVal = before + tagText + after;

    if (isEdit) {
      setEditDraft(nextVal);
    } else if (isInline) {
      setInlineDraft(nextVal);
    } else {
      setDraft(nextVal);
      setSelectedRecipientIds((prev) =>
        prev.includes(Number(person.id)) ? prev : [...prev, Number(person.id)]
      );
    }
    setMentionQuery(null);

    setTimeout(() => {
      if (refEl) {
        const pos = (before + tagText).length;
        refEl.focus();
        refEl.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const toggleRecipient = (uid) => {
    const idNum = Number(uid);
    setSelectedRecipientIds((prev) =>
      prev.includes(idNum) ? prev.filter((x) => x !== idNum) : [...prev, idNum]
    );
    if (error) setError(null);
  };

  const threadedMessages = useMemo(() => {
    const byId = new Map();
    const roots = [];
    const repliesMap = new Map();

    for (const msg of messages) {
      byId.set(Number(msg.id), msg);
    }

    const resolveRootId = (msg) => {
      let curr = msg;
      let hops = 0;
      while (curr?.parent_id && byId.has(Number(curr.parent_id)) && hops < 20) {
        curr = byId.get(Number(curr.parent_id));
        hops++;
      }
      return Number(curr.id);
    };

    for (const msg of messages) {
      if (!msg.parent_id || !byId.has(Number(msg.parent_id))) {
        roots.push(msg);
      } else {
        const rootId = resolveRootId(msg);
        if (!repliesMap.has(rootId)) repliesMap.set(rootId, []);
        repliesMap.get(rootId).push({
          ...msg,
          rootId,
          reply_to_sender: byId.get(Number(msg.parent_id))?.sender_name || null,
        });
      }
    }

    return roots.map((root) => ({
      root,
      replies: repliesMap.get(Number(root.id)) || [],
    }));
  }, [messages]);

  const handleStartReply = (msg, rootId) => {
    const targetRootId = Number(rootId || msg.id);
    setCollapsedRoots((prev) => {
      const next = new Set(prev);
      next.delete(targetRootId);
      return next;
    });
    setReplyTarget({
      id: msg.id,
      rootId: targetRootId,
      sender_id: msg.sender_id,
      sender_name: msg.sender_name,
    });
    setInlineDraft('');
    setError(null);
    setTimeout(() => inlineRef.current?.focus(), 20);
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    const text = draft.trim();
    if (!text || !clientId || sending) return;

    if (effectiveTargetIds.length === 0) {
      setError('Select a recipient or type @name to send.');
      return;
    }

    setSending(true);
    setError(null);
    try {
      const created = await api.post('/internal-comms', {
        client_id: clientId,
        parent_id: null,
        participant_ids: effectiveTargetIds,
        message: text,
      });
      setMessages((prev) => [...prev, created]);
      setDraft('');
      setMentionQuery(null);
      setSelectedRecipientIds([]);
      if (onThreadUpdatedRef.current) onThreadUpdatedRef.current();
    } catch (err) {
      setError(err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleSendInlineReply = async (e) => {
    e?.preventDefault?.();
    const text = inlineDraft.trim();
    if (!text || !clientId || !replyTarget || sendingInline) return;

    const mentionedInReply = detectMentionedIds(text, selectablePeople);
    setSendingInline(true);
    setError(null);
    try {
      const created = await api.post('/internal-comms', {
        client_id: clientId,
        parent_id: replyTarget.id,
        participant_ids: mentionedInReply,
        message: text,
      });
      setMessages((prev) => [...prev, created]);
      setInlineDraft('');
      setMentionQuery(null);
      setReplyTarget(null);
      if (onThreadUpdatedRef.current) onThreadUpdatedRef.current();
    } catch (err) {
      setError(err.message || 'Failed to send reply');
    } finally {
      setSendingInline(false);
    }
  };

  const handleStartEdit = (msg) => {
    setEditingMsgId(msg.id);
    setEditDraft(msg.message || '');
    setMentionQuery(null);
    setError(null);
    setTimeout(() => editRef.current?.focus(), 20);
  };

  const handleCancelEdit = () => {
    setEditingMsgId(null);
    setEditDraft('');
    setMentionQuery(null);
  };

  const handleSaveEdit = async (e, msgId) => {
    e?.preventDefault?.();
    const nextText = editDraft.trim();
    if (!nextText || savingEdit) return;
    setSavingEdit(true);
    setError(null);
    try {
      const updated = await api.patch('/internal-comms', {
        id: msgId,
        message: nextText,
      });
      setMessages((prev) =>
        prev.map((m) => (Number(m.id) === Number(msgId) ? { ...m, ...updated } : m))
      );
      setEditingMsgId(null);
      setEditDraft('');
      setMentionQuery(null);
      if (onThreadUpdatedRef.current) onThreadUpdatedRef.current();
    } catch (err) {
      setError(err.message || 'Failed to update message');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    try {
      await api.delete(`/internal-comms?id=${msgId}`);
      setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(msgId) && Number(m.parent_id) !== Number(msgId)));
      if (onThreadUpdatedRef.current) onThreadUpdatedRef.current();
    } catch (err) {
      setError(err.message || 'Could not delete message');
    }
  };

  const effectiveName = clientInfo?.name || clientName || 'Client';
  const effectiveCsm = clientInfo?.csm_name || propCsmName || 'Unassigned';
  const effectiveAm = clientInfo?.am_name || propAmName || 'Unassigned';

  const getReplyDisplayLabel = (target) => {
    if (!target) return '';
    if (Number(target.sender_id) === Number(user?.id)) return 'your message';
    return target.sender_name || 'teammate';
  };

  const renderMessageCard = (msg, { isReply = false, rootId }) => {
    const isOwn = Number(msg.sender_id) === Number(user?.id);
    const participantUsers = Array.isArray(msg.participant_users) ? msg.participant_users : [];

    return (
      <div
        key={msg.id}
        className={`group rounded-xl border transition-colors ${
          isReply ? 'p-3' : 'p-3.5'
        } ${
          isOwn
            ? isDark
              ? 'bg-primary-500/10 border-primary-500/25'
              : 'bg-primary-50/70 border-primary-200'
            : isDark
              ? 'bg-surface-900/75 border-surface-800 hover:border-surface-700'
              : 'bg-white border-surface-200 hover:border-surface-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {msg.sender_name}
            </span>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getRoleBadgeClass(
                msg.sender_role,
                isDark
              )}`}
            >
              {msg.sender_role || 'Member'}
            </span>
            {!isReply && msg.recipient_name && (
              <span className={`text-[11px] flex items-center gap-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <UserCheck className="w-3 h-3 opacity-70" />
                To: <span className="font-medium">{msg.recipient_name}</span>
              </span>
            )}
            {isReply && msg.reply_to_sender && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-600'}`}>
                to {msg.reply_to_sender}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-[11px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
              {formatDateTime(msg.created_at)}
              {Boolean(msg.is_edited) && (
                <span className="ml-1 italic opacity-80">(edited)</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => handleStartReply(msg, rootId)}
              title={`Reply to ${msg.sender_name}`}
              className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                isDark
                  ? 'text-surface-400 hover:text-primary-400 hover:bg-surface-800'
                  : 'text-surface-500 hover:text-primary-600 hover:bg-surface-100'
              }`}
            >
              <Reply className="w-3 h-3" />
              Reply
            </button>
            {isOwn && (
              <>
                <button
                  type="button"
                  onClick={() => handleStartEdit(msg)}
                  title="Edit message"
                  className={`p-1 rounded-md opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer ${
                    isDark ? 'text-surface-400 hover:text-primary-400 hover:bg-surface-800' : 'text-surface-400 hover:text-primary-600 hover:bg-surface-100'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMessage(msg.id)}
                  title="Delete message"
                  className={`p-1 rounded-md opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer ${
                    isDark ? 'text-surface-400 hover:text-rose-400 hover:bg-rose-500/10' : 'text-surface-400 hover:text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {Number(editingMsgId) === Number(msg.id) ? (
          <form
            onSubmit={(e) => handleSaveEdit(e, msg.id)}
            className="space-y-2 relative mt-1"
          >
            <div className="relative">
              {renderMentionMenu('edit')}
              <textarea
                ref={editRef}
                rows={2}
                value={editDraft}
                onChange={handleEditDraftChange}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && mentionQuery === null) {
                    e.preventDefault();
                    handleCancelEdit();
                    return;
                  }
                  handleMentionKeyDown(e, (ev) => handleSaveEdit(ev, msg.id));
                }}
                className={`w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border outline-none resize-none ${
                  isDark
                    ? 'bg-surface-800 border-primary-500/60 text-white focus:border-primary-500'
                    : 'bg-white border-primary-400 text-surface-900 focus:border-primary-500'
                }`}
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                  isDark ? 'border-surface-700 text-surface-300 hover:bg-surface-800' : 'border-surface-200 text-surface-600 hover:bg-surface-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editDraft.trim() || savingEdit}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-primary-600 hover:bg-primary-500 disabled:opacity-50 text-white flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                {savingEdit ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <p className={`text-xs sm:text-sm whitespace-pre-wrap leading-relaxed ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            {msg.message}
          </p>
        )}

        {!isReply && participantUsers.length > 0 && (
          <div className={`mt-2 pt-2 border-t flex flex-wrap items-center gap-1.5 text-[10px] ${
            isDark ? 'border-surface-800/80 text-surface-400' : 'border-surface-200/80 text-surface-500'
          }`}>
            <span>Participants:</span>
            {participantUsers.map((pu) => (
              <span
                key={pu.id}
                className={`px-1.5 py-0.5 rounded font-medium ${
                  isDark ? 'bg-surface-800 text-surface-200' : 'bg-surface-100 text-surface-700'
                }`}
              >
                {pu.name}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderMentionMenu = (targetName) => {
    if (mentionTarget !== targetName || mentionQuery === null || mentionCandidates.length === 0) {
      return null;
    }
    return (
      <div
        className={`absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-xl border shadow-2xl overflow-hidden max-h-44 overflow-y-auto ${
          isDark ? 'bg-surface-900 border-surface-700' : 'bg-white border-surface-200'
        }`}
      >
        {mentionCandidates.map((p, idx) => (
          <button
            key={p.id}
            type="button"
            onMouseDown={(ev) => {
              ev.preventDefault();
              insertMention(p);
            }}
            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer ${
              idx === mentionHighlight
                ? isDark ? 'bg-primary-500/20 text-white' : 'bg-primary-50 text-primary-900'
                : isDark ? 'text-surface-200 hover:bg-surface-800' : 'text-surface-800 hover:bg-surface-50'
            }`}
          >
            <span className="font-semibold">@{p.name}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${getRoleBadgeClass(p.role, isDark)}`}>
              {p.tag || p.role}
            </span>
          </button>
        ))}
      </div>
    );
  };

  const handleMentionKeyDown = (e, submitFn) => {
    if (mentionQuery !== null && mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionHighlight((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionHighlight((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionCandidates[mentionHighlight]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitFn(e);
    }
  };

  return (
    <div
      className={`flex flex-col h-full rounded-xl border overflow-hidden ${
        isDark ? 'bg-surface-950/60 border-surface-800' : 'bg-surface-50/70 border-surface-200'
      }`}
    >
      {/* Clean Single Header */}
      <div
        className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'bg-surface-900/90 border-surface-800' : 'bg-white border-surface-200'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary-500 shrink-0" />
            <h3 className={`text-sm font-bold truncate ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {effectiveName}
            </h3>
          </div>
          <div className={`text-[11px] mt-0.5 flex flex-wrap items-center gap-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            <span>
              CSM: <strong className={isDark ? 'text-surface-200' : 'text-surface-800'}>{effectiveCsm}</strong>
            </span>
            <span>
              AM: <strong className={isDark ? 'text-surface-200' : 'text-surface-800'}>{effectiveAm}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchThread({ silent: false })}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark
                ? 'border-surface-700 text-surface-300 hover:bg-surface-800'
                : 'border-surface-200 text-surface-700 hover:bg-surface-100'
            }`}
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {headerActions}
        </div>
      </div>

      {/* Slack-Style Nested Threads Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[240px]">
        {loading && messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-surface-500">Loading messages...</div>
        ) : threadedMessages.length === 0 ? (
          <div
            className={`py-10 px-4 text-center rounded-xl border border-dashed ${
              isDark ? 'border-surface-800 text-surface-400' : 'border-surface-300 text-surface-500'
            }`}
          >
            <MessageSquare className="w-7 h-7 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-semibold">No messages on {effectiveName} yet</p>
            <p className="text-xs mt-1 max-w-md mx-auto">
              Select a teammate below or mention <strong>@Name</strong> to start a conversation. Only selected or mentioned teammates will see it.
            </p>
          </div>
        ) : (
          threadedMessages.map(({ root, replies }) => {
            const rootIdNum = Number(root.id);
            const isInlineReplying = replyTarget && Number(replyTarget.rootId) === rootIdNum;
            const isCollapsed = collapsedRoots.has(rootIdNum) && !isInlineReplying;
            const hasThreadSection = replies.length > 0 || isInlineReplying;

            return (
              <div key={root.id} className="space-y-2">
                {renderMessageCard(root, { isReply: false, rootId: rootIdNum })}

                {hasThreadSection && (
                  <div className="ml-4 sm:ml-6 space-y-2">
                    {replies.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedRoots((prev) => {
                            const next = new Set(prev);
                            if (next.has(rootIdNum)) next.delete(rootIdNum);
                            else next.add(rootIdNum);
                            return next;
                          })
                        }
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                          isDark
                            ? 'text-primary-300 hover:bg-surface-800/80'
                            : 'text-primary-600 hover:bg-primary-50'
                        }`}
                      >
                        {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>
                          {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                        </span>
                      </button>
                    )}

                    {!isCollapsed && (
                      <div
                        className={`pl-3.5 border-l-2 space-y-2 ${
                          isDark ? 'border-primary-500/35' : 'border-primary-300'
                        }`}
                      >
                        {replies.map((reply) => renderMessageCard(reply, { isReply: true, rootId: rootIdNum }))}

                        {isInlineReplying ? (
                          <form
                            onSubmit={handleSendInlineReply}
                            className={`rounded-xl border p-2.5 space-y-2 relative ${
                              isDark ? 'bg-surface-900 border-primary-500/40' : 'bg-white border-primary-300 shadow-xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className={`flex items-center gap-1.5 font-medium ${isDark ? 'text-primary-300' : 'text-primary-700'}`}>
                                <CornerDownRight className="w-3.5 h-3.5" />
                                Replying to <strong>{getReplyDisplayLabel(replyTarget)}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTarget(null);
                                  setInlineDraft('');
                                  setMentionQuery(null);
                                }}
                                className={`p-0.5 rounded cursor-pointer ${isDark ? 'text-surface-400 hover:text-white' : 'text-surface-500 hover:text-surface-900'}`}
                                title="Cancel reply"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="relative flex items-end gap-2">
                              {renderMentionMenu('inline')}
                              <textarea
                                ref={inlineRef}
                                rows={2}
                                value={inlineDraft}
                                onChange={handleInlineDraftChange}
                                onKeyDown={(e) => handleMentionKeyDown(e, handleSendInlineReply)}
                                placeholder={`Reply to ${getReplyDisplayLabel(replyTarget)}...`}
                                className={`flex-1 px-2.5 py-1.5 text-xs rounded-lg border outline-none resize-none ${
                                  isDark
                                    ? 'bg-surface-800 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500'
                                    : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-primary-500'
                                }`}
                              />
                              <button
                                type="submit"
                                disabled={!inlineDraft.trim() || sendingInline}
                                className="px-3 py-2 rounded-lg bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Send className="w-3 h-3" />
                                {sendingInline ? 'Sending...' : 'Reply'}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartReply(replies[replies.length - 1] || root, rootIdNum)}
                            className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              isDark
                                ? 'border-surface-800 text-surface-400 hover:text-primary-300 hover:border-surface-700'
                                : 'border-surface-200 text-surface-500 hover:text-primary-600 hover:border-surface-300'
                            }`}
                          >
                            <CornerDownRight className="w-3 h-3" />
                            Reply in thread...
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Bottom New Conversation Composer */}
      <form
        onSubmit={handleSend}
        className={`p-3.5 border-t space-y-2.5 relative ${
          isDark ? 'bg-surface-900/90 border-surface-800' : 'bg-white border-surface-200'
        }`}
      >
        {error && (
          <div className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
            {error}
          </div>
        )}

        {/* Recipient Selector + Pills */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <label className={`text-[11px] font-semibold ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              To:
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) toggleRecipient(e.target.value);
              }}
              className={`text-xs px-2.5 py-1 rounded-lg border outline-none cursor-pointer ${
                isDark
                  ? 'bg-surface-800 border-surface-700 text-surface-200'
                  : 'bg-surface-50 border-surface-200 text-surface-800'
              }`}
            >
              <option value="">Select person or type @name...</option>
              {selectablePeople
                .filter((p) => !effectiveTargetIds.includes(Number(p.id)))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.tag || p.role})
                  </option>
                ))}
            </select>
          </div>

          {effectiveTargetIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {effectiveTargetIds.map((uid) => {
                const person = userById.get(uid);
                if (!person) return null;
                const viaMention = mentionedInDraftIds.includes(uid) && !selectedRecipientIds.includes(uid);
                return (
                  <span
                    key={uid}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      isDark
                        ? 'bg-primary-500/15 border-primary-500/40 text-primary-200'
                        : 'bg-primary-50 border-primary-200 text-primary-700'
                    }`}
                  >
                    <span>{person.name}</span>
                    <span className="text-[9px] opacity-75">({person.role})</span>
                    {!viaMention && (
                      <button
                        type="button"
                        onClick={() => toggleRecipient(uid)}
                        className="hover:text-rose-400 cursor-pointer"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative flex items-end gap-2">
          {renderMentionMenu('main')}
          <textarea
            ref={composerRef}
            rows={2}
            value={draft}
            onChange={handleDraftChange}
            onKeyDown={(e) => handleMentionKeyDown(e, handleSend)}
            placeholder="Start a new conversation (select someone above or use @name)..."
            className={`flex-1 px-3 py-2 text-xs sm:text-sm rounded-xl border outline-none resize-none transition-colors ${
              isDark
                ? 'bg-surface-800 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500'
                : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-primary-500'
            }`}
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending || effectiveTargetIds.length === 0}
            className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
}
