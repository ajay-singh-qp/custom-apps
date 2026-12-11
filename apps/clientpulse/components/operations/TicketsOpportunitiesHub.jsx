'use client';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { api } from '@/api/client';
import { useTheme } from '@/hooks/useTheme';
import { useAlertModal } from '@/context/AlertModalContext';
import { formatDate, formatCurrency } from '@/utils/formatters';
import {
  Ticket,
  Bug,
  TrendingUp,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Search,
  RefreshCw,
  Trash2,
  ExternalLink,
  Users,
  Globe,
  DollarSign,
  Filter,
  Flame
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function TicketsOpportunitiesHub() {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { showConfirm } = useAlertModal();

  const [activeTab, setActiveTab] = useState('tickets'); // 'tickets' | 'opportunities'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [ticketStatusFilter, setTicketStatusFilter] = useState('all'); // all | Open | In Progress | Resolved | Closed | Bug
  const [oppOutcomeFilter, setOppOutcomeFilter] = useState('all'); // all | In Pipeline | Pitched | Won | Lost
  const [csmFilter, setCsmFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations');
      setData(res);
    } catch (err) {
      console.error('Failed to load operations hub:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTicketStatusChange = async (ticket, nextStatus) => {
    try {
      await api.put(`/tickets/${ticket.id}`, { status: nextStatus });
      await loadData();
    } catch (err) {
      console.error('Failed to update ticket status:', err);
    }
  };

  const handleToggleCritical = async (ticket) => {
    const nextCritical = !Boolean(ticket.is_critical);
    setData(prev => {
      if (!prev) return prev;
      const updatedTickets = (prev.tickets || []).map(t =>
        t.id === ticket.id ? { ...t, is_critical: nextCritical } : t
      );
      return {
        ...prev,
        tickets: updatedTickets,
        ticketStats: {
          ...(prev.ticketStats || {}),
          criticalBugs: updatedTickets.filter(t => t.ticket_type === 'Bug' && Boolean(t.is_critical)).length,
          openCriticalBugs: updatedTickets.filter(t => t.ticket_type === 'Bug' && Boolean(t.is_critical) && !['Resolved', 'Closed'].includes(t.status)).length,
        }
      };
    });
    try {
      await api.put(`/tickets/${ticket.id}`, { is_critical: nextCritical });
      await loadData();
    } catch (err) {
      console.error('Failed to toggle critical bug flag:', err);
      await loadData();
    }
  };

  const handleDeleteTicket = async (ticket) => {
    const ok = await showConfirm({
      title: 'Delete Ticket Permanently',
      message: `Remove "${ticket.title}" (${ticket.client_name})? It will stay deleted and won't come back on sync.`,
      confirmText: 'Delete Ticket',
      variant: 'error',
    });
    if (!ok) return;
    try {
      await api.delete(`/tickets/${ticket.id}`);
      await loadData();
    } catch (err) {
      console.error('Failed to delete ticket:', err);
    }
  };

  const handleDealOutcomeChange = async (deal, nextOutcome) => {
    try {
      await api.put(`/deals/${deal.id}`, { outcome: nextOutcome });
      await loadData();
    } catch (err) {
      console.error('Failed to update opportunity outcome:', err);
    }
  };

  const handleDeleteDeal = async (deal) => {
    const ok = await showConfirm({
      title: 'Delete Opportunity',
      message: `Delete expansion deal "${deal.name}" (${deal.client_name})?`,
      confirmText: 'Delete',
      variant: 'error',
    });
    if (!ok) return;
    try {
      await api.delete(`/deals/${deal.id}`);
      await loadData();
    } catch (err) {
      console.error('Failed to delete deal:', err);
    }
  };

  const tickets = data?.tickets || [];
  const opportunities = data?.opportunities || [];
  const csmBreakdown = data?.csmBreakdown || [];

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter(t => {
      if (ticketStatusFilter === 'Critical' && !(t.ticket_type === 'Bug' && Boolean(t.is_critical))) return false;
      if (ticketStatusFilter === 'Bug' && t.ticket_type !== 'Bug') return false;
      if (ticketStatusFilter === 'Annoyance' && t.ticket_type !== 'Annoyance') return false;
      if (['Open', 'In Progress', 'Resolved', 'Closed'].includes(ticketStatusFilter) && t.status !== ticketStatusFilter) return false;
      if (csmFilter !== 'all' && String(t.csm_id || 'unassigned') !== String(csmFilter)) return false;
      if (regionFilter !== 'all' && t.region !== regionFilter) return false;
      if (q) {
        const hay = `${t.title || ''} ${t.description || ''} ${t.client_name || ''} ${t.csm_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, ticketStatusFilter, csmFilter, regionFilter, search]);

  const filteredOpportunities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return opportunities.filter(d => {
      if (oppOutcomeFilter !== 'all' && d.outcome !== oppOutcomeFilter) return false;
      if (csmFilter !== 'all' && String(d.csm_id || 'unassigned') !== String(csmFilter)) return false;
      if (regionFilter !== 'all' && d.region !== regionFilter) return false;
      if (q) {
        const hay = `${d.name || ''} ${d.description || ''} ${d.client_name || ''} ${d.csm_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [opportunities, oppOutcomeFilter, csmFilter, regionFilter, search]);

  const cardBg = isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200 shadow-xs';
  const subCardBg = isDark ? 'bg-surface-850 border-surface-800' : 'bg-surface-50 border-surface-200';
  const showCsmControls = data?.scope === 'team' || data?.scope === 'global';

  const tStats = data?.ticketStats || {};
  const oStats = data?.opportunityStats || {};

  const KpiCard = ({ label, value, sub, icon: Icon, active, tone, onClick }) => {
    const toneRing = {
      primary: active ? 'border-primary-500 bg-primary-500/15 ring-1 ring-primary-500/40' : `${cardBg} hover:border-primary-500/40`,
      rose: active ? 'border-rose-500 bg-rose-500/15 ring-1 ring-rose-500/40' : `${cardBg} hover:border-rose-500/40`,
      amber: active ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40' : `${cardBg} hover:border-amber-500/40`,
      emerald: active ? 'border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500/40' : `${cardBg} hover:border-emerald-500/40`,
      slate: active ? 'border-surface-500 bg-surface-500/15 ring-1 ring-surface-500/40' : `${cardBg} hover:border-surface-500/40`,
    }[tone || 'primary'];

    return (
      <button
        type="button"
        onClick={onClick}
        className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${toneRing}`}
      >
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider opacity-75 mb-1.5">
          <span>{label}</span>
          {Icon && <Icon className="w-4 h-4" />}
        </div>
        <div className="text-2xl font-extrabold">{value}</div>
        {sub && <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{sub}</div>}
      </button>
    );
  };

  return (
    <div id="operations_hub_root" className="p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className={`text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
              Bugs &amp; Opportunities Hub
            </h1>
            {data?.scopeLabel && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary-500/15 text-primary-400 border border-primary-500/30">
                {data.scopeLabel}
              </span>
            )}
          </div>
          <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Unified tracking for Bug &amp; Annoyance tickets and expansion opportunities scoped by your role (general support tickets excluded).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className={`inline-flex p-1 rounded-xl border ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-surface-100 border-surface-200'}`}>
            <button
              id="hub_tab_tickets"
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'tickets'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Bug className="w-3.5 h-3.5" />
              <span>Bugs &amp; Annoyances</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'tickets' ? 'bg-white/20 text-white' : 'bg-surface-700/40'}`}>
                {tStats.total ?? 0}
              </span>
            </button>
            <button
              id="hub_tab_opportunities"
              type="button"
              onClick={() => setActiveTab('opportunities')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'opportunities'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Opportunities</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${activeTab === 'opportunities' ? 'bg-white/20 text-white' : 'bg-surface-700/40'}`}>
                {oStats.total ?? 0}
              </span>
            </button>
          </div>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={loadData}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Interactive KPI Filter Cards */}
      {activeTab === 'tickets' ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <KpiCard
            label="All Bugs & Annoyances"
            value={tStats.total ?? 0}
            sub={`${tStats.openBugs ?? 0} currently open`}
            icon={Bug}
            tone="primary"
            active={ticketStatusFilter === 'all'}
            onClick={() => setTicketStatusFilter('all')}
          />
          <KpiCard
            label="Critical Bugs"
            value={tStats.criticalBugs ?? 0}
            sub={`${tStats.openCriticalBugs ?? 0} currently open`}
            icon={Flame}
            tone="rose"
            active={ticketStatusFilter === 'Critical'}
            onClick={() => setTicketStatusFilter(prev => prev === 'Critical' ? 'all' : 'Critical')}
          />
          <KpiCard
            label="Open"
            value={tStats.open ?? 0}
            sub="Needs attention"
            icon={AlertCircle}
            tone="rose"
            active={ticketStatusFilter === 'Open'}
            onClick={() => setTicketStatusFilter(prev => prev === 'Open' ? 'all' : 'Open')}
          />
          <KpiCard
            label="In Progress"
            value={tStats.inProgress ?? 0}
            sub="Active investigation"
            icon={Clock}
            tone="amber"
            active={ticketStatusFilter === 'In Progress'}
            onClick={() => setTicketStatusFilter(prev => prev === 'In Progress' ? 'all' : 'In Progress')}
          />
          <KpiCard
            label="Resolved"
            value={tStats.resolved ?? 0}
            sub="Patched / resolved"
            icon={CheckCircle2}
            tone="emerald"
            active={ticketStatusFilter === 'Resolved'}
            onClick={() => setTicketStatusFilter(prev => prev === 'Resolved' ? 'all' : 'Resolved')}
          />
          <KpiCard
            label="Closed"
            value={tStats.closed ?? 0}
            sub="Completed"
            icon={XCircle}
            tone="slate"
            active={ticketStatusFilter === 'Closed'}
            onClick={() => setTicketStatusFilter(prev => prev === 'Closed' ? 'all' : 'Closed')}
          />
          <KpiCard
            label="Annoyances"
            value={tStats.annoyances ?? 0}
            sub={`${tStats.bugs ?? 0} bug reports`}
            icon={Ticket}
            tone="amber"
            active={ticketStatusFilter === 'Annoyance'}
            onClick={() => setTicketStatusFilter(prev => prev === 'Annoyance' ? 'all' : 'Annoyance')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <KpiCard
            label="All Opportunities"
            value={oStats.total ?? 0}
            sub={`${formatCurrency((oStats.pipelineArr || 0) + (oStats.wonArr || 0))} total`}
            icon={TrendingUp}
            tone="primary"
            active={oppOutcomeFilter === 'all'}
            onClick={() => setOppOutcomeFilter('all')}
          />
          <KpiCard
            label="In Pipeline"
            value={oStats.inPipeline ?? 0}
            sub={`${formatCurrency(opportunities.filter(d => d.outcome === 'In Pipeline').reduce((s, d) => s + Number(d.amount || 0), 0))}`}
            icon={Clock}
            tone="amber"
            active={oppOutcomeFilter === 'In Pipeline'}
            onClick={() => setOppOutcomeFilter(prev => prev === 'In Pipeline' ? 'all' : 'In Pipeline')}
          />
          <KpiCard
            label="Pitched"
            value={oStats.pitched ?? 0}
            sub={`${formatCurrency(opportunities.filter(d => d.outcome === 'Pitched').reduce((s, d) => s + Number(d.amount || 0), 0))}`}
            icon={DollarSign}
            tone="primary"
            active={oppOutcomeFilter === 'Pitched'}
            onClick={() => setOppOutcomeFilter(prev => prev === 'Pitched' ? 'all' : 'Pitched')}
          />
          <KpiCard
            label="Won Deals"
            value={oStats.won ?? 0}
            sub={`${formatCurrency(oStats.wonArr || 0)} won ARR`}
            icon={CheckCircle2}
            tone="emerald"
            active={oppOutcomeFilter === 'Won'}
            onClick={() => setOppOutcomeFilter(prev => prev === 'Won' ? 'all' : 'Won')}
          />
          <KpiCard
            label="Lost"
            value={oStats.lost ?? 0}
            sub="Closed lost"
            icon={XCircle}
            tone="slate"
            active={oppOutcomeFilter === 'Lost'}
            onClick={() => setOppOutcomeFilter(prev => prev === 'Lost' ? 'all' : 'Lost')}
          />
        </div>
      )}

      {/* Team / CSM Interactive Breakdown (TL & Manager Global View) */}
      {showCsmControls && csmBreakdown.length > 0 && (
        <div className={`p-4 rounded-2xl border ${cardBg}`}>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 opacity-80">
              <Users className="w-3.5 h-3.5 text-primary-400" />
              {data?.scope === 'team' ? 'Team Member Breakdown' : 'CSM Breakdown'}
            </span>
            {csmFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setCsmFilter('all')}
                className="text-[11px] font-semibold text-primary-400 hover:underline cursor-pointer"
              >
                Show All CSMs
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {csmBreakdown.map(csm => {
              const isSelected = String(csmFilter) === String(csm.id);
              return (
                <button
                  key={csm.id}
                  type="button"
                  onClick={() => setCsmFilter(prev => String(prev) === String(csm.id) ? 'all' : String(csm.id))}
                  className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                      : `${subCardBg} hover:border-primary-500/40`
                  }`}
                >
                  <span className="font-semibold">{csm.name}</span>
                  {activeTab === 'tickets' ? (
                    <span className="text-[10px] opacity-85">
                      {csm.openTickets} open · {csm.bugsCount} bugs
                    </span>
                  ) : (
                    <span className="text-[10px] opacity-85">
                      {csm.totalOpportunities} deals · {formatCurrency(csm.pipelineArr + csm.wonArr)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search & Region Filter Toolbar */}
      <div className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${cardBg}`}>
        <div className="flex items-center gap-2 flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-surface-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={activeTab === 'tickets' ? 'Search bug or annoyance subject, client, CSM...' : 'Search deal name, client, CSM...'}
            className={`w-full bg-transparent text-xs outline-none ${isDark ? 'text-white placeholder:text-surface-500' : 'text-surface-900 placeholder:text-surface-400'}`}
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === 'tickets' && (
            <button
              id="hub_critical_bugs_filter_btn"
              type="button"
              onClick={() => setTicketStatusFilter(prev => prev === 'Critical' ? 'all' : 'Critical')}
              className={`text-xs px-3 py-1.5 rounded-xl border font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                ticketStatusFilter === 'Critical'
                  ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                  : isDark
                    ? 'bg-surface-800 border-surface-700 text-rose-300 hover:border-rose-500/50'
                    : 'bg-white border-surface-200 text-rose-600 hover:border-rose-400'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Critical Bugs ({tStats.criticalBugs ?? 0})</span>
            </button>
          )}
          <Filter className="w-3.5 h-3.5 text-surface-400" />
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className={`text-xs px-3 py-1.5 rounded-xl border outline-none cursor-pointer ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          >
            <option value="all">All Regions</option>
            <option value="US">US</option>
            <option value="Canada">Canada</option>
            <option value="EU Region">EU Region</option>
            <option value="AMEA">AMEA</option>
          </select>
          {(search || regionFilter !== 'all' || csmFilter !== 'all' || ticketStatusFilter !== 'all' || oppOutcomeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRegionFilter('all');
                setCsmFilter('all');
                setTicketStatusFilter('all');
                setOppOutcomeFilter('all');
              }}
              className="text-xs px-2.5 py-1.5 rounded-xl border border-primary-500/30 text-primary-400 hover:bg-primary-500/10 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Table */}
      <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
        <div className="overflow-x-auto max-h-[600px] custom-scrollbar">
          {loading && !data ? (
            <div className="p-8 text-center text-xs opacity-60">Loading {activeTab}...</div>
          ) : activeTab === 'tickets' ? (
            filteredTickets.length === 0 ? (
              <div className="p-10 text-center text-sm opacity-60">No matching tickets found.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/95 border-b border-surface-800' : 'bg-surface-50 border-b border-surface-200'}`}>
                  <tr>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Client</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Ticket / Bug</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Type</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">CSM</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Region</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Status</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Created</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-surface-800' : 'divide-surface-200'}`}>
                  {filteredTickets.map(ticket => (
                    <tr
                      key={ticket.id}
                      className={`${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'} ${
                        ticket.is_critical ? 'bg-rose-500/[0.04]' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/client/${ticket.client_id}`)}
                          className="text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>{ticket.client_name}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </button>
                      </td>
                      <td className="px-3 py-3 max-w-md">
                        <div className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>{ticket.title}</div>
                        {ticket.description && ticket.description !== ticket.title && (
                          <div className="text-[11px] opacity-70 truncate max-w-sm">{ticket.description}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            ticket.ticket_type === 'Bug'
                              ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                              : ticket.ticket_type === 'Annoyance'
                                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                          }`}>
                            {ticket.ticket_type || 'Bug'}
                          </span>
                          {ticket.ticket_type === 'Bug' && (
                            <button
                              type="button"
                              onClick={() => handleToggleCritical(ticket)}
                              title={ticket.is_critical ? 'Unmark as Critical Bug' : 'Mark Bug as Critical'}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                ticket.is_critical
                                  ? 'bg-rose-600 text-white border-rose-500 shadow-xs hover:bg-rose-500'
                                  : isDark
                                    ? 'bg-surface-800 border-surface-700 text-surface-400 hover:text-rose-300 hover:border-rose-500/50'
                                    : 'bg-white border-surface-200 text-surface-500 hover:text-rose-600 hover:border-rose-400'
                              }`}
                            >
                              <Flame className="w-3 h-3" />
                              <span>{ticket.is_critical ? 'Critical' : 'Mark Critical'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap opacity-85">{ticket.csm_name}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
                          <Globe className="w-3 h-3" /> {ticket.region}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <select
                          value={ticket.status || 'Open'}
                          onChange={(e) => handleTicketStatusChange(ticket, e.target.value)}
                          className={`text-[11px] font-semibold px-2 py-1 rounded-lg border outline-none cursor-pointer ${
                            ticket.status === 'Open' ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' :
                            ticket.status === 'In Progress' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
                            'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          <option value="Open" className="bg-surface-900 text-white">Open</option>
                          <option value="In Progress" className="bg-surface-900 text-white">In Progress</option>
                          <option value="Resolved" className="bg-surface-900 text-white">Resolved</option>
                          <option value="Closed" className="bg-surface-900 text-white">Closed</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap font-mono text-[11px] opacity-75">
                        {formatDate(ticket.created_at)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTicket(ticket)}
                          className="p-1.5 rounded-lg text-surface-400 hover:text-white hover:bg-rose-600/80 transition-colors cursor-pointer"
                          title="Delete ticket permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            filteredOpportunities.length === 0 ? (
              <div className="p-10 text-center text-sm opacity-60">No matching expansion opportunities found.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/95 border-b border-surface-800' : 'bg-surface-50 border-b border-surface-200'}`}>
                  <tr>
                    <th className="px-4 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Client</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Opportunity</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Type</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Amount</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">CSM</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Region</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70">Outcome</th>
                    <th className="px-3 py-3 font-bold uppercase tracking-wider text-[10px] opacity-70 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-surface-800' : 'divide-surface-200'}`}>
                  {filteredOpportunities.map(deal => (
                    <tr key={deal.id} className={isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'}>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => navigate(`/client/${deal.client_id}`)}
                          className="text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>{deal.client_name}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </button>
                      </td>
                      <td className="px-3 py-3 max-w-md">
                        <div className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>{deal.name}</div>
                        {deal.description && (
                          <div className="text-[11px] opacity-70 truncate max-w-sm">{deal.description}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap opacity-85">{deal.deal_type || 'Add-on'}</td>
                      <td className="px-3 py-3 whitespace-nowrap font-bold text-emerald-400">
                        {formatCurrency(deal.amount || 0)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap opacity-85">{deal.csm_name}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
                          <Globe className="w-3 h-3" /> {deal.region}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <select
                          value={deal.outcome || 'In Pipeline'}
                          onChange={(e) => handleDealOutcomeChange(deal, e.target.value)}
                          className={`text-[11px] font-semibold px-2 py-1 rounded-lg border outline-none cursor-pointer ${
                            deal.outcome === 'Won' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' :
                            deal.outcome === 'Lost' ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' :
                            'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          }`}
                        >
                          <option value="In Pipeline" className="bg-surface-900 text-white">In Pipeline</option>
                          <option value="Pitched" className="bg-surface-900 text-white">Pitched</option>
                          <option value="Won" className="bg-surface-900 text-white">Won</option>
                          <option value="Lost" className="bg-surface-900 text-white">Lost</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteDeal(deal)}
                          className="p-1.5 rounded-lg text-surface-400 hover:text-white hover:bg-rose-600/80 transition-colors cursor-pointer"
                          title="Delete opportunity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </div>
      </div>
    </div>
  );
}
