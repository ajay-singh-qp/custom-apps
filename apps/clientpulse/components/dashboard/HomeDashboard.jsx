'use client';
import { useContext, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { StatCard } from './StatCard';
import { AttentionCenter } from './AttentionCenter';
import { UpcomingActions } from './UpcomingActions';
import { StatDetailView } from './StatDetailView';
import { NRRModal } from './NRRModal';
import { CheckpointReminderModal } from './CheckpointReminderModal';
import { Users, AlertTriangle, Calendar, Clock, Activity, TrendingUp, X, PartyPopper, DollarSign, CheckSquare, ChevronRight } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { useNavigate } from '@/components/common/NavigationShim';

export function HomeDashboard() {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { clients, alerts, loading } = useContext(AppContext);
  const [analytics, setAnalytics] = useState(null);
  const [activeStat, setActiveStat] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showNRRModal, setShowNRRModal] = useState(false);
  const [showCheckpointModal, setShowCheckpointModal] = useState(false);
  const [formulas, setFormulas] = useState(null);

  useEffect(() => {
    api.get('/analytics').then(setAnalytics).catch(() => {});
    api.get('/admin/formulas')
      .then(res => {
        if (res?.formulas && Array.isArray(res.formulas)) {
          const map = {};
          for (const f of res.formulas) map[f.key] = f.expression;
          setFormulas(map);
        }
      })
      .catch(() => {});
    
    // Poll sync status
    const checkSync = () => {
      api.get('/mcp/sync/status')
        .then(res => setIsSyncing(res.is_syncing))
        .catch(() => {});
    };
    checkSync();
    const interval = setInterval(checkSync, 3000);
    return () => clearInterval(interval);
  }, []);

  const [showRenewalModal, setShowRenewalModal] = useState(false);
  const [currentRenewalAlert, setCurrentRenewalAlert] = useState(null);

  useEffect(() => {
    if (alerts && alerts.length > 0) {
      const renewal = alerts.find(a => a.alert_type === 'Renewal Modal' && !a.is_read);
      if (renewal) {
        setCurrentRenewalAlert(renewal);
        setShowRenewalModal(true);
      }
    }
  }, [alerts]);

  const dismissRenewalAlert = async () => {
    setShowRenewalModal(false);
    if (currentRenewalAlert) {
      try {
        await api.patch(`/alerts/${currentRenewalAlert.id}`, { is_read: true, is_archived: true });
      } catch (err) {
        console.error("Failed to dismiss renewal alert", err);
      }
    }
  };

  const isClientChurned = (c) =>
    c.status === 'Churned' || c.renewal_status === 'Churned' || c.renewal_status === 'Cancelled';
  const isClientUpgraded = (c) =>
    c.status === 'Upgraded' || c.renewal_status === 'Upgraded' || c.license_change_type === 'Upgrade';

  const totalClients = clients.length;
  const churnedClients = clients.filter(isClientChurned).length;
  const upgradedClients = clients.filter(isClientUpgraded).length;
  
  const activeClients = clients.filter(c => !isClientChurned(c));
  const pendingCheckpointClients = clients.filter(c => !isClientChurned(c) && !c.monthly_checkin_done);
  const renewalClients = clients.filter(c => {
    if (!c.renewal_date || isClientChurned(c)) return false;
    const days = (new Date(c.renewal_date) - new Date()) / (1000 * 60 * 60 * 24);
    return days <= 60 && days >= 0;
  }).length;
  const avgHealth = activeClients.length
    ? Math.round(activeClients.reduce((sum, c) => sum + (c.health_score || 0), 0) / activeClients.length)
    : 0;

  const totalValueManaged = analytics?.total_contract_value_managed ?? 
    clients.reduce((sum, c) => sum + (c.contract_value || 0), 0);

  const { user } = useAuth();
  const firstName = user?.name ? user.name.split(' ')[0] : 'there';
  const greeting = `Welcome ${firstName}!`;

  if (loading && clients.length === 0) {
    return (
      <div id="hd-loading-container" className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 sm:space-y-8">
        <div id="hd-loading-header" className="flex flex-col gap-4">
          <div className={`h-9 w-64 rounded-lg animate-pulse ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`} />
          <div className={`h-4 w-96 rounded-lg animate-pulse ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`} />
        </div>
        <div id="hd-loading-grid" className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className={`p-5 rounded-xl animate-pulse ${isDark ? 'bg-surface-800/50' : 'bg-surface-100'}`}>
              <div className={`h-4 w-20 rounded mb-3 ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />
              <div className={`h-8 w-12 rounded ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div id="hd-main-dashboard" className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 sm:space-y-8 hd-container overflow-x-hidden">
      {/* Renewal Modal */}
      {showRenewalModal && currentRenewalAlert && (
        <div id="hd-renewal-modal-overlay" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <motion.div 
            id="hd-renewal-modal-content"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`relative w-full max-w-md p-6 rounded-2xl shadow-xl ${isDark ? 'bg-surface-800' : 'bg-white'}`}
          >
            <button id="hd-btn-dismiss-renewal" onClick={dismissRenewalAlert} className="absolute top-4 right-4 p-2 rounded-full hover:bg-surface-500/10 cursor-pointer">
              <X className="w-5 h-5 text-surface-400" />
            </button>
            <div id="hd-renewal-modal-body" className="flex flex-col items-center text-center gap-4 mt-2">
              <div className="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <PartyPopper className="w-6 h-6" />
              </div>
              <h2 id="hd-renewal-title" className={`text-xl font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>{currentRenewalAlert.title}</h2>
              <p id="hd-renewal-desc" className={`text-sm ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>{currentRenewalAlert.description}</p>
              <button id="hd-btn-awesome" onClick={dismissRenewalAlert} className="mt-4 w-full py-2 px-4 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg transition-colors cursor-pointer">
                Awesome!
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Header */}
      <div id="hd-header-section" className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div id="hd-greeting-wrapper" className="flex flex-col gap-1">
          <h1 id="hd-greeting-title" className={`text-3xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
            {greeting}
          </h1>
          <p id="hd-greeting-subtitle" className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
            Here's what's happening with your accounts today.
          </p>
        </div>
        
        {totalValueManaged > 0 && (
          <motion.div
            id="hd-nrr-card"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            onClick={() => setShowNRRModal(true)}
            className={`
              cursor-pointer relative overflow-hidden group flex items-center gap-3.5 px-4 py-2.5 rounded-2xl border backdrop-blur-xl shadow-sm transition-all duration-300
              ${isDark 
                ? 'bg-gradient-to-br from-surface-900/90 via-surface-900/60 to-surface-800/80 border-surface-700/60 shadow-black/20 hover:border-emerald-500/40 hover:shadow-emerald-950/20' 
                : 'bg-gradient-to-br from-white via-white to-emerald-50/30 border-surface-200/80 shadow-surface-200/50 hover:border-emerald-300 hover:shadow-emerald-100/50'
              }
            `}
          >
            {/* Ambient emerald background glow */}
            <div id="hd-nrr-glow" className="absolute -right-4 -bottom-4 w-16 h-16 bg-emerald-500/10 rounded-full blur-xl pointer-events-none group-hover:bg-emerald-500/20 transition-all duration-500" />
            
            {/* Stat Icon Pill */}
            <div id="hd-nrr-icon" className={`
              w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform duration-300 group-hover:scale-105
              ${isDark
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                : 'bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-sm'
              }
            `}>
              <DollarSign className="w-5 h-5" />
            </div>

            {/* Typography */}
            <div id="hd-nrr-typography" className="flex flex-col min-w-0 pr-1">
              <div className="flex items-center justify-between w-full">
                <span id="hd-nrr-label" className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Total Value Managed
                </span>
              </div>
              <div className="flex items-end gap-3 mt-1">
                <div id="hd-nrr-value" className={`text-xl font-extrabold tracking-tight leading-none ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  ${totalValueManaged.toLocaleString()}
                </div>
              </div>
              <div id="hd-nrr-breakdown" className="flex items-center gap-3 mt-1">
                {analytics?.value_renewed !== undefined && (
                  <span id="hd-nrr-renewed" className="text-[10px] font-medium text-emerald-500">Renewed: ${analytics.value_renewed.toLocaleString()}</span>
                )}
                {analytics?.value_lost !== undefined && (
                  <span id="hd-nrr-lost" className="text-[10px] font-medium text-red-500">Lost: ${analytics.value_lost.toLocaleString()}</span>
                )}
                {analytics?.net_retention_rate !== undefined && (
                  <span id="hd-nrr-rate" className={`text-[10px] font-bold ${analytics.net_retention_rate >= 100 ? 'text-emerald-500' : 'text-amber-500'}`}>
                    NRR: {analytics.net_retention_rate}%
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <NRRModal id="hd-nrr-modal-component" isOpen={showNRRModal} onClose={() => setShowNRRModal(false)} analytics={analytics} formulas={formulas} />

      {/* Subtle CSM Cadence Reminder Banner (Item 12) */}
      {pendingCheckpointClients.length > 0 && (
        <motion.div
          id="csm_checkpoints_reminder_banner"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-xl px-4 py-2.5 border flex items-center justify-between gap-3 flex-wrap transition-all ${
            isDark
              ? 'bg-surface-900/60 border-surface-800 text-surface-300'
              : 'bg-surface-50 border-surface-200 text-surface-700'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckSquare className="w-4 h-4 text-primary-400 shrink-0" />
            <p className={`text-xs truncate ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
              <span className="font-semibold">Cadence Reminder:</span> {pendingCheckpointClients.length} accounts awaiting cadence checkpoints this cycle.
            </p>
          </div>

          <button
            id="csm_btn_review_fill_checkpoints"
            onClick={() => navigate('/checkpoints')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ml-auto ${
              isDark
                ? 'bg-surface-800 hover:bg-surface-700 text-primary-400 border border-surface-700'
                : 'bg-white hover:bg-surface-100 text-primary-600 border border-surface-200'
            }`}
          >
            <span>Fill Cadence</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      {/* Checkpoint Reminder Modal */}
      <CheckpointReminderModal
        isOpen={showCheckpointModal}
        onClose={() => setShowCheckpointModal(false)}
        pendingClients={pendingCheckpointClients}
      />

      {/* Sync Banner */}
      {isSyncing && (
        <div id="hd-sync-banner" className={`rounded-xl p-4 flex items-center gap-3 border ${isDark ? 'bg-primary-900/20 border-primary-800/50' : 'bg-primary-50 border-primary-100'}`}>
          <Activity className="w-5 h-5 text-primary-500 animate-pulse" />
          <div id="hd-sync-banner-text">
            <h3 className={`text-sm font-medium ${isDark ? 'text-primary-400' : 'text-primary-700'}`}>Data Synchronization in Progress</h3>
            <p className={`text-xs ${isDark ? 'text-primary-300/70' : 'text-primary-600/70'}`}>Fetching the latest updates from QuestionPro. The dashboard will update automatically...</p>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div id="hd-stats-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div id="hd-stat-total-clients"><StatCard label="Total Clients" value={totalClients} icon={Users} color="primary" onClick={() => setActiveStat(null)} /></div>
        <div id="hd-stat-avg-health"><StatCard label="Avg Health" value={avgHealth} icon={Activity} color="emerald" suffix="%" /></div>
        <div id="hd-stat-renewals"><StatCard label="Renewals Due" value={renewalClients} icon={Calendar} color="amber" onClick={() => setActiveStat('Renewals Due')} /></div>
        <div id="hd-stat-upgraded"><StatCard label="Upgraded" value={upgradedClients} icon={TrendingUp} color="teal" onClick={() => setActiveStat('Upgraded')} /></div>
        <div id="hd-stat-churned"><StatCard label="Churned" value={churnedClients} icon={Clock} color="slate" onClick={() => setActiveStat('Churned')} /></div>
      </div>

      {/* Content Grid */}
      <div id="hd-content-area">
        {activeStat ? (
          <div id="hd-stat-detail-view"><StatDetailView activeStat={activeStat} onClose={() => setActiveStat(null)} /></div>
        ) : (
          <div id="hd-widgets-grid" className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div id="hd-widget-attention"><AttentionCenter /></div>
            <div id="hd-widget-upcoming"><UpcomingActions /></div>
          </div>
        )}
      </div>
    </div>
  );
}
