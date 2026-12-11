'use client';
import { useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { formatCurrency } from '../../utils/formatters';
import { Trophy, Award, Zap, Target, TrendingUp, Sparkles, GripVertical, Maximize2 } from 'lucide-react';

export function ExpansionLeaderboardWidget({ clients = [], users = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();

  const leaderboardData = useMemo(() => {
    const map = new Map();

    users.forEach(u => {
      if (u.role === 'CSM' || u.role === 'Account Manager' || u.role === 'Team Lead') {
        map.set(u.id, {
          id: u.id,
          name: u.name,
          role: u.role,
          region: u.region || 'US and Canada',
          wonExpansion: 0,
          addonProjectVal: 0,
          pipelineOppVal: 0,
          oppCount: 0,
          wonCount: 0,
          totalScore: 0
        });
      }
    });

    clients.forEach(c => {
      const csmId = c.csm_id || c.am_id;
      if (!csmId || !map.has(csmId)) return;
      const entry = map.get(csmId);

      let clientAddon = parseFloat(c.addon_revenue || 0);
      let clientProject = parseFloat(c.project_revenue || 0);
      let dealsWonExpansion = 0;
      let dealsAddon = 0;

      if (c.deals && Array.isArray(c.deals)) {
        c.deals.forEach(d => {
          const amt = parseFloat(d.amount || 0);
          if (d.outcome === 'Won') {
            entry.wonCount++;
            if (d.deal_type === 'Expansion' || (!d.deal_type && !d.project_type)) {
              dealsWonExpansion += amt;
            } else {
              dealsAddon += amt;
            }
          } else if (d.outcome === 'In Pipeline' || d.outcome === 'Pitched' || d.outcome === 'Open') {
            entry.pipelineOppVal += amt;
            entry.oppCount++;
          }
        });
      }

      entry.wonExpansion += dealsWonExpansion;
      // If deals are recorded, use dealsAddon; otherwise use client-level addon & project revenue
      entry.addonProjectVal += (dealsAddon > 0 ? dealsAddon : (clientAddon + clientProject));
      entry.totalScore = entry.wonExpansion + entry.addonProjectVal + (entry.pipelineOppVal * 0.5);
    });

    return Array.from(map.values())
      .filter(item => item.totalScore > 0 || item.wonCount > 0 || item.oppCount > 0)
      .sort((a, b) => b.totalScore - a.totalScore);
  }, [clients, users]);

  const top3 = leaderboardData.slice(0, 3);
  const remaining = leaderboardData.slice(3, 10);

  const rankMedals = ['🥇', '🥈', '🥉'];

  return (
    <div id="manager_expansion_leaderboard_widget" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_leaderboard_header" className={`p-4 border-b flex items-center justify-between ${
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
          <Trophy className="w-4 h-4 text-amber-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Growth &amp; Expansion Leaderboard
          </span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-primary-400">
          Top Performers
        </span>
      </div>

      <div className="p-4 space-y-4 overflow-auto max-h-[300px] custom-scrollbar flex-1">
        {/* Top 3 Podium Cards */}
        {top3.length > 0 && (
          <div id="manager_leaderboard_podium" className="grid grid-cols-3 gap-2.5">
            {top3.map((csm, idx) => (
              <div
                key={csm.id}
                className={`p-3 rounded-xl border relative overflow-hidden flex flex-col items-center text-center transition-all ${
                  idx === 0
                    ? isDark 
                      ? 'bg-amber-950/20 border-amber-500/40 shadow-amber-950/20' 
                      : 'bg-amber-50 border-amber-300 shadow-sm'
                    : isDark 
                      ? 'bg-surface-800/40 border-surface-700/50' 
                      : 'bg-surface-50 border-surface-200'
                }`}
              >
                <div className="text-xl mb-1">{rankMedals[idx]}</div>
                <div className={`text-xs font-bold truncate w-full ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  {csm.name.split(' ')[0]}
                </div>
                <div className="text-[10px] font-mono font-bold text-emerald-400 mt-1">
                  {formatCurrency(csm.wonExpansion + csm.addonProjectVal)}
                </div>
                <div className={`text-[9px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {csm.oppCount} Opps
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Full Leaderboard Table */}
        <div className="overflow-x-auto">
          <table id="manager_leaderboard_table" className="w-full text-left text-xs">
            <thead className={`border-b ${isDark ? 'border-surface-700/50 text-surface-400' : 'border-surface-200 text-surface-500'}`}>
              <tr>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">Rank &amp; CSM</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-right">Won Expansion</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-right">Add-Ons</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-right">Pipeline</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/20' : 'divide-surface-100'}`}>
              {leaderboardData.map((csm, i) => (
                <tr key={csm.id} className={`transition-colors ${isDark ? 'hover:bg-surface-800/30' : 'hover:bg-surface-50'}`}>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-primary-400 w-4">
                        #{i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className={`font-semibold text-xs truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                          {csm.name}
                        </div>
                        <div className={`text-[9px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                          {csm.region}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-400">
                    {formatCurrency(csm.wonExpansion)}
                  </td>
                  <td className={`py-2.5 text-right font-mono font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                    {formatCurrency(csm.addonProjectVal)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-amber-400 font-semibold">
                    {formatCurrency(csm.pipelineOppVal)}
                  </td>
                </tr>
              ))}
              {leaderboardData.length === 0 && (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-xs opacity-50">
                    No expansion leaderboard records available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
