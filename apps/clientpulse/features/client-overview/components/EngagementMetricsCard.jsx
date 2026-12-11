'use client';
import React from 'react';
import { motion } from 'motion/react';
import { Activity, MessageCircle, BarChart2, ShieldAlert, CheckCircle2, Clock, Calendar, Sparkles, AlertCircle } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

export function EngagementMetricsCard({ client, isDark, glassCardClass }) {
  if (!client) return null;

  // Extract QuestionPro CHS metrics
  const productAdoption = client.product_adoption || { score: Math.round(((client.usage_health || 0) / 100) * 40), max: 40 };
  const customerEngagement = client.customer_engagement || { score: Math.round(((client.communication_health || 0) / 100) * 20), max: 20 };
  const supportExperience = client.support_experience || { score: 12, max: 15 };
  const valueRealization = client.value_realization || { score: 10, max: 15 };
  const commercialHealth = client.commercial_renewal_health || { score: 8, max: 10 };
  
  const cadence = client.usage_cadence || 'Quarterly';
  const classification = client.health_classification || (client.health_score >= 80 ? 'Healthy' : client.health_score >= 60 ? 'Needs Attention' : client.health_score >= 40 ? 'At Risk' : 'Critical');
  const riskOverride = client.risk_override;
  const lastActivity = client.last_meaningful_activity;
  const nextActivity = client.next_expected_activity;
  const recommendedActions = client.recommended_actions || [];
  
  // Dual CSM & AM Actions
  const csmActions = (client.csm_actions && client.csm_actions.length > 0)
    ? client.csm_actions 
    : (client.csmActions && client.csmActions.length > 0)
      ? client.csmActions
      : recommendedActions.filter(a => !a.toLowerCase().includes('contract') && !a.toLowerCase().includes('renewal') && !a.toLowerCase().includes('procurement'));
  
  const amActions = (client.am_actions && client.am_actions.length > 0)
    ? client.am_actions
    : (client.amActions && client.amActions.length > 0)
      ? client.amActions
      : recommendedActions.filter(a => a.toLowerCase().includes('contract') || a.toLowerCase().includes('renewal') || a.toLowerCase().includes('procurement') || a.toLowerCase().includes('expansion') || a.toLowerCase().includes('qbr') || a.toLowerCase().includes('sponsor'));

  const usagePercent = Math.round((productAdoption.score / 40) * 100);
  const commPercent = Math.round((customerEngagement.score / 20) * 100);

  let sentimentScore = 80;
  if (client.sentiment_score !== null && client.sentiment_score !== undefined) {
    const raw = Number(client.sentiment_score);
    sentimentScore = raw > 0 && raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
  }

  const data = [
    { name: 'Adoption', value: usagePercent },
    { name: 'Empty', value: Math.max(0, 100 - usagePercent) },
  ];
  
  const getGaugeColor = (val) => {
    if (val >= 75) return '#10b981'; // emerald
    if (val >= 50) return '#f59e0b'; // amber
    return '#ef4444'; // rose
  };
  const gaugeColor = getGaugeColor(usagePercent);
  const emptyGaugeColor = isDark ? '#334155' : '#e2e8f0'; 

  const cleanActivityText = (str) => {
    if (!str || typeof str !== 'string') return str;
    return str.replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})[^\n,]*/g, (_, m, d, y) => {
      const fullMonths = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
      const monthFull = fullMonths[m] || m;
      return `${String(d).padStart(2, '0')} ${monthFull} ${y}`;
    }).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => {
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      return `${d} ${monthNames[parseInt(m, 10) - 1]} ${y}`;
    });
  };

  return (
    <motion.div 
      id="co-engagement-metrics-card"
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ delay: 0.2 }} 
      className={`p-6 flex flex-col rounded-2xl min-w-0 ${isDark ? 'bg-[#111318] border border-[#1e2330]' : 'bg-white border border-surface-200'} shadow-lg`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h3 className={`text-sm font-bold tracking-wider flex items-center gap-2 ${isDark ? 'text-white' : 'text-surface-900'}`}>
          <Activity className="w-5 h-5 text-primary-500" />
          QUESTIONPRO CUSTOMER HEALTH SCORE (CHS)
        </h3>
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
            cadence === 'Monthly' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
            cadence === 'Quarterly' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' :
            cadence === 'Half-yearly' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
            'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
          }`}>
            Cadence: {cadence}
          </span>
          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
            classification === 'Healthy' ? 'bg-emerald-500/15 text-emerald-400' :
            classification === 'Needs Attention' ? 'bg-amber-500/15 text-amber-400' :
            classification === 'At Risk' ? 'bg-rose-500/15 text-rose-400' :
            'bg-red-500/20 text-red-400'
          }`}>
            {classification}
          </span>
        </div>
      </div>

      {riskOverride && (
        <div className={`mb-5 p-3 rounded-xl border flex items-center gap-3 ${
          isDark ? 'bg-rose-950/40 border-rose-800/60 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <ShieldAlert className="w-5 h-5 shrink-0 text-rose-500" />
          <div className="text-xs font-semibold">
            <span className="font-bold uppercase tracking-wider">Risk Override:</span> {riskOverride} (Underlying CHS preserved)
          </div>
        </div>
      )}
      
      <div className="flex flex-col xl:flex-row gap-6 items-center min-w-0">
        {/* Product Adoption Gauge with Hover Breakdown */}
        <div className="group relative w-[170px] h-[95px] flex justify-center items-end shrink-0 cursor-help">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="100%"
                startAngle={180}
                endAngle={0}
                innerRadius={55}
                outerRadius={75}
                paddingAngle={0}
                dataKey="value"
                stroke="none"
                cornerRadius={10}
              >
                <Cell key="cell-0" fill={gaugeColor} />
                <Cell key="cell-1" fill={emptyGaugeColor} />
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute bottom-0 w-full flex flex-col items-center justify-end pointer-events-none">
            <div className="flex items-baseline gap-1">
              <span className={`text-3xl font-extrabold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {productAdoption.score}
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>/40</span>
            </div>
            <span className={`text-[9px] font-bold tracking-wide mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              PRODUCT ADOPTION
            </span>
          </div>

          {/* Hover Tooltip Card */}
          <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 ${
            isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200 backdrop-blur-md' : 'bg-white/95 border-surface-200 text-surface-800 shadow-xl backdrop-blur-md'
          }`}>
            <div className="font-bold border-b pb-1.5 mb-2 flex justify-between items-center text-primary-500">
              <span className="uppercase tracking-wider text-[11px]">Product Adoption Breakdown</span>
              <span className="font-mono">{productAdoption.score}/40 pts</span>
            </div>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <span className="opacity-80">Survey Creation ({cadence}):</span>
                <span className="font-semibold">{productAdoption.survey_creation != null ? `${productAdoption.survey_creation}/15` : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-80">Survey Launches / Published:</span>
                <span className="font-semibold">{productAdoption.survey_launch != null ? `${productAdoption.survey_launch}/10` : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-80">Feature Adoption:</span>
                <span className="font-semibold">{productAdoption.feature_adoption != null ? `${productAdoption.feature_adoption}/5` : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-80">Active Projects:</span>
                <span className="font-semibold">{productAdoption.active_projects != null ? `${productAdoption.active_projects}/5` : '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-80">Usage Trend:</span>
                <span className="font-semibold">{productAdoption.usage_trend != null ? `${productAdoption.usage_trend}/5` : '—'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Additional Pillars with Hover Breakdown */}
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
          
          {/* Customer Engagement */}
          <div className={`group relative p-3 rounded-xl border cursor-help transition-colors ${
            isDark ? 'bg-[#161922] border-[#222836] hover:border-indigo-500/50' : 'bg-surface-50 border-surface-200 hover:border-indigo-300'
          }`}>
            <div className="flex justify-between items-center mb-1.5">
              <span className={`text-[10px] font-bold tracking-wide flex items-center gap-1.5 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                <MessageCircle className="w-3.5 h-3.5 text-indigo-400" />
                CUSTOMER ENGAGEMENT
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {customerEngagement.score} <span className="text-[10px] opacity-60">/20</span>
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-700/40">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (customerEngagement.score / 20) * 100)}%` }}></div>
            </div>

            {/* Hover Tooltip Card */}
            <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 ${
              isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200 backdrop-blur-md' : 'bg-white/95 border-surface-200 text-surface-800 shadow-xl backdrop-blur-md'
            }`}>
              <div className="font-bold border-b pb-1.5 mb-2 flex justify-between items-center text-indigo-400">
                <span className="uppercase tracking-wider text-[11px]">Customer Engagement</span>
                <span className="font-mono">{customerEngagement.score}/20 pts</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-80">Actual Email Replies:</span>
                  <span className="font-semibold">{customerEngagement.email_replies != null ? `${customerEngagement.email_replies}/5` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Meetings Attended:</span>
                  <span className="font-semibold">{customerEngagement.meetings != null ? `${customerEngagement.meetings}/5` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Executive QBR Status:</span>
                  <span className="font-semibold">{customerEngagement.qbr != null ? `${customerEngagement.qbr}/4` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Action Items Completed:</span>
                  <span className="font-semibold">{customerEngagement.responses != null ? `${customerEngagement.responses}/3` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Training & Enablement:</span>
                  <span className="font-semibold">{customerEngagement.training != null ? `${customerEngagement.training}/3` : '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Support Experience */}
          <div className={`group relative p-3 rounded-xl border cursor-help transition-colors ${
            isDark ? 'bg-[#161922] border-[#222836] hover:border-sky-500/50' : 'bg-surface-50 border-surface-200 hover:border-sky-300'
          }`}>
            <div className="flex justify-between items-center mb-1.5">
              <span className={`text-[10px] font-bold tracking-wide flex items-center gap-1.5 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                <ShieldAlert className="w-3.5 h-3.5 text-sky-400" />
                SUPPORT EXPERIENCE
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {supportExperience.score} <span className="text-[10px] opacity-60">/15</span>
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-700/40">
              <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, (supportExperience.score / 15) * 100)}%` }}></div>
            </div>

            {/* Hover Tooltip Card */}
            <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 ${
              isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200 backdrop-blur-md' : 'bg-white/95 border-surface-200 text-surface-800 shadow-xl backdrop-blur-md'
            }`}>
              <div className="font-bold border-b pb-1.5 mb-2 flex justify-between items-center text-sky-400">
                <span className="uppercase tracking-wider text-[11px]">Support Experience</span>
                <span className="font-mono">{supportExperience.score}/15 pts</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-80">No Critical Blockers:</span>
                  <span className="font-semibold">{supportExperience.unresolved_critical != null ? `${supportExperience.unresolved_critical}/5` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">SLA Compliance:</span>
                  <span className="font-semibold">{supportExperience.sla_compliance != null ? `${supportExperience.sla_compliance}/4` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Recurring Bug Frequency:</span>
                  <span className="font-semibold">{supportExperience.recurring_issues != null ? `${supportExperience.recurring_issues}/3` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Support Sentiment / Feedback:</span>
                  <span className="font-semibold">{supportExperience.positive_feedback != null ? `${supportExperience.positive_feedback}/3` : '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Value Realization */}
          <div className={`group relative p-3 rounded-xl border cursor-help transition-colors ${
            isDark ? 'bg-[#161922] border-[#222836] hover:border-amber-500/50' : 'bg-surface-50 border-surface-200 hover:border-amber-300'
          }`}>
            <div className="flex justify-between items-center mb-1.5">
              <span className={`text-[10px] font-bold tracking-wide flex items-center gap-1.5 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                VALUE REALIZATION
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {valueRealization.score} <span className="text-[10px] opacity-60">/15</span>
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-700/40">
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (valueRealization.score / 15) * 100)}%` }}></div>
            </div>

            {/* Hover Tooltip Card */}
            <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 ${
              isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200 backdrop-blur-md' : 'bg-white/95 border-surface-200 text-surface-800 shadow-xl backdrop-blur-md'
            }`}>
              <div className="font-bold border-b pb-1.5 mb-2 flex justify-between items-center text-amber-400">
                <span className="uppercase tracking-wider text-[11px]">Value Realization</span>
                <span className="font-mono">{valueRealization.score}/15 pts</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-80">Primary Use Case Documented:</span>
                  <span className="font-semibold">{valueRealization.primary_use_case != null ? `${valueRealization.primary_use_case}/4` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Documented Objectives Achieved:</span>
                  <span className="font-semibold">{valueRealization.documented_objectives != null ? `${valueRealization.documented_objectives}/4` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Use of Reports & Analytics:</span>
                  <span className="font-semibold">{valueRealization.reports_analytics != null ? `${valueRealization.reports_analytics}/3` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Customer-Confirmed Value:</span>
                  <span className="font-semibold">{valueRealization.confirmed_value != null ? `${valueRealization.confirmed_value}/4` : '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Commercial & Renewal Health */}
          <div className={`group relative p-3 rounded-xl border cursor-help transition-colors ${
            isDark ? 'bg-[#161922] border-[#222836] hover:border-emerald-500/50' : 'bg-surface-50 border-surface-200 hover:border-emerald-300'
          }`}>
            <div className="flex justify-between items-center mb-1.5">
              <span className={`text-[10px] font-bold tracking-wide flex items-center gap-1.5 ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                COMMERCIAL & RENEWAL
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {commercialHealth.score} <span className="text-[10px] opacity-60">/10</span>
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-700/40">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (commercialHealth.score / 10) * 100)}%` }}></div>
            </div>

            {/* Hover Tooltip Card */}
            <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-xl shadow-2xl border text-xs pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-200 z-50 ${
              isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200 backdrop-blur-md' : 'bg-white/95 border-surface-200 text-surface-800 shadow-xl backdrop-blur-md'
            }`}>
              <div className="font-bold border-b pb-1.5 mb-2 flex justify-between items-center text-emerald-400">
                <span className="uppercase tracking-wider text-[11px]">Commercial & Renewal Health</span>
                <span className="font-mono">{commercialHealth.score}/10 pts</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-80">No Cancellation Intent:</span>
                  <span className="font-semibold">{commercialHealth.no_cancellation_intent != null ? `${commercialHealth.no_cancellation_intent}/4` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Renewal Progress:</span>
                  <span className="font-semibold">{commercialHealth.renewal_progress != null ? `${commercialHealth.renewal_progress}/3` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">No Budget Risk:</span>
                  <span className="font-semibold">{commercialHealth.budget_procurement_risk != null ? `${commercialHealth.budget_procurement_risk}/2` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Expansion Opportunity:</span>
                  <span className="font-semibold">{commercialHealth.expansion_opportunity != null ? `${commercialHealth.expansion_opportunity}/1` : '—'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cadence Activity Summary */}
      <div className={`mt-5 pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4 ${isDark ? 'border-surface-800' : 'border-surface-100'}`}>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs opacity-75">
            <Clock className="w-3.5 h-3.5" />
            <span>Last Meaningful Activity:</span>
          </div>
          <div className={`text-xs font-medium ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            {cleanActivityText(lastActivity) || 'No recent customer activity logged'}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs opacity-75">
            <Calendar className="w-3.5 h-3.5" />
            <span>Next Expected Activity ({cadence}):</span>
          </div>
          <div className={`text-xs font-medium ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
            {cleanActivityText(nextActivity) || 'Cadence survey creation'}
          </div>
        </div>
      </div>

      {/* Dual CSM & AM Action Items */}
      {(csmActions.length > 0 || amActions.length > 0) && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {csmActions.length > 0 && (
            <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
              isDark ? 'bg-primary-950/20 border-primary-800/30 text-primary-200' : 'bg-primary-50 border-primary-200 text-primary-900'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-primary-500" />
              <div className="text-xs space-y-0.5">
                <span className="font-bold uppercase tracking-wider text-[10px] text-primary-400 block">Recommended CSM Action:</span>
                <span>{csmActions.join(' • ')}</span>
              </div>
            </div>
          )}

          {amActions.length > 0 && (
            <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
              isDark ? 'bg-purple-950/20 border-purple-800/30 text-purple-200' : 'bg-purple-50 border-purple-200 text-purple-900'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-purple-400" />
              <div className="text-xs space-y-0.5">
                <span className="font-bold uppercase tracking-wider text-[10px] text-purple-400 block">Recommended AM Action:</span>
                <span>{amActions.join(' • ')}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
