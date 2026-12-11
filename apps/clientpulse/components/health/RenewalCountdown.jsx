'use client';
import { useTheme } from '../../hooks/useTheme';
import { daysUntil, formatDate, formatCurrency } from '../../utils/formatters';
import { Calendar, DollarSign, CheckCircle, Clock } from 'lucide-react';

export function RenewalCountdown({ renewalDate, contractValue, status }) {
  const { isDark } = useTheme();

  if (!renewalDate) return null;

  if (status === 'Renewed') {
    return (
      <div className="text-center">
        <div className="text-2xl font-bold text-emerald-500 flex items-center justify-center gap-2">
          <CheckCircle className="w-6 h-6" />
          Renewed
        </div>
        <div className={`flex items-center justify-center gap-4 mt-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(renewalDate)}
          </span>
          {contractValue != null && (
            <span className="flex items-center gap-1">
              {formatCurrency(contractValue)}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (status === 'Cancelled') {
    return (
      <div className="text-center">
        <div className="text-2xl font-bold text-rose-500 flex items-center justify-center gap-2">
          Cancelled
        </div>
        <div className={`flex items-center justify-center gap-4 mt-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(renewalDate)}
          </span>
          {contractValue != null && (
            <span className="flex items-center gap-1">
              {formatCurrency(contractValue)}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (status === 'In Progress' || status === 'In Process') {
    return (
      <div className="text-center">
        <div className="text-2xl font-bold text-blue-500 flex items-center justify-center gap-2">
          <Clock className="w-6 h-6" />
          In Progress
        </div>
        <div className={`flex items-center justify-center gap-4 mt-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(renewalDate)}
          </span>
          {contractValue != null && (
            <span className="flex items-center gap-1">
              {formatCurrency(contractValue)}
            </span>
          )}
        </div>
      </div>
    );
  }

  const days = daysUntil(renewalDate);
  if (days === null) return null;

  const getColor = () => {
    if (days < 0) return { text: 'text-surface-400', num: 'text-surface-400' };
    if (days <= 14) return { text: 'text-danger', num: 'text-danger' };
    if (days <= 30) return { text: 'text-warning', num: 'text-warning' };
    return { text: isDark ? 'text-surface-300' : 'text-surface-600', num: isDark ? 'text-surface-100' : 'text-surface-800' };
  };

  const color = getColor();

  return (
    <div className="text-center">
      <div className={`text-3xl font-bold ${color.num}`}>
        {days < 0 ? 'Past Due' : days}
      </div>
      {days < 0 && (
        <div className="text-[11px] mt-1 font-medium text-rose-400">
          Past date — churned or expiry date missing
        </div>
      )}
      {days >= 0 && (
        <div className={`text-xs mt-0.5 ${color.text}`}>
          days remaining
        </div>
      )}
      <div className={`flex items-center justify-center gap-4 mt-3 text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
        <span className="flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {formatDate(renewalDate)}
        </span>
        {contractValue != null && (
          <span className="flex items-center gap-1">
            {formatCurrency(contractValue)}
          </span>
        )}
      </div>
    </div>
  );
}
