'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Plus, Ticket, Bug, CheckCircle, Calendar, Edit2, RefreshCw, Trash2, Flame } from 'lucide-react';
import { relativeTime, formatDate, formatDateShort } from '@/utils/formatters';
import { TicketForm } from './TicketForm';
import { useAlertModal } from '@/context/AlertModalContext';

export function TicketsList({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const { showConfirm } = useAlertModal();
  const [tickets, setTickets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editTicket, setEditTicket] = useState(null);
  const [editingTitleId, setEditingTitleId] = useState(null);
  const [editTitleValue, setEditTitleValue] = useState("");
  const [criticalOnly, setCriticalOnly] = useState(false);

  const isBilling = (t) => {
    if (t.ticket_type === 'Billing') return true;
    const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
    const billingKeywords = ['invoice', 'quote to invoice', 'billing', 'subscription', 'payment', 'refund', 'contract id', 'credit card', 'purchase order', 'cancellation', 'pricing', 'cpq', 'ar extension'];
    return billingKeywords.some(k => text.includes(k));
  };

  const isMeetingOrActivity = (t) => {
    if (t.ticket_type === 'Meeting') return true;
    const text = `${t.title || ''} ${t.description || ''}`.toLowerCase();
    const meetingKeywords = [
      'meeting',
      '[meeting]',
      'client call',
      'overview of new',
      'features and enhancements',
      'feature resources',
      'quick sync',
      'quick connect',
      'training enablement',
      'csm introduction',
      'account transition',
      'discussion & next steps'
    ];
    return meetingKeywords.some(k => text.includes(k));
  };

  const fetchTickets = () => {
    setIsLoading(true);
    api.get(`/clients/${clientId}/tickets`)
      .then(data => {
        // Strictly exclude payment/billing tickets (Payments tab) and meetings/walkthroughs (Activity Logs)
        const filtered = (data || []).filter(t => !isBilling(t) && !isMeetingOrActivity(t));
        setTickets(filtered);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchTickets();
  }, [clientId]);

  const handleMarkResolved = async (ticket) => {
    try {
      await api.put(`/tickets/${ticket.id}`, { status: 'Resolved' });
      fetchTickets();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to resolve ticket:', err);
    }
  };
  const handleStatusChange = async (ticket, newStatus) => {
    try {
      await api.put(`/tickets/${ticket.id}`, { status: newStatus });
      fetchTickets();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to update ticket status:', err);
    }
  };

  const handleToggleCritical = async (ticket) => {
    const nextCritical = !Boolean(ticket.is_critical);
    setTickets(prev => prev.map(t => (t.id === ticket.id ? { ...t, is_critical: nextCritical } : t)));
    try {
      await api.put(`/tickets/${ticket.id}`, { is_critical: nextCritical });
      onUpdate?.();
    } catch (err) {
      console.error('Failed to update critical status:', err);
      fetchTickets();
    }
  };

  const handleTitleSave = async (ticket) => {
    if (editTitleValue.trim() && editTitleValue !== ticket.title) {
      try {
        await api.put(`/tickets/${ticket.id}`, { title: editTitleValue.trim() });
        fetchTickets();
        onUpdate?.();
      } catch (err) {
        console.error('Failed to update ticket title:', err);
      }
    }
    setEditingTitleId(null);
  };

  const handleDeleteTicket = async (ticket) => {
    const confirmed = await showConfirm({
      title: 'Delete Ticket Permanently',
      message: `Delete "${ticket.title}"? This ticket will stay removed and will not return on sync.`,
      confirmText: 'Delete Ticket',
      variant: 'error',
    });
    if (!confirmed) return;
    try {
      await api.delete(`/tickets/${ticket.id}`);
      setTickets(prev => prev.filter(t => t.id !== ticket.id));
      onUpdate?.();
    } catch (err) {
      console.error('Failed to delete ticket:', err);
    }
  };

  const cleanTicketId = (id) => {
    if (!id) return '';
    return String(id).replace(/^(qp_|hs_)/i, '').trim();
  };

  const getDisplayDescription = (ticket) => {
    const rawId = cleanTicketId(ticket.external_id);
    let desc = (ticket.description || '').trim();

    // Clean any 'qp_' or 'hs_' from description text
    desc = desc.replace(/(?:qp_|hs_)(\d+)/gi, '$1');
    desc = desc.replace(/Ticket ID:\s*(?:qp_|hs_)/gi, 'Ticket ID: ');

    // If description is identical to title, do not repeat the title! Just show Ticket ID
    if (desc.toLowerCase() === (ticket.title || '').trim().toLowerCase()) {
      return rawId ? `Ticket ID: ${rawId}` : '';
    }

    if (rawId) {
      const lower = desc.toLowerCase();
      const hasId = lower.includes(`ticket id: ${rawId.toLowerCase()}`) || 
                    lower.includes(`ticket #${rawId.toLowerCase()}`) || 
                    lower.includes(`ticket id ${rawId.toLowerCase()}`) ||
                    desc === `Ticket ID: ${rawId}`;
      if (!hasId) {
        if (!lower.includes('ticket id')) {
          desc = desc ? `Ticket ID: ${rawId} | ${desc}` : `Ticket ID: ${rawId}`;
        }
      }
    }
    return desc || (rawId ? `Ticket ID: ${rawId}` : 'No description provided.');
  };

  const renderTicket = (ticket) => {
    const isHubSpot = ticket.external_id?.startsWith('hs_') || 
                      ticket.title?.toLowerCase().includes('hubspot') || 
                      ticket.description?.includes('HubSpot');

    return (
      <div
        key={ticket.id}
        className={`p-4 rounded-xl flex items-start gap-4 transition-colors ticket_item group relative ${
          isDark ? 'bg-surface-800/50 hover:bg-surface-800' : 'bg-surface-50 hover:bg-surface-100'
        }`}
      >
        <div className={`p-2 rounded-lg ${isDark ? 'bg-surface-700' : 'bg-white'}`}>
          {ticket.ticket_type === 'Bug' ? <Bug className="w-5 h-5 text-rose-500" /> : <Ticket className="w-5 h-5 text-primary-500" />}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 pr-4">
              {editingTitleId === ticket.id ? (
                <input
                  type="text"
                  autoFocus
                  value={editTitleValue}
                  onChange={(e) => setEditTitleValue(e.target.value)}
                  onBlur={() => handleTitleSave(ticket)}
                  onKeyDown={(e) => e.key === 'Enter' && handleTitleSave(ticket)}
                  className={`w-full px-2 py-1 text-sm font-medium rounded border focus:outline-none focus:ring-1 ${
                    isDark ? 'bg-surface-900 border-surface-600 focus:ring-primary-500 text-surface-50' : 'bg-white border-surface-300 focus:ring-primary-500 text-surface-900'
                  }`}
                />
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className={`font-medium ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                    {ticket.title}
                  </h3>
                  {isHubSpot && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-500/10 text-orange-500 border border-orange-500/20">
                      HubSpot
                    </span>
                  )}
                  {ticket.ticket_type === 'Bug' && (
                    <button
                      type="button"
                      onClick={() => handleToggleCritical(ticket)}
                      title={ticket.is_critical ? 'Unmark as Critical Bug' : 'Mark Bug as Critical'}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                        ticket.is_critical
                          ? 'bg-rose-600 text-white border-rose-500 hover:bg-rose-500'
                          : isDark
                            ? 'bg-surface-900 border-surface-700 text-surface-400 hover:text-rose-300 hover:border-rose-500/50'
                            : 'bg-white border-surface-200 text-surface-500 hover:text-rose-600 hover:border-rose-400'
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>{ticket.is_critical ? 'Critical Bug' : 'Mark Critical'}</span>
                    </button>
                  )}
                </div>
              )}
              <p className={`text-sm mt-1 line-clamp-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {getDisplayDescription(ticket)}
              </p>
              {ticket.client_reply && (
                <div className={`mt-3 p-3 rounded text-sm italic border-l-2 ${isDark ? 'bg-surface-900/50 border-surface-600 text-surface-300' : 'bg-surface-100 border-surface-300 text-surface-600'}`}>
                  "{ticket.client_reply}"
                </div>
              )}
            </div>
            <div className="flex flex-col items-end gap-2 flex-shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTitleId(ticket.id);
                    setEditTitleValue(ticket.title);
                  }}
                  className={`opacity-0 group-hover:opacity-100 p-1.5 rounded-lg border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-surface-800/90 hover:bg-surface-700 text-surface-400 hover:text-white border-surface-700'
                      : 'bg-white hover:bg-surface-100 text-surface-500 hover:text-surface-900 border-surface-200 shadow-xs'
                  }`}
                  title="Edit Subject"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteTicket(ticket)}
                  className={`opacity-0 group-hover:opacity-100 p-1.5 rounded-lg border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-surface-800/90 hover:bg-rose-600/80 text-surface-400 hover:text-white border-surface-700'
                      : 'bg-white hover:bg-rose-500 text-surface-500 hover:text-white border-surface-200 shadow-xs'
                  }`}
                  title="Delete Ticket (won't return on sync)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <select
                  value={ticket.status}
                  onChange={(e) => handleStatusChange(ticket, e.target.value)}
                  className={`
                    appearance-none pl-2.5 pr-6 py-0.5 text-xs font-medium rounded-md border cursor-pointer outline-none transition-colors
                    ${ticket.status === 'Open' ? 'bg-rose-500/20 text-rose-500 border-rose-500/30' : 
                      ticket.status === 'Resolved' || ticket.status === 'Closed' ? 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30' : 
                      'bg-amber-500/20 text-amber-500 border-amber-500/30'}
                  `}
                >
                  <option value="Open" className={isDark ? "bg-surface-800 text-surface-200" : "bg-white text-surface-800"}>Open</option>
                  <option value="In Progress" className={isDark ? "bg-surface-800 text-surface-200" : "bg-white text-surface-800"}>In Progress</option>
                  <option value="Resolved" className={isDark ? "bg-surface-800 text-surface-200" : "bg-white text-surface-800"}>Resolved</option>
                  <option value="Closed" className={isDark ? "bg-surface-800 text-surface-200" : "bg-white text-surface-800"}>Closed</option>
                </select>
              </div>
              <span className={`text-xs font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`} title={relativeTime(ticket.created_at)}>
                {formatDate(ticket.created_at)}
              </span>
              {ticket.eta && (
                <span className={`text-[10px] font-medium flex items-center gap-1 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                  <Calendar className="w-3 h-3" /> ETA: {formatDateShort(ticket.eta)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const bugs = tickets.filter(t => t.ticket_type === 'Bug');
  const criticalBugsCount = bugs.filter(t => Boolean(t.is_critical)).length;
  const visibleBugs = criticalOnly ? bugs.filter(t => Boolean(t.is_critical)) : bugs;
  const supports = tickets.filter(t => t.ticket_type !== 'Bug');

  return (
    <div className="p-6 space-y-6 tickets_list_container">
      {/* Top Header with Refresh Action */}
      <div className="flex items-center justify-between pb-3 border-b border-surface-200 dark:border-surface-800">
        <div>
          <h2 className={`text-base font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>Support Activity</h2>
          <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            {bugs.length} bug report{bugs.length === 1 ? '' : 's'} ({criticalBugsCount} critical) · {supports.length} support ticket{supports.length === 1 ? '' : 's'}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          loading={isLoading}
          onClick={fetchTickets}
          className="text-xs"
        >
          Refresh Tickets
        </Button>
      </div>

      {/* Bug Reports Section */}
      <div className="bugs_section">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <h3 className={`text-sm font-semibold flex items-center gap-2 ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            <Bug className="w-4 h-4 text-rose-500" />
            Bug Reports ({visibleBugs.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCriticalOnly(false)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                !criticalOnly
                  ? 'bg-primary-600 text-white border-primary-500'
                  : isDark ? 'bg-surface-800 border-surface-700 text-surface-400' : 'bg-white border-surface-200 text-surface-600'
              }`}
            >
              All Bugs ({bugs.length})
            </button>
            <button
              type="button"
              onClick={() => setCriticalOnly(true)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                criticalOnly
                  ? 'bg-rose-600 text-white border-rose-500'
                  : isDark ? 'bg-surface-800 border-surface-700 text-rose-300' : 'bg-white border-surface-200 text-rose-600'
              }`}
            >
              <Flame className="w-3 h-3" />
              Critical Bugs ({criticalBugsCount})
            </button>
          </div>
        </div>
        <div className="space-y-3 bugs_container">
          {isLoading ? (
            <div className={`p-4 rounded-xl border animate-pulse ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-surface-100 border-surface-200'}`}>
              <div className="w-48 h-4 rounded bg-surface-700/30 mb-2" />
              <div className="w-24 h-3 rounded bg-surface-700/20" />
            </div>
          ) : visibleBugs.length === 0 ? (
            <div className={`text-center py-6 border-2 border-dashed rounded-xl ${isDark ? 'border-surface-800 text-surface-500' : 'border-surface-200 text-surface-400'}`}>
              <p className="text-sm">{criticalOnly ? 'No critical bugs marked for this client.' : 'No bug reports found.'}</p>
            </div>
          ) : (
            visibleBugs.map(renderTicket)
          )}
        </div>
      </div>

      {/* Support Tickets Section */}
      <div className="support_tickets_section">
        <div className="flex items-center justify-between mb-3">
          <h3 className={`text-sm font-semibold flex items-center gap-2 ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            <Ticket className="w-4 h-4 text-primary-500" />
            Support Tickets ({supports.length})
          </h3>
        </div>
        <div className="space-y-3 support_tickets_container">
          {isLoading ? (
            <div className={`p-4 rounded-xl border animate-pulse ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-surface-100 border-surface-200'}`}>
              <div className="w-48 h-4 rounded bg-surface-700/30 mb-2" />
              <div className="w-24 h-3 rounded bg-surface-700/20" />
            </div>
          ) : supports.length === 0 ? (
            <div className={`text-center py-8 border-2 border-dashed rounded-xl ${isDark ? 'border-surface-800 text-surface-500' : 'border-surface-200 text-surface-400'}`}>
              <p className="text-sm">No support tickets found.</p>
            </div>
          ) : (
            supports.map(renderTicket)
          )}
        </div>
      </div>
    </div>
  );
}
