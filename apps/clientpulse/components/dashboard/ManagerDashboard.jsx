'use client';
import { formatDate } from '@/utils/formatters';
import { useContext, useEffect, useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Users, Shield, Activity, Calendar, TrendingUp, AlertTriangle,
  DollarSign, ArrowUpDown, Search, Clock, Zap, BarChart3, Globe,
  ChevronRight, Lightbulb, Monitor, UserCheck, RefreshCw, GripVertical, RotateCcw, Maximize2,
  Briefcase, ShieldX
} from 'lucide-react';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { NRRModal } from './NRRModal';
import { ExpansionDetailModal } from './ExpansionDetailModal';
import { AddonProjectsWidget } from './AddonProjectsWidget';
import { ExpansionLeaderboardWidget } from './ExpansionLeaderboardWidget';
import { QbrMeetingsWidget } from './QbrMeetingsWidget';
import { ChurnedAccountsWidget } from './ChurnedAccountsWidget';
import { CsmSkillsDrillDownWidget } from './CsmSkillsDrillDownWidget';
import { ManagerProductUpdatesWidget } from './ManagerProductUpdatesWidget';
import { ManagerAiResearcherWidget } from './ManagerAiResearcherWidget';
import { LeadershipCheckinReadOnlyModal } from '../client/ConfirmCheckinModal';
import { api } from '../../api/client';
import { evaluateFormula, getDefaultFormulaMap } from '@/lib/formulaEngine';
import { useNavigate } from '@/components/common/NavigationShim';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  AreaChart, Area
} from 'recharts';

