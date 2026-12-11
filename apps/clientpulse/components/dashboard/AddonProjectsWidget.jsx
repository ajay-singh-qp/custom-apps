'use client';
import { useState, useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { formatCurrency } from '../../utils/formatters';
import { Layers, Briefcase, User, DollarSign, TrendingUp, ChevronRight, CheckCircle2, GripVertical, Maximize2 } from 'lucide-react';

export function AddonProjectsWidget({ clients = [], users = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState('csm'); // 'csm' | 'value'

  // CSM-wise aggregation
  const csmWiseData = useMemo(() => {
    const map = new Map();

    users.forEach(u => {
      if (u.role === 'CSM' || u.role === 'Account Manager' || u.role === 'Team Lead') {
        map.set(u.id, {
          id: u.id,
          name: u.name,
          role: u.role,
          region: u.region || '—',
          addonRevenue: 0,
          projectRevenue: 0,
          totalRevenue: 0,
          projectCount: 0,
          dealCount: 0,
        });
      }
    });

    clients.forEach(c => {
      const csmId = c.csm_id || c.am_id;
      if (!csmId || !map.has(csmId)) return;
      const entry = map.get(csmId);

      let clientAddon = parseFloat(c.addon_revenue || 0);
      let clientProject = parseFloat(c.project_revenue || 0);
      let dealsAddon = 0;
      let dealsProject = 0;

      if (c.deals && Array.isArray(c.deals)) {
        c.deals.filter(d => d.outcome === 'Won').forEach(d => {
          const amt = parseFloat(d.amount || 0);
          if (d.deal_type === 'Project' || d.project_type || d.dealType === 'Project') {
            dealsProject += amt;
            entry.projectCount++;
          } else if (d.deal_type === 'Add-On' || d.dealType === 'Add-On') {
            dealsAddon += amt;
          }
          entry.dealCount++;
        });
      }

      // Use deals if present, otherwise fallback to client-level values (never double count)
      entry.addonRevenue += (dealsAddon > 0 ? dealsAddon : clientAddon);
      entry.projectRevenue += (dealsProject > 0 ? dealsProject : clientProject);
      entry.totalRevenue = entry.addonRevenue + entry.projectRevenue;
    });

    return Array.from(map.values())
      .filter(item => item.totalRevenue > 0 || item.dealCount > 0)
      .sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [clients, users]);

  // Value-wise aggregation of top projects and add-ons
  const valueWiseData = useMemo(() => {
    const items = [];

    clients.forEach(c => {
      const csm = users.find(u => u.id === c.csm_id)?.name || 'Assigned CSM';

      if (c.deals && Array.isArray(c.deals)) {
        c.deals.forEach(d => {
          items.push({
            id: `deal-${d.id}`,
            clientId: c.id,
            clientName: c.name,
            csmName: csm,
            title: d.name,
            type: d.deal_type || 'Add-On',
            amount: parseFloat(d.amount || 0),
            outcome: d.outcome || 'In Pipeline',
            status: d.outcome === 'Won' ? 'Active / Delivered' : 'Scoping',
            progress: d.outcome === 'Won' ? 100 : 45
          });
        });
      }

      const hasProjectDeal = Array.isArray(c.deals) && c.deals.some(d => d.deal_type === 'Project' || d.project_type);
      const hasAddonDeal = Array.isArray(c.deals) && c.deals.some(d => d.deal_type === 'Add-On' || d.deal_type === 'AddOn' || d.addon_type);

      if (!hasProjectDeal && parseFloat(c.project_revenue || 0) > 0) {
        items.push({
          id: `proj-${c.id}`,
          clientId: c.id,
          clientName: c.name,
          csmName: csm,
          title: 'Custom Enterprise Scripting & Consulting',
          type: 'Project',
          amount: parseFloat(c.project_revenue || 0),
          outcome: 'Won',
          status: 'In Progress',
          progress: 80
        });
      }

      if (!hasAddonDeal && parseFloat(c.addon_revenue || 0) > 0) {
        items.push({
          id: `addon-${c.id}`,
          clientId: c.id,
          clientName: c.name,
          csmName: csm,
          title: 'Advanced Analytics / BI Connector',
          type: 'Add-On',
          amount: parseFloat(c.addon_revenue || 0),
          outcome: 'Won',
          status: 'Active License',
          progress: 100
        });
      }
    });

    return items.sort((a, b) => b.amount - a.amount).slice(0, 15);
  }, [clients, users]);

  return (
    <div id="manager_addon_projects_widget" className="flex flex-col h-full">
      {/* Widget Header & Toggle */}
      <div id="manager_addon_projects_header" className={`p-4 border-b flex items-center justify-between gap-3 ${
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
          <Layers className="w-4 h-4 text-primary-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Add-On &amp; Projects Breakdown
          </span>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg border border-surface-700/40 bg-surface-800/40 text-xs">
          <button
            id="manager_addon_view_csm_btn"
            onClick={() => setViewMode('csm')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              viewMode === 'csm'
                ? 'bg-primary-600 text-white shadow-sm'
                : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
            }`}
          >
            CSM-Wise
          </button>
          <button
            id="manager_addon_view_value_btn"
            onClick={() => setViewMode('value')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              viewMode === 'value'
                ? 'bg-primary-600 text-white shadow-sm'
                : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
            }`}
          >
            Value-Wise
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="overflow-auto max-h-[300px] custom-scrollbar flex-1 p-3">
        {viewMode === 'csm' ? (
          <table id="manager_addon_csm_table" className="w-full text-left text-xs">
            <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
              <tr>
                <th className={`px-3 py-2 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>CSM</th>
                <th className={`px-2 py-2 font-bold uppercase tracking-wider text-[10px] text-right ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Add-Ons</th>
                <th className={`px-2 py-2 font-bold uppercase tracking-wider text-[10px] text-right ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Projects</th>
                <th className={`px-3 py-2 font-bold uppercase tracking-wider text-[10px] text-right text-emerald-500`}>Total</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
              {csmWiseData.map((csm) => (
                <tr key={csm.id} className={`transition-colors ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'}`}>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-xs text-white">
                      {csm.name}
                    </div>
                    <div className={`text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                      {csm.region} • {csm.role}
                    </div>
                  </td>
                  <td className={`px-2 py-2.5 text-right font-mono font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                    {formatCurrency(csm.addonRevenue)}
                  </td>
                  <td className={`px-2 py-2.5 text-right font-mono font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                    {formatCurrency(csm.projectRevenue)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-400">
                    {formatCurrency(csm.totalRevenue)}
                  </td>
                </tr>
              ))}
              {csmWiseData.length === 0 && (
                <tr>
                  <td colSpan="4" className="text-center py-8 text-xs opacity-50">
                    No add-on or project revenue recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <div id="manager_addon_value_list" className="space-y-2.5">
            {valueWiseData.map((item) => (
              <div
                key={item.id}
                onClick={() => navigate(`/client/${item.clientId}?tab=Deals`)}
                className={`p-3 rounded-xl border transition-all cursor-pointer ${
                  isDark ? 'bg-surface-800/40 border-surface-700/50 hover:border-primary-500/40' : 'bg-surface-50 border-surface-200 hover:border-primary-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`font-semibold text-xs truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                      {item.clientName}
                    </span>
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                      item.type === 'Project' 
                        ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' 
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    }`}>
                      {item.type}
                    </span>
                  </div>
                  <span className="text-xs font-bold font-mono text-emerald-400 shrink-0">
                    {formatCurrency(item.amount)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-surface-400">
                  <span className="truncate">{item.title}</span>
                  <span className="shrink-0">{item.csmName}</span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-1.5 rounded-full overflow-hidden mt-2 bg-surface-700/40">
                  <div 
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500" 
                    style={{ width: `${item.progress}%` }} 
                  />
                </div>
              </div>
            ))}
            {valueWiseData.length === 0 && (
              <div className="text-center py-8 text-xs opacity-50">
                No add-on or project values found.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
