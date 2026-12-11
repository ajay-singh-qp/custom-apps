'use client';
import { useTheme } from '../../hooks/useTheme';
import { Badge } from '../ui/Badge';
import { ShieldAlert, Info } from 'lucide-react';

const riskConfig = {
  Low: { color: 'emerald', label: 'Low Risk' },
  Medium: { color: 'amber', label: 'Medium Risk' },
  High: { color: 'rose', label: 'High Risk' },
  Critical: { color: 'rose', label: 'Critical Risk' },
  Churned: { color: 'slate', label: 'Churned' },
  None: { color: 'slate', label: 'N/A' },
};

export function ChurnRiskBadge({ risk = 'Low', factors, isManualOverride }) {
  const { isDark } = useTheme();
  const normalizedRisk = risk ? risk.charAt(0).toUpperCase() + risk.slice(1).toLowerCase() : 'Low';
  const config = riskConfig[normalizedRisk] || riskConfig.Low;
  const factorsList = Array.isArray(factors) ? factors : [];

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Badge color={config.color} size="md">{config.label}</Badge>
      </div>
      {factorsList.length > 0 && (
        <div className="space-y-1 mt-2">
          {factorsList.map((factor, i) => (
            <div key={i} className={`flex items-start gap-1.5 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <span>{typeof factor === 'object' ? JSON.stringify(factor) : String(factor)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
