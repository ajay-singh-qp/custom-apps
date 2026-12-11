'use client';
import { useContext, useState } from 'react';
import { CheckCircle, ChevronRight, Clock, ListTodo } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { formatDateShort, daysUntil } from '../../utils/formatters';
import { TodosModal } from './TodosModal';

export function UpcomingActions() {
  const { isDark } = useTheme();
  const { clients, refreshAll } = useContext(AppContext);

  const BOILERPLATE_ACTION_RE = /^(?:continue (?:monthly|quarterly)|maintain regular|schedule periodic cadence|send a proactive check-in|client:|open preview provides toggle buttons|configure automated email notifications for negative dining|validate custom survey logic and page break|schedule platform training session with key client|reach out to .+ to review unresolved concerns|schedule a proactive check-in to re-engage)/i;

  const extractActionFromComms = (client) => {
    const comms = Array.isArray(client.communications) ? client.communications : [];
    // 1. Pending follow-up in Activity Logs
    const pendingFollowUp = comms.find(c => c.follow_up_required && !c.follow_up_completed);
    if (pendingFollowUp) {
      const clean = String(pendingFollowUp.ai_summary || pendingFollowUp.summary || '')
        .replace(/\[HS(?:-(?:MTG|CALL|NOTE))?-\d+\]\s*/gi, '')
        .replace(/^(?:\[Inbound\]|\[Outbound\])\s*/i, '')
        .split('\n')
        .map(l => l.trim())
        .find(l => l && !/^(?:From:|To:|Subject:)/i.test(l));
      if (clean) {
        return { text: clean.slice(0, 120), date: pendingFollowUp.date || client.next_action_due };
      }
    }
    // 2. Action items extracted from Meeting Scripts / Notes
    const meetingWithAction = comms.find(c =>
      (c.type === 'Meeting' || /meeting|qbr|call|transcript/i.test(c.summary || '')) &&
      /(?:next step|action item|follow[- ]?up|schedule|will send|to share)/i.test(`${c.ai_summary || ''} ${c.summary || ''}`)
    );
    if (meetingWithAction) {
      const lines = String(meetingWithAction.ai_summary || meetingWithAction.summary || '').split('\n');
      const actionLine = lines.find(l => /(?:next step|action item|follow[- ]?up|schedule|will send|to share)/i.test(l));
      if (actionLine) {
        const cleaned = actionLine.replace(/^[-•*\s]+/, '').replace(/\[HS(?:-(?:MTG|CALL|NOTE))?-\d+\]\s*/gi, '').trim();
        if (cleaned.length > 8) return { text: cleaned.slice(0, 120), date: meetingWithAction.date };
      }
    }
    return null;
  };

  const actions = clients
    .filter(c => c.status !== 'Churned' && c.renewal_status !== 'Churned' && c.renewal_status !== 'Cancelled')
    .map(c => {
      const fromLogs = extractActionFromComms(c);
      const rawNext = (c.next_action || '').trim();
      const hasGenuineManualAction = rawNext && !BOILERPLATE_ACTION_RE.test(rawNext);
      const actionText = fromLogs?.text || (hasGenuineManualAction ? rawNext : null);
      if (!actionText) return null;

      let rawDue = fromLogs?.date || ((c.next_action_due && !c.next_action_due.startsWith('0001')) ? c.next_action_due : c.next_action_date);
      let days = rawDue ? daysUntil(rawDue) : null;
      return {
        client: c,
        action: actionText,
        date: rawDue,
        daysLeft: days,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.daysLeft === null) return 1;
      if (b.daysLeft === null) return -1;
      return a.daysLeft - b.daysLeft;
    })
    .slice(0, 8);

  const [todoModalClient, setTodoModalClient] = useState(null);

  const handleClick = (client) => {
    setTodoModalClient(client);
  };

  return (
    <>
      <div className={`rounded-xl p-5 ${isDark ? 'glass-card-dark' : 'glass-card-light'}`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary-400" />
            <h3 className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
              Upcoming Actions
            </h3>
          </div>
          {actions.length > 0 && (
            <button
              onClick={() => setTodoModalClient(actions[0].client)}
              className={`text-xs font-semibold px-2 py-1 rounded-md transition-colors flex items-center gap-1 cursor-pointer ${
                isDark ? 'text-primary-400 hover:bg-surface-800' : 'text-primary-600 hover:bg-surface-100'
              }`}
              title="View To-Dos Modal"
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span>Manage To-Dos</span>
            </button>
          )}
        </div>

        {actions.length === 0 ? (
          <p className={`text-sm py-4 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
            No upcoming actions scheduled
          </p>
        ) : (
          <div className="space-y-1">
            {actions.map(({ client, action, date, daysLeft }) => (
              <button
                key={client.id}
                onClick={() => handleClick(client)}
                className={`
                  w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-colors cursor-pointer group
                  ${isDark ? 'hover:bg-surface-700/50' : 'hover:bg-surface-50'}
                `}
                title="Click to view and manage client to-dos"
              >
                <div className={`
                  w-1.5 h-1.5 rounded-full flex-shrink-0
                  ${daysLeft !== null && daysLeft <= 0 ? 'bg-danger' : daysLeft !== null && daysLeft <= 3 ? 'bg-warning' : 'bg-primary-400'}
                `} />
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-medium truncate ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                    {action}
                  </div>
                  <div className={`text-xs mt-0.5 flex items-center gap-2 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                    <span>{client.name}</span>
                    {date && formatDateShort(date) !== '—' && (
                      <>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateShort(date)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-primary-500 mr-1 font-semibold">To-Dos</span>
                  <ChevronRight className={`w-3 h-3 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      
      {/* To-Dos Modal */}
      {todoModalClient && (
        <TodosModal
          isOpen={Boolean(todoModalClient)}
          onClose={() => setTodoModalClient(null)}
          client={todoModalClient}
          onUpdated={() => {
            if (refreshAll) refreshAll();
          }}
        />
      )}
    </>
  );
}
