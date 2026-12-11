'use client';
import { useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { CalendarCheck, Users, Clock, CheckCircle2, Video, BarChart2, GripVertical, Maximize2 } from 'lucide-react';

export function QbrMeetingsWidget({ clients = [], users = [], dragHandleProps, onResize }) {
  const { isDark } = useTheme();

  const metrics = useMemo(() => {
    let completedQbrs = 0;
    let pendingQbrs = 0;
    let totalMeetings = 0;

    const csmMap = new Map();
    users.forEach(u => {
      if (u.role === 'CSM' || u.role === 'Account Manager' || u.role === 'Team Lead') {
        csmMap.set(u.id, {
          id: u.id,
          name: u.name,
          role: u.role,
          clientsCount: 0,
          qbrsDone: 0,
          qbrsPending: 0,
          meetingsCount: 0
        });
      }
    });

    clients.forEach(c => {
      if (c.status === 'Churned') return;
      const csmId = c.csm_id || c.am_id;
      const entry = csmId && csmMap.has(csmId) ? csmMap.get(csmId) : null;
      if (entry) entry.clientsCount++;

      const isQbrDone = c.qbr_status === 'Done' || c.last_qbr_date;
      if (isQbrDone) {
        completedQbrs++;
        if (entry) entry.qbrsDone++;
      } else {
        pendingQbrs++;
        if (entry) entry.qbrsPending++;
      }

      // Check meetings count from client checkpoints or communications
      const clientMeetings = (c.communications || []).filter(cm => cm.channel === 'Meeting' || cm.channel === 'Call').length;
      const commCount = clientMeetings > 0 ? clientMeetings : (c.last_contact_date ? 2 : 0);
      totalMeetings += commCount;
      if (entry) entry.meetingsCount += commCount;
    });

    const csmRows = Array.from(csmMap.values())
      .filter(u => u.clientsCount > 0)
      .sort((a, b) => b.qbrsDone - a.qbrsDone);

    return {
      completedQbrs,
      pendingQbrs,
      totalMeetings,
      totalQbrs: completedQbrs + pendingQbrs,
      rate: (completedQbrs + pendingQbrs) > 0 ? Math.round((completedQbrs / (completedQbrs + pendingQbrs)) * 100) : 0,
      csmRows
    };
  }, [clients, users]);

  return (
    <div id="manager_qbr_meetings_tracker" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_qbr_header" className={`p-4 border-b flex items-center justify-between ${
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
          <CalendarCheck className="w-4 h-4 text-emerald-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            QBRs &amp; Executive Meetings
          </span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
          {metrics.rate}% Cadence Met
        </span>
      </div>

      <div className="p-4 space-y-4 overflow-auto max-h-[300px] custom-scrollbar flex-1">
        {/* KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className={`p-3 rounded-xl border text-center ${
            isDark ? 'bg-surface-800/40 border-surface-700/50' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="text-xl font-extrabold text-emerald-400">
              {metrics.completedQbrs}
            </div>
            <div className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              QBRs Completed
            </div>
          </div>

          <div className={`p-3 rounded-xl border text-center ${
            isDark ? 'bg-surface-800/40 border-surface-700/50' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="text-xl font-extrabold text-amber-400">
              {metrics.pendingQbrs}
            </div>
            <div className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              QBRs Pending
            </div>
          </div>

          <div className={`p-3 rounded-xl border text-center ${
            isDark ? 'bg-surface-800/40 border-surface-700/50' : 'bg-surface-50 border-surface-200'
          }`}>
            <div className="text-xl font-extrabold text-primary-400">
              {metrics.totalMeetings}
            </div>
            <div className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              Meetings Held
            </div>
          </div>
        </div>

        {/* CSM Table */}
        <div className="overflow-x-auto">
          <table id="manager_qbr_csm_table" className="w-full text-left text-xs">
            <thead className={`border-b ${isDark ? 'border-surface-700/50 text-surface-400' : 'border-surface-200 text-surface-500'}`}>
              <tr>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px]">CSM</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-center">Accounts</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-center text-emerald-400">QBRs Done</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-center text-amber-400">Pending</th>
                <th className="pb-2 font-bold uppercase tracking-wider text-[10px] text-right">Meetings</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/20' : 'divide-surface-100'}`}>
              {metrics.csmRows.map((row) => (
                <tr key={row.id} className={`transition-colors ${isDark ? 'hover:bg-surface-800/30' : 'hover:bg-surface-50'}`}>
                  <td className="py-2.5 font-semibold text-xs text-white">
                    {row.name}
                  </td>
                  <td className="py-2.5 text-center text-xs font-bold text-surface-300">
                    {row.clientsCount}
                  </td>
                  <td className="py-2.5 text-center text-xs font-bold text-emerald-400">
                    {row.qbrsDone}
                  </td>
                  <td className="py-2.5 text-center text-xs font-bold text-amber-400">
                    {row.qbrsPending}
                  </td>
                  <td className="py-2.5 text-right text-xs font-semibold font-mono text-primary-400">
                    {row.meetingsCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
