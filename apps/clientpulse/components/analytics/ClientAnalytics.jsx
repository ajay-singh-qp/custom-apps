'use client';
import { useState, useEffect, useContext } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { AppContext } from '../../context/AppContext';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, LineChart, Line, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { MessageSquare, FolderKanban, Ticket, ShieldAlert, CheckCircle2, Users, Activity, Sparkles, RefreshCw, AlertTriangle } from 'lucide-react';
import { EngagementMetricsCard } from '../../features/client-overview/components/EngagementMetricsCard';
import { formatDate } from '../../utils/formatters';

const COLORS = ['#8b5cf6', '#10b981', '#f59e0b', '#f43f5e', '#64748b'];

export function ClientAnalytics({ clientId }) {
  const { isDark } = useTheme();
  const { clients, refreshAll } = useContext(AppContext);
  const [data, setData] = useState(null);
  const [verifyingAi, setVerifyingAi] = useState(false);

  const client = clients.find(c => c.id === clientId);
  const isChurned = client?.status === 'Churned';

  const loadAnalytics = () => {
    api.get(`/analytics/clients/${clientId}`)
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    loadAnalytics();
  }, [clientId, client?.ai_summary, client?.health_score, client?.churn_risk]);

  const handleVerifyChurnAi = async () => {
    try {
      setVerifyingAi(true);
      await api.post(`/clients/${clientId}/ai-analyze`, {});
      await refreshAll?.();
      loadAnalytics();
    } catch (e) {
      console.error('AI Churn Verification failed:', e);
    } finally {
      setVerifyingAi(false);
    }
  };

  if (!data) {
    return (
      <div className={`p-6 text-center text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
        Loading analytics...
      </div>
    );
  }

  const statCards = [
    { label: 'Total Communications', value: data.total_communications, icon: MessageSquare, color: 'text-indigo-500', bg: 'bg-indigo-500/10' },
    { label: 'Total Projects', value: data.total_projects, icon: FolderKanban, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
    { label: 'Total Tickets', value: data.total_tickets, icon: Ticket, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  ];

  const rel = data.relationship_insights;

  return (
    <div className="p-6 space-y-6 analytics_container">
      <EngagementMetricsCard client={{ ...client, ...data }} isDark={isDark} glassCardClass={isDark ? 'bg-surface-800/50 border-surface-700' : 'bg-white border-surface-200'} />

      {/* Enterprise Relationship & Early Churn Intelligence */}
      {rel && (
        <div className={`p-5 rounded-2xl border space-y-4 ${isDark ? 'bg-surface-900/50 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-surface-900'}`}>
                <Activity className="w-4 h-4 text-primary-500" />
                Relationship Health &amp; Early Churn Detection
              </h3>
              <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                {rel.relationship_verdict}
              </p>
            </div>
            <button
              type="button"
              onClick={handleVerifyChurnAi}
              disabled={verifyingAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-primary-600 hover:bg-primary-500 text-white shadow-sm disabled:opacity-60 shrink-0 transition-all cursor-pointer"
            >
              {verifyingAi ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {verifyingAi ? 'Verifying with AI...' : 'Verify Churn & Intent with AI'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. User Logins (60d) */}
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'}`}>
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-surface-400">
                <span>User Logins (60d)</span>
                <Users className="w-3.5 h-3.5 text-indigo-400" />
              </div>
              <div className={`text-lg font-bold mt-1 ${rel.active_users_60d === 0 && rel.total_users > 0 ? 'text-rose-400' : isDark ? 'text-white' : 'text-surface-900'}`}>
                {rel.active_users_60d} / {rel.total_users} Active
              </div>
              <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {rel.last_user_login ? `Last login: ${formatDate(rel.last_user_login)}` : 'No login date recorded'}
              </div>
            </div>

            {/* 2. Survey Frequency */}
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'}`}>
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-surface-400">
                <span>Survey Frequency</span>
                <FolderKanban className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className={`text-lg font-bold mt-1 ${
                rel.survey_cadence_status === 'On Track' ? 'text-emerald-400' :
                rel.survey_cadence_status === 'No Surveys' ? 'text-amber-400' : 'text-rose-400'
              }`}>
                {rel.survey_cadence_status}
              </div>
              <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {rel.expected_cadence} cadence • {rel.last_survey_date ? `Last: ${formatDate(rel.last_survey_date)}` : '0 studies'}
              </div>
            </div>

            {/* 3. Activity Log Engagement */}
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'}`}>
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-surface-400">
                <span>Activity Logs</span>
                <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <div className={`text-lg font-bold mt-1 ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {rel.client_authored_comms} Client / {rel.qp_authored_comms} QP
              </div>
              <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {rel.last_client_reply_date ? `Last client reply: ${formatDate(rel.last_client_reply_date)}` : 'No client reply logged'}
              </div>
            </div>

            {/* 4. Cancellation Intent */}
            <div className={`p-3.5 rounded-xl border ${
              rel.explicit_cancellation_intent
                ? (isDark ? 'bg-rose-500/10 border-rose-500/30' : 'bg-rose-50 border-rose-200')
                : (isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200')
            }`}>
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-surface-400">
                <span>Cancellation Intent</span>
                <AlertTriangle className={`w-3.5 h-3.5 ${rel.explicit_cancellation_intent ? 'text-rose-400' : 'text-emerald-400'}`} />
              </div>
              <div className={`text-lg font-bold mt-1 ${rel.explicit_cancellation_intent ? 'text-rose-400' : 'text-emerald-400'}`}>
                {rel.explicit_cancellation_intent ? 'Detected (Critical)' : 'Clear'}
              </div>
              <div className={`text-[11px] mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {rel.explicit_cancellation_intent ? 'Non-renewal / cancel signal verified' : 'No cancellation intent detected'}
              </div>
            </div>
          </div>

          {rel.early_churn_warnings?.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {rel.early_churn_warnings.map((w, idx) => (
                <span key={idx} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  isDark ? 'bg-amber-500/10 border-amber-500/25 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}>
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Top Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 stats_grid">
        {statCards.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <div key={i} className={`p-4 rounded-xl flex items-center gap-4 ${isDark ? 'bg-surface-800/50' : 'bg-surface-50'}`}>
              <div className={`p-3 rounded-lg ${stat.bg} ${stat.color}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <p className={`text-sm font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{stat.label}</p>
                <p className={`text-2xl font-bold ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>{stat.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Communication Trend */}
        <div className={`p-5 rounded-xl comms_trend_container ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>Communication Trend (6 Months)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.communication_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} vertical={false} />
                <XAxis dataKey="month" stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: 'none', borderRadius: '8px', color: isDark ? '#f8fafc' : '#0f172a' }}
                  cursor={{ fill: isDark ? '#334155' : '#f1f5f9' }}
                />
                <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Risk / Health Factors */}
        <div className={`p-5 rounded-xl risk_factors_container ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <h3 className={`text-sm font-semibold mb-4 flex items-center gap-2 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
            {isChurned ? (
              <ShieldAlert className={`w-4 h-4 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
            ) : data.health_score >= 60 ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-500"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-500" />
            )}
            {isChurned ? 'Current Risk Factors' : data.health_score >= 60 ? 'Health Highlights' : 'Current Risk Factors'}
          </h3>
          {(() => {
            const isHealthyView = !isChurned && data.health_score >= 60;
            const list = isHealthyView
              ? (data.positive_signals || []).filter(Boolean)
              : (data.risk_factors || []).filter(f => !f.toLowerCase().includes('objective health score indicates'));
            if (list.length === 0) {
              return (
                <div className={`text-center py-8 text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                  {isHealthyView ? 'All health indicators are operating normally.' : 'No risk factors detected.'}
                </div>
              );
            }
            return (
              <ul className="space-y-3">
                {list.slice(0, 6).map((factor, i) => {
                  let borderClass = isDark ? 'border-emerald-500 bg-emerald-500/10 text-surface-200' : 'border-emerald-500 bg-emerald-50 text-surface-700';
                  if (isChurned) {
                    borderClass = isDark ? 'border-surface-600 bg-surface-800/50 text-surface-400' : 'border-surface-300 bg-surface-100 text-surface-500';
                  } else if (!isHealthyView) {
                    borderClass = isDark ? 'border-rose-500 bg-rose-500/10 text-surface-200' : 'border-rose-500 bg-rose-50 text-surface-700';
                  }

                  return (
                    <li key={i} className={`p-3 rounded-lg text-sm border-l-2 ${borderClass}`}>
                      {factor}
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </div>

        {/* Communication Type Distribution */}
        <div className={`p-5 rounded-xl ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>Communication Types</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.communication_type_distribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="count"
                  nameKey="type"
                >
                  {data.communication_type_distribution?.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: 'none', borderRadius: '8px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-4 mt-4">
            {data.communication_type_distribution?.map((entry, index) => (
              <div key={entry.type} className="flex items-center gap-1.5 text-xs">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                <span className={isDark ? 'text-surface-300' : 'text-surface-600'}>{entry.type} ({entry.count})</span>
              </div>
            ))}
          </div>
        </div>

        {/* Support Ticket Status Distribution */}
        <div className={`p-5 rounded-xl ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-sm font-semibold ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>Support Ticket Status</h3>
            <span className={`text-[10px] font-medium px-2 py-0.5 rounded ${isDark ? 'bg-surface-700/60 text-surface-400' : 'bg-surface-100 text-surface-500'}`}>
              Customer issues only
            </span>
          </div>
          {(!data.ticket_status_distribution || data.ticket_status_distribution.length === 0 || data.ticket_status_distribution.every(e => e.count === 0)) ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-2" />
              <p className={`text-sm font-semibold ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                Zero Open Support Tickets
              </p>
              <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                All customer technical and platform inquiries are fully resolved.
              </p>
            </div>
          ) : (
            <>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.ticket_status_distribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="count"
                      nameKey="status"
                    >
                      {data.ticket_status_distribution?.map((entry, index) => {
                        let color = COLORS[(index + 2) % COLORS.length];
                        if (entry.status === 'Resolved' || entry.status === 'Closed') color = '#10b981'; // emerald-500
                        if (entry.status === 'Open') color = '#ef4444'; // red-500
                        if (entry.status === 'In Progress') color = '#f59e0b'; // amber-500
                        if (entry.status === 'Pending') color = '#38bdf8'; // sky-400
                        return <Cell key={`cell-${index}`} fill={color} />;
                      })}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: 'none', borderRadius: '8px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap justify-center gap-4 mt-4">
                {data.ticket_status_distribution?.map((entry, index) => {
                  let color = COLORS[(index + 2) % COLORS.length];
                  if (entry.status === 'Resolved' || entry.status === 'Closed') color = '#10b981';
                  if (entry.status === 'Open') color = '#ef4444';
                  if (entry.status === 'In Progress') color = '#f59e0b';
                  if (entry.status === 'Pending') color = '#38bdf8';
                  return (
                    <div key={entry.status} className="flex items-center gap-1.5 text-xs">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                      <span className={isDark ? 'text-surface-300' : 'text-surface-600'}>{entry.status} ({entry.count})</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6 mb-6">
        {data.sentiment_distribution && data.sentiment_distribution.length > 0 && (
          <div className={`p-5 rounded-xl ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
            <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>NLP Sentiment Analysis</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.sentiment_distribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="count"
                    nameKey="status"
                  >
                    {data.sentiment_distribution?.map((entry, index) => {
                      let color = COLORS[index % COLORS.length];
                      if (entry.status === 'Positive') color = '#10b981';
                      if (entry.status === 'Negative') color = '#ef4444';
                      if (entry.status === 'Neutral') color = '#f59e0b';
                      return <Cell key={`cell-${index}`} fill={color} />;
                    })}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: 'none', borderRadius: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-4 mt-4">
              {data.sentiment_distribution?.map((entry, index) => {
                let color = COLORS[index % COLORS.length];
                if (entry.status === 'Positive') color = '#10b981';
                if (entry.status === 'Negative') color = '#ef4444';
                if (entry.status === 'Neutral') color = '#f59e0b';
                return (
                  <div key={entry.status} className="flex items-center gap-1.5 text-xs">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                    <span className={isDark ? 'text-surface-300' : 'text-surface-600'}>{entry.status} ({entry.count})</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Health Vectors Radar */}
        <div className={`p-5 rounded-xl ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>Account Health Vectors</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart 
                cx="50%" cy="50%" outerRadius="75%"
                data={[
                  { subject: 'Adoption', A: data.product_adoption ? Math.round((data.product_adoption.score / 40) * 100) : (data.health_score || 0), fullMark: 100 },
                  { subject: 'Engagement', A: data.customer_engagement ? Math.round((data.customer_engagement.score / 20) * 100) : (data.health_score || 0), fullMark: 100 },
                  { subject: 'Support', A: data.support_experience ? Math.round((data.support_experience.score / 15) * 100) : (data.health_score || 0), fullMark: 100 },
                  { subject: 'Value', A: data.value_realization ? Math.round((data.value_realization.score / 15) * 100) : (data.health_score || 0), fullMark: 100 },
                  { subject: 'Commercial', A: data.commercial_renewal_health ? Math.round((data.commercial_renewal_health.score / 10) * 100) : (data.health_score || 0), fullMark: 100 },
                ]}
              >
                <PolarGrid stroke={isDark ? '#334155' : '#e2e8f0'} />
                <PolarAngleAxis dataKey="subject" tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="Score" dataKey="A" stroke="#10b981" fill="#10b981" fillOpacity={0.4} />
                <Tooltip
                  contentStyle={{ backgroundColor: isDark ? '#1e293b' : '#ffffff', border: 'none', borderRadius: '8px', color: isDark ? '#f8fafc' : '#0f172a' }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

      {/* Health History */}
      {data.health_history && data.health_history.length > 0 && (
        <div className={`p-5 rounded-xl ${isDark ? 'bg-surface-800/30 border border-surface-800' : 'bg-white border border-surface-200'}`}>
          <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>Health Score History</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart 
                data={Object.values(
                  (Array.isArray(data.health_history) ? data.health_history : []).reduce((acc, curr) => {
                    const date = new Date(curr.date);
                    const monthYear = date.toLocaleString('default', { month: 'short', year: '2-digit' });
                    // Keep the latest entry for each month
                    acc[monthYear] = {
                      ...curr,
                      displayMonth: monthYear,
                      timestamp: date.getTime()
                    };
                    return acc;
                  }, {})
                ).sort((a, b) => a.timestamp - b.timestamp)}
                margin={{ top: 5, right: 20, bottom: 5, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} vertical={false} />
                <XAxis dataKey="displayMonth" stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const hd = payload[0].payload;
                      return (
                        <div className={`p-3 rounded-lg shadow-lg ${isDark ? 'bg-surface-800 text-surface-100' : 'bg-white text-surface-900'} border ${isDark ? 'border-surface-700' : 'border-surface-200'}`}>
                          <p className={`text-xs mb-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{label} (Latest)</p>
                          <p className="font-bold text-emerald-500">Score: {hd.score}</p>
                          {hd.reason && <p className={`text-xs mt-1 max-w-[200px] whitespace-normal leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>{hd.reason}</p>}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Line type="monotone" dataKey="score" stroke="#10b981" strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
