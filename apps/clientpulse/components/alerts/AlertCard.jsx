'use client';
import { AlertTriangle, Info, AlertCircle, XCircle, Eye, Archive, Clock, ExternalLink, Bug, Calendar, MessageSquare, TrendingUp, Zap } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { relativeTime } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { unescapeHtml } from '../../utils/sanitize';

const typeConfig = {
  Renewal: {
    icon: Calendar,
    accentBorder: 'border-l-sky-500',
    iconColor: 'text-sky-400',
    badgeText: 'Renewal',
    badgeStyle: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
  },
  'Renewal Urgent': {
    icon: Calendar,
    accentBorder: 'border-l-amber-500',
    iconColor: 'text-amber-400',
    badgeText: 'Expiring Soon',
    badgeStyle: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  'Renewal Overdue': {
    icon: Calendar,
    accentBorder: 'border-l-red-500',
    iconColor: 'text-red-400',
    badgeText: 'Overdue Renewal',
    badgeStyle: 'bg-red-500/10 text-red-400 border-red-500/20',
  },
  Bug: {
    icon: Bug,
    accentBorder: 'border-l-rose-500',
    iconColor: 'text-rose-400',
    badgeText: 'Open Bug',
    badgeStyle: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  },
  NonUsage: {
    icon: Clock,
    accentBorder: 'border-l-violet-500',
    iconColor: 'text-violet-400',
    badgeText: 'Usage Blackout',
    badgeStyle: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
  },
  CommBlackout: {
    icon: MessageSquare,
    accentBorder: 'border-l-amber-500',
    iconColor: 'text-amber-400',
    badgeText: 'Comm Blackout',
    badgeStyle: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  Risk: {
    icon: AlertTriangle,
    accentBorder: 'border-l-red-600',
    iconColor: 'text-red-400',
    badgeText: 'Churn Risk',
    badgeStyle: 'bg-red-500/10 text-red-400 border-red-500/20',
  },
  ChurnRisk: {
    icon: AlertTriangle,
    accentBorder: 'border-l-rose-600',
    iconColor: 'text-rose-400',
    badgeText: 'Critical Inactive',
    badgeStyle: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  },
  RevenueAtRisk: {
    icon: AlertCircle,
    accentBorder: 'border-l-amber-500',
    iconColor: 'text-amber-400',
    badgeText: 'ARR At Risk',
    badgeStyle: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  },
  Escalation: {
    icon: AlertCircle,
    accentBorder: 'border-l-purple-500',
    iconColor: 'text-purple-400',
    badgeText: 'Escalation',
    badgeStyle: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  },
  'Management Escalation': {
    icon: AlertTriangle,
    accentBorder: 'border-l-purple-600',
    iconColor: 'text-purple-400',
    badgeText: 'Executive Escalation',
    badgeStyle: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  },
  Governance: {
    icon: Info,
    accentBorder: 'border-l-indigo-500',
    iconColor: 'text-indigo-400',
    badgeText: 'Governance',
    badgeStyle: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  },
  TeamLead: {
    icon: AlertCircle,
    accentBorder: 'border-l-blue-500',
    iconColor: 'text-blue-400',
    badgeText: 'TL Action',
    badgeStyle: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  },
  Expansion: {
    icon: TrendingUp,
    accentBorder: 'border-l-emerald-500',
    iconColor: 'text-emerald-400',
    badgeText: 'Expansion Opp',
    badgeStyle: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  },
  'Expansion Won': {
    icon: Zap,
    accentBorder: 'border-l-teal-500',
    iconColor: 'text-teal-400',
    badgeText: 'Expansion Won',
    badgeStyle: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
  },
};

export function AlertCard({ alert, onAction, onClientClick }) {
  const { isDark } = useTheme();

  let cfgKey = alert.alert_type;
  if (alert.alert_type === 'Renewal' || alert.alert_type === 'Renewal Overdue') {
    const isOverdue = alert.alert_type === 'Renewal Overdue' || alert.title?.toLowerCase().includes('overdue');
    if (isOverdue) {
      cfgKey = 'Renewal Overdue';
    } else {
      const match = alert.title?.match(/\((\d+)d\)/);
      const days = match ? parseInt(match[1], 10) : null;
      if (days !== null && days <= 7) {
        cfgKey = 'Renewal Urgent';
      } else {
        cfgKey = 'Renewal';
      }
    }
  } else if (alert.alert_type?.startsWith('Bug')) {
    cfgKey = 'Bug';
  } else if (alert.alert_type === 'Management Escalation') {
    cfgKey = 'Escalation';
  }

  const cfg = typeConfig[cfgKey] || {
    icon: Info,
    accentBorder: 'border-l-surface-500',
    iconColor: 'text-surface-400',
    badgeText: alert.alert_type,
    badgeStyle: 'bg-surface-800 text-surface-300 border-surface-700',
  };

  const Icon = cfg.icon;

  // Split message into main line and optional action note
  const lines = alert.message ? alert.message.split('\n') : [];
  const mainText = lines[0] || '';
  const reasonText = lines.find(l => l.startsWith('Reason:'))?.replace(/^Reason:\s*/, '');

  return (
    <div className={`
      rounded-xl px-4 py-3 transition-all border border-l-[3px]
      ${cfg.accentBorder}
      ${alert.is_read ? 'opacity-60' : ''}
      ${isDark 
        ? 'bg-surface-900/90 border-surface-800 hover:border-surface-700/80 shadow-sm' 
        : 'bg-white border-surface-200 hover:border-surface-300 shadow-sm'
      }
    `}>
      <div className="flex items-start gap-3">
        {/* Subtle Icon Box */}
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 border ${
          isDark ? 'bg-surface-800/80 border-surface-700/60' : 'bg-surface-100 border-surface-200'
        }`}>
          <Icon className={`w-3.5 h-3.5 ${cfg.iconColor}`} />
        </div>

        <div className="flex-1 min-w-0">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h4 className={`text-sm font-semibold truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                {unescapeHtml(alert.title || alert.alert_type)}
              </h4>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${cfg.badgeStyle}`}>
                {cfg.badgeText}
              </span>
            </div>
            <span className={`text-[11px] flex-shrink-0 font-mono ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
              {relativeTime(alert.created_at)}
            </span>
          </div>

          {/* Main Info */}
          <div className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
            <p className="font-normal">{unescapeHtml(mainText)}</p>
            {reasonText && (
              <p className={`mt-0.5 text-[11px] flex items-center gap-1.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <span className={`text-[9px] font-bold tracking-wider uppercase px-1 py-0.2 rounded border ${
                  isDark ? 'bg-surface-800/70 border-surface-700/60 text-primary-400' : 'bg-surface-100 border-surface-200 text-primary-600'
                }`}>
                  Action
                </span>
                <span>{unescapeHtml(reasonText)}</span>
              </p>
            )}
          </div>

          {/* Footer: Client link + Actions in one compact row */}
          <div className={`flex items-center justify-between gap-2 mt-2 pt-1.5 border-t flex-wrap ${
            isDark ? 'border-surface-800/80' : 'border-surface-100'
          }`}>
            {alert.client_name ? (
              <button
                onClick={onClientClick}
                className={`
                  inline-flex items-center gap-1 text-xs cursor-pointer font-medium hover:underline
                  ${isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-600 hover:text-primary-500'}
                `}
              >
                <ExternalLink className="w-3 h-3 opacity-60" />
                {unescapeHtml(alert.client_name)}
              </button>
            ) : <div />}

            <div className="flex items-center gap-1">
              {!alert.is_read && (
                <Button variant="ghost" size="sm" icon={Eye} onClick={() => onAction('read')} className="h-6 text-[11px] px-2 text-surface-400 hover:text-surface-100">
                  Read
                </Button>
              )}
              <Button variant="ghost" size="sm" icon={Clock} onClick={() => onAction('snooze_1w')} className="h-6 text-[11px] px-2 text-surface-400 hover:text-surface-100">
                Snooze 1W
              </Button>
              <Button variant="ghost" size="sm" icon={Clock} onClick={() => onAction('snooze_2w')} className="h-6 text-[11px] px-2 text-surface-400 hover:text-surface-100">
                Snooze 2W
              </Button>
              <Button variant="ghost" size="sm" icon={Archive} onClick={() => onAction('archive')} className="h-6 text-[11px] px-2 text-surface-400 hover:text-surface-100">
                Archive
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
