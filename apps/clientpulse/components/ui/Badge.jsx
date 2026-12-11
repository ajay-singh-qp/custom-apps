'use client';
import { useTheme } from '../../hooks/useTheme';
import { STATUS_COLORS, PROJECT_STATUS_COLORS, RISK_COLORS } from '../../utils/constants';

const presetColors = {
  indigo: 'bg-primary-500/20 text-primary-400 border-primary-500/30',
  emerald: 'bg-healthy/20 text-healthy border-healthy/30',
  amber: 'bg-warning/20 text-warning border-warning/30',
  rose: 'bg-danger/20 text-danger border-danger/30',
  violet: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
  slate: 'bg-surface-500/20 text-surface-400 border-surface-500/30',
};

export function Badge({ children, color, status, projectStatus, risk, className = '', size = 'sm' }) {
  let colorClasses = presetColors.slate;

  if (status && STATUS_COLORS[status]) {
    colorClasses = STATUS_COLORS[status];
  } else if (projectStatus && PROJECT_STATUS_COLORS[projectStatus]) {
    colorClasses = PROJECT_STATUS_COLORS[projectStatus];
  } else if (risk && RISK_COLORS[risk]) {
    colorClasses = RISK_COLORS[risk];
  } else if (color && presetColors[color]) {
    colorClasses = presetColors[color];
  }

  const sizeClasses = {
    xs: 'px-1.5 py-0.5 text-[10px]',
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
  };

  return (
    <span className={`
      inline-flex items-center font-medium rounded-md border
      ${colorClasses}
      ${sizeClasses[size]}
      ${className}
    `}>
      {children}
    </span>
  );
}
