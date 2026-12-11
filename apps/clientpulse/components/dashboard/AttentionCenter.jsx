'use client';
import { useContext } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../ui/Badge';
import { daysUntil, daysAgo } from '../../utils/formatters';

export function AttentionCenter() {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { clients, setSelectedClientId } = useContext(AppContext);

  const attentionItems = clients
    .filter(c => c.status !== 'Churned' && c.status !== 'Inactive' && !c.is_spark_score)
    .map(client => {
      const reasons = [];
      const score = client.health_score;
      const riskUpper = String(client.churn_risk || '').toUpperCase();
      if (client.status === 'At Risk' || riskUpper === 'CRITICAL' || riskUpper === 'HIGH') {
        reasons.push({
          text: riskUpper === 'CRITICAL' ? 'Critical Churn Risk' : 'At Risk Account',
          severity: 'high'
        });
      }
      if (score != null && score < 45) {
        reasons.push({ text: `Critical Health: ${score}%`, severity: 'high' });
      } else if (score != null && score < 60) {
        reasons.push({ text: `At Risk Health: ${score}%`, severity: 'high' });
      } else if (score != null && score < 75) {
        reasons.push({ text: `Needs Attention: ${score}%`, severity: 'medium' });
      }
      if (client.renewal_date) {
        const days = daysUntil(client.renewal_date);
        if (days !== null && days <= 30 && days >= 0) {
          reasons.push({ text: `Renewal in ${days} days`, severity: days <= 14 ? 'high' : 'medium' });
        }
      }
      if (client.last_contact_date) {
        const days = daysAgo(client.last_contact_date);
        if (days !== null && days > 14) {
          reasons.push({ text: `No contact for ${days} days`, severity: days > 30 ? 'high' : 'medium' });
        }
      }
      if (client.zero_usage_this_month) {
        reasons.push({ text: 'No usage this month', severity: 'medium' });
      }
      if (client.churn_risk_factors && client.churn_risk_factors.length > 0) {
        client.churn_risk_factors.forEach(factor => {
          if (factor.includes('Missing Monthly Check-in')) {
            reasons.push({ text: 'Missing Monthly Check-in', severity: 'high' });
          }
          if (factor.includes('Unresponsive') || factor.includes('Blackout') || factor.includes('CANCELLATION')) {
            reasons.push({ text: factor, severity: 'high' });
          }
        });
      }
      if (reasons.length === 0) return null;
      const topSeverity = reasons.some(r => r.severity === 'high') ? 'high' : 'medium';
      return { client, reasons, topSeverity };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const sev = { high: 0, medium: 1, low: 2 };
      const diff = (sev[a.topSeverity] ?? 2) - (sev[b.topSeverity] ?? 2);
      if (diff !== 0) return diff;
      return (a.client.health_score ?? 100) - (b.client.health_score ?? 100);
    })
    .slice(0, 8);

  const handleClick = (client) => {
    setSelectedClientId(client.id);
    navigate(`/client/${client.id}`);
  };

  return (
    <div className={`rounded-xl p-5 ${isDark ? 'glass-card-dark' : 'glass-card-light'}`}>
      <div className="flex items-center gap-2 mb-4">
        <AlertTriangle className="w-4 h-4 text-warning" />
        <h3 className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Needs Attention
        </h3>
        {attentionItems.length > 0 && (
          <span className={`text-xs ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
            ({attentionItems.length})
          </span>
        )}
      </div>

      {attentionItems.length === 0 ? (
        <p className={`text-sm py-4 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          All clients are looking healthy! 🎉
        </p>
      ) : (
        <div className="space-y-1">
          {attentionItems.map(({ client, reasons }) => (
            <button
              key={client.id}
              onClick={() => handleClick(client)}
              className={`
                w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-colors cursor-pointer group
                ${isDark ? 'hover:bg-surface-700/50' : 'hover:bg-surface-50'}
              `}
            >
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-medium ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                  {client.name}
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {reasons.map((r, i) => (
                    <Badge key={i} color={r.severity === 'high' ? 'rose' : 'amber'} size="xs">
                      {r.text}
                    </Badge>
                  ))}
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