// ─── Shared Glass Card ───
function GlassCard({ children, className = '', delay = 0, onClick }) {
  const { isDark } = useTheme();
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      onClick={onClick}
      className={`rounded-2xl border backdrop-blur-xl shadow-lg transition-all duration-300 flex flex-col h-full ${
        isDark
          ? 'bg-surface-900/50 border-surface-700/50'
          : 'bg-white/80 border-white/40 shadow-surface-200/50'
      } ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {children}
    </motion.div>
  );
}

// ─── Top Stat Card ───
function TopStatCard({ label, value, icon: Icon, color, percentage, subtitle, onClick, isDark }) {
  const colorStyles = {
    primary:  { bg: 'from-primary-500/20 to-primary-600/5', icon: 'bg-primary-500/15 text-primary-400 border-primary-500/25', text: 'text-primary-400' },
    emerald:  { bg: 'from-emerald-500/20 to-emerald-600/5', icon: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25', text: 'text-emerald-400' },
    rose:     { bg: 'from-rose-500/20 to-rose-600/5', icon: 'bg-rose-500/15 text-rose-400 border-rose-500/25', text: 'text-rose-400' },
    amber:    { bg: 'from-amber-500/20 to-amber-600/5', icon: 'bg-amber-500/15 text-amber-400 border-amber-500/25', text: 'text-amber-400' },
    violet:   { bg: 'from-violet-500/20 to-violet-600/5', icon: 'bg-violet-500/15 text-violet-400 border-violet-500/25', text: 'text-violet-400' },
    cyan:     { bg: 'from-cyan-500/20 to-cyan-600/5', icon: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25', text: 'text-cyan-400' },
  };
  const cs = colorStyles[color] || colorStyles.primary;

  return (
    <motion.div
      whileHover={{ scale: 1.03, y: -3 }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl p-4 cursor-pointer group transition-all duration-300 ${
        isDark
          ? 'bg-surface-800/40 backdrop-blur-md border border-white/5 hover:border-primary-500/30'
          : 'bg-white border border-surface-200 hover:border-primary-300 shadow-sm hover:shadow-lg'
      }`}
    >
      <div className={`absolute -right-6 -top-6 w-20 h-20 rounded-full bg-gradient-to-br ${cs.bg} blur-2xl opacity-40 group-hover:opacity-70 transition-opacity`} />
      <div className="relative z-10 flex items-start justify-between">
        <div>
          <div className={`text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
            {value}
          </div>
          <div className={`text-[11px] font-semibold uppercase tracking-wider mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            {label}
          </div>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${cs.icon}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {(percentage !== undefined || subtitle) && (
        <div className="relative z-10 mt-2 flex items-center gap-1.5">
          {percentage !== undefined && (
            <span className={`text-[11px] font-bold ${cs.text}`}>{percentage}%</span>
          )}
          {subtitle && (
            <span className={`text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{subtitle}</span>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ─── Section Header ───
function SectionHeader({ icon: Icon, title, count, isDark, action, dragHandleProps, onResize }) {
  return (
    <div className={`p-4 border-b flex items-center justify-between ${isDark ? 'border-surface-700/50' : 'border-surface-200'}`}>
      <div className="flex items-center gap-2">
        {dragHandleProps && (
          <div className="flex items-center gap-1">
            <button 
              {...dragHandleProps} 
              className={`cursor-grab active:cursor-grabbing p-1 rounded-lg border transition-all ${
                isDark 
                  ? 'bg-surface-800/80 border-surface-700/80 text-surface-300 hover:text-white hover:bg-surface-700 hover:border-primary-500/50' 
                  : 'bg-surface-100 border-surface-200 text-surface-600 hover:text-surface-900 hover:bg-surface-200'
              }`} 
              title="Drag handle to reorder widget"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
            {onResize && (
              <button 
                onClick={onResize} 
                className={`p-1 rounded-lg border transition-all ${
                  isDark 
                    ? 'bg-surface-800/80 border-surface-700/80 text-surface-300 hover:text-white hover:bg-surface-700' 
                    : 'bg-surface-100 border-surface-200 text-surface-600 hover:text-surface-900 hover:bg-surface-200'
                }`} 
                title="Resize widget (compact / wide)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        {Icon && <Icon className={`w-4 h-4 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />}
        <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{title}</span>
        {count !== undefined && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-500/10 text-primary-500">{count}</span>
        )}
      </div>
      {action}
    </div>
  );
}

// ─── Sortable Widget Wrapper ───
function SortableWidget({ id, className = '', children }) {
  const { isDark } = useTheme();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : 'auto',
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} className={`h-full ${className}`}>
      {typeof children === 'function' ? children(listeners) : children}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
//  MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════
function formatCurrency(val) {
  if (val == null || isNaN(val)) return '$0';
  const num = Number(val);
  if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `$${Math.round(num / 1000)}K`;
  return `$${num.toLocaleString()}`;
}

export function ManagerDashboard() {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { clients, loading } = useContext(AppContext);
  const [users, setUsers] = useState([]);
  const isTeamLead = user?.role === 'Team Lead';
  const [selectedRegionFilter, setSelectedRegionFilter] = useState(isTeamLead && user?.region ? user.region : 'all');
  const [activeFilter, setActiveFilter] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'risk', dir: 'asc' });
  const [tableSearch, setTableSearch] = useState('');
  const [selectedCsmFilter, setSelectedCsmFilter] = useState(null);
  const [showNRRModal, setShowNRRModal] = useState(false);
  const [showExpansionModal, setShowExpansionModal] = useState(false);
  const [selectedCheckinClient, setSelectedCheckinClient] = useState(null);
  const [showLeadershipCheckinModal, setShowLeadershipCheckinModal] = useState(false);
  const [healthTrend, setHealthTrend] = useState([]);
  const [growthRegionFilter, setGrowthRegionFilter] = useState('all');
  const [formulaMap, setFormulaMap] = useState(() => getDefaultFormulaMap());
  const [isTriggeringSync, setIsTriggeringSync] = useState(false);
  const navigate = useNavigate();

  const triggerDashboardSync = async (regionScope) => {
    if (isTriggeringSync) return;
    setIsTriggeringSync(true);
    try {
      const targetRegion = regionScope && String(regionScope).toLowerCase() !== 'all' ? regionScope : null;
      const [mcpSt, hsSt] = await Promise.all([
        api.get('/mcp/status').catch(() => ({ connected: false })),
        api.get('/mcp/hubspot/status').catch(() => ({ connected: false }))
      ]);

      const mcpReady = Boolean(mcpSt?.connected || mcpSt?.is_authenticated);
      const hsReady = Boolean(hsSt?.connected || hsSt?.is_authenticated);

      if (!mcpReady && !hsReady) {
        alert("Please connect 'Connect Data' or 'Connect HubSpot' in the left sidebar before running sync.");
        return;
      }

      const started = [];
      const errors = [];
      if (mcpReady) {
        try {
          await api.post('/mcp/sync/trigger', { region: targetRegion });
          started.push('QuestionPro Data');
        } catch (e) {
          errors.push(e?.message || 'QuestionPro Data sync failed');
        }
      }
      if (hsReady) {
        try {
          await api.post('/mcp/hubspot/sync/trigger', { region: targetRegion });
          started.push('HubSpot');
        } catch (e) {
          errors.push(e?.message || 'HubSpot sync failed');
        }
      }

      if (started.length > 0) {
        const regionLabel = targetRegion || 'All Regions';
        alert(`${started.join(' & ')} sync started for ${regionLabel}.${errors.length ? `\nNote: ${errors.join('; ')}` : ''}`);
      } else {
        alert(errors[0] || 'Failed to trigger sync.');
      }
    } catch (err) {
      alert(err?.message || 'Failed to trigger sync.');
    } finally {
      setIsTriggeringSync(false);
    }
  };

  useEffect(() => {
    api.get('/analytics/health-trend')
      .then(data => {
        if (Array.isArray(data) && data.length > 0) setHealthTrend(data);
      })
      .catch(err => console.warn('Health trend load notice:', err));
    api.get('/admin/formulas')
      .then(res => {
        if (res?.formulas && Array.isArray(res.formulas)) {
          const nextMap = { ...getDefaultFormulaMap() };
          for (const f of res.formulas) nextMap[f.key] = f.expression;
          setFormulaMap(nextMap);
        }
      })
      .catch(() => {});
  }, []);

  const DEFAULT_WIDGET_ORDER = [
    'health-overview', 'region-breakdown', 'renewals-overview',
    'health-trend', 'addon-projects', 'expansion-leaderboard',
    'qbr-meetings', 'churned-accounts', 'csm-skills',
    'at-risk-clients', 'growth-opportunities', 'team-performance',
    'platform-usage', 'product-updates', 'ai-researcher', 'key-insights',
  ];
  const [widgetOrder, setWidgetOrder] = useState(() => {
    try {
      const saved = (typeof window !== 'undefined' ? localStorage.getItem(`dashboard-layout-${user?.id}`) : null);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Validate: must contain all widget IDs
        if (DEFAULT_WIDGET_ORDER.every(id => parsed.includes(id))) return parsed;
      }
    } catch {}
    return [...DEFAULT_WIDGET_ORDER];
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );
  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      setWidgetOrder(prev => {
        const oldIndex = prev.indexOf(active.id);
        const newIndex = prev.indexOf(over.id);
        const newOrder = arrayMove(prev, oldIndex, newIndex);
        (typeof window !== 'undefined' && localStorage.setItem(`dashboard-layout-${user?.id}`, JSON.stringify(newOrder)));
        return newOrder;
      });
    }
  };

  const [widgetSizes, setWidgetSizes] = useState(() => {
    try {
      const saved = (typeof window !== 'undefined' ? localStorage.getItem(`dashboard-sizes-${user?.id}`) : null);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const toggleWidgetSize = (id) => {
    setWidgetSizes(prev => {
      const currentSize = prev[id] || 1;
      const nextSize = currentSize === 3 ? 1 : currentSize + 1;
      const newSizes = { ...prev, [id]: nextSize };
      (typeof window !== 'undefined' && localStorage.setItem(`dashboard-sizes-${user?.id}`, JSON.stringify(newSizes)));
      return newSizes;
    });
  };

  const resetLayout = () => {
    setWidgetOrder([...DEFAULT_WIDGET_ORDER]);
    setWidgetSizes({});
    (typeof window !== 'undefined' && localStorage.removeItem(`dashboard-layout-${user?.id}`));
    (typeof window !== 'undefined' && localStorage.removeItem(`dashboard-sizes-${user?.id}`));
  };

  // Fetch users and health trend
  useEffect(() => {
    api.get('/admin/users').then(setUsers).catch(err => console.error('Failed to load users:', err));
    api.get('/analytics/health-trend').then(setHealthTrend).catch(err => console.error('Failed to load health trend:', err));
  }, []);

  const teamMembers = useMemo(() => {
    if (isTeamLead) {
      return users.filter(u => (u.role === 'CSM' || u.role === 'Account Manager') && u.region === user?.region);
    }
    return users.filter(u => u.role === 'CSM' || u.role === 'Team Lead' || u.role === 'Account Manager');
  }, [users]);

  // ── Base & Region-Filtered Clients ──
  const baseActiveClients = useMemo(() => clients.filter(c => c.status !== 'Churned' && c.status !== 'Inactive'), [clients]);
  const uniqueRegions = useMemo(() => {
    const regions = new Set(baseActiveClients.map(c => c.region).filter(Boolean));
    return Array.from(regions).sort();
  }, [baseActiveClients]);
  const activeClients = useMemo(() => {
    if (selectedRegionFilter === 'all') return baseActiveClients;
    return baseActiveClients.filter(c => c.region === selectedRegionFilter);
  }, [baseActiveClients, selectedRegionFilter]);

  // ── KPI Calculations ──
  const totalACV = useMemo(() => activeClients.filter(c => c.renewal_status !== 'Cancelled').reduce((s, c) => s + (c.contract_value || 0), 0), [activeClients]);
  const avgHealth = useMemo(() => {
    if (!activeClients.length) return 0;
    return Math.round(activeClients.reduce((s, c) => s + (c.health_score || 0), 0) / activeClients.length);
  }, [activeClients]);

  const healthyMinScore = useMemo(
    () => Math.max(1, Math.min(100, Math.round(evaluateFormula(formulaMap.healthy_min_score, {}, 60)))),
    [formulaMap]
  );
  const atRiskMinScore = useMemo(
    () => Math.max(0, Math.min(healthyMinScore - 1, Math.round(evaluateFormula(formulaMap.at_risk_min_score, {}, 40)))),
    [formulaMap, healthyMinScore]
  );

  const healthyClients = useMemo(() => activeClients.filter(c => (c.health_score || 0) >= healthyMinScore), [activeClients, healthyMinScore]);
  const atRiskClients = useMemo(() => activeClients.filter(c => {
    const s = c.health_score || 0;
    return s >= atRiskMinScore && s < healthyMinScore;
  }), [activeClients, healthyMinScore, atRiskMinScore]);
  const criticalClients = useMemo(() => activeClients.filter(c => (c.health_score || 0) < atRiskMinScore), [activeClients, atRiskMinScore]);

  const displayHealthTrend = useMemo(() => {
    return Array.isArray(healthTrend) ? healthTrend : [];
  }, [healthTrend]);

  const renewalBuckets = useMemo(() => {
    const now = new Date();
    let r90 = 0, r180 = 0, r365 = 0;
    const monthlyRenewals = {};
    activeClients.forEach(c => {
      if (!c.renewal_date || c.renewal_status === 'Cancelled' || c.renewal_status === 'Renewed') return;
      const d = (new Date(c.renewal_date) - now) / (1000 * 60 * 60 * 24);
      if (d >= 0 && d <= 90) r90++;
      if (d >= 0 && d <= 180) r180++;
      if (d >= 0 && d <= 365) {
        r365++;
        const monthKey = new Date(c.renewal_date).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        monthlyRenewals[monthKey] = (monthlyRenewals[monthKey] || 0) + 1;
      }
    });
    // Build chart data for next 6 months
    const chartData = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const key = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      chartData.push({ month: d.toLocaleDateString('en-US', { month: 'short' }), count: monthlyRenewals[key] || 0 });
    }
    return { r90, r180, r365, chartData };
  }, [activeClients]);

  // ── Cohort NRR & Ending ACV Calculations (Strict Separation) ──
  const regionAllClients = useMemo(() => {
    if (selectedRegionFilter === 'all') return clients;
    return clients.filter(c => c.region === selectedRegionFilter);
  }, [clients, selectedRegionFilter]);

  const upgradedClients = useMemo(
    () => regionAllClients.filter(c => c.status === 'Upgraded' || c.renewal_status === 'Upgraded' || c.license_change_type === 'Upgrade'),
    [regionAllClients]
  );

  const currentYear = new Date().getFullYear();

  const cohortMetrics = useMemo(() => {
    let startingAcv = 0;
    let expansionAcv = 0;
    let newAcv = 0;
    let contractionAcv = 0;
    let churnAcv = 0;
    let startingCohortCount = 0;
    let retainedCohortCount = 0;
    let valRenewed = 0;
    let valToBeRenewed = 0;

    const NEW_ACV_CUTOFF_MS = new Date('2026-12-10T00:00:00.000Z').getTime();
    regionAllClients.forEach(c => {
      const cv = parseFloat(c.contract_value || 0);
      const isChurned = c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned';
      const isNew =
        (c.created_at && new Date(c.created_at).getTime() >= NEW_ACV_CUTOFF_MS) ||
        (c.csm_assigned_at && new Date(c.csm_assigned_at).getTime() >= NEW_ACV_CUTOFF_MS);

      if (isChurned) {
        churnAcv += cv;
        startingCohortCount++;
      } else if (isNew) {
        newAcv += cv;
        valToBeRenewed += cv;
      } else {
        startingAcv += cv;
        startingCohortCount++;
        retainedCohortCount++;
        const wonDealsAmt = (c.deals || [])
          .filter(d => d.outcome === 'Won')
          .reduce((s, d) => s + parseFloat(d.amount || 0), 0);
        const clientAddonRev = parseFloat(c.addon_revenue || 0);
        const clientProjectRev = parseFloat(c.project_revenue || 0);
        expansionAcv += evaluateFormula(
          formulaMap.client_expansion_revenue,
          {
            won_deals_acv: wonDealsAmt,
            addon_revenue: clientAddonRev,
            project_revenue: clientProjectRev,
            contract_value: cv
          },
          wonDealsAmt > 0 ? wonDealsAmt : (clientAddonRev + clientProjectRev)
        );
        if (c.renewal_date && new Date(c.renewal_date).getFullYear() > currentYear) {
          valRenewed += cv;
        } else {
          valToBeRenewed += cv;
        }
      }
    });

    const pVars = {
      starting_acv: startingAcv,
      expansion_acv: expansionAcv,
      new_acv: newAcv,
      contraction_acv: contractionAcv,
      churn_acv: churnAcv,
      starting_cohort_customers: startingCohortCount,
      retained_cohort_customers: retainedCohortCount
    };

    const cohortEndingAcv = evaluateFormula(
      formulaMap.cohort_ending_acv,
      pVars,
      startingAcv + expansionAcv - contractionAcv - churnAcv
    );
    pVars.cohort_ending_acv = cohortEndingAcv;

    const totalEndingAcv = evaluateFormula(
      formulaMap.total_ending_acv,
      pVars,
      startingAcv + expansionAcv + newAcv - contractionAcv - churnAcv
    );
    const cohortNrr = evaluateFormula(
      formulaMap.cohort_nrr,
      pVars,
      startingAcv > 0 ? Math.round((cohortEndingAcv / startingAcv) * 1000) / 10 : 100.0
    );
    const grr = evaluateFormula(
      formulaMap.grr,
      pVars,
      startingAcv > 0 ? Math.round(((startingAcv - contractionAcv - churnAcv) / startingAcv) * 1000) / 10 : 100.0
    );
    const logoRetention = evaluateFormula(
      formulaMap.logo_retention,
      pVars,
      startingCohortCount > 0 ? Math.round((retainedCohortCount / startingCohortCount) * 1000) / 10 : 100.0
    );

    return {
      starting_acv: startingAcv,
      expansion_acv: expansionAcv,
      new_acv: newAcv,
      contraction_acv: contractionAcv,
      churn_acv: churnAcv,
      cohort_ending_acv: cohortEndingAcv,
      total_ending_acv: totalEndingAcv,
      cohort_nrr: cohortNrr,
      net_retention_rate: cohortNrr,
      grr,
      logo_retention: logoRetention,
      starting_cohort_customers: startingCohortCount,
      retained_cohort_customers: retainedCohortCount,
      valRenewed,
      valToBeRenewed
    };
  }, [regionAllClients, currentYear, formulaMap]);

  const startingValue = totalACV;
  const valueLost = cohortMetrics.churn_acv;
  const valueRenewed = cohortMetrics.valRenewed;
  const valueToBeRenewed = cohortMetrics.valToBeRenewed;
  const nrr = cohortMetrics.cohort_nrr;
  const nrrByAccounts = cohortMetrics.logo_retention;

  const modalAnalytics = useMemo(() => ({
    total_contract_value_managed: startingValue,
    value_renewed: valueRenewed,
    value_lost: valueLost,
    value_to_be_renewed: valueToBeRenewed,
    ...cohortMetrics
  }), [startingValue, valueRenewed, valueLost, valueToBeRenewed, cohortMetrics]);

  // ── Health Distribution (Donut) ──
  const healthData = useMemo(() => [
    { name: 'Healthy', value: healthyClients.length, color: '#10b981' },
    { name: 'At Risk', value: atRiskClients.length, color: '#f59e0b' },
    { name: 'Critical', value: criticalClients.length, color: '#f43f5e' },
  ], [healthyClients, atRiskClients, criticalClients]);

  // ── Region Breakdown ──
  const regionData = useMemo(() => {
    const regionMap = {};
    activeClients.forEach(c => {
      const r = c.region || 'Unknown';
      if (!regionMap[r]) regionMap[r] = { name: r, count: 0, healthy: 0, atRisk: 0, critical: 0, acv: 0 };
      regionMap[r].count++;
      regionMap[r].acv += (c.contract_value || 0);
      const s = c.health_score || 0;
      if (s >= healthyMinScore) regionMap[r].healthy++;
      else if (s >= atRiskMinScore) regionMap[r].atRisk++;
      else regionMap[r].critical++;
    });
    return Object.values(regionMap).sort((a, b) => b.count - a.count);
  }, [activeClients, healthyMinScore, atRiskMinScore]);

  // ── Top At-Risk (Critical + High Risk) ──
  const topAtRiskClients = useMemo(() => {
    return activeClients
      .filter(c => {
        const risk = (c.churn_risk || '').toUpperCase();
        return risk === 'HIGH' || risk === 'CRITICAL';
      })
      .sort((a, b) => (a.health_score || 0) - (b.health_score || 0))
      .slice(0, 5);
  }, [activeClients]);

  // ── Growth Opportunities ──
  const growthOpportunities = useMemo(() => {
    let list = activeClients;
    if (growthRegionFilter !== 'all') {
      list = list.filter(c => c.region === growthRegionFilter);
    }
    const results = [];
    list.forEach(c => {
      if (c.deals) {
        c.deals.filter(d => d.outcome === 'Open' || d.outcome === 'In Pipeline' || d.outcome === 'Pitched').forEach(d => {
          const csmName = users.find(u => u.id === c.csm_id)?.name?.split(' ')[0] || '—';
          results.push({ 
            id: c.id, 
            dealId: d.id, 
            name: c.name, 
            region: c.region || '—', 
            csmName,
            opportunity: d.name || 'Open opportunity', 
            description: d.description || '' 
          });
        });
      }
    });
    return results.slice(0, 8);
  }, [activeClients, growthRegionFilter, users]);

  // ── Team Performance (CSM Stats) ──
  const csmStats = useMemo(() => {
    let stats = teamMembers.map(member => {
      let memberClients = member.role === 'Account Manager'
        ? activeClients.filter(c => c.am_id === member.id)
        : activeClients.filter(c => c.csm_id === member.id);
      const healthy = memberClients.filter(c => (c.health_score || 0) >= healthyMinScore).length;
      const atRisk = memberClients.filter(c => (c.health_score || 0) >= atRiskMinScore && (c.health_score || 0) < healthyMinScore).length;
      const critical = memberClients.filter(c => (c.health_score || 0) < atRiskMinScore).length;
      const acv = memberClients.reduce((s, c) => s + (c.contract_value || 0), 0);
      return { id: member.id, name: member.name, role: member.role, total: memberClients.length, healthy, atRisk, critical, acv };
    });
    return stats.filter(s => s.total > 0).sort((a, b) => b.total - a.total);
  }, [teamMembers, activeClients, healthyMinScore, atRiskMinScore]);

  // ── Platform Usage ──
  const platformUsage = useMemo(() => {
    let totalLicensed = 0, totalActive = 0;
    activeClients.forEach(c => {
      totalLicensed += (c.licensed_users || 0);
      totalActive += (c.active_users || 0);
    });
    const inactiveCount = regionAllClients.filter(c => c.status === 'Churned' || c.status === 'Inactive').length;
    const adoptionRate = evaluateFormula(
      formulaMap.user_adoption_rate,
      {
        total_active_users: totalActive,
        total_licensed_users: totalLicensed,
        active_clients_count: activeClients.length,
        churned_clients_count: inactiveCount
      },
      totalLicensed > 0 ? Math.round((totalActive / totalLicensed) * 100) : 0
    );
    
    const usageList = activeClients.filter(c => c.licensed_users > 0).map(c => ({
      id: c.id,
      name: c.name,
      rate: Math.round(((c.active_users || 0) / c.licensed_users) * 100)
    })).sort((a, b) => b.rate - a.rate);
    
    const topActive = usageList.slice(0, 3);
    const leastActive = usageList.slice(-3).reverse();

    return { totalActive: activeClients.length, totalInactive: inactiveCount, totalAll: regionAllClients.length, adoptionRate, totalLicensed, totalActiveUsers: totalActive, topActive, leastActive };
  }, [activeClients, regionAllClients, formulaMap]);

  // ── Key Insights ──
  const keyInsights = useMemo(() => {
    const insights = [];
    // Health trend
    if (criticalClients.length > 0) {
      insights.push({ type: 'warning', text: `${criticalClients.length} client${criticalClients.length > 1 ? 's are' : ' is'} in critical health. Immediate attention recommended.` });
    }
    // Renewals
    if (renewalBuckets.r90 > 0) {
      insights.push({ type: 'info', text: `${renewalBuckets.r90} renewal${renewalBuckets.r90 > 1 ? 's' : ''} due in the next 90 days.` });
    }
    // Region performance
    if (regionData.length > 1) {
      const bestRegion = regionData.reduce((best, r) => {
        const healthPct = r.count > 0 ? (r.healthy / r.count) * 100 : 0;
        const bestPct = best.count > 0 ? (best.healthy / best.count) * 100 : 0;
        return healthPct > bestPct ? r : best;
      });
      const pct = bestRegion.count > 0 ? Math.round((bestRegion.healthy / bestRegion.count) * 100) : 0;
      insights.push({ type: 'success', text: `${bestRegion.name} region has the highest proportion of healthy clients (${pct}%).` });
    }
    // Growth
    if (growthOpportunities.length > 0) {
      insights.push({ type: 'info', text: `${growthOpportunities.length} client${growthOpportunities.length > 1 ? 's have' : ' has'} active growth opportunities.` });
    }
    // Avg health
    if (avgHealth >= 70) {
      insights.push({ type: 'success', text: `Average portfolio health score is ${avgHealth}/100 — portfolio is in good shape.` });
    } else if (avgHealth >= 40) {
      insights.push({ type: 'warning', text: `Average portfolio health score is ${avgHealth}/100 — needs improvement.` });
    }
    // Expansion & Add-On/Project Revenue AI Insights (never double-count deals vs client columns)
    let totalAddons = 0;
    let totalProjects = 0;
    let totalExpansionDeals = 0;
    activeClients.forEach(c => {
      const wonDeals = (c.deals || []).filter(d => d.outcome === 'Won');
      if (wonDeals.length > 0) {
        wonDeals.forEach(d => {
          const amt = parseFloat(d.amount || 0);
          const dtype = (d.deal_type || '').toLowerCase();
          if (dtype === 'project' || d.project_type) totalProjects += amt;
          else if (dtype === 'addon' || dtype === 'add-on' || d.addon_type) totalAddons += amt;
          else totalExpansionDeals += amt;
        });
      } else {
        totalAddons += parseFloat(c.addon_revenue || 0);
        totalProjects += parseFloat(c.project_revenue || 0);
      }
    });
    const combinedGrowth = totalExpansionDeals + totalAddons + totalProjects;

    if (combinedGrowth > 0) {
      insights.push({ 
        type: 'success', 
        text: `Growth Summary: ${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(combinedGrowth)} in closed expansion, add-on & project revenue (${formatCurrency(totalAddons)} in add-ons, ${formatCurrency(totalProjects)} in services, ${formatCurrency(totalExpansionDeals)} in contract expansions).` 
      });
    }
    
    return insights;
  }, [criticalClients, renewalBuckets, regionData, growthOpportunities, avgHealth, activeClients]);

  // ── Table filter counts ──
  const filterCounts = useMemo(() => {
    const atRisk = activeClients.filter(c => (c.health_score < healthyMinScore && c.health_score >= 45) || c.churn_risk === 'HIGH').length;
    const renewals = activeClients.filter(c => {
      if (!c.renewal_date) return false;
      const d = Math.round((new Date(c.renewal_date) - new Date()) / (1000 * 60 * 60 * 24));
      return d <= 90 && d >= 0;
    }).length;
    const healthy = activeClients.filter(c => c.health_score >= healthyMinScore).length;
    const critical = activeClients.filter(c => (c.health_score || 0) < 45).length;
    const churned = regionAllClients.filter(c => c.status === 'Churned').length;

    return {
      all: activeClients.length,
      'at-risk': atRisk,
      renewal: renewals,
      healthy,
      critical,
      churned
    };
  }, [activeClients, regionAllClients, healthyMinScore]);

  // ── Table filtering ──
  const filteredTableClients = useMemo(() => {
    let list = activeFilter === 'churned' 
      ? regionAllClients.filter(c => c.status === 'Churned')
      : [...activeClients];

    if (activeFilter === 'at-risk') {
      list = list.filter(c => (c.health_score < healthyMinScore && c.health_score >= 45) || c.churn_risk === 'HIGH');
    } else if (activeFilter === 'renewal') {
      list = list.filter(c => {
        if (!c.renewal_date) return false;
        if (['Churned', 'Inactive'].includes(c.status)) return false;
        if (['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(c.renewal_status)) return false;
        const d = Math.round((new Date(c.renewal_date) - new Date()) / (1000 * 60 * 60 * 24));
        return d <= 90 && d >= 0;
      });
    } else if (activeFilter === 'healthy') {
      list = list.filter(c => c.health_score >= healthyMinScore);
    } else if (activeFilter === 'critical') {
      list = list.filter(c => (c.health_score || 0) < 45);
    }
    
    if (selectedCsmFilter) {
      list = list.filter(c => c.csm_id === selectedCsmFilter.id || c.am_id === selectedCsmFilter.id);
    }
    if (tableSearch) {
      const q = tableSearch.toLowerCase();
      list = list.filter(c => c.name.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      let aVal, bVal;
      switch (sortConfig.key) {
        case 'name':
          aVal = (a.name || ''); bVal = (b.name || '');
          return sortConfig.dir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
        case 'health': aVal = a.health_score || 0; bVal = b.health_score || 0; return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        case 'acv': aVal = a.contract_value || 0; bVal = b.contract_value || 0; return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        case 'renewal':
          aVal = a.renewal_date ? new Date(a.renewal_date).getTime() : Infinity; bVal = b.renewal_date ? new Date(b.renewal_date).getTime() : Infinity;
          return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        case 'risk':
          const riskOrder = { 'CRITICAL': 0, 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3 };
          aVal = riskOrder[(a.churn_risk || 'LOW').toUpperCase()] ?? 4; bVal = riskOrder[(b.churn_risk || 'LOW').toUpperCase()] ?? 4;
          return sortConfig.dir === 'asc' ? aVal - bVal : bVal - aVal;
        default: return 0;
      }
    });
    return list;
  }, [activeClients, clients, activeFilter, tableSearch, sortConfig, selectedCsmFilter]);

  const handleSort = (key) => setSortConfig(prev => ({ key, dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));

  const firstName = user?.name ? user.name.split(' ')[0] : 'there';

  // ── Loading State ──
  if (loading && clients.length === 0) {
    return (
      <div className="p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
        <div className="flex flex-col gap-3">
          <div className={`h-9 w-64 rounded-lg animate-pulse ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`} />
          <div className={`h-4 w-96 rounded-lg animate-pulse ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`p-5 rounded-xl animate-pulse ${isDark ? 'bg-surface-800/50' : 'bg-surface-100'}`}>
              <div className={`h-8 w-12 rounded mb-3 ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />
              <div className={`h-4 w-20 rounded ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const regionColorMap = {
    'US': { bg: 'from-blue-500/20 to-blue-600/10', text: 'text-blue-400', bar: '#3b82f6' },
    'Canada': { bg: 'from-cyan-500/20 to-cyan-600/10', text: 'text-cyan-400', bar: '#06b6d4' },
    'EU Region': { bg: 'from-emerald-500/20 to-emerald-600/10', text: 'text-emerald-400', bar: '#10b981' },
    'AMEA': { bg: 'from-amber-500/20 to-amber-600/10', text: 'text-amber-400', bar: '#f59e0b' },
    'Unknown': { bg: 'from-surface-500/20 to-surface-600/10', text: 'text-surface-400', bar: '#6b7280' },
  };

  // ═══════════════════════════════════════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════════════════════════════════════
  return (
    <div id="manager_view_root_container" className="p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* ═══ ROW 1: HEADER ═══ */}
      <div id="manager_header_section" className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 id="manager_greeting_heading" className={`text-3xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
            Welcome {firstName}!
          </h1>
          <p id="manager_greeting_subtext" className={`text-sm mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Here's what's happening{selectedRegionFilter !== 'all' ? ` in ${selectedRegionFilter}` : ' across all regions'}.
          </p>
        </div>
        <div id="manager_header_actions" className="flex items-center gap-3 flex-wrap">
          <button
            id="manager_reset_layout_button"
            onClick={resetLayout}
            className={`flex items-center gap-1.5 text-[10px] font-bold uppercase px-3 py-2 rounded-xl border transition-colors ${isDark ? 'bg-surface-800 border-surface-700 text-surface-400 hover:text-surface-200 hover:border-surface-600' : 'bg-white border-surface-200 text-surface-400 hover:text-surface-600 hover:border-surface-300'}`}
            title="Reset widget layout to default"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Layout
          </button>
          {!isTeamLead && startingValue > 0 && (
            <motion.div
              id="manager_portfolio_nrr_pill"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={() => setShowNRRModal(true)}
              className={`cursor-pointer group relative overflow-hidden flex items-center gap-3 px-4 py-2.5 rounded-2xl border backdrop-blur-xl shadow-sm transition-all duration-300 ${isDark
                ? 'bg-gradient-to-br from-surface-900/90 via-surface-900/60 to-surface-800/80 border-surface-700/60 hover:border-emerald-500/40'
                : 'bg-gradient-to-br from-white via-white to-emerald-50/30 border-surface-200/80 hover:border-emerald-300'}`}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${isDark ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25' : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'}`}>
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Portfolio Value</span>
                <span className={`text-lg font-extrabold leading-none ${isDark ? 'text-white' : 'text-surface-900'}`}>{formatCurrency(startingValue)}</span>
                <span className={`text-[10px] font-bold mt-0.5 ${nrr >= 100 ? 'text-emerald-500' : 'text-amber-500'}`}>NRR: {nrr}%</span>
              </div>
            </motion.div>
          )}
          {isTeamLead ? (
            <div id="manager_region_badge" className={`text-sm px-4 py-2.5 rounded-xl border font-semibold flex items-center gap-2 ${isDark ? 'bg-surface-800 border-surface-700 text-primary-400' : 'bg-primary-50 border-primary-200 text-primary-700'}`}>
              {user?.region || 'Region'}
              <button
                id="manager_sync_region_button"
                type="button"
                disabled={isTriggeringSync}
                onClick={() => triggerDashboardSync(user?.region || null)}
                className={`p-1 rounded-md transition-colors disabled:opacity-50 ${isDark ? 'hover:bg-surface-700 text-surface-400 hover:text-white' : 'hover:bg-primary-100 text-primary-600 hover:text-primary-800'}`}
                title="Sync Region Data"
              >
                <RefreshCw className={`w-4 h-4 ${isTriggeringSync ? 'animate-spin' : ''}`} />
              </button>
            </div>
          ) : (
            <div id="manager_region_selector_container" className="flex items-center gap-2">
              <select
                id="manager_region_filter_select"
                value={selectedRegionFilter}
                onChange={e => setSelectedRegionFilter(e.target.value)}
                className={`text-sm px-4 py-2.5 rounded-xl border font-medium cursor-pointer transition-colors ${isDark ? 'bg-surface-800 border-surface-700 text-surface-300 hover:border-surface-600' : 'bg-white border-surface-200 text-surface-700 hover:border-surface-300'}`}
              >
                <option value="all">All Regions</option>
                {uniqueRegions.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                id="manager_sync_region_button"
                type="button"
                disabled={isTriggeringSync}
                onClick={() => triggerDashboardSync(selectedRegionFilter)}
                className={`text-sm px-3 py-2.5 rounded-xl border font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 ${isDark ? 'bg-surface-800 border-surface-700 text-surface-300 hover:text-white hover:border-primary-500/50' : 'bg-white border-surface-200 text-surface-700 hover:border-primary-400'}`}
                title="Sync Selected Region Data"
              >
                <RefreshCw className={`w-4 h-4 ${isTriggeringSync ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isTriggeringSync ? 'Syncing...' : 'Sync'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ═══ ROW 2: TOP STAT CARDS ═══ */}
      <div id="manager_top_kpi_grid" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <TopStatCard 
          id="manager_overall_revenue_metric"
          label="Overall Revenue" 
          value={formatCurrency(startingValue)} 
          icon={DollarSign} 
          color="primary"
          percentage={nrr}
          subtitle="Cohort NRR"
          onClick={() => setShowNRRModal(true)} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_overall_health_metric"
          label="Overall Health" 
          value={`${avgHealth}%`} 
          icon={Activity} 
          color="emerald"
          percentage={activeClients.length > 0 ? Math.round((healthyClients.length / activeClients.length) * 100) : 0}
          subtitle="Healthy Accounts"
          onClick={() => setActiveFilter(prev => prev === 'healthy' ? null : 'healthy')} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_expansion_revenue_metric"
          label="Expansion Revenue" 
          value={formatCurrency(activeClients.reduce((sum, c) => {
            const wonDealsAmt = (c.deals || []).filter(d => d.outcome === 'Won').reduce((s, d) => s + parseFloat(d.amount || 0), 0);
            const fallbackAddon = parseFloat(c.addon_revenue || 0);
            const fallbackProj = parseFloat(c.project_revenue || 0);
            return sum + evaluateFormula(
              formulaMap.client_expansion_revenue,
              {
                won_deals_acv: wonDealsAmt,
                addon_revenue: fallbackAddon,
                project_revenue: fallbackProj,
                contract_value: parseFloat(c.contract_value || 0)
              },
              wonDealsAmt > 0 ? wonDealsAmt : (fallbackAddon + fallbackProj)
            );
          }, 0))} 
          icon={TrendingUp} 
          color="cyan"
          subtitle="Click for Breakdown" 
          onClick={() => setShowExpansionModal(true)}
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_addon_projects_metric"
          label="Add-Ons & Projects" 
          value={formatCurrency(activeClients.reduce((sum, c) => {
            const wonDeals = (c.deals || []).filter(d => d.outcome === 'Won');
            if (wonDeals.length > 0) {
              return sum + wonDeals.reduce((s, d) => s + parseFloat(d.amount || 0), 0);
            }
            return sum + parseFloat(c.addon_revenue || 0) + parseFloat(c.project_revenue || 0);
          }, 0))} 
          icon={Briefcase} 
          color="violet"
          subtitle="Won Modules & Svcs"
          onClick={() => document.getElementById('manager_addon_projects_widget')?.scrollIntoView({ behavior: 'smooth' })}
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_renewals_due_metric"
          label="Renewals Due" 
          value={renewalBuckets.r90} 
          icon={Calendar} 
          color="amber"
          subtitle="Next 90 Days"
          onClick={() => setActiveFilter(prev => prev === 'renewal' ? null : 'renewal')} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_churned_accounts_metric"
          label="Churned Accounts" 
          value={regionAllClients.filter(c => c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned').length} 
          icon={ShieldX} 
          color="rose"
          subtitle={`${formatCurrency(valueLost)} Lost ACV`}
          onClick={() => { setActiveFilter(prev => prev === 'churned' ? null : 'churned'); document.getElementById('client-table-section')?.scrollIntoView({ behavior: 'smooth' }); }}
          isDark={isDark} 
        />
      </div>

      {/* ═══ DRAGGABLE WIDGET GRID ═══ */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={widgetOrder} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {widgetOrder.map(widgetId => {
              const widgetMap = {
                'health-overview': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Activity} title="Client Health Overview" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-4">
                      <div className="flex items-center gap-4">
                        <div className="relative w-40 h-40 flex-shrink-0">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie data={healthData} cx="50%" cy="50%" innerRadius={45} outerRadius={68} paddingAngle={4} dataKey="value" stroke="none">
                                {healthData.map((entry, i) => (<Cell key={`c-${i}`} fill={entry.color} />))}
                              </Pie>
                              <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 8px 20px -4px rgba(0,0,0,0.15)', backgroundColor: isDark ? '#1f2937' : '#ffffff', color: isDark ? '#fff' : '#000', fontSize: '12px' }} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="text-center">
                              <div className={`text-2xl font-extrabold ${avgHealth >= 70 ? 'text-emerald-500' : avgHealth >= 40 ? 'text-amber-500' : 'text-rose-500'}`}>{avgHealth}%</div>
                              <div className={`text-[8px] uppercase font-bold tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Avg Health</div>
                              <div className={`text-[9px] font-medium ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{activeClients.length} Clients</div>
                            </div>
                          </div>
                        </div>
                        <div className="flex-1 space-y-3">
                          {healthData.map(entry => (
                            <div key={entry.name} className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
                                <span className={`text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>{entry.name}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`text-sm font-bold ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>{entry.value}</span>
                                <span className={`text-xs ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                                  ({activeClients.length > 0 ? Math.round((entry.value / activeClients.length) * 100) : 0}%)
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </GlassCard>
                ),
                'region-breakdown': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Globe} title="Clients by Region" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-4 space-y-3">
                      {regionData.map(r => {
                        const rc = regionColorMap[r.name] || regionColorMap['Unknown'];
                        const pct = activeClients.length > 0 ? Math.round((r.count / activeClients.length) * 100) : 0;
                        return (
                          <div key={r.name} className={`p-3 rounded-xl border transition-colors ${isDark ? 'border-surface-700/50 hover:border-surface-600/50' : 'border-surface-200 hover:border-surface-300'}`}>
                            <div className="flex items-center justify-between mb-2">
                              <span className={`font-semibold text-sm ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>{r.name}</span>
                              <div className="flex items-center gap-2">
                                <span className={`text-lg font-extrabold ${isDark ? 'text-white' : 'text-surface-900'}`}>{r.count}</span>
                                <span className={`text-xs font-bold ${rc.text}`}>{pct}%</span>
                              </div>
                            </div>
                            <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-surface-800' : 'bg-surface-100'}`}>
                              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: rc.bar }} />
                            </div>
                            <div className="flex gap-3 mt-2 text-[10px] font-bold">
                              <span className="text-emerald-500">{r.healthy} Healthy</span>
                              <span className="text-amber-500">{r.atRisk} At Risk</span>
                              <span className="text-rose-500">{r.critical} Critical</span>
                              <span className={`ml-auto ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{formatCurrency(r.acv)}</span>
                            </div>
                          </div>
                        );
                      })}
                      {regionData.length === 0 && (
                        <div className={`text-center py-8 text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>No region data available</div>
                      )}
                    </div>
                  </GlassCard>
                ),
                'renewals-overview': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Calendar} title="Renewals Overview" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-4">
                      <div className="grid grid-cols-3 gap-3 mb-4">
                        {[
                          { label: 'Next 90 Days', value: renewalBuckets.r90, color: 'rose' },
                          { label: 'Next 180 Days', value: renewalBuckets.r180, color: 'amber' },
                          { label: 'Next 12 Months', value: renewalBuckets.r365, color: 'primary' },
                        ].map(b => (
                          <div key={b.label} className={`text-center p-3 rounded-xl ${isDark ? 'bg-surface-800/50' : 'bg-surface-50'}`}>
                            <div className={`text-2xl font-extrabold ${
                              b.color === 'rose' ? 'text-rose-500' : b.color === 'amber' ? 'text-amber-500' : isDark ? 'text-primary-400' : 'text-primary-600'
                            }`}>{b.value}</div>
                            <div className={`text-[9px] font-bold uppercase tracking-wider mt-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>{b.label}</div>
                          </div>
                        ))}
                      </div>
                      <div className="h-[140px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={renewalBuckets.chartData} barSize={20}>
                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#e5e7eb'} />
                            <XAxis dataKey="month" tick={{ fontSize: 10, fill: isDark ? '#9ca3af' : '#6b7280' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 10, fill: isDark ? '#9ca3af' : '#6b7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', backgroundColor: isDark ? '#1f2937' : '#fff', color: isDark ? '#fff' : '#000', fontSize: '12px' }} />
                            <Bar dataKey="count" fill={isDark ? '#8b5cf6' : '#7c3aed'} radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </GlassCard>
                ),
                'health-trend': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={BarChart3} title="Client Health Trend" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-4">
                      <div className="h-[220px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={displayHealthTrend}>
                            <defs>
                              <linearGradient id="gradHealthy" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                              </linearGradient>
                              <linearGradient id="gradAtRisk" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                              </linearGradient>
                              <linearGradient id="gradCritical" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#e5e7eb'} />
                            <XAxis dataKey="month" tick={{ fontSize: 10, fill: isDark ? '#9ca3af' : '#6b7280' }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fontSize: 10, fill: isDark ? '#9ca3af' : '#6b7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                            <Tooltip contentStyle={{ borderRadius: '10px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', backgroundColor: isDark ? '#1f2937' : '#fff', color: isDark ? '#fff' : '#000', fontSize: '12px' }} />
                            <Area type="monotone" dataKey="healthy" stroke="#10b981" fill="url(#gradHealthy)" strokeWidth={2} />
                            <Area type="monotone" dataKey="atRisk" stroke="#f59e0b" fill="url(#gradAtRisk)" strokeWidth={2} />
                            <Area type="monotone" dataKey="critical" stroke="#f43f5e" fill="url(#gradCritical)" strokeWidth={2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="flex items-center justify-center gap-5 mt-2">
                        {[{ label: 'Healthy', color: '#10b981' }, { label: 'At Risk', color: '#f59e0b' }, { label: 'Critical', color: '#f43f5e' }].map(l => (
                          <div key={l.label} className="flex items-center gap-1.5 text-[11px] font-medium">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: l.color }} />
                            <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>{l.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </GlassCard>
                ),
                'at-risk-clients': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Shield} title="Top At-Risk Clients" count={topAtRiskClients.length} isDark={isDark} dragHandleProps={listeners} onResize={onResize}
                      action={
                        <button onClick={() => {
                          setActiveFilter('at-risk');
                          document.getElementById('client-table-section')?.scrollIntoView({ behavior: 'smooth' });
                        }} className={`text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer ${isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-600 hover:text-primary-500'}`}>
                          View All <ChevronRight className="w-3 h-3" />
                        </button>
                      }
                    />
                    <div className="overflow-auto max-h-[260px] custom-scrollbar">
                      <table className="w-full text-left text-sm">
                        <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-white/95'}`}>
                          <tr>
                            <th className={`px-4 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Client</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Region</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Health</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Key Reason</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
                          {topAtRiskClients.map(c => (
                            <tr key={c.id} onClick={() => navigate(`/client/${c.id}`)} className={`cursor-pointer transition-colors ${isDark ? 'hover:bg-surface-800/60' : 'hover:bg-surface-50'}`}>
                              <td className={`px-4 py-2.5 font-semibold text-xs ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>{c.name}</td>
                              <td className={`px-3 py-2.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{c.region || '—'}</td>
                              <td className="px-3 py-2.5 text-center">
                                <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-bold ${
                                  (c.health_score || 0) < 40 ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-500'
                                }`}>{c.health_score || 0}</span>
                              </td>
                              <td className={`px-3 py-2.5 text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                {(c.churn_risk_factors || []).filter(f => !f.toLowerCase().includes('objective health')).slice(0, 1).join('') || '—'}
                              </td>
                            </tr>
                          ))}
                          {topAtRiskClients.length === 0 && (
                            <tr><td colSpan="4" className="text-center py-8 text-sm opacity-50">No at-risk clients 🎉</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>
                ),
                'growth-opportunities': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader 
                      icon={TrendingUp} 
                      title="Client Growth Opportunities" 
                      count={growthOpportunities.length} 
                      isDark={isDark} 
                      dragHandleProps={listeners} 
                      onResize={onResize}
                      action={
                        <select 
                          value={growthRegionFilter} 
                          onChange={(e) => setGrowthRegionFilter(e.target.value)} 
                          className={`text-xs px-2 py-1 rounded border outline-none ${isDark ? 'bg-surface-800 border-surface-600 text-surface-200' : 'bg-white border-surface-200 text-surface-700'}`}
                        >
                          <option value="all">All Regions</option>
                          <option value="US">US</option>
                          <option value="Canada">Canada</option>
                          <option value="EU Region">EU Region</option>
                          <option value="AMEA">AMEA</option>
                        </select>
                      }
                    />
                    <div className="overflow-auto max-h-[260px] custom-scrollbar">
                      <table className="w-full text-left text-sm">
                        <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-white/95'}`}>
                          <tr>
                            <th className={`px-4 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Client</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Region</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>CSM</th>
                            <th className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Opportunity</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
                          {growthOpportunities.map(c => (
                            <tr key={c.dealId} onClick={() => navigate(`/client/${c.id}`)} className={`cursor-pointer transition-colors ${isDark ? 'hover:bg-surface-800/60' : 'hover:bg-surface-50'}`}>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <Zap className="w-3 h-3 text-amber-400" />
                                  <span className={`font-semibold text-xs ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>{c.name}</span>
                                </div>
                              </td>
                              <td className={`px-3 py-2.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{c.region}</td>
                              <td className={`px-3 py-2.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{c.csmName}</td>
                              <td className={`px-3 py-2.5 text-xs ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>{c.opportunity}</td>
                            </tr>
                          ))}
                          {growthOpportunities.length === 0 && (
                            <tr><td colSpan="4" className="text-center py-8 text-sm opacity-50">No growth opportunities identified</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>
                ),
                'team-performance': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={UserCheck} title={`Team Performance${isTeamLead ? ` (${user?.region || 'My Region'})` : selectedRegionFilter !== 'all' ? ` (${selectedRegionFilter})` : ' (All Regions)'}`} isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="overflow-auto max-h-[220px] custom-scrollbar">
                      <table className="w-full text-left text-sm">
                        <thead className={`sticky top-0 z-10 ${isDark ? 'bg-surface-900/90' : 'bg-white/95'}`}>
                          <tr>
                            <th className={`px-4 py-2 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Name</th>
                            <th className={`px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Clients</th>
                            <th className={`px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-center text-emerald-500`}>✓</th>
                            <th className={`px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-center text-amber-500`}>!</th>
                            <th className={`px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-center text-rose-500`}>✕</th>
                            <th className={`px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-right ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>ACV</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100'}`}>
                          {csmStats.map(csm => (
                            <tr key={csm.id} className={`transition-colors cursor-pointer ${selectedCsmFilter?.id === csm.id ? (isDark ? 'bg-primary-900/20' : 'bg-primary-50') : ''} ${isDark ? 'hover:bg-surface-800/60' : 'hover:bg-surface-50'}`} onClick={() => { setSelectedCsmFilter(prev => prev?.id === csm.id ? null : csm); document.getElementById('client-table-section')?.scrollIntoView({ behavior: 'smooth' }); }}>
                              <td className={`px-4 py-2 font-semibold text-xs ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                                {csm.name}
                                <span className={`ml-1.5 text-[9px] font-medium ${isDark ? 'text-surface-600' : 'text-surface-400'}`}>{csm.role === 'Account Manager' ? 'AM' : csm.role === 'Team Lead' ? 'TL' : ''}</span>
                              </td>
                              <td className={`px-2 py-2 text-xs font-bold text-center ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{csm.total}</td>
                              <td className="px-2 py-2 text-xs font-bold text-center text-emerald-500">{csm.healthy}</td>
                              <td className="px-2 py-2 text-xs font-bold text-center text-amber-500">{csm.atRisk}</td>
                              <td className="px-2 py-2 text-xs font-bold text-center text-rose-500">{csm.critical}</td>
                              <td className={`px-2 py-2 text-xs font-semibold text-right tabular-nums ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{formatCurrency(csm.acv)}</td>
                            </tr>
                          ))}
                          {csmStats.length === 0 && (
                            <tr><td colSpan="6" className="text-center py-8 text-sm opacity-50">No team members found</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </GlassCard>
                ),
                'platform-usage': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Monitor} title="Platform Usage" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-5 space-y-5">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="text-center">
                          <div className={`text-3xl font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                            {platformUsage.totalAll > 0 ? Math.round((platformUsage.totalActive / platformUsage.totalAll) * 100) : 0}%
                          </div>
                          <div className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Active Clients</div>
                        </div>
                        <div className="text-center">
                          <div className={`text-3xl font-extrabold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                            {platformUsage.totalAll > 0 ? Math.round((platformUsage.totalInactive / platformUsage.totalAll) * 100) : 0}%
                          </div>
                          <div className={`text-[10px] font-bold uppercase tracking-wider mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Inactive Clients</div>
                        </div>
                      </div>
          
                      {/* Progress bar */}
                      <div>
                        <div className={`w-full h-4 rounded-full overflow-hidden flex ${isDark ? 'bg-surface-800' : 'bg-surface-100'}`}>
                          <div className="h-full bg-emerald-500 transition-all duration-700 rounded-l-full" style={{ width: `${platformUsage.totalAll > 0 ? (platformUsage.totalActive / platformUsage.totalAll) * 100 : 0}%` }} />
                          <div className="h-full bg-surface-400 transition-all duration-700 rounded-r-full" style={{ width: `${platformUsage.totalAll > 0 ? (platformUsage.totalInactive / platformUsage.totalAll) * 100 : 0}%` }} />
                        </div>
                        <div className="flex justify-between mt-2 text-[11px]">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                            <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Active {platformUsage.totalActive} clients</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-surface-400 inline-block" />
                            <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Inactive {platformUsage.totalInactive} clients</span>
                          </span>
                        </div>
                      </div>
          
                      {/* User adoption */}
                      {platformUsage.totalLicensed > 0 && (
                        <div className={`p-3 rounded-xl ${isDark ? 'bg-surface-800/50' : 'bg-surface-50'}`}>
                          <div className="flex items-center justify-between mb-1">
                            <span className={`text-xs font-semibold ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>User Adoption Rate</span>
                            <span className={`text-sm font-bold ${platformUsage.adoptionRate >= 70 ? 'text-emerald-500' : platformUsage.adoptionRate >= 40 ? 'text-amber-500' : 'text-rose-500'}`}>
                              {platformUsage.adoptionRate}%
                            </span>
                          </div>
                          <div className={`w-full h-2 rounded-full ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`}>
                            <div className={`h-full rounded-full transition-all duration-700 ${platformUsage.adoptionRate >= 70 ? 'bg-emerald-500' : platformUsage.adoptionRate >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.min(platformUsage.adoptionRate, 100)}%` }} />
                          </div>
                          <div className={`text-[10px] mt-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                            {platformUsage.totalActiveUsers.toLocaleString()} active of {platformUsage.totalLicensed.toLocaleString()} licensed users
                          </div>
                        </div>
                      )}
                      
                      {/* Top / Least Active Clients */}
                      {(platformUsage.topActive.length > 0 || platformUsage.leastActive.length > 0) && (
                        <div className={`grid grid-cols-2 gap-4 mt-4 pt-4 border-t ${isDark ? 'border-surface-700/50' : 'border-surface-200'}`}>
                          <div>
                            <div className={`text-[9px] font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Highest Adoption</div>
                            <div className="space-y-1.5">
                              {platformUsage.topActive.map(c => (
                                <div key={c.id} className="flex items-center justify-between">
                                  <span className={`text-xs truncate max-w-[100px] ${isDark ? 'text-surface-300' : 'text-surface-600'}`} title={c.name}>{c.name}</span>
                                  <span className="text-[10px] font-bold text-emerald-500">{c.rate}%</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className={`text-[9px] font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Lowest Adoption</div>
                            <div className="space-y-1.5">
                              {platformUsage.leastActive.map(c => (
                                <div key={c.id} className="flex items-center justify-between">
                                  <span className={`text-xs truncate max-w-[100px] ${isDark ? 'text-surface-300' : 'text-surface-600'}`} title={c.name}>{c.name}</span>
                                  <span className="text-[10px] font-bold text-rose-500">{c.rate}%</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </GlassCard>
                ),
                'addon-projects': (listeners, onResize) => (
                  <GlassCard>
                    <AddonProjectsWidget clients={activeClients} users={users} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'expansion-leaderboard': (listeners, onResize) => (
                  <GlassCard>
                    <ExpansionLeaderboardWidget clients={activeClients} users={users} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'qbr-meetings': (listeners, onResize) => (
                  <GlassCard>
                    <QbrMeetingsWidget clients={activeClients} users={users} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'churned-accounts': (listeners, onResize) => (
                  <GlassCard>
                    <ChurnedAccountsWidget clients={regionAllClients} users={users} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'csm-skills': (listeners, onResize) => (
                  <GlassCard>
                    <CsmSkillsDrillDownWidget users={users} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'product-updates': (listeners, onResize) => (
                  <GlassCard>
                    <ManagerProductUpdatesWidget dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'ai-researcher': (listeners, onResize) => (
                  <GlassCard>
                    <ManagerAiResearcherWidget clients={activeClients} dragHandleProps={listeners} onResize={onResize} />
                  </GlassCard>
                ),
                'key-insights': (listeners, onResize) => (
                  <GlassCard>
                    <SectionHeader icon={Lightbulb} title="Key Insights" isDark={isDark} dragHandleProps={listeners} onResize={onResize} />
                    <div className="p-4 space-y-3">
                      {keyInsights.map((insight, i) => {
                        const iconColor = insight.type === 'warning' ? 'text-amber-500' : insight.type === 'success' ? 'text-emerald-500' : 'text-primary-400';
                        const bgColor = insight.type === 'warning'
                          ? isDark ? 'bg-amber-900/10 border-amber-500/20' : 'bg-amber-50 border-amber-200'
                          : insight.type === 'success'
                            ? isDark ? 'bg-emerald-900/10 border-emerald-500/20' : 'bg-emerald-50 border-emerald-200'
                            : isDark ? 'bg-primary-900/10 border-primary-500/20' : 'bg-primary-50 border-primary-200';
                        return (
                          <div key={i} className={`flex items-start gap-3 p-3 rounded-xl border ${bgColor}`}>
                            <div className={`mt-0.5 ${iconColor}`}>
                              {insight.type === 'warning' ? <AlertTriangle className="w-4 h-4" /> : insight.type === 'success' ? <Activity className="w-4 h-4" /> : <Lightbulb className="w-4 h-4" />}
                            </div>
                            <span className={`text-xs leading-relaxed font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>{insight.text}</span>
                          </div>
                        );
                      })}
                      {keyInsights.length === 0 && (
                        <div className={`text-center py-8 text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>No insights available</div>
                      )}
                    </div>
                  </GlassCard>
                ),
              };
              return (
                <SortableWidget 
                  key={widgetId} 
                  id={widgetId} 
                  className={widgetSizes[widgetId] === 2 ? 'lg:col-span-2' : widgetSizes[widgetId] === 3 ? 'lg:col-span-3' : 'lg:col-span-1'}
                >
                  {(listeners) => widgetMap[widgetId](listeners, () => toggleWidgetSize(widgetId))}
                </SortableWidget>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      {/* ═══ ROW 6: FULL-WIDTH CLIENT TABLE ═══ */}
      <div id="client-table-section" className="scroll-mt-8">
        <GlassCard delay={0.55} className="overflow-hidden">
        {/* Table Header */}
        <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${isDark ? 'border-surface-700/50' : 'border-surface-200'}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveFilter(null)}
              className={`text-[10px] font-bold uppercase px-3 py-1.5 rounded-full transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeFilter === null ? 'bg-primary-500 text-white shadow-sm' : isDark ? 'bg-surface-800 text-surface-400 hover:bg-surface-700' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
              }`}
            >
              <span>Client List</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${activeFilter === null ? 'bg-white/20 text-white' : 'bg-surface-700/40 text-surface-300'}`}>{filterCounts.all}</span>
            </button>

            {[
              { key: 'at-risk', label: 'At Risk', count: filterCounts['at-risk'] },
              { key: 'renewal', label: 'Renewals', count: filterCounts.renewal },
              { key: 'healthy', label: 'Healthy', count: filterCounts.healthy },
              { key: 'critical', label: 'Critical', count: filterCounts.critical },
              { key: 'churned', label: 'Churned', count: filterCounts.churned },
            ].map(f => {
              const isActive = activeFilter === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => setActiveFilter(prev => prev === f.key ? null : f.key)}
                  className={`text-[10px] font-bold uppercase px-2.5 py-1.5 rounded-full transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isActive ? 'bg-primary-500 text-white shadow-sm' : isDark ? 'bg-surface-800 text-surface-400 hover:bg-surface-700' : 'bg-surface-100 text-surface-500 hover:bg-surface-200'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-white/20 text-white' : 'bg-surface-700/40 text-surface-400'}`}>{f.count}</span>
                </button>
              );
            })}
            {activeFilter && (
              <button onClick={() => setActiveFilter(null)} className="text-[10px] font-medium underline cursor-pointer text-surface-400 hover:text-surface-200 ml-1">Clear</button>
            )}
          </div>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${isDark ? 'bg-surface-800/50 border-surface-700' : 'bg-surface-50 border-surface-200'}`}>
            <Search className={`w-3.5 h-3.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
            <input type="text" value={tableSearch} onChange={e => setTableSearch(e.target.value)} placeholder="Search..."
              className={`bg-transparent text-sm outline-none w-32 ${isDark ? 'text-surface-200 placeholder:text-surface-600' : 'text-surface-700 placeholder:text-surface-400'}`} />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-auto max-h-[500px] custom-scrollbar">
          <table className="w-full text-left text-sm">
            <thead className={`sticky top-0 z-10 backdrop-blur-md ${isDark ? 'bg-surface-900/90' : 'bg-white/90'}`}>
              <tr>
                {[
                  { key: 'name', label: 'Client' },
                  { key: 'csm', label: 'CSM' },
                  { key: 'health', label: 'Health', align: 'center' },
                  { key: 'acv', label: 'ACV', align: 'right' },
                  { key: 'renewal', label: 'Renewal', align: 'center' },
                  { key: 'checkin', label: 'Check-In', align: 'center' },
                  { key: 'risk', label: 'Risk', align: 'center' },
                ].map(col => (
                  <th key={col.key} onClick={() => col.key !== 'csm' && handleSort(col.key)}
                    className={`px-5 py-3 font-semibold uppercase tracking-wider text-[10px] border-b cursor-pointer select-none transition-colors hover:bg-surface-100/50 dark:hover:bg-surface-800/50 ${isDark ? 'border-surface-700/50' : 'border-surface-200'} ${col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : ''}`}>
                    <span className="inline-flex items-center gap-1">{col.label}{sortConfig.key === col.key && <ArrowUpDown className="w-3 h-3 text-primary-500" />}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-100/80'}`}>
              {filteredTableClients.map(client => {
                const csmName = users.find(u => u.id === client.csm_id)?.name?.split(' ')[0] || '—';
                const health = client.health_score ?? 0;
                const isChurned = client.status === 'Churned';
                const dotColor = isChurned ? 'bg-surface-500' : health >= 75 ? 'bg-emerald-500' : health >= 45 ? 'bg-amber-500' : 'bg-rose-500';
                const riskLabel = isChurned ? 'Churned' : health >= healthyMinScore ? 'Low' : health >= 45 ? 'Medium' : 'High';
                const riskBadgeClass = isChurned ? 'bg-surface-800 text-surface-400 border-surface-700' :
                  health >= 75 ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' :
                  health >= 45 ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' :
                  'bg-rose-500/15 text-rose-400 border border-rose-500/30';

                const renewalDays = client.renewal_date ? Math.round((new Date(client.renewal_date) - new Date()) / (1000*60*60*24)) : null;
                const formattedDate = client.renewal_date ? formatDate(client.renewal_date) : '';
                let renewalContent;
                if (client.status === 'Churned' || client.renewal_status === 'Cancelled') {
                  renewalContent = <span className={`text-xs font-semibold ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Cancelled</span>;
                } else if (client.renewal_status === 'Renewed' || client.status === 'Upgraded') {
                  renewalContent = <span className="text-xs font-semibold text-emerald-500">Renewed</span>;
                } else if (renewalDays !== null) {
                  renewalContent = <span className={`text-xs font-semibold ${renewalDays <= 30 ? 'text-amber-500' : isDark ? 'text-surface-300' : 'text-surface-600'}`}>{formattedDate} ({renewalDays}d)</span>;
                } else {
                  renewalContent = <span className="opacity-30">—</span>;
                }
                return (
                  <tr key={client.id} className={`cursor-pointer transition-colors group ${isDark ? 'hover:bg-surface-800/60' : 'hover:bg-surface-50'}`} onClick={() => navigate(`/client/${client.id}`)}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColor}`} />
                        <span className={`font-semibold group-hover:text-primary-500 transition-colors ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>{client.name}</span>
                      </div>
                    </td>
                    <td className={`px-5 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{csmName}</td>
                    <td className="px-5 py-3 text-center">
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-bold ${
                        client.health_score >= 75 ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' :
                        client.health_score >= 45 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' :
                        'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}>{client.health_score}</span>
                    </td>
                    <td className={`px-5 py-3 text-right font-semibold tabular-nums ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                      {client.contract_value ? `$${client.contract_value.toLocaleString()}` : '—'}
                    </td>
                    <td className="px-5 py-3 text-center">{renewalContent}</td>
                    <td className="px-4 py-3 text-center" onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCheckinClient(client);
                      setShowLeadershipCheckinModal(true);
                    }}>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer hover:opacity-80 transition-opacity ${
                        client.monthly_checkin_done
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                      }`} title="Click to inspect leadership check-in audit view">
                        {client.monthly_checkin_done ? '✓ Checked In' : '⏳ Pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${riskBadgeClass}`}>
                        {riskLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredTableClients.length === 0 && (
                <tr><td colSpan="6" className="text-center py-12 opacity-50 font-medium">No clients match the current filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>
      </div>

      {/* ═══ MODALS ═══ */}
      {showNRRModal && (
        <NRRModal
          isOpen={showNRRModal}
          onClose={() => setShowNRRModal(false)}
          analytics={modalAnalytics}
          formulas={formulaMap}
        />
      )}

      {showExpansionModal && (
        <ExpansionDetailModal
          isOpen={showExpansionModal}
          onClose={() => setShowExpansionModal(false)}
          clients={activeClients}
          users={users}
          isDark={isDark}
        />
      )}

      {showLeadershipCheckinModal && selectedCheckinClient && (
        <LeadershipCheckinReadOnlyModal
          isOpen={showLeadershipCheckinModal}
          onClose={() => {
            setShowLeadershipCheckinModal(false);
            setSelectedCheckinClient(null);
          }}
          client={selectedCheckinClient}
          isDark={isDark}
        />
      )}
    </div>
  );
}
