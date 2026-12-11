'use client';
import { useState } from 'react';
import { Mail, MessageSquare, Ticket, Video, Phone, StickyNote, Sparkles, ExternalLink } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { relativeTime, formatDate, formatDateTime } from '@/utils/formatters';
import { Badge } from '../ui/Badge';

const iconMap = {
  Email: Mail,
  Chat: MessageSquare,
  Ticket: Ticket,
  Meeting: Video,
  'Phone Call': Phone,
  'Internal Note': StickyNote,
};

const typeColorMap = {
  Email: 'indigo',
  Chat: 'violet',
  Ticket: 'amber',
  Meeting: 'emerald',
  'Phone Call': 'slate',
  'Internal Note': 'slate',
};

export function CommunicationEntry({ comm, isSummarizing, onEdit, onDelete, onResolveFollowUp, onSummarize }) {
  const { isDark } = useTheme();
  const [showOriginal, setShowOriginal] = useState(false);
  const [rawEmail, setRawEmail] = useState(null);
  const [loadingRaw, setLoadingRaw] = useState(false);
  const [rawError, setRawError] = useState('');
  const Icon = iconMap[comm.type] || Mail;
  const color = typeColorMap[comm.type] || 'slate';

  const hasHubSpotId = /\[HS-\d+\]/.test(comm.summary || '');

  const handleFetchRawHubSpot = async () => {
    if (rawEmail) {
      setRawEmail(null);
      return;
    }
    setLoadingRaw(true);
    setRawError('');
    try {
      const res = await api.get(`/communications/${comm.id}/raw`);
      setRawEmail(res);
    } catch (err) {
      setRawError(err?.message || 'Failed to fetch raw email from HubSpot');
    } finally {
      setLoadingRaw(false);
    }
  };

  const cleanSummary = (comm.summary || '')
    .replace(/^\[HS-\d+\]\s*/, '')
    .replace(/(?:^|\n)\s*Here is a summary[^\n:]*:\s*\n*/gi, '\n\n')
    .replace(/\n*Let me know if you['’]d like me to summarize[^\n]*$/gi, '')
    .replace(/\n_{4,}[\s\S]*$/m, '')
    .replace(/\n--\s*\n[\s\S]*$/m, '')
    .replace(/\nTo stop receiving these emails,[\s\S]*$/i, '')
    .replace(/\nLet's Connect on LinkedIn![\s\S]*$/i, '')
    .replace(/\nFrom:\s*[^\n]+\nSent:\s*[^\n]+[\s\S]*$/i, '')
    .replace(/\nOn\s+(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[^\n]{10,120}wrote:\s*\n[\s\S]*$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return (
    <div className={`
      relative flex items-start gap-3 p-3 rounded-lg transition-colors group
      ${isDark ? 'hover:bg-surface-800/50' : 'hover:bg-surface-50'}
    `}>
      {/* Icon dot */}
      <div className={`
        relative z-10 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0
        ${isDark ? 'bg-surface-800 border border-surface-700' : 'bg-white border border-surface-200 shadow-sm'}
      `}>
        <Icon className={`w-3.5 h-3.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge color={color} size="xs">{comm.type}</Badge>
          
          {Boolean(comm.follow_up_required) && !comm.follow_up_completed && (
            <>
              <span className="flex items-center gap-1 text-[10px] text-warning bg-warning/10 px-1.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-warning animate-pulse" />
                Follow-up needed
              </span>
              <button 
                onClick={onResolveFollowUp}
                className="text-[10px] text-surface-500 hover:text-healthy transition-colors border border-surface-600 hover:border-healthy px-2 py-0.5 rounded-md flex items-center gap-1 cursor-pointer"
              >
                <svg className="w-3 h-3" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                Mark as Done
              </button>
            </>
          )}

          {Boolean(comm.follow_up_required) && Boolean(comm.follow_up_completed) && (
            <span className="flex items-center gap-1 text-[10px] text-healthy bg-healthy/10 px-1.5 py-0.5 rounded-full">
              <svg className="w-3 h-3" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              Done
            </span>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className={`text-xs font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`} title={formatDateTime(comm.date || comm.created_at)}>
              {formatDate(comm.date || comm.created_at)}
            </span>
            <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
              <button 
                onClick={onSummarize} 
                disabled={isSummarizing}
                title={isSummarizing ? "Summarizing..." : "AI Summarize"} 
                className={`p-1 rounded bg-surface-900/50 hover:bg-primary-600 text-surface-300 hover:text-white ${isSummarizing ? 'animate-pulse opacity-75' : ''}`}
              >
                {isSummarizing ? (
                  <svg className="w-3.5 h-3.5 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><path d="M8 10h.01"></path><path d="M12 10h.01"></path><path d="M16 10h.01"></path></svg>
                )}
              </button>
              <button onClick={onEdit} className={`p-1 rounded bg-surface-900/50 hover:bg-surface-900 text-surface-300 hover:text-white`}>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              </button>
              <button onClick={onDelete} className={`p-1 rounded bg-surface-900/50 hover:bg-danger text-surface-300 hover:text-white`}>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
              </button>
            </div>
          </div>
        </div>

        {comm.ai_summary && (
          <div className={`mt-2 p-3 rounded-xl border text-xs shadow-xs ${
            isDark ? 'bg-primary-950/40 border-primary-500/30 text-surface-200' : 'bg-primary-50/80 border-primary-200 text-surface-800'
          }`}>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-primary-500/20">
              <span className="font-semibold flex items-center gap-1.5 text-primary-400">
                <Sparkles className="w-3.5 h-3.5" /> AI Summary & Context
              </span>
              <button 
                type="button"
                onClick={() => setShowOriginal(!showOriginal)} 
                className="text-[11px] underline text-primary-400/90 hover:text-primary-300 cursor-pointer"
              >
                {showOriginal ? 'Hide Full Content' : 'View Full Content'}
              </button>
            </div>
            <div className="space-y-2 leading-relaxed font-sans text-xs sm:text-sm">
              {comm.ai_summary.split('\n').filter(Boolean).map((line, idx) => {
                if (line.startsWith('👤') || line.startsWith('🤝') || line.startsWith('🎫')) {
                  return (
                    <div key={idx} className="font-semibold text-xs text-primary-300 pb-0.5">
                      {line}
                    </div>
                  );
                }
                const isBullet = line.startsWith('•');
                if (isBullet) {
                  const [label, ...rest] = line.slice(1).split(':');
                  if (rest.length > 0) {
                    return (
                      <div key={idx} className="flex items-start gap-1.5 text-xs">
                        <span className="text-primary-400 font-medium shrink-0">• {label.trim()}:</span>
                        <span className={isDark ? 'text-surface-200' : 'text-surface-800'}>{rest.join(':').trim()}</span>
                      </div>
                    );
                  }
                }
                return (
                  <p key={idx} className={`leading-relaxed text-xs sm:text-sm ${isDark ? 'text-surface-100' : 'text-surface-800'}`}>
                    {line}
                  </p>
                );
              })}
            </div>
          </div>
        )}

        {(!comm.ai_summary || showOriginal) && (
          <p className={`text-sm mt-1 whitespace-pre-wrap break-words ${isDark ? 'text-surface-200' : 'text-surface-700'} ${comm.follow_up_completed ? 'line-through opacity-60' : ''}`}>
            {cleanSummary}
          </p>
        )}

        {hasHubSpotId && (
          <div className="mt-2">
            <button
              type="button"
              onClick={handleFetchRawHubSpot}
              disabled={loadingRaw}
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                isDark
                  ? 'border-surface-700 text-surface-300 hover:bg-surface-800 hover:text-white'
                  : 'border-surface-200 text-surface-600 hover:bg-surface-100 hover:text-surface-900'
              }`}
            >
              <ExternalLink className="w-3 h-3" />
              {loadingRaw ? 'Fetching raw email...' : rawEmail ? 'Hide Raw HubSpot Email' : 'View Raw Email (HubSpot)'}
            </button>
            {rawError && (
              <p className="text-[11px] text-rose-400 mt-1">{rawError}</p>
            )}
            {rawEmail && (
              <div className={`mt-2 p-2.5 rounded-lg border text-xs whitespace-pre-wrap break-words font-mono ${
                isDark ? 'bg-surface-950/70 border-surface-700 text-surface-300' : 'bg-surface-50 border-surface-200 text-surface-700'
              }`}>
                {rawEmail.from && <div><strong>From:</strong> {rawEmail.from}</div>}
                {rawEmail.to && <div><strong>To:</strong> {rawEmail.to}</div>}
                {rawEmail.subject && <div className="mb-1.5"><strong>Subject:</strong> {rawEmail.subject}</div>}
                {rawEmail.rawBody}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
