'use client';
import React from 'react';
import { motion } from 'motion/react';
import { Video, Sparkles, Brain, CheckCircle2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button';

export function ActionPanel({ client, isDark, onSummarizeMeeting, onDraftCheckin, onAnalyzeUpgrade }) {
  const isChurnedOrInactive =
    client.status === 'Churned' ||
    client.status === 'Inactive' ||
    client.renewal_status === 'Churned' ||
    client.renewal_status === 'Cancelled';

  if (isChurnedOrInactive) {
    return null;
  }

  const isUpgraded =
    client.status === 'Upgraded' ||
    client.renewal_status === 'Upgraded' ||
    client.license_change_type === 'Upgrade';

  return (
    <motion.div 
      id="co-action-panel"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`co-action-panel-container flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border backdrop-blur-xs transition-all ${
        isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-[11px] font-bold uppercase tracking-wider pl-1 sm:pl-2 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Quick Actions:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            id="co-btn-summarize-meeting"
            variant="outline"
            size="sm"
            icon={Video}
            onClick={onSummarizeMeeting}
            className={`action-panel-btn text-xs font-semibold border shadow-xs ${
              isDark
                ? 'bg-surface-800 hover:bg-surface-700 text-surface-100 border-surface-700'
                : 'bg-surface-100 hover:bg-surface-200 text-surface-800 border-surface-200'
            }`}
          >
            Summarize Meeting
          </Button>
          <Button
            id="co-btn-draft-checkin"
            variant="outline"
            size="sm"
            icon={Sparkles}
            onClick={onDraftCheckin}
            className={`action-panel-btn text-xs font-semibold border shadow-xs ${
              isDark
                ? 'bg-primary-950/40 hover:bg-primary-900/60 text-primary-300 border-primary-800/60'
                : 'bg-primary-50 hover:bg-primary-100 text-primary-700 border-primary-200'
            }`}
          >
            Draft AI Check-in
          </Button>
        </div>
        {isUpgraded && (
          <Button
            id="co-btn-analyze-upgrade"
            size="sm"
            icon={Brain}
            variant="primary"
            onClick={onAnalyzeUpgrade}
            className="action-panel-btn text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
          >
            Analyze Upgrade
          </Button>
        )}
      </div>
    </motion.div>
  );
}
