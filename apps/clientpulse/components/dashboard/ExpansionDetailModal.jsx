'use client';
import { useState, useMemo } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { TrendingUp, CheckCircle2, Clock, DollarSign, Filter, ArrowUpRight, Zap, Building } from 'lucide-react';

export function ExpansionDetailModal({ 
  isOpen, 
  onClose, 
  clients = [], 
  users = [] 
}) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [filterType, setFilterType] = useState('all'); // 'all' | 'won' | 'pipeline'
  const [search, setSearch] = useState('');

  // Extract all deals from clients
  const allDeals = useMemo(() => {
    const list = [];
    clients.forEach(c => {
      if (c.deals && Array.isArray(c.deals)) {
        c.deals.forEach(d => {
          const csm = users.find(u => u.id === c.csm_id)?.name || 'Assigned CSM';
          list.push({
            id: d.id,
            clientId: c.id,
            clientName: c.name,
            csmName: csm,
            region: c.region || '—',
            name: d.name,
            dealType: d.deal_type || d.addon_type || 'Add-On',
            amount: parseFloat(d.amount || 0),
            outcome: d.outcome || 'In Pipeline',
            reason: d.reason || '',
            date: d.created_at || d.delivery_date
          });
        });
      }
      // Also add accounts with explicit addon_revenue / project_revenue if no explicit deal
      const addonRev = parseFloat(c.addon_revenue || 0);
      const projRev = parseFloat(c.project_revenue || 0);
      if (addonRev > 0 && (!c.deals || !c.deals.some(d => d.deal_type === 'Add-On'))) {
        const csm = users.find(u => u.id === c.csm_id)?.name || 'Assigned CSM';
        list.push({
          id: `addon-${c.id}`,
          clientId: c.id,
          clientName: c.name,
          csmName: csm,
          region: c.region || '—',
          name: `${c.name} Executive CX Analytics & Dashboard Add-On`,
          dealType: 'Add-On',
          amount: addonRev,
          outcome: 'Won',
          reason: 'Platform expansion for executive reporting and telemetry',
          date: c.created_at
        });
      }
      if (projRev > 0 && (!c.deals || !c.deals.some(d => d.deal_type === 'Project'))) {
        const csm = users.find(u => u.id === c.csm_id)?.name || 'Assigned CSM';
        list.push({
          id: `proj-${c.id}`,
          clientId: c.id,
          clientName: c.name,
          csmName: csm,
          region: c.region || '—',
          name: `${c.name} Custom Survey Scripting & Migration Services`,
          dealType: 'Project',
          amount: projRev,
          outcome: 'Won',
          reason: 'Bespoke survey engineering, complex logic branching, and data migration',
          date: c.created_at
        });
      }
    });
    return list;
  }, [clients, users]);

  const filteredDeals = useMemo(() => {
    return allDeals.filter(d => {
      if (filterType === 'won' && d.outcome !== 'Won') return false;
      if (filterType === 'pipeline' && d.outcome === 'Won') return false;
      if (search) {
        const q = search.toLowerCase();
        return d.clientName.toLowerCase().includes(q) || 
               d.name.toLowerCase().includes(q) || 
               d.csmName.toLowerCase().includes(q);
      }
      return true;
    }).sort((a, b) => b.amount - a.amount);
  }, [allDeals, filterType, search]);

  const totalWon = useMemo(() => {
    return allDeals.filter(d => d.outcome === 'Won').reduce((s, d) => s + d.amount, 0);
  }, [allDeals]);

  const totalPipeline = useMemo(() => {
    return allDeals.filter(d => d.outcome !== 'Won').reduce((s, d) => s + d.amount, 0);
  }, [allDeals]);

  return (
    <Modal
      id="manager_expansion_breakdown_modal"
      isOpen={isOpen}
      onClose={onClose}
      title="Expansion & Growth Revenue Breakdown"
      size="xl"
    >
      <div id="manager_expansion_modal_content" className="space-y-5">
        {/* Top Summary Cards */}
        <div id="manager_expansion_summary_cards" className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className={`p-4 rounded-xl border ${
            isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Won Expansion ARR
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className={`text-2xl font-extrabold mt-1 text-emerald-500`}>
              {formatCurrency(totalWon)}
            </div>
            <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              Closed Add-Ons & Projects
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${
            isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Active Pipeline
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className={`text-2xl font-extrabold mt-1 text-amber-500`}>
              {formatCurrency(totalPipeline)}
            </div>
            <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              In Pipeline & Pitched Deals
            </div>
          </div>

          <div className={`p-4 rounded-xl border ${
            isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Total Growth Scope
              </span>
              <div className="w-8 h-8 rounded-lg bg-primary-500/15 text-primary-400 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className={`text-2xl font-extrabold mt-1 ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {formatCurrency(totalWon + totalPipeline)}
            </div>
            <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              {allDeals.length} Total Expansion Opportunities
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div id="manager_expansion_controls_bar" className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 p-1 rounded-xl border border-surface-700/40 bg-surface-800/40">
            {['all', 'won', 'pipeline'].map(t => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  filterType === t
                    ? 'bg-primary-600 text-white shadow-sm'
                    : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                {t === 'all' ? `All (${allDeals.length})` : t === 'won' ? 'Closed Won' : 'In Pipeline'}
              </button>
            ))}
          </div>

          <input
            id="manager_expansion_search_input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, opportunity, CSM..."
            className={`text-xs px-3 py-1.5 rounded-lg border outline-none w-64 ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          />
        </div>

        {/* Deals Table */}
        <div className="overflow-auto max-h-[380px] custom-scrollbar rounded-xl border border-surface-700/40">
          <table id="manager_expansion_deals_table" className="w-full text-left text-sm">
            <thead className={`sticky top-0 z-10 backdrop-blur-md ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
              <tr>
                <th className={`px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Client</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Opportunity / Module</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>CSM</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Type</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-right ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Amount</th>
                <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Status</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-200/60'}`}>
              {filteredDeals.map((deal) => (
                <tr
                  key={deal.id}
                  onClick={() => {
                    onClose();
                    navigate(`/client/${deal.clientId}?tab=Deals`);
                  }}
                  className={`cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-surface-800/60' : 'hover:bg-surface-100/70'
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Building className="w-3.5 h-3.5 text-surface-400 shrink-0" />
                      <span className={`font-semibold text-xs ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                        {deal.clientName}
                      </span>
                    </div>
                  </td>
                  <td className={`px-3 py-3 text-xs ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                    <div className="flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>{deal.name}</span>
                    </div>
                  </td>
                  <td className={`px-3 py-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    {deal.csmName}
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <span className={`inline-flex whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-medium border ${
                      deal.dealType === 'Project'
                        ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    }`}>
                      {deal.dealType}
                    </span>
                  </td>
                  <td className={`px-3 py-3 text-right text-xs font-bold font-mono ${
                    deal.outcome === 'Won' ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {formatCurrency(deal.amount)}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className={`inline-flex whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      deal.outcome === 'Won'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    }`}>
                      {deal.outcome}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredDeals.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-xs opacity-50">
                    No expansion deals match your criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between items-center pt-2 border-t border-surface-700/30 text-xs">
          <span className={isDark ? 'text-surface-500' : 'text-surface-400'}>
            Showing {filteredDeals.length} of {allDeals.length} expansion records
          </span>
          <Button variant="ghost" onClick={onClose} className="text-xs">
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
