'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { 
  Clock, 
  Globe, 
  Play, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Calendar, 
  ShieldCheck, 
  Zap,
  Server,
  Edit2,
  Check,
  X
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { api } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useAlertModal } from '@/context/AlertModalContext';

export function AdminSyncScheduler() {
  const { isDark } = useTheme();
  const { showAlert, showConfirm } = useAlertModal();
  
  const [scheduleData, setScheduleData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [triggeringRegion, setTriggeringRegion] = useState(null);
  const [editingSchedId, setEditingSchedId] = useState(null);
  const [editTimeValue, setEditTimeValue] = useState('');
  const [savingTime, setSavingTime] = useState(false);

  const handleStartEdit = (sched) => {
    setEditingSchedId(sched.id);
    setEditTimeValue(sched.timeIST || '05:00');
  };

  const handleCancelEdit = () => {
    setEditingSchedId(null);
    setEditTimeValue('');
  };

  const handleSaveTime = async (schedId) => {
    if (!editTimeValue) return;
    setSavingTime(true);
    try {
      await api.put('/admin/sync-schedule', { id: schedId, timeIST: editTimeValue });
      showAlert({
        title: 'Sync Schedule Updated',
        message: `Scheduled sync time successfully updated to ${editTimeValue} IST.`,
        variant: 'success'
      });
      setEditingSchedId(null);
      await fetchSchedule();
    } catch (err) {
      showAlert({
        title: 'Update Failed',
        message: err.response?.data?.detail || err.message || 'Could not update sync schedule',
        variant: 'error'
      });
    } finally {
      setSavingTime(false);
    }
  };

  const fetchSchedule = useCallback(async () => {
    try {
      const data = await api.get('/admin/sync-schedule');
      setScheduleData(data);
    } catch (err) {
      console.error('Failed to load sync schedule:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedule();
    const interval = setInterval(fetchSchedule, 10000);
    return () => clearInterval(interval);
  }, [fetchSchedule]);

  const handleManualRun = async (sched) => {
    const confirmed = await showConfirm({
      title: `Run ${sched.name}`,
      message: `Trigger immediate background synchronization for ${sched.region} accounts? This will run concurrently without interrupting user activity.`,
      confirmText: 'Run Sync',
      variant: 'info'
    });

    if (!confirmed) return;

    setTriggeringRegion(sched.region);
    try {
      await api.post('/admin/sync-schedule', { region: sched.region });
      showAlert({
        title: 'Sync Started',
        message: `Regional sync for ${sched.name} has been initiated in the background.`,
        variant: 'success'
      });
      fetchSchedule();
    } catch (err) {
      showAlert({
        title: 'Failed to Trigger Sync',
        message: err.response?.data?.detail || err.message || 'Error triggering regional sync',
        variant: 'error'
      });
    } finally {
      setTriggeringRegion(null);
    }
  };

  const schedules = scheduleData?.schedules || [];
  const history = scheduleData?.recentHistory || [];

  return (
    <div className="space-y-6">
      {/* Top Banner / Time Header */}
      <div className={`p-6 rounded-2xl border transition-all duration-300 ${
        isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-2xl ${isDark ? 'bg-indigo-500/20 text-indigo-400' : 'bg-indigo-50 text-indigo-600'}`}>
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight">Automated Regional Sync Engine</h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Active (IST Cron)
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Automated QuestionPro & HubSpot synchronization scheduled per business hours across global regions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className={`px-4 py-2 rounded-xl border flex items-center gap-2 ${
              isDark ? 'bg-surface-900 border-surface-700' : 'bg-surface-50 border-surface-200'
            }`}>
              <Clock className="w-4 h-4 text-primary-400" />
              <div className="text-xs">
                <span className={`block font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Current Time</span>
                <span className="font-mono font-bold text-sm text-primary-400">
                  {scheduleData?.currentTimeStr || 'Loading...'}
                </span>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={fetchSchedule}
              className="text-xs"
            >
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* 3 Regional Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {schedules.map((sched) => {
          const isTriggering = triggeringRegion === sched.region;
          const isRunning = sched.lastRun?.status === 'running';

          return (
            <div
              key={sched.id}
              className={`p-6 rounded-2xl border transition-all duration-300 hover:shadow-xl flex flex-col justify-between ${
                isDark 
                  ? 'bg-surface-800/30 backdrop-blur-md border-white/5 hover:border-primary-500/30' 
                  : 'bg-white border-surface-200 hover:border-primary-300 hover:shadow-primary-500/10'
              }`}
            >
              <div>
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold tracking-wider uppercase text-primary-400">
                      Scheduled Slot
                    </span>
                    <h3 className="text-base font-black mt-0.5 leading-snug">{sched.name}</h3>
                  </div>

                  {editingSchedId === sched.id ? (
                    <div className="flex items-center gap-1 p-1 rounded-xl border bg-surface-900 border-primary-500/50 shrink-0">
                      <input
                        type="time"
                        value={editTimeValue}
                        onChange={e => setEditTimeValue(e.target.value)}
                        className="bg-transparent text-xs font-mono font-bold px-1.5 py-0.5 outline-none text-primary-300"
                        disabled={savingTime}
                      />
                      <button
                        onClick={() => handleSaveTime(sched.id)}
                        disabled={savingTime}
                        className="p-1 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                        title="Save new sync time"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        disabled={savingTime}
                        className="p-1 rounded-lg bg-surface-800 text-surface-400 hover:bg-surface-700 transition-colors"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className={`px-2.5 py-1 rounded-xl border font-mono font-black text-xs whitespace-nowrap ${
                        isDark ? 'bg-surface-900 border-surface-700 text-primary-300' : 'bg-primary-50 border-primary-200 text-primary-700'
                      }`}>
                        {sched.timeIST} IST
                      </div>
                      <button
                        onClick={() => handleStartEdit(sched)}
                        className={`p-1.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                          isDark 
                            ? 'bg-surface-900 border-surface-700 text-surface-400 hover:text-white hover:bg-surface-800' 
                            : 'bg-white border-surface-200 text-surface-500 hover:text-surface-900 hover:bg-surface-100'
                        }`}
                        title="Change Scheduled Sync Time"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className={`text-xs leading-relaxed mb-4 ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                  {sched.desc}
                </p>

                {/* Details list */}
                <div className={`p-3.5 rounded-xl border space-y-2 mb-5 text-xs ${
                  isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-surface-50 border-surface-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Next Scheduled Run:</span>
                    <span className="font-semibold text-primary-400">{sched.nextRunIST}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Target Regions:</span>
                    <span className="font-semibold">{sched.targetRegions.join(', ')}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Last Run Status:</span>
                    <span>
                      {sched.lastRun ? (
                        <Badge variant={sched.lastRun.status === 'completed' ? 'success' : sched.lastRun.status === 'running' ? 'warning' : 'error'}>
                          {sched.lastRun.status}
                        </Badge>
                      ) : (
                        <span className="text-surface-500 italic">No runs recorded</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <Button
                variant="outline"
                size="sm"
                icon={Play}
                disabled={isTriggering || isRunning}
                onClick={() => handleManualRun(sched)}
                className="w-full justify-center"
              >
                {isTriggering || isRunning ? 'Syncing in background...' : 'Run Regional Sync Now'}
              </Button>
            </div>
          );
        })}
      </div>

      {/* Execution Logs Table */}
      <div className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
        isDark ? 'bg-surface-800/30 backdrop-blur-md border-white/5 shadow-lg' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <div className={`px-6 py-4 border-b flex items-center justify-between ${
          isDark ? 'bg-surface-800/60 border-white/5' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5 text-primary-400" />
            <h3 className="font-bold text-base">Regional Sync Audit Log</h3>
          </div>
          <span className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Auto-records every automated & manual regional ingestion
          </span>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm opacity-60">Loading audit history...</div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center text-sm opacity-60">
              No regional sync runs recorded yet. The first automated job will trigger at 5:00 AM IST.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className={`text-xs uppercase tracking-wider font-semibold ${
                isDark ? 'bg-surface-900/80 text-surface-400 border-b border-surface-700/50' : 'bg-surface-100/70 text-surface-500 border-b border-surface-200'
              }`}>
                <tr>
                  <th className="px-6 py-3 font-medium">Started At</th>
                  <th className="px-6 py-3 font-medium">Region</th>
                  <th className="px-6 py-3 font-medium">Slot / Trigger</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-700/50">
                {history.map((h) => (
                  <tr key={h.id} className={isDark ? 'hover:bg-surface-700/30' : 'hover:bg-surface-50'}>
                    <td className="px-6 py-3 text-xs font-mono whitespace-nowrap">
                      {h.started_at
                        ? new Date(h.started_at).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                            timeZone: 'Asia/Kolkata'
                          }) + ' IST'
                        : '—'}
                    </td>
                    <td className="px-6 py-3 font-semibold">{h.region}</td>
                    <td className="px-6 py-3 text-xs">
                      <span className={`px-2 py-0.5 rounded-md font-mono ${
                        isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-100 text-surface-700'
                      }`}>
                        {h.slot}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <Badge variant={h.status === 'completed' ? 'success' : h.status === 'running' ? 'warning' : 'error'}>
                        {h.status}
                      </Badge>
                    </td>
                    <td className={`px-6 py-3 text-xs ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                      {h.details || 'In progress...'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminSyncScheduler;
