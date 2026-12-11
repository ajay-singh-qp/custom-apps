'use client';
import { useState, useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { AlertTriangle, Clock, Search, ArrowRight, ShieldX, DollarSign, Building, GripVertical, Maximize2 } from 'lucide-react';

export function ChurnedAccountsWidget({ clients = [], users = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [selectedRegion, setSelectedRegion] = useState('all');

  const churnedClients = useMemo(() => {
    return clients.filter(c => 
      c.status === 'Churned' || 
      c.renewal_status === 'Cancelled' || 
      c.renewal_status === 'Churned'
    ).map(c => {
      const csm = users.find(u => u.id === c.csm_id || u.id === c.am_id)?.name || 'Unassigned';
      return {
        ...c,
        csmName: csm,
        lostValue: parseFloat(c.contract_value || 0),
        churnDate: c.renewal_date || c.updated_at,
        reasons: Array.isArray(c.churn_risk_factors) && c.churn_risk_factors.length > 0 
          ? c.churn_risk_factors.slice(0, 2).join(', ')
          : (c.risk_signals ? (Array.isArray(c.risk_signals) ? c.risk_signals.slice(0, 2).join(', ') : String(c.risk_signals)) : 'Contract cancelled / non-renewed')
      };
    });
  }, [clients, users]);

  const filteredChurned = useMemo(() => {
    return churnedClients.filter(c => {
      if (selectedRegion !== 'all' && c.region !== selectedRegion) return false;
      if (search) {
        const q = search.toLowerCase();
        return c.name.toLowerCase().includes(q) || 
               c.csmName.toLowerCase().includes(q) ||
               (c.reasons && c.reasons.toLowerCase().includes(q));
      }
      return true;
    }).sort((a, b) => b.lostValue - a.lostValue);
  }, [churnedClients, selectedRegion, search]);

  const totalLostAcv = useMemo(() => {
    return churnedClients.reduce((sum, c) => sum + c.lostValue, 0);
  }, [churnedClients]);

  const regions = useMemo(() => {
    const set = new Set(churnedClients.map(c => c.region).filter(Boolean));
    return Array.from(set);
  }, [churnedClients]);

  return (
    <div id="manager_churned_accounts_section" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_churned_header" className={`p-4 border-b flex items-center justify-between gap-3 flex-wrap ${
        isDark ? 'border-surface-700/50' : 'border-surface-200'
      }`}>
        <div className="flex items-center gap-2">
          {dragHandleProps && (
            <div className="flex items-center gap-1">
              <button {...dragHandleProps} className={`cursor-grab active:cursor-grabbing p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Drag to reorder">
                <GripVertical className="w-3.5 h-3.5" />
              </button>
              {onResize && (
                <button onClick={onResize} className={`p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Resize widget">
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          <ShieldX className="w-4 h-4 text-rose-500" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Churned Accounts Analysis
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500">
            {churnedClients.length} Accounts
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-right">
            <span className={`text-[10px] font-bold uppercase tracking-wider block ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
              Total Lost ACV
            </span>
            <span className="text-sm font-extrabold text-rose-500 font-mono">
              {formatCurrency(totalLostAcv)}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className={`p-3 border-b flex items-center justify-between gap-3 flex-wrap ${
        isDark ? 'border-surface-700/30 bg-surface-900/30' : 'border-surface-100 bg-surface-50/50'
      }`}>
        <div className="flex items-center gap-2">
          <select
            id="manager_churned_region_select"
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className={`text-xs px-2.5 py-1 rounded-lg border outline-none ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          >
            <option value="all">All Regions</option>
            {regions.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="manager_churned_search_input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search churned client..."
            className={`text-xs px-3 py-1 rounded-lg border outline-none w-48 ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-auto max-h-[300px] custom-scrollbar flex-1">
        <table id="manager_churned_accounts_table" className="w-full text-left text-xs">
          <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
            <tr>
              <th className={`px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Client</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Region</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>CSM</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-right text-rose-500`}>Lost ACV</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Churn Date</th>
              <th className={`px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Primary Reason / Risk</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
            {filteredChurned.map((client) => (
              <tr 
                key={client.id}
                onClick={() => navigate(`/client/${client.id}`)}
                className={`cursor-pointer transition-colors ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-100/60'}`}
              >
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-surface-400 shrink-0" />
                    <span className={`font-semibold text-xs ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                      {client.name}
                    </span>
                  </div>
                </td>
                <td className={`px-3 py-2.5 text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {client.region || '—'}
                </td>
                <td className={`px-3 py-2.5 text-[11px] ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                  {client.csmName}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-400 text-xs">
                  {formatCurrency(client.lostValue)}
                </td>
                <td className={`px-3 py-2.5 text-[11px] font-mono ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {formatDate(client.churnDate)}
                </td>
                <td className={`px-3 py-2.5 text-[11px] max-w-[200px] truncate ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {client.reasons}
                </td>
              </tr>
            ))}
            {filteredChurned.length === 0 && (
              <tr>
                <td colSpan="6" className="text-center py-8 text-xs opacity-50">
                  No churned accounts match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
