'use client';
import { useState, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { 
  X, 
  DollarSign, 
  AlertTriangle, 
  TrendingDown, 
  TrendingUp, 
  CheckCircle2, 
  Calendar, 
  Search, 
  Copy, 
  Check, 
  ExternalLink, 
  ShieldAlert, 
  ArrowUpRight, 
  PieChart, 
  Sparkles,
  Users,
  Filter
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import Link from 'next/link';

export function CSMRevenueModal({ 
  isOpen, 
  onClose, 
  user, 
  clients = [], 
  initialFilter = 'all' 
}) {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState(initialFilter || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  // Calculate comprehensive portfolio revenue & churn metrics
  const metrics = useMemo(() => {
    const totalClients = clients.length;
    const totalARR = clients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
    const avgACV = totalClients > 0 ? Math.round(totalARR / totalClients) : 0;

    // At-Risk accounts (High or Critical churn risk, or status 'At Risk')
    const atRiskClients = clients.filter(c => 
      c.churn_risk?.toUpperCase() === 'HIGH' || 
      c.churn_risk?.toUpperCase() === 'CRITICAL' ||
      c.status === 'At Risk' ||
      c.manual_risk_override?.toLowerCase().includes('high') ||
      c.manual_risk_override?.toLowerCase().includes('critical')
    );
    const atRiskARR = atRiskClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
    const atRiskPct = totalARR > 0 ? ((atRiskARR / totalARR) * 100).toFixed(1) : 0;

    // Realized / Churned accounts
    const churnedClients = clients.filter(c => 
      c.status === 'Churned' || 
      c.renewal_status === 'Cancelled' ||
      c.renewal_status === 'Churned'
    );
    const churnedARR = churnedClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    // Safeguarded / Renewed accounts
    const renewedClients = clients.filter(c => 
      c.renewal_status === 'Renewed' || 
      (!['HIGH', 'CRITICAL'].includes(c.churn_risk?.toUpperCase()) && (c.health_score || 0) >= 80)
    );
    const renewedARR = renewedClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
    const renewedPct = totalARR > 0 ? ((renewedARR / totalARR) * 100).toFixed(1) : 0;

    // Upcoming renewals within next 90 days
    const now = new Date();
    const upcomingClients = clients.filter(c => {
      if (!c.renewal_date || ['Churned', 'Inactive'].includes(c.status)) return false;
      if (['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(c.renewal_status)) return false;
      const days = (new Date(c.renewal_date) - now) / (1000 * 60 * 60 * 24);
      return days >= 0 && days <= 90;
    });
    const upcomingARR = upcomingClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    // Healthy accounts (score >= 70 and not at risk)
    const healthyClients = clients.filter(c => 
      (c.health_score || 0) >= 70 && 
      !['HIGH', 'CRITICAL'].includes(c.churn_risk?.toUpperCase()) && 
      c.status !== 'Churned'
    );
    const healthyARR = healthyClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    // Expansion / Add-On revenue
    const expansionARR = clients.reduce((sum, c) => sum + (c.addon_revenue || 0) + (c.project_revenue || 0), 0);

    // Risk tier distributions
    const criticalList = clients.filter(c => c.churn_risk?.toUpperCase() === 'CRITICAL' || (c.health_score || 0) < 50);
    const criticalARR = criticalList.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    const highList = clients.filter(c => c.churn_risk?.toUpperCase() === 'HIGH' || ((c.health_score || 0) >= 50 && (c.health_score || 0) < 70));
    const highARR = highList.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    const mediumList = clients.filter(c => c.churn_risk?.toUpperCase() === 'MEDIUM' || ((c.health_score || 0) >= 70 && (c.health_score || 0) < 80));
    const mediumARR = mediumList.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    const lowList = clients.filter(c => c.churn_risk?.toUpperCase() === 'LOW' || (c.health_score || 0) >= 80);
    const lowARR = lowList.reduce((sum, c) => sum + (c.contract_value || 0), 0);

    return {
      totalClients,
      totalARR,
      avgACV,
      atRiskClients,
      atRiskARR,
      atRiskPct,
      churnedClients,
      churnedARR,
      renewedClients,
      renewedARR,
      renewedPct,
      upcomingClients,
      upcomingARR,
      healthyClients,
      healthyARR,
      expansionARR,
      criticalList,
      criticalARR,
      highList,
      highARR,
      mediumList,
      mediumARR,
      lowList,
      lowARR
    };
  }, [clients]);

  // Filter clients based on selected tab and search query
  const filteredClients = useMemo(() => {
    let list = clients;

    if (activeTab === 'at_risk') {
      list = metrics.atRiskClients;
    } else if (activeTab === 'churned') {
      list = metrics.churnedClients;
    } else if (activeTab === 'renewed') {
      list = metrics.renewedClients;
    } else if (activeTab === 'upcoming') {
      list = metrics.upcomingClients;
    } else if (activeTab === 'healthy') {
      list = metrics.healthyClients;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(c => 
        (c.name || '').toLowerCase().includes(q) ||
        (c.industry || '').toLowerCase().includes(q) ||
        (c.overview || '').toLowerCase().includes(q)
      );
    }

    // Sort by contract value descending so highest revenue appears first
    return [...(Array.isArray(list) ? list : [])].sort((a, b) => (b.contract_value || 0) - (a.contract_value || 0));
  }, [clients, activeTab, searchQuery, metrics]);

  // Copy revenue summary for executive reporting
  const handleCopySummary = () => {
    const summary = `${user?.name || 'CSM'} — Revenue & Churn Intelligence Summary
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Role & Region: ${user?.role || 'CSM'} (${user?.region || 'Global'})
• Total Managed ARR: $${metrics.totalARR.toLocaleString()} across ${metrics.totalClients} accounts
• Average Contract Value (ACV): $${metrics.avgACV.toLocaleString()}
• Churn Risk ARR: $${metrics.atRiskARR.toLocaleString()} (${metrics.atRiskClients.length} accounts, ${metrics.atRiskPct}% of portfolio)
• Realized / Churned ARR: $${metrics.churnedARR.toLocaleString()} (${metrics.churnedClients.length} accounts)
• Renewed / Protected ARR: $${metrics.renewedARR.toLocaleString()} (${metrics.renewedClients.length} accounts, ${metrics.renewedPct}%)
• Upcoming Renewals (90 Days): $${metrics.upcomingARR.toLocaleString()} (${metrics.upcomingClients.length} accounts)
• Add-on & Project Revenue: $${metrics.expansionARR.toLocaleString()}`;

    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div 
        className={`relative w-full max-w-5xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${
          isDark 
            ? 'bg-surface-900 border-surface-700/80 text-surface-100 shadow-black/80' 
            : 'bg-white border-surface-200 text-surface-900 shadow-xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`p-6 pb-5 border-b flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isDark ? 'bg-surface-850/80 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-black shadow-inner flex-shrink-0 ${
              isDark 
                ? 'bg-gradient-to-br from-primary-600/40 to-indigo-600/40 text-primary-300 border border-primary-500/20' 
                : 'bg-gradient-to-br from-primary-100 to-indigo-100 text-primary-700 border border-primary-200'
            }`}>
              {(user?.name || 'CSM').split(' ').map(n => n[0]).join('')}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-2xl font-black tracking-tight">{user?.name}</h2>
                <Badge variant="primary" className="text-xs px-2.5 py-0.5">
                  {user?.role || 'CSM'}
                </Badge>
                {user?.region && (
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                    isDark ? 'bg-surface-800 text-surface-300 border border-surface-700' : 'bg-surface-200/80 text-surface-700'
                  }`}>
                    {user.region}
                  </span>
                )}
              </div>
              <p className={`text-xs sm:text-sm mt-1 font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Portfolio Revenue, Churn Risk & Retention Intelligence Analysis
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-center">
            <Button
              variant="outline"
              size="sm"
              icon={copied ? Check : Copy}
              onClick={handleCopySummary}
              className="text-xs"
            >
              {copied ? 'Summary Copied!' : 'Copy Summary'}
            </Button>
            <button
              onClick={onClose}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                isDark ? 'hover:bg-surface-800 text-surface-400 hover:text-white' : 'hover:bg-surface-200 text-surface-500 hover:text-surface-900'
              }`}
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Top Financial KPI Metric Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Total Book Value */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isDark 
                ? 'bg-gradient-to-br from-primary-950/30 to-surface-800/40 border-primary-500/20 shadow-lg' 
                : 'bg-gradient-to-br from-primary-50/50 to-white border-primary-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-primary-300' : 'text-primary-700'}`}>
                  Book Value (ARR)
                </span>
                <div className={`p-2 rounded-xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-100 text-primary-600'}`}>
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight text-primary-500 dark:text-primary-400">
                ${metrics.totalARR.toLocaleString()}
              </div>
              <div className={`text-xs mt-1.5 flex items-center justify-between ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <span>{metrics.totalClients} Total Accounts</span>
                <span>Avg ACV: ${metrics.avgACV.toLocaleString()}</span>
              </div>
            </div>

            {/* Churn Risk Revenue */}
            <div className={`p-4 rounded-2xl border transition-all ${
              metrics.atRiskClients.length > 0
                ? (isDark 
                    ? 'bg-gradient-to-br from-rose-950/30 to-surface-800/40 border-rose-500/30 shadow-lg' 
                    : 'bg-gradient-to-br from-rose-50/60 to-white border-rose-200 shadow-sm')
                : (isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-white border-surface-200')
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${metrics.atRiskClients.length > 0 ? 'text-rose-500' : isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Churn Risk ARR
                </span>
                <div className={`p-2 rounded-xl ${metrics.atRiskClients.length > 0 ? (isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-100 text-rose-600') : (isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-100 text-surface-500')}`}>
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-2xl sm:text-3xl font-black tracking-tight ${metrics.atRiskClients.length > 0 ? 'text-rose-500' : ''}`}>
                ${metrics.atRiskARR.toLocaleString()}
              </div>
              <div className={`text-xs mt-1.5 flex items-center justify-between ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <span className="font-semibold text-rose-500">{metrics.atRiskClients.length} Accounts at Risk</span>
                <span className="font-bold">{metrics.atRiskPct}% of Portfolio</span>
              </div>
            </div>

            {/* Renewed / Safe Revenue */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isDark 
                ? 'bg-gradient-to-br from-emerald-950/30 to-surface-800/40 border-emerald-500/20 shadow-lg' 
                : 'bg-gradient-to-br from-emerald-50/50 to-white border-emerald-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  Protected / Renewed
                </span>
                <div className={`p-2 rounded-xl ${isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}>
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight text-emerald-500">
                ${metrics.renewedARR.toLocaleString()}
              </div>
              <div className={`text-xs mt-1.5 flex items-center justify-between ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <span>{metrics.renewedClients.length} Accounts Safe</span>
                <span className="font-semibold">{metrics.renewedPct}% Protected</span>
              </div>
            </div>

            {/* Upcoming Renewals (90 Days) */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isDark 
                ? 'bg-gradient-to-br from-sky-950/30 to-surface-800/40 border-sky-500/20 shadow-lg' 
                : 'bg-gradient-to-br from-sky-50/50 to-white border-sky-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
                  Renewing in 90d
                </span>
                <div className={`p-2 rounded-xl ${isDark ? 'bg-sky-500/20 text-sky-400' : 'bg-sky-100 text-sky-600'}`}>
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black tracking-tight text-sky-500">
                ${metrics.upcomingARR.toLocaleString()}
              </div>
              <div className={`text-xs mt-1.5 flex items-center justify-between ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <span>{metrics.upcomingClients.length} Renewal Opportunities</span>
                <span>Active Window</span>
              </div>
            </div>
          </div>

          {/* Visual Risk & Revenue Distribution Progress Bar */}
          <div className={`p-5 rounded-2xl border ${
            isDark ? 'bg-surface-850/60 border-surface-700/60' : 'bg-surface-50/80 border-surface-200'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-primary-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider">
                  Portfolio Revenue by Risk Tier
                </h4>
              </div>
              <div className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Total ARR: <strong className={isDark ? 'text-white' : 'text-surface-900'}>${metrics.totalARR.toLocaleString()}</strong>
              </div>
            </div>

            {/* Segmented Bar */}
            <div className="h-3 w-full rounded-full bg-surface-700/30 overflow-hidden flex">
              {metrics.totalARR > 0 && (
                <>
                  <div 
                    title={`Critical Risk: $${metrics.criticalARR.toLocaleString()} (${metrics.criticalList.length} accounts)`}
                    style={{ width: `${(metrics.criticalARR / metrics.totalARR) * 100}%` }}
                    className="h-full bg-rose-600 transition-all duration-300"
                  />
                  <div 
                    title={`High Risk: $${metrics.highARR.toLocaleString()} (${metrics.highList.length} accounts)`}
                    style={{ width: `${(metrics.highARR / metrics.totalARR) * 100}%` }}
                    className="h-full bg-amber-500 transition-all duration-300"
                  />
                  <div 
                    title={`Medium Risk: $${metrics.mediumARR.toLocaleString()} (${metrics.mediumList.length} accounts)`}
                    style={{ width: `${(metrics.mediumARR / metrics.totalARR) * 100}%` }}
                    className="h-full bg-blue-500 transition-all duration-300"
                  />
                  <div 
                    title={`Low Risk / Healthy: $${metrics.lowARR.toLocaleString()} (${metrics.lowList.length} accounts)`}
                    style={{ width: `${(metrics.lowARR / metrics.totalARR) * 100}%` }}
                    className="h-full bg-emerald-500 transition-all duration-300"
                  />
                </>
              )}
            </div>

            {/* Legend / Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-rose-600 flex-shrink-0" />
                <div>
                  <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Critical Risk:</span>{' '}
                  <strong className="text-rose-500">${metrics.criticalARR.toLocaleString()}</strong> ({metrics.criticalList.length})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500 flex-shrink-0" />
                <div>
                  <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>High Risk:</span>{' '}
                  <strong className="text-amber-500">${metrics.highARR.toLocaleString()}</strong> ({metrics.highList.length})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500 flex-shrink-0" />
                <div>
                  <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Medium Risk:</span>{' '}
                  <strong>${metrics.mediumARR.toLocaleString()}</strong> ({metrics.mediumList.length})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 flex-shrink-0" />
                <div>
                  <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Healthy / Low:</span>{' '}
                  <strong className="text-emerald-500">${metrics.lowARR.toLocaleString()}</strong> ({metrics.lowList.length})
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Filtering Tabs & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 flex-wrap overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-primary-600 text-white shadow-md shadow-primary-600/20'
                    : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-surface-100 text-surface-700 hover:bg-surface-200'
                }`}
              >
                All Accounts ({metrics.totalClients}) • ${metrics.totalARR.toLocaleString()}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('at_risk')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'at_risk'
                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/20'
                    : isDark 
                      ? 'bg-rose-950/40 text-rose-300 border border-rose-500/20 hover:bg-rose-900/50' 
                      : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Churn Risk ({metrics.atRiskClients.length}) • ${metrics.atRiskARR.toLocaleString()}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('renewed')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'renewed'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                    : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-surface-100 text-surface-700 hover:bg-surface-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Renewed ({metrics.renewedClients.length}) • ${metrics.renewedARR.toLocaleString()}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('upcoming')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'upcoming'
                    ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
                    : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-surface-100 text-surface-700 hover:bg-surface-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-sky-500" />
                Due in 90d ({metrics.upcomingClients.length}) • ${metrics.upcomingARR.toLocaleString()}
              </button>

              {metrics.churnedClients.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('churned')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'churned'
                      ? 'bg-surface-600 text-white'
                      : isDark ? 'bg-surface-800 text-surface-400 hover:bg-surface-700' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                  }`}
                >
                  <TrendingDown className="w-3.5 h-3.5" />
                  Churned ({metrics.churnedClients.length}) • ${metrics.churnedARR.toLocaleString()}
                </button>
              )}
            </div>

            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search account name..."
                className={`w-full pl-9 pr-3 py-1.5 rounded-xl text-xs border outline-none transition-all ${
                  isDark 
                    ? 'bg-surface-800 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500' 
                    : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500'
                }`}
              />
            </div>
          </div>

          {/* Accounts Breakdown Table */}
          <div className={`rounded-2xl border overflow-hidden ${
            isDark ? 'bg-surface-850/60 border-surface-700/60' : 'bg-white border-surface-200'
          }`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className={`text-[11px] uppercase tracking-wider font-semibold border-b ${
                  isDark ? 'bg-surface-800/80 text-surface-400 border-surface-700/60' : 'bg-surface-100 text-surface-500 border-surface-200'
                }`}>
                  <tr>
                    <th className="px-5 py-3 font-semibold">Client Name</th>
                    <th className="px-5 py-3 font-semibold">Contract Value (ARR)</th>
                    <th className="px-5 py-3 font-semibold">Health Score</th>
                    <th className="px-5 py-3 font-semibold">Churn Risk</th>
                    <th className="px-5 py-3 font-semibold">Renewal Date / Status</th>
                    <th className="px-5 py-3 font-semibold">Risk Signals</th>
                    <th className="px-5 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-surface-750' : 'divide-surface-200'}`}>
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-sm opacity-50">
                        No accounts match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => {
                      const isHighOrCritical = ['HIGH', 'CRITICAL'].includes(client.churn_risk?.toUpperCase());
                      const isChurned = client.status === 'Churned' || client.renewal_status === 'Cancelled';
                      const health = client.health_score ?? 70;
                      
                      return (
                        <tr 
                          key={client.id}
                          className={`transition-colors ${
                            isDark 
                              ? isHighOrCritical ? 'bg-rose-950/10 hover:bg-rose-950/20' : 'hover:bg-surface-800/40' 
                              : isHighOrCritical ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-surface-50'
                          }`}
                        >
                          {/* Client Name */}
                          <td className="px-5 py-3.5">
                            <div className="font-bold flex items-center gap-2">
                              <span>{client.name}</span>
                              {client.status && client.status !== 'Active' && (
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                                  client.status === 'At Risk' 
                                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' 
                                    : 'bg-surface-700 text-surface-300'
                                }`}>
                                  {client.status}
                                </span>
                              )}
                            </div>
                            {client.industry && (
                              <div className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                {client.industry}
                              </div>
                            )}
                          </td>

                          {/* Contract Value */}
                          <td className="px-5 py-3.5 font-bold font-mono text-sm">
                            <span className={client.contract_value > 25000 ? 'text-primary-500 dark:text-primary-400' : ''}>
                              ${(client.contract_value || 0).toLocaleString()}
                            </span>
                            {client.license_type && (
                              <div className={`text-[10px] font-normal ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                {client.license_type.includes('Team Edition') ? 'Team Edition' : client.license_type}
                              </div>
                            )}
                          </td>

                          {/* Health Score */}
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center justify-center font-bold px-2 py-0.5 rounded-md text-xs ${
                                health >= 80 
                                  ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' 
                                  : health >= 60 
                                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' 
                                    : 'bg-rose-500/20 text-rose-500 border border-rose-500/30'
                              }`}>
                                {health}/100
                              </span>
                            </div>
                          </td>

                          {/* Churn Risk */}
                          <td className="px-5 py-3.5">
                            <span className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-md text-[11px] ${
                              client.churn_risk?.toUpperCase() === 'CRITICAL'
                                ? 'bg-rose-600 text-white'
                                : client.churn_risk?.toUpperCase() === 'HIGH'
                                  ? 'bg-rose-500/20 text-rose-500 border border-rose-500/30'
                                  : client.churn_risk?.toUpperCase() === 'MEDIUM'
                                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30'
                                    : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                            }`}>
                              {client.churn_risk?.toUpperCase() === 'CRITICAL' && <AlertTriangle className="w-3 h-3" />}
                              {client.churn_risk || 'LOW'}
                            </span>
                          </td>

                          {/* Renewal Date */}
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-xs">
                              {client.renewal_date || 'N/A'}
                            </div>
                            {client.renewal_status && (
                              <span className={`text-[10px] font-semibold ${
                                client.renewal_status === 'Renewed' 
                                  ? 'text-emerald-500' 
                                  : client.renewal_status === 'Upcoming' 
                                    ? 'text-sky-500' 
                                    : 'text-surface-400'
                              }`}>
                                {client.renewal_status}
                              </span>
                            )}
                          </td>

                          {/* Risk Signals */}
                          <td className="px-5 py-3.5 max-w-[200px]">
                            {client.churn_risk_factors && client.churn_risk_factors.length > 0 ? (
                              <div className="space-y-0.5">
                                {client.churn_risk_factors.slice(0, 2).map((factor, idx) => (
                                  <div 
                                    key={idx} 
                                    className={`text-[11px] truncate flex items-center gap-1 ${
                                      isHighOrCritical ? 'text-rose-400 font-medium' : isDark ? 'text-surface-300' : 'text-surface-600'
                                    }`}
                                    title={factor}
                                  >
                                    <span className="w-1 h-1 rounded-full bg-rose-500 flex-shrink-0" />
                                    <span className="truncate">{factor}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className={`text-[11px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                                None reported
                              </span>
                            )}
                          </td>

                          {/* Action */}
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              href={`/client/${client.id}`}
                              onClick={onClose}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                                isDark 
                                  ? 'bg-surface-800 hover:bg-primary-600 text-surface-200 hover:text-white border border-surface-700' 
                                  : 'bg-surface-100 hover:bg-primary-600 text-surface-700 hover:text-white border border-surface-300'
                              }`}
                            >
                              <span>View</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className={`p-4 px-6 border-t flex flex-col sm:flex-row items-center justify-between gap-3 ${
          isDark ? 'bg-surface-850/80 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Showing <strong>{filteredClients.length}</strong> of <strong>{metrics.totalClients}</strong> accounts under {user?.name}.
          </div>
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
