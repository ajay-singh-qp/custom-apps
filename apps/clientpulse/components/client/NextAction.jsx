'use client';
import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { CheckCircle, Clock, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { formatDate, daysUntil } from '../../utils/formatters';

export function NextAction({ client }) {
  const { isDark } = useTheme();
  const [isExpanded, setIsExpanded] = useState(false);

  if (!client.next_action) return null;

  const daysLeft = client.next_action_date ? daysUntil(client.next_action_date) : null;
  const isOverdue = daysLeft !== null && daysLeft < 0;
  const isUrgent = daysLeft !== null && daysLeft <= 3 && daysLeft >= 0;

  return (
    <div className={`
      rounded-xl p-4 flex items-start gap-3 transition-all duration-200
      ${isOverdue
        ? isDark ? 'bg-danger/10 border border-danger/20' : 'bg-danger/5 border border-danger/20'
        : isUrgent
          ? isDark ? 'bg-warning/10 border border-warning/20' : 'bg-warning/5 border border-warning/20'
          : isDark ? 'bg-primary-500/10 border border-primary-500/20' : 'bg-primary-50 border border-primary-200'
      }
    `}>
      {isOverdue ? (
        <AlertCircle className="w-5 h-5 text-danger flex-shrink-0 mt-0.5" />
      ) : (
        <CheckCircle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isUrgent ? 'text-warning' : 'text-primary-400'}`} />
      )}
      <div className="flex-1 min-w-0">
        <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${
          isOverdue ? 'text-danger' : isUrgent ? 'text-warning' : isDark ? 'text-primary-400' : 'text-primary-600'
        }`}>
          Next Action {isOverdue && '(Overdue)'}
        </div>
        <div 
          className={`text-sm font-medium cursor-pointer ${isDark ? 'text-surface-100' : 'text-surface-800'} ${!isExpanded ? 'line-clamp-1' : ''}`}
          onClick={() => setIsExpanded(!isExpanded)}
          title={!isExpanded ? "Click to expand" : "Click to collapse"}
        >
          {client.next_action}
        </div>
        {client.next_action_date && (
          <div className={`text-xs mt-1 flex items-center gap-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
            <Clock className="w-3 h-3" />
            {formatDate(client.next_action_date)}
            {daysLeft !== null && daysLeft >= 0 && ` (${daysLeft} day${daysLeft !== 1 ? 's' : ''} left)`}
          </div>
        )}
      </div>
      <button 
        onClick={() => setIsExpanded(!isExpanded)}
        className={`p-1 rounded-full hover:bg-surface-500/10 flex-shrink-0 transition-colors ${isDark ? 'text-surface-400' : 'text-surface-500'}`}
        title={isExpanded ? "Show less" : "Show more"}
      >
        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
    </div>
  );
}
