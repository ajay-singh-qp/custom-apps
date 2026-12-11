'use client';
import { useState, useContext, useEffect } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { Bell, CheckCheck, Clock, ArrowRight, ArrowLeft, RefreshCw } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { AlertCard } from './AlertCard';
import { Button } from '../ui/Button';

export function AlertsCenter() {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { alerts, setAlerts, fetchAlerts, setSelectedClientId } = useContext(AppContext);
  const [filter, setFilter] = useState('unread'); // default to unread for enterprise inbox feel
  const [typeFilter, setTypeFilter] = useState('all');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleRefreshAlerts = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      await api.post('/alerts/generate');
      await fetchAlerts();
    } catch (err) {
      console.error('Failed to generate alerts:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    handleRefreshAlerts();
  }, []);

  const unreadCount = alerts.filter(a => !a.is_read && !a.is_archived).length;
  const allCount = alerts.filter(a => !a.is_archived).length;
  const archivedCount = alerts.filter(a => a.is_archived).length;

  const renewalCount = alerts.filter(a => (a.alert_type === 'Renewal' || a.alert_type === 'Renewal Overdue') && !a.is_archived).length;
  const bugCount = alerts.filter(a => a.alert_type?.startsWith('Bug') && !a.is_archived).length;
  const blackoutCount = alerts.filter(a => a.alert_type === 'NonUsage' && !a.is_archived).length;
  const commBlackoutCount = alerts.filter(a => a.alert_type === 'CommBlackout' && !a.is_archived).length;
  const totalBlackouts = blackoutCount + commBlackoutCount;
  const churnCount = alerts.filter(a => (a.alert_type === 'Risk' || a.alert_type === 'ChurnRisk') && !a.is_archived).length;
  const revenueAtRiskCount = alerts.filter(a => a.alert_type === 'RevenueAtRisk' && !a.is_archived).length;
  const expansionCount = alerts.filter(a => (a.alert_type === 'Expansion' || a.alert_type === 'Expansion Won') && !a.is_archived).length;
  const escalationCount = alerts.filter(a => (a.alert_type === 'Escalation' || a.alert_type === 'Management Escalation') && !a.is_archived).length;
  const governanceCount = alerts.filter(a => (a.alert_type === 'Governance' || a.alert_type === 'TeamLead') && !a.is_archived).length;

  // Active blackouts in shadow matching the current status filter (unread, all, archived)
  const shadowBlackoutsCount = alerts.filter(a => {
    if (filter === 'all' && a.is_archived) return false;
    if (filter === 'unread' && (a.is_read || a.is_archived)) return false;
    if (filter === 'archived' && !a.is_archived) return false;
    return a.alert_type === 'NonUsage' || a.alert_type === 'CommBlackout';
  }).length;

  const filteredAlerts = alerts.filter(a => {
    // Status filter
    if (filter === 'all' && a.is_archived) return false;
    if (filter === 'unread' && (a.is_read || a.is_archived)) return false;
    if (filter === 'archived' && !a.is_archived) return false;

    // Type filter
    if (typeFilter === 'all') {
      // Blackouts are held in shadow in the main feed so renewals and urgent items remain un-cluttered
      if (a.alert_type === 'NonUsage' || a.alert_type === 'CommBlackout') {
        return false;
      }
      return true;
    }

    if (typeFilter === 'Blackouts') {
      return a.alert_type === 'NonUsage' || a.alert_type === 'CommBlackout';
    }
    if (typeFilter === 'Renewal') return a.alert_type === 'Renewal' || a.alert_type === 'Renewal Overdue';
    if (typeFilter === 'NonUsage') return a.alert_type === 'NonUsage';
    if (typeFilter === 'CommBlackout') return a.alert_type === 'CommBlackout';
    if (typeFilter === 'Risk') return a.alert_type === 'Risk' || a.alert_type === 'ChurnRisk';
    if (typeFilter === 'RevenueAtRisk') return a.alert_type === 'RevenueAtRisk';
    if (typeFilter === 'Bug') return a.alert_type?.startsWith('Bug');
    if (typeFilter === 'Escalation') return a.alert_type === 'Escalation' || a.alert_type === 'Management Escalation';
    if (typeFilter === 'Expansion') return a.alert_type === 'Expansion' || a.alert_type === 'Expansion Won';
    if (typeFilter === 'Governance') return a.alert_type === 'Governance' || a.alert_type === 'TeamLead';
    if (typeFilter === 'Other') return !(['Renewal', 'NonUsage', 'CommBlackout', 'Risk', 'ChurnRisk', 'RevenueAtRisk', 'Escalation', 'Management Escalation', 'Governance', 'TeamLead'].includes(a.alert_type) || a.alert_type?.startsWith('Bug'));
    
    return true;
  }).sort((a, b) => {
    // 1. Unread first (for mixed unread/read views)
    if (a.is_read !== b.is_read) {
      return a.is_read ? 1 : -1;
    }

    // 2. RENEWALS ALWAYS ON TOP & SORTED BY NEAREST DUE DATE FIRST (Overdue first, then 0d, 1d, 2d, 3d...)
    const isRenA = (a.alert_type === 'Renewal' || a.alert_type === 'Renewal Overdue') ? 1 : 0;
    const isRenB = (b.alert_type === 'Renewal' || b.alert_type === 'Renewal Overdue') ? 1 : 0;
    if (isRenA !== isRenB) {
      return isRenB - isRenA; // Renewals always sort first
    }

    if (isRenA && isRenB) {
      const getDays = (alert) => {
        if (alert.alert_type === 'Renewal Overdue' || alert.title?.toLowerCase().includes('overdue')) {
          const m = alert.title?.match(/(\d+)d overdue/);
          return m ? -parseInt(m[1], 10) : -1;
        }
        if (alert.title?.toLowerCase().includes('due today')) return 0;
        const m = alert.title?.match(/\((\d+)d\)/);
        return m ? parseInt(m[1], 10) : 999;
      };
      const daysA = getDays(a);
      const daysB = getDays(b);
      if (daysA !== daysB) return daysA - daysB; // Nearest due date first (overdue, 0d, 1d, 2d, etc.)
      const sevRank = { Critical: 0, High: 1, Medium: 2, Warning: 3 };
      const rankA = sevRank[a.severity] ?? 99;
      const rankB = sevRank[b.severity] ?? 99;
      if (rankA !== rankB) return rankA - rankB;
    }

    // 4. By severity rank
    const sevRank = { Critical: 0, High: 1, Medium: 2, Warning: 3 };
    const rankA = sevRank[a.severity] ?? 99;
    const rankB = sevRank[b.severity] ?? 99;
    if (rankA !== rankB) return rankA - rankB;

    // 5. Newest first
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const handleAction = async (alertId, action) => {
    try {
      let patch = {};
      if (action === 'read') patch = { is_read: true };
      if (action === 'archive') patch = { is_archived: true };
      if (action === 'snooze_1w') patch = { is_snoozed: true, snooze_until: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() };
      if (action === 'snooze_2w') patch = { is_snoozed: true, snooze_until: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() };

      await api.patch(`/alerts/${alertId}`, patch);
      fetchAlerts();
    } catch (err) {
      console.error('Failed to update alert:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const unread = alerts.filter(a => !a.is_read && !a.is_archived);
      await Promise.all(unread.map(a => api.patch(`/alerts/${a.id}`, { is_read: true })));
      fetchAlerts();
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleClearAll = async () => {
    try {
      const active = alerts.filter(a => !a.is_archived);
      await Promise.all(active.map(a => api.patch(`/alerts/${a.id}`, { is_archived: true })));
      fetchAlerts();
    } catch (err) {
      console.error('Failed to clear all alerts:', err);
    }
  };

  const handleClientClick = (clientId) => {
    setSelectedClientId(clientId);
    navigate(`/client/${clientId}`);
  };

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-warning/20 to-danger/20 flex items-center justify-center">
            <Bell className="w-5 h-5 text-warning" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
              Alerts
            </h1>
            <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              {alerts.filter(a => !a.is_read && !a.is_archived).length} unread
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon={CheckCheck} onClick={handleMarkAllRead}>
            Mark All Read
          </Button>
          <Button variant="ghost" size="sm" onClick={handleClearAll} className="text-surface-500 hover:text-danger hover:bg-danger/10">
            Clear All
          </Button>
        </div>
      </div>

      {/* Enterprise Filter Toolbar */}
      <div className={`p-1.5 rounded-xl border mb-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${
        isDark ? 'bg-surface-900/90 border-surface-800' : 'bg-surface-50 border-surface-200'
      }`}>
        {/* Left: Status Segmented Control */}
        <div className={`inline-flex p-1 rounded-lg border ${
          isDark ? 'bg-surface-950/70 border-surface-800/80' : 'bg-white border-surface-200 shadow-sm'
        }`}>
          {[
            { id: 'unread', label: 'Unread', count: unreadCount },
            { id: 'all', label: 'All Active', count: allCount },
            { id: 'archived', label: 'Archived', count: archivedCount },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`
                px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5
                ${filter === tab.id
                  ? isDark 
                    ? 'bg-surface-800 text-white shadow-sm border border-surface-700/60' 
                    : 'bg-primary-50 text-primary-700 shadow-sm border border-primary-200'
                  : isDark 
                    ? 'text-surface-400 hover:text-surface-200 hover:bg-surface-850' 
                    : 'text-surface-500 hover:text-surface-800 hover:bg-surface-100'
                }
              `}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                filter === tab.id
                  ? isDark ? 'bg-surface-700 text-surface-200' : 'bg-primary-100 text-primary-800'
                  : isDark ? 'bg-surface-900 text-surface-500' : 'bg-surface-200 text-surface-600'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Right: Clean Category Filter (Zero colored dots, standard dropdown) */}
        <div className="flex items-center gap-2 px-1">
          <span className={`text-xs font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Category:
          </span>
          <div className="relative">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={`
                text-xs font-medium rounded-lg px-3 py-1.5 pr-8 appearance-none cursor-pointer border transition-colors
                ${isDark 
                  ? 'bg-surface-800 border-surface-700 text-surface-200 hover:border-surface-600 focus:border-primary-500 focus:outline-none' 
                  : 'bg-white border-surface-300 text-surface-800 hover:border-surface-400 focus:border-primary-500 focus:outline-none shadow-sm'
                }
              `}
            >
              <option value="all">Primary Alerts (Renewals &amp; Urgent)</option>
              <option value="Renewal">Renewals ({renewalCount})</option>
              <option value="Expansion">Expansion &amp; Growth Deals ({expansionCount})</option>
              <option value="Escalation">Escalations &amp; TL Reviews ({escalationCount})</option>
              <option value="Risk">Critical Inactive &amp; Churn Risk ({churnCount})</option>
              <option value="RevenueAtRisk">Revenue at Risk ($3k+) ({revenueAtRiskCount})</option>
              <option value="Governance">Admin &amp; Governance ({governanceCount})</option>
              <option value="Blackouts">Blackouts Section ({totalBlackouts})</option>
              <option value="NonUsage">&nbsp;&nbsp;↳ Usage Blackouts ({blackoutCount})</option>
              <option value="CommBlackout">&nbsp;&nbsp;↳ Comm Blackouts ({commBlackoutCount})</option>
              <option value="Bug">Bug Reports ({bugCount})</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-surface-400">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Section Breadcrumb Banner when inside Blackouts section */}
      {['Blackouts', 'NonUsage', 'CommBlackout'].includes(typeFilter) && (
        <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 mb-4 ${
          isDark ? 'bg-violet-950/20 border-violet-800/40 text-surface-200' : 'bg-violet-50/70 border-violet-200 text-surface-800'
        }`}>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-violet-400" />
            <span className="text-xs font-semibold">
              {typeFilter === 'NonUsage' ? 'Usage Blackouts (90+ Days Inactive)' :
               typeFilter === 'CommBlackout' ? 'Communication Blackouts (60+ Days No Touchpoint)' :
               'Inactivity & Touchpoint Blackouts Section'}
            </span>
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
              isDark ? 'bg-surface-800 text-surface-300' : 'bg-white text-surface-700 shadow-xs'
            }`}>
              {filteredAlerts.length}
            </span>
          </div>
          <button
            onClick={() => setTypeFilter('all')}
            className={`text-xs font-medium cursor-pointer flex items-center gap-1 hover:underline ${
              isDark ? 'text-primary-400' : 'text-primary-600'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Primary Alerts</span>
          </button>
        </div>
      )}

      {/* Alert List */}
      {filteredAlerts.length === 0 ? (
        <div className={`text-center py-12 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          <Bell className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No alerts in this category</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredAlerts.map(alert => (
            <AlertCard
              key={alert.id}
              alert={alert}
              onAction={(action) => handleAction(alert.id, action)}
              onClientClick={() => alert.client_id && handleClientClick(alert.client_id)}
            />
          ))}
        </div>
      )}

      {/* Shadow Blackouts Card (Visible in Primary Alerts view so blackouts remain in shadow without cluttering) */}
      {typeFilter === 'all' && shadowBlackoutsCount > 0 && (
        <div className={`mt-5 p-4 rounded-xl border transition-all ${
          isDark 
            ? 'bg-surface-900/60 border-surface-800 hover:border-surface-700' 
            : 'bg-surface-50 border-surface-200 hover:border-surface-300'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                isDark ? 'bg-violet-950/50 text-violet-400 border border-violet-800/40' : 'bg-violet-50 text-violet-600 border border-violet-200'
              }`}>
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className={`text-sm font-semibold ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                    Inactivity &amp; Touchpoint Blackouts
                  </h4>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    isDark ? 'bg-surface-800 text-surface-400 border-surface-700' : 'bg-white text-surface-600 border-surface-200 shadow-xs'
                  }`}>
                    {shadowBlackoutsCount} in shadow
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {commBlackoutCount} communication blackouts &bull; {blackoutCount} usage blackouts (&ge;90 days inactive).
                </p>
              </div>
            </div>
            
            <button
              onClick={() => setTypeFilter('Blackouts')}
              className={`
                text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border self-start sm:self-auto
                ${isDark
                  ? 'bg-surface-800 text-primary-400 border-surface-700 hover:bg-surface-750 hover:text-primary-300'
                  : 'bg-white text-primary-600 border-surface-300 hover:bg-surface-50 shadow-sm'
                }
              `}
            >
              <span>Go to Blackout Section ({shadowBlackoutsCount})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
