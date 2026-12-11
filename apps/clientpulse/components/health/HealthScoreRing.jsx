'use client';
import { useEffect, useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { CheckCircle2, AlertTriangle, HelpCircle, ShieldAlert, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

export function HealthScoreRing({ score = 0, size = 120, isManual, client }) {
  const { isDark } = useTheme();
  const [animatedScore, setAnimatedScore] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedScore(score), 100);
    return () => clearTimeout(timer);
  }, [score]);

  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedScore / 100) * circumference;

  const isSparkScore = Boolean(client?.is_spark_score || client?.moved_license_label);
  const getColor = (s) => {
    if (isSparkScore) return { stroke: 'stroke-violet-500', text: 'text-violet-400', label: client?.moved_license_label || 'Moved to UX', bg: 'bg-violet-500' };
    if (s >= 75) return { stroke: 'stroke-emerald-500', text: 'text-emerald-500 text-healthy', label: 'Healthy', bg: 'bg-emerald-500' };
    if (s >= 60) return { stroke: 'stroke-amber-400', text: 'text-amber-400 text-warning', label: 'Needs Attention', bg: 'bg-amber-400' };
    if (s >= 45) return { stroke: 'stroke-amber-500', text: 'text-amber-500 text-warning', label: 'At Risk', bg: 'bg-amber-500' };
    return { stroke: 'stroke-rose-500', text: 'text-rose-500 text-danger', label: 'Critical', bg: 'bg-rose-500' };
  };

  const color = getColor(animatedScore);

  // Parse signals safely
  const parseList = (val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [String(val)];
    }
  };

  const positiveSignals = parseList(client?.positive_signals ?? client?.positive_signals_list);
  const rawRiskSignals = parseList(client?.churn_risk_factors ?? client?.negative_signals ?? client?.risk_signals ?? client?.negative_signals_list);
  // Guarantee consistency: if client has low churn risk, healthy score, or recent QBR, filter out obsolete signals
  const hasRecentQbr = (client?.last_qbr_date && ((new Date() - new Date(client.last_qbr_date)) / (1000 * 60 * 60 * 24)) <= 120) || client?.qbr_status === 'Done';
  const isHealthyAccount = (score >= 80) || (client?.health_score >= 80) || (client?.churn_risk === 'LOW' || client?.churn_risk === 'Low');
  const riskSignals = rawRiskSignals.filter(s => {
    const sLower = (s || '').toLowerCase();
    if ((hasRecentQbr || isHealthyAccount) && (sLower.includes('no qbr') || sLower.includes('business review') || sLower.includes('no stakeholder meetings'))) return false;
    return true;
  });
  const missingInfo = parseList(client?.missing_info_list || client?.health_missing_data);

  // 5 Pillars normalized for QuestionPro CHS (100 pts)
  const productAdoption = client?.product_adoption?.score ?? client?.product_adoption_score ?? (client?.usage_health != null ? Math.round((client.usage_health / 100) * 40 * 10) / 10 : 20.5);
  const customerEngagement = client?.customer_engagement?.score ?? client?.customer_engagement_score ?? (client?.communication_health != null ? Math.round((client.communication_health / 100) * 20 * 10) / 10 : 5);
  const supportExperience = client?.support_experience?.score ?? client?.support_experience_score ?? 15;
  const valueRealization = client?.value_realization?.score ?? client?.value_realization_score ?? 9.5;
  const commercialHealth = client?.commercial_renewal_health?.score ?? client?.commercial_renewal_score ?? 9.5;
  const cadence = client?.usage_cadence || 'Quarterly';
  const riskOverride = (client?.is_manually_locked && client?.manual_risk_override)
    ? client.manual_risk_override
    : client?.risk_override;

  return (
    <div className="flex flex-col items-center w-full">
      <div 
        className="relative inline-flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95" 
        style={{ width: size, height: size }}
        onClick={() => setIsExpanded(!isExpanded)}
        title="Click to view 5-pillar health score breakdown"
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className={isDark ? 'stroke-surface-800' : 'stroke-surface-200'}
            strokeWidth="6"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className={`${color.stroke} transition-all duration-1000 ease-out`}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
          {isSparkScore ? (
            <>
              <Sparkles className="w-6 h-6 text-violet-400 mb-0.5" />
              <span className="text-[11px] font-bold text-violet-300 leading-tight">
                {client?.moved_license_label || 'Moved to UX'}
              </span>
            </>
          ) : (
            <>
              <span className={`text-2xl font-bold ${color.text}`}>
                {Math.round(animatedScore)}
              </span>
              <span className={`text-[10px] font-semibold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {color.label}
              </span>
            </>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className={`mt-2.5 text-[11px] font-medium flex items-center gap-1.5 px-3 py-1 rounded-lg border transition-all cursor-pointer ${
          isDark 
            ? 'bg-surface-800/80 border-surface-700/80 text-surface-300 hover:text-white hover:border-violet-500/40 hover:bg-surface-800' 
            : 'bg-surface-50 border-surface-200 text-surface-600 hover:text-surface-900 hover:bg-surface-100 hover:border-surface-300'
        }`}
      >
        <span>{isExpanded ? 'Hide Breakdown' : '5-Pillar Breakdown'}</span>
        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {isExpanded && (
        <div className={`w-full mt-3 p-3.5 rounded-xl border text-xs transition-all ${
          isDark ? 'bg-surface-900/90 border-surface-800 text-surface-200' : 'bg-surface-50 border-surface-200 text-surface-800'
        }`}>
          {/* Header */}
          <div className="flex items-center justify-between border-b pb-2 mb-2.5">
            <div>
              <div className="font-bold text-xs flex items-center gap-1.5 text-violet-400">
                <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                Customer Health Score
              </div>
              <div className="text-[10px] opacity-70">Cadence: {cadence}</div>
            </div>
            <div className="text-right">
              <span className={`font-mono text-xs font-bold ${color.text}`}>{Math.round(animatedScore)}/100</span>
            </div>
          </div>

          {riskOverride && (
            <div className="mb-2.5 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[10.5px] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span><strong>Override:</strong> {riskOverride}</span>
            </div>
          )}

          {/* 5 Pillars Progress Bars */}
          <div className="space-y-2 mb-2.5 text-[10.5px]">
            <div>
              <div className="flex justify-between mb-0.5">
                <span className="opacity-80">Product Adoption:</span>
                <span className="font-semibold">{productAdoption} / 40 pts</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-700/40">
                <div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, (productAdoption / 40) * 100)}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-0.5">
                <span className="opacity-80">Customer Engagement:</span>
                <span className="font-semibold">{customerEngagement} / 20 pts</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-700/40">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (customerEngagement / 20) * 100)}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-0.5">
                <span className="opacity-80">Support Experience:</span>
                <span className="font-semibold">{supportExperience} / 15 pts</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-700/40">
                <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, (supportExperience / 15) * 100)}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-0.5">
                <span className="opacity-80">Value Realization:</span>
                <span className="font-semibold">{valueRealization} / 15 pts</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-700/40">
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (valueRealization / 15) * 100)}%` }}></div>
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-0.5">
                <span className="opacity-80">Commercial Renewal:</span>
                <span className="font-semibold">{commercialHealth} / 10 pts</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-surface-700/40">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (commercialHealth / 10) * 100)}%` }}></div>
              </div>
            </div>
          </div>

          {/* Explainability Signals */}
          <div className="pt-2 border-t space-y-1.5 text-[10px]">
            {positiveSignals.length > 0 && (
              <div>
                <div className="font-bold text-emerald-400 flex items-center gap-1 mb-0.5">
                  <CheckCircle2 className="w-3 h-3" /> Positive Signals
                </div>
                <ul className="space-y-0.5 pl-3.5 list-disc opacity-90">
                  {positiveSignals.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            )}

            {riskSignals.length > 0 ? (
              <div>
                <div className="font-bold text-rose-400 flex items-center gap-1 mb-0.5">
                  <AlertTriangle className="w-3 h-3" /> Risk Signals
                </div>
                <ul className="space-y-0.5 pl-3.5 list-disc opacity-90">
                  {riskSignals.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            ) : (
              <div className="pt-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5 text-[10.5px]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Zero critical risk signals detected (Account healthy)</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
