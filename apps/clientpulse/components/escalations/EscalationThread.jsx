'use client';
import { formatDateTime } from '@/utils/formatters';
import { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  MessageSquare,
  Clock,
  Lock,
  CornerUpLeft,
  X,
  AtSign,
  UserCheck,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../hooks/useNotifications';
import { api } from '../../api/client';

const QUICK_REPLIES = [
  'Acknowledged 👍',
  'Reviewing with team 🔍',
  'Client contacted 📞',
  'Pending confirmation ⏳',
  'Action approved ✅',
];

export function EscalationThread({
  escalationId,
  comments = [],
  isInLoop = true,
  onCommentAdded,
}) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { notify } = useNotifications();

  const [items, setItems] = useState(comments);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Reply state
  const [replyingTo, setReplyingTo] = useState(null);

  // Mention state
  const [mentionableUsers, setMentionableUsers] = useState([]);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const lastCountRef = useRef(comments.length);
  const callbacksRef = useRef({ notify, showToast, onCommentAdded });

  useEffect(() => {
    callbacksRef.current = { notify, showToast, onCommentAdded };
  }, [notify, showToast, onCommentAdded]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (Array.isArray(comments) && comments.length > 0) {
      setItems((prev) => (comments.length >= prev.length ? comments : prev));
      lastCountRef.current = Math.max(lastCountRef.current, comments.length);
    }
  }, [comments]);

  useEffect(() => {
    if (items.length > 0) {
      scrollToBottom();
    }
  }, [items.length]);

  // Fetch mentionable users once
  useEffect(() => {
    if (!isInLoop) return;
    api.escalations
      .getMentionableUsers()
      .then((users) => {
        if (Array.isArray(users)) {
          setMentionableUsers(users);
        }
      })
      .catch((err) => {
        console.warn('Failed to load mentionable users:', err);
      });
  }, [isInLoop]);

  // Load immediately on mount & poll live for new conversation messages
  useEffect(() => {
    if (!escalationId || !isInLoop) return;

    const loadComments = async (isInitial = false) => {
      try {
        const latest = await api.escalations.getComments(escalationId);
        if (!Array.isArray(latest)) return;
        const prevCount = lastCountRef.current;
        if (isInitial || latest.length !== prevCount) {
          const newComments = latest.slice(prevCount);
          lastCountRef.current = latest.length;
          setItems(latest);

          if (!isInitial) {
            const { notify: notifyFn, showToast: toastFn, onCommentAdded: addedFn } = callbacksRef.current;
            newComments.forEach((c) => {
              if (c.user_id !== user?.id) {
                notifyFn?.(`New message in Escalation #${escalationId}`, {
                  body: `${c.user_name} (${c.user_role}): ${c.message}`,
                });
                toastFn?.({
                  title: `New message in Escalation #${escalationId}`,
                  message: `${c.user_name}: ${c.message}`,
                  type: 'thread',
                });
              }
              addedFn?.(c);
            });
          }
        }
      } catch {
        // Silently catch background poll error
      }
    };

    loadComments(true);
    const interval = setInterval(() => loadComments(false), 3500);

    return () => clearInterval(interval);
  }, [escalationId, isInLoop, user?.id]);

  // Handle @mention typing detection
  const handleInputChange = (e) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    setMessage(val);

    const textBeforeCursor = val.slice(0, cursorPos);
    const match = textBeforeCursor.match(/@([a-zA-Z0-9_\s]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const filteredMentionUsers = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase().trim();
    return mentionableUsers
      .filter((u) => u.name.toLowerCase().includes(q) || u.role.toLowerCase().includes(q))
      .slice(0, 5);
  }, [mentionQuery, mentionableUsers]);

  const insertMention = (u) => {
    if (!inputRef.current) return;
    const cursorPos = inputRef.current.selectionStart;
    const textBeforeCursor = message.slice(0, cursorPos);
    const textAfterCursor = message.slice(cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf('@');

    if (atIndex !== -1) {
      const newBefore = textBeforeCursor.slice(0, atIndex) + `@${u.name} `;
      const newFull = newBefore + textAfterCursor;
      setMessage(newFull);
      setMentionQuery(null);
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const newPos = newBefore.length;
          inputRef.current.setSelectionRange(newPos, newPos);
        }
      }, 10);
    }
  };

  const handleKeyDown = (e) => {
    if (filteredMentionUsers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentionUsers.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((prev) => (prev - 1 + filteredMentionUsers.length) % filteredMentionUsers.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(filteredMentionUsers[mentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setMentionQuery(null);
        return;
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() || submitting) return;

    setSubmitting(true);
    setError(null);

    let finalMessage = message.trim();
    if (replyingTo) {
      const quoteSnippet = replyingTo.message.replace(/\n/g, ' ').slice(0, 80);
      finalMessage = `> Replying to @${replyingTo.userName}: "${quoteSnippet}"\n\n${finalMessage}`;
    }

    try {
      const newComment = await api.escalations.addComment(escalationId, {
        message: finalMessage,
      });
      setMessage('');
      setReplyingTo(null);
      setMentionQuery(null);
      setItems((prev) => [...prev, newComment]);
      lastCountRef.current += 1;
      if (onCommentAdded) onCommentAdded(newComment);
    } catch (err) {
      console.error('Failed to post comment:', err);
      setError(err.message || 'Failed to post message');
    } finally {
      setSubmitting(false);
    }
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'Admin':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      case 'Manager':
        return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
      case 'Team Lead':
        return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
      case 'CSM':
      case 'Account Manager':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      default:
        return 'bg-surface-700/50 text-surface-300 border-surface-600';
    }
  };

  // Helper to format messages with quote blocks and @mentions
  const renderMessageContent = (rawText) => {
    const lines = rawText.split('\n');
    const quoteLines = [];
    const bodyLines = [];
    let inQuote = true;

    for (const line of lines) {
      if (inQuote && line.startsWith('>')) {
        quoteLines.push(line.replace(/^>\s*/, ''));
      } else {
        inQuote = false;
        bodyLines.push(line);
      }
    }

    const highlightMentions = (text) => {
      const mentionRegex = /(@[A-Za-z0-9_.\s]+?)(?=[.,!?]?(\s|$))/g;
      const parts = [];
      let lastIdx = 0;
      let match;

      while ((match = mentionRegex.exec(text)) !== null) {
        if (match.index > lastIdx) {
          parts.push(text.slice(lastIdx, match.index));
        }
        parts.push(
          <span
            key={match.index}
            className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded font-semibold text-primary-400 bg-primary-500/15 border border-primary-500/25"
          >
            <AtSign className="w-2.5 h-2.5" />
            {match[1].replace('@', '')}
          </span>
        );
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < text.length) {
        parts.push(text.slice(lastIdx));
      }
      return parts.length > 0 ? parts : text;
    };

    return (
      <div className="space-y-1.5">
        {quoteLines.length > 0 && (
          <div
            className={`border-l-2 pl-2.5 py-1 text-[11px] rounded-r-md italic ${
              isDark
                ? 'border-primary-500/60 bg-surface-950/60 text-surface-400'
                : 'border-primary-500/60 bg-surface-100 text-surface-600'
            }`}
          >
            <div className="flex items-center gap-1 font-semibold text-primary-400 not-italic text-[10px] mb-0.5">
              <CornerUpLeft className="w-3 h-3" />
              <span>Quote</span>
            </div>
            {quoteLines.map((ql, idx) => (
              <div key={idx}>{highlightMentions(ql)}</div>
            ))}
          </div>
        )}
        <div className="leading-relaxed">
          {bodyLines.map((bl, idx) => (
            <div key={idx} className={bl === '' ? 'h-1.5' : ''}>
              {highlightMentions(bl)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // If user is not in the loop, show confidential locked banner
  if (!isInLoop) {
    return (
      <div
        className={`mt-3 pt-3 border-t space-y-3 ${
          isDark ? 'border-surface-800' : 'border-surface-200'
        }`}
      >
        <div
          className={`p-4 rounded-xl border text-center space-y-2 ${
            isDark
              ? 'bg-amber-950/15 border-amber-800/40 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="w-9 h-9 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-4 h-4" />
          </div>
          <div className="font-bold text-xs uppercase tracking-wider text-amber-400">
            Escalation Thread
          </div>
          <p className="text-[11px] max-w-sm mx-auto leading-relaxed opacity-90">
            Visible only to the escalation creator, assigned Team Lead, Management, account owners, and tagged teammates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`mt-3 pt-3 border-t space-y-3 ${
        isDark ? 'border-surface-800' : 'border-surface-200'
      }`}
    >
      {/* Conversation Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-bold text-primary-400">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Comments ({items.length})</span>
        </div>
      </div>

      {/* Message List */}
      <div className="space-y-2.5 max-h-52 overflow-y-auto overscroll-contain pr-1 custom-scrollbar">
        {items.length === 0 ? (
          <div
            className={`text-xs py-4 px-4 rounded-xl text-center border border-dashed ${
              isDark
                ? 'border-surface-800 text-surface-500 bg-surface-950/30'
                : 'border-surface-200 text-surface-400 bg-surface-50'
            }`}
          >
            No comments yet. Mention someone with <strong className="text-primary-400">@</strong> or post an update below.
          </div>
        ) : (
          items.map((c) => {
            const isMe = c.user_id === user?.id;
            return (
              <div
                key={c.id}
                className={`p-3 rounded-xl border text-xs transition-all relative group ${
                  isMe
                    ? isDark
                      ? 'bg-primary-950/20 border-primary-800/40'
                      : 'bg-primary-50/60 border-primary-200'
                    : isDark
                    ? 'bg-surface-900/90 border-surface-800'
                    : 'bg-surface-50 border-surface-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-surface-200">{c.user_name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium border ${getRoleBadgeColor(
                        c.user_role
                      )}`}
                    >
                      {c.user_role}
                    </span>
                    {isMe && (
                      <span className="text-[10px] text-surface-500 font-normal">(You)</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] flex items-center gap-1 ${
                        isDark ? 'text-surface-500' : 'text-surface-400'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      {formatDateTime(c.created_at)}
                    </span>
                    {/* Reply Action */}
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo({
                          id: c.id,
                          userName: c.user_name,
                          userRole: c.user_role,
                          message: c.message,
                        });
                        inputRef.current?.focus();
                      }}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-semibold text-primary-400 hover:text-primary-300 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-800 border border-surface-700 cursor-pointer"
                      title="Reply / Quote message"
                    >
                      <CornerUpLeft className="w-2.5 h-2.5" />
                      <span>Reply</span>
                    </button>
                  </div>
                </div>

                <div className={isDark ? 'text-surface-200' : 'text-surface-800'}>
                  {renderMessageContent(c.message)}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Replying Banner */}
      {replyingTo && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-xs ${
            isDark
              ? 'bg-primary-950/40 border-primary-800/60 text-primary-200'
              : 'bg-primary-50 border-primary-200 text-primary-900'
          }`}
        >
          <div className="flex items-center gap-1.5 truncate">
            <CornerUpLeft className="w-3.5 h-3.5 text-primary-400 shrink-0" />
            <span className="font-semibold text-primary-300">Replying to {replyingTo.userName}:</span>
            <span className="truncate opacity-80 italic">"{replyingTo.message}"</span>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="text-surface-400 hover:text-white cursor-pointer shrink-0"
            title="Cancel reply"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mention Dropdown Autocomplete */}
      {filteredMentionUsers.length > 0 && (
        <div
          className={`p-1.5 rounded-xl border shadow-xl space-y-0.5 text-xs ${
            isDark ? 'bg-surface-900 border-surface-700' : 'bg-white border-surface-200'
          }`}
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-surface-400 flex items-center gap-1">
            <UserCheck className="w-3 h-3 text-primary-400" />
            <span>Tag Team Member</span>
          </div>
          {filteredMentionUsers.map((u, idx) => (
            <div
              key={u.id}
              onClick={() => insertMention(u)}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                idx === mentionIndex
                  ? isDark
                    ? 'bg-primary-600/25 text-white'
                    : 'bg-primary-100 text-primary-900'
                  : isDark
                  ? 'hover:bg-surface-800 text-surface-200'
                  : 'hover:bg-surface-100 text-surface-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary-500/20 text-primary-300 flex items-center justify-center font-bold text-[10px]">
                  {u.name.charAt(0)}
                </span>
                <span className="font-semibold">{u.name}</span>
                {u.region && (
                  <span className="text-[10px] text-surface-400">({u.region})</span>
                )}
              </div>
              <span
                className={`text-[9px] px-1.5 py-0.2 rounded font-medium border ${getRoleBadgeColor(
                  u.role
                )}`}
              >
                {u.role}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Quick Reply Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] text-surface-400">
          Quick replies:
        </span>
        {QUICK_REPLIES.map((qr) => (
          <button
            key={qr}
            type="button"
            onClick={() => {
              setMessage((prev) => (prev ? `${prev} ${qr}` : qr));
              inputRef.current?.focus();
            }}
            className={`text-[10px] px-2 py-0.5 rounded-full border transition-all cursor-pointer ${
              isDark
                ? 'border-surface-700 bg-surface-900/60 hover:bg-surface-800 text-surface-300'
                : 'border-surface-200 bg-surface-50 hover:bg-surface-100 text-surface-700'
            }`}
          >
            {qr}
          </button>
        ))}
      </div>

      {/* Input Composer */}
      <form onSubmit={handleSubmit} className="space-y-1.5 pt-0.5">
        {error && <div className="text-xs text-rose-400">{error}</div>}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={message}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="Add a comment or @mention a teammate..."
              disabled={submitting}
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none transition-colors ${
                isDark
                  ? 'bg-surface-950 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500'
                  : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500'
              }`}
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !message.trim()}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary-600 hover:bg-primary-500 disabled:opacity-40 text-white flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
          >
            <Send className="w-3 h-3" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
