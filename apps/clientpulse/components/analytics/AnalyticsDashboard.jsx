'use client';
import { useState, useEffect, useContext } from 'react';
import {
  AreaChart, Area, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { AppContext } from '../../context/AppContext';

const CHART_COLORS = ['#6366f1', '#8b5cf6', '#34d399', '#fbbf24', '#fb7185', '#64748b'];

export function AnalyticsDashboard() {
  const { isDark } = useTheme();
  const { clients } = useContext(AppContext);
  const [analytics, setAnalytics] = useState(null);

  useEffect(() => {
    api.get('/analytics').then(setAnalytics).catch(() => {});
  }, []);

  // Compute local analytics from clients
  const statusDistribution = (() => {
    const counts = {};
    clients.forEach(c => {
      counts[c.status] = (counts[c.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  })();

  const healthDistribution = (() => {
    let healthy = 0, warning = 0, poor = 0;
    clients.forEach(c => {
      const score = c.health_score ?? 50;
      if (score >= 71) healthy++;
      else if (score >= 41) warning++;
      else poor++;
    });
    return [
      { name: 'Healthy (71-100)', value: healthy, color: '#34d399' },
      { name: 'Warning (41-70)', value: warning, color: '#fbbf24' },
      { name: 'Poor (0-40)', value: poor, color: '#fb7185' },
    ].filter(d => d.value > 0);
  })();

  const commTrend = analytics?.communication_trend || [];

  const projectStatusDist = analytics?.project_status_distribution || [];

  const tooltipStyle = {
    backgroundColor: isDark ? '#1e293b' : '#ffffff',
    border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
    borderRadius: '8px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500/20 to-violet-500/20 flex items-center justify-center">
          <BarChart3 className="w-5 h-5 text-primary-400" />
        </div>
        <div>
          <h1 className={`text-2xl font-bold ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
            Analytics
          </h1>
          <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Portfolio overview and trends
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Communication Trend */}
        <ChartCard title="Communication Trend" isDark={isDark}>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={commTrend}>
              <defs>
                <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} />
              <XAxis dataKey="month" stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} />
              <YAxis stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="count" stroke="#6366f1" fill="url(#colorCount)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Health Distribution */}
        <ChartCard title="Health Distribution" isDark={isDark}>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={healthDistribution}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={4}
                dataKey="value"
              >
                {healthDistribution.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend
                formatter={(value) => <span style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: '12px' }}>{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Project Status */}
        <ChartCard title="Project Status" isDark={isDark}>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={projectStatusDist}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#e2e8f0'} />
              <XAxis dataKey="status" stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={11} />
              <YAxis stroke={isDark ? '#64748b' : '#94a3b8'} fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {projectStatusDist.map((entry, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Client Status Distribution */}
        <ChartCard title="Client Status" isDark={isDark}>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={statusDistribution}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={4}
                dataKey="value"
              >
                {statusDistribution.map((entry, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend
                formatter={(value) => <span style={{ color: isDark ? '#cbd5e1' : '#475569', fontSize: '12px' }}>{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

function ChartCard({ title, children, isDark }) {
  return (
    <div className={`rounded-xl p-5 ${isDark ? 'glass-card-dark' : 'glass-card-light'}`}>
      <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
        {title}
      </h3>
      {children}
    </div>
  );
}
