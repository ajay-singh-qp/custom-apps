'use client';
import { useContext, useEffect, useState } from 'react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { HealthScoreRing } from '../health/HealthScoreRing';
import { ChurnRiskBadge } from '../health/ChurnRiskBadge';
import { RenewalCountdown } from '../health/RenewalCountdown';
import { AlertTriangle, CheckCircle, Clock, Calendar, Bug, AlertCircle, Activity, MessageSquare, CheckCircle2, X } from 'lucide-react';
import { relativeTime, formatDate } from '@/utils/formatters';

export function RightSidebar() {
  const { isDark } = useTheme();
  const { selectedClientId, selectedClient, alerts, setSelectedClientId } = useContext(AppContext);
  const [fallbackClient, setFallbackClient] = useState(null);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    api.get('/admin/users').then(setUsers).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedClient && selectedClientId) {
      api.get(`/clients/${selectedClientId}`).then(setFallbackClient).catch(() => {});
    }
  }, [selectedClient, selectedClientId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && selectedClientId) {
        setSelectedClientId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedClientId, setSelectedClientId]);

  const client = selectedClient || fallbackClient;
  if (!client) return null;

  const amName = users.find(u => u.id === client?.am_id)?.name || 'Unassigned';
  const csmName = users.find(u => u.id === client?.csm_id)?.name || 'Unassigned';

  const clientAlerts = alerts.filter(a =>
    a.client_id === selectedClientId && !a.is_archived && !a.is_read
  ).slice(0, 5);

  return (
    <div id="right_sidebar_container" className={`h-full w-[320px] overflow-y-auto no-scrollbar relative border-l ${
      isDark ? 'bg-surface-950/80 backdrop-blur-xl border-surface-800' : 'bg-white border-surface-200'
    }`}>
      {/* Top Header with Close Button */}
      <div className={`sticky top-0 z-30 px-4 py-2.5 border-b flex items-center justify-between backdrop-blur-md ${
        isDark ? 'bg-surface-950/95 border-surface-800' : 'bg-white/95 border-surface-200'
      }`}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-surface-400">Account Preview</span>
        <button
          id="right_sidebar_close_btn"
          type="button"
          onClick={() => setSelectedClientId && setSelectedClientId(null)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
            isDark 
              ? 'bg-surface-900 border-surface-700 text-surface-300 hover:text-white hover:bg-surface-800' 
              : 'bg-surface-100 border-surface-200 text-surface-600 hover:text-surface-900 hover:bg-surface-200'
          }`}
          title="Close Preview (Esc)"
        >
          <span>Close</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="px-4 pb-4 space-y-4 pt-3">
        {/* Client Header */}
        <div className="relative text-center pb-2 pt-2">
          <button
            id="right_sidebar_top_close_icon"
            type="button"
            onClick={() => setSelectedClientId && setSelectedClientId(null)}
            className={`absolute top-0 right-0 p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark 
                ? 'bg-surface-900 border-surface-700 text-surface-400 hover:text-white hover:bg-surface-800' 
                : 'bg-surface-100 border-surface-200 text-surface-500 hover:text-surface-900 hover:bg-surface-200'
            }`}
            title="Close Preview (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-primary-500 to-violet-500 flex items-center justify-center text-white text-lg font-bold mb-2 shadow-md">
            {client.name?.charAt(0)?.toUpperCase() || '?'}
          </div>
          <h3 className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
            {client.name}
          </h3>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
            {client.industry || 'No industry'}
          </p>
        </div>

        {/* Health Score */}
        <SidebarCard title="Health Score" isDark={isDark}>
          <div className="flex justify-center py-2">
            <HealthScoreRing
              score={client.health_score ?? 0}
              size={100}
              isManual={client.manual_health_score !== null && client.manual_health_score !== undefined}
              client={client}
            />
          </div>
        </SidebarCard>

        {/* Churn Risk */}
        <SidebarCard title="Churn Risk" isDark={isDark}>
          {(() => {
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
            const hasRecentQbr = (client?.last_qbr_date && ((new Date() - new Date(client.last_qbr_date)) / (1000 * 60 * 60 * 24)) <= 120) || client?.qbr_status === 'Done';
            const isHealthy = (client?.health_score >= 80) || (client?.churn_risk === 'LOW' || client?.churn_risk === 'Low');
            const rawFactors = parseList(client?.churn_risk_factors ?? client?.risk_signals ?? client?.negative_signals ?? (client?.manual_risk_reason ? [client.manual_risk_reason] : []));
            const safeFactors = rawFactors.filter(f => {
              if (typeof f !== 'string') return false;
              const fLower = f.toLowerCase();
              if (fLower.includes('objective health score indicates')) return false;
              if ((hasRecentQbr || isHealthy) && (
                fLower.includes('no qbr') || 
                fLower.includes('business review') || 
                fLower.includes('no stakeholder meetings') ||
                fLower.includes('one-way outreach') ||
                fLower.includes('no customer email replies') ||
                fLower.includes('inbound email replies')
              )) return false;
              return true;
            });
            return (
              <ChurnRiskBadge
                risk={client.churn_risk || 'Low'}
                factors={safeFactors}
                isManualOverride={Boolean(client?.is_manually_locked && client?.manual_risk_override)}
              />
            );
          })()}
        </SidebarCard>

        {/* Account & Commercials (AM) */}
        <SidebarCard title="Account & Commercials (AM)" isDark={isDark}>
          <div className="space-y-2 py-1 text-xs">
            <div className="flex items-center justify-between">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Account Manager</span>
              <span className={`font-semibold ${amName !== 'Unassigned' ? (isDark ? 'text-emerald-400' : 'text-emerald-700') : 'text-rose-400'}`}>
                {amName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>CSM</span>
              <span className={`font-semibold ${csmName !== 'Unassigned' ? (isDark ? 'text-surface-200' : 'text-surface-800') : 'text-surface-400'}`}>
                {csmName}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-surface-200/50 dark:border-white/5">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Annual Value (ACV)</span>
              <span className="font-bold text-emerald-500 text-sm">
                ${(client.contract_value || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>License</span>
              <span className={`px-2 py-0.5 rounded font-medium text-[11px] ${
                client.license_type?.includes('Research') 
                  ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20' 
                  : 'bg-primary-500/10 text-primary-400 border border-primary-500/20'
              }`}>
                {client.license_type || 'Team Edition'}
              </span>
            </div>
          </div>
        </SidebarCard>

        {/* Renewal */}
        {client.renewal_date && (
          <SidebarCard title="Renewal" isDark={isDark}>
            {(() => {
              let displayDate = client.renewal_date;

              return (
                <RenewalCountdown
                  renewalDate={displayDate}
                  contractValue={client.contract_value}
                  status={client.renewal_status}
                />
              );
            })()}
          </SidebarCard>
        )}

        {/* Health & Engagement Drivers */}
        <SidebarCard title="Health & Engagement Drivers" isDark={isDark}>
          <div className="space-y-3 py-1">
            {/* Usage Health */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className={`font-medium flex items-center gap-1.5 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                  <Activity className="w-3.5 h-3.5 text-primary-400" />
                  Usage Health
                </span>
                <span className={`font-bold ${
                  (client.usage_health ?? 85) >= 75 ? 'text-emerald-500' :
                  (client.usage_health ?? 85) >= 50 ? 'text-amber-500' : 'text-rose-500'
                }`}>
                  {client.usage_health ?? 85}/100
                </span>
              </div>
              <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`}>
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    (client.usage_health ?? 85) >= 75 ? 'bg-emerald-500' :
                    (client.usage_health ?? 85) >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(5, client.usage_health ?? 85))}%` }}
                />
              </div>
            </div>

            {/* Communication Health */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className={`font-medium flex items-center gap-1.5 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                  <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                  Communication Health
                </span>
                <span className={`font-bold ${
                  (client.communication_health ?? 90) >= 75 ? 'text-emerald-500' :
                  (client.communication_health ?? 90) >= 50 ? 'text-amber-500' : 'text-rose-500'
                }`}>
                  {client.communication_health ?? 90}/100
                </span>
              </div>
              <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`}>
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${
                    (client.communication_health ?? 90) >= 75 ? 'bg-emerald-500' :
                    (client.communication_health ?? 90) >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(5, client.communication_health ?? 90))}%` }}
                />
              </div>
            </div>

            {/* Monthly Check-in */}
            <div className={`pt-2 border-t flex items-center justify-between text-xs ${isDark ? 'border-surface-750' : 'border-surface-200'}`}>
              <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>Bi-Monthly Check-in</span>
              <span className={`font-semibold flex items-center gap-1 ${
                client.monthly_checkin_done ? 'text-emerald-500' : 'text-amber-500'
              }`}>
                {client.monthly_checkin_done ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Completed
                  </>
                ) : (
                  'Due for Outreach'
                )}
              </span>
            </div>
          </div>
        </SidebarCard>

        {/* QBR Milestone (Optional Informational) */}
        {(client.last_qbr_date || client.next_qbr_date) && (
          <SidebarCard title="QBR Milestone (Optional)" isDark={isDark}>
            <div className={`p-2.5 rounded-lg text-xs space-y-1.5 ${
              isDark ? 'bg-surface-800/40 border border-surface-700/50' : 'bg-surface-50 border border-surface-200'
            }`}>
              <div className="flex items-center justify-between">
                <span className={isDark ? 'text-surface-400' : 'text-surface-500'}>QBR Review Status</span>
                <span className={`font-medium ${
                  client.qbr_status === 'Done' ? 'text-emerald-500' : isDark ? 'text-surface-300' : 'text-surface-600'
                }`}>
                  {client.qbr_status === 'Done' ? 'Completed' : 'Scheduled / Optional'}
                </span>
              </div>
              {client.last_qbr_date && (
                <div className="flex items-center justify-between">
                  <span className={isDark ? 'text-surface-500' : 'text-surface-400'}>Last Meeting</span>
                  <span className="font-medium">{formatDate(client.last_qbr_date)}</span>
                </div>
              )}
              {client.next_qbr_date && (
                <div className="flex items-center justify-between">
                  <span className={isDark ? 'text-surface-500' : 'text-surface-400'}>Next Target</span>
                  <span className="font-medium">{formatDate(client.next_qbr_date)}</span>
                </div>
              )}
            </div>
          </SidebarCard>
        )}



        {/* Alerts */}
        {clientAlerts.length > 0 && (
          <SidebarCard title={`Alerts (${clientAlerts.length})`} isDark={isDark}>
            <div className="space-y-2">
              {clientAlerts.map(alert => {
                const isRenewal = alert.alert_type === 'Renewal';
                const isBug = alert.alert_type?.startsWith('Bug');
                const isRisk = alert.alert_type === 'Risk';
                const isOverdue = alert.title?.toLowerCase().includes('overdue');

                const AlertIcon = isRenewal ? Calendar : isBug ? Bug : isRisk ? AlertTriangle : AlertCircle;
                const iconColor = isRenewal
                  ? isOverdue ? 'text-red-500' : 'text-sky-500'
                  : isBug
                  ? 'text-rose-500'
                  : isRisk
                  ? 'text-red-500'
                  : 'text-purple-500';

                return (
                  <div
                    key={alert.id}
                    className={`flex items-start gap-2 p-2 rounded-lg text-xs ${isDark ? 'bg-surface-800/50' : 'bg-surface-50'}`}
                  >
                    <AlertIcon className={`w-3.5 h-3.5 ${iconColor} flex-shrink-0 mt-0.5`} />
                    <div>
                      <p className={isDark ? 'text-surface-200' : 'text-surface-700'}>{alert.title || alert.message}</p>
                      <p className={`mt-0.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                        {relativeTime(alert.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </SidebarCard>
        )}

        {/* Next Action */}
        {client.next_action && (
          <SidebarCard title="Next Action" isDark={isDark}>
            <div className={`flex items-start gap-2 text-sm ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
              <CheckCircle className="w-4 h-4 text-primary-400 flex-shrink-0 mt-0.5" />
              <div>
                <p>{client.next_action}</p>
                {client.next_action_date && (
                  <p className={`text-xs mt-1 flex items-center gap-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                    <Clock className="w-3 h-3" />
                    {formatDate(client.next_action_date)}
                  </p>
                )}
              </div>
            </div>
          </SidebarCard>
        )}
      </div>
    </div>
  );
}

function SidebarCard({ title, children, isDark }) {
  return (
    <div className={`rounded-xl p-3 ${isDark ? 'glass-card-dark' : 'glass-card-light'}`}>
      <h4 className={`text-xs font-semibold uppercase tracking-wider mb-2.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
        {title}
      </h4>
      {children}
    </div>
  );
}
