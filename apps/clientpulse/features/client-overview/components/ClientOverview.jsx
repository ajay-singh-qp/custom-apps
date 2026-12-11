'use client';
import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ShieldAlert, Sparkles, Building, FileText, Brain, ArrowRight, CheckCircle2, RefreshCw, AlertTriangle, DollarSign, Users, Calendar, LifeBuoy } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useTheme } from '../../../hooks/useTheme';
import { api } from '../../../api/client';
import { getPastExpiryInfo, formatDate } from '../../../utils/formatters';
import { DraftCheckinModal } from '../../../components/client/DraftCheckinModal';
import { MeetingSummarizerModal } from '../../../components/client/MeetingSummarizerModal';
import { UpgradeAnalysisModal } from '../../../components/client/UpgradeAnalysisModal';
import { TodosModal } from '../../../components/dashboard/TodosModal';
import { ActionPanel } from './ActionPanel';
import { ClientDetailsSidebar } from './ClientDetailsSidebar';
import { sanitizeHtml } from '../../../utils/sanitize';

export function ClientOverview({ client, amName, csmName, onEditProfile, onUpdate }) {
  const { isDark } = useTheme();
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [showTodosModal, setShowTodosModal] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  const [isRefreshingOverview, setIsRefreshingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const [isResyncingExpiry, setIsResyncingExpiry] = useState(false);
  const autoRequestedOverviewForRef = useRef(new Set());
  const { isPastExpiry, daysPast, formattedDate: pastExpiryDateLabel } = getPastExpiryInfo(client);

  const handleResyncExpiry = async () => {
    if (!client?.id || isResyncingExpiry) return;
    setIsResyncingExpiry(true);
    try {
      const updated = await api.post(`/mcp/sync/client/${client.id}`);
      if (updated && onUpdate) await onUpdate(updated);
    } catch (err) {
      console.error('Failed to re-sync account expiry:', err);
    } finally {
      setIsResyncingExpiry(false);
    }
  };

  const isGenericOverview = (ov) => {
    const plain = String(ov || '').replace(/<[^>]*>?/gm, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!plain || plain.length < 60) return true;
    return (
      /is an enterprise research partner operating in the/i.test(plain) ||
      /focus areas include continuous response quality,\s*cross-departmental reporting,\s*and enterprise data security/i.test(plain) ||
      /captures? critical operational intelligence and stakeholder feedback/i.test(plain) ||
      /^operating in the .* sector across .* utilizes questionpro/i.test(plain) ||
      /^questionpro enterprise customer\.\s*license:/i.test(plain) ||
      /\bConversations\s*&\s*Account\s*Pulse:/i.test(plain) ||
      /\[Email\s+\d{1,2}\s+\w+\s+\d{4}\]/i.test(plain) ||
      /->\s*\.\.\./.test(plain)
    );
  };

  const handleRefreshOverview = async () => {
    if (!client?.id || isRefreshingOverview) return;
    setIsRefreshingOverview(true);
    setOverviewError('');
    try {
      const result = await api.post(`/clients/${client.id}/overview`);
      if (result?.overview && onUpdate) {
        await onUpdate({ id: client.id, overview: result.overview });
      }
    } catch (err) {
      console.error('Failed to generate unique overview:', err);
      setOverviewError(err.message || 'Could not generate account overview.');
    } finally {
      setIsRefreshingOverview(false);
    }
  };

  useEffect(() => {
    if (!client?.id) return;
    if (!isGenericOverview(client.overview)) return;
    if (autoRequestedOverviewForRef.current.has(client.id)) return;
    autoRequestedOverviewForRef.current.add(client.id);
    handleRefreshOverview();
  }, [client?.id]);

  const handleGenerateAiSummary = async () => {
    if (!client?.id || isGeneratingAi) return;
    setIsGeneratingAi(true);
    setAiError('');
    try {
      const updated = await api.post(`/clients/${client.id}/ai-analyze`);
      if (onUpdate) await onUpdate(updated);
    } catch (err) {
      console.error('Failed to generate AI summary:', err);
      setAiError(err.message || 'Failed to generate AI summary. Please try again.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const glassCardClass = `rounded-2xl border shadow-xs transition-all ${
    isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'
  }`;
  
  const getCleanOverview = (c) => {
    const ov = c.overview || '';
    if (!isGenericOverview(ov)) return ov;
    if (isRefreshingOverview) {
      return `<p class="opacity-70">Researching public web profile, synced surveys, and conversations for <strong>${c.name}</strong>...</p>`;
    }
    return `<p><strong>${c.name}</strong> (${c.industry || 'Enterprise'}, ${c.region || 'Global'}) — click <strong>Refresh Overview</strong> to synthesize web, survey, and conversation context.</p>`;
  };

  const hasOverview = Boolean(client?.name);
  const hasDescription = Boolean(client.description && client.description.replace(/<[^>]*>?/gm, '').trim().length > 0);
  
  return (
    <div id="co-main-container" className="overview-container p-6 space-y-6 max-w-7xl mx-auto relative z-10">
      <ActionPanel 
        client={client} 
        isDark={isDark} 
        onSummarizeMeeting={() => setShowMeetingModal(true)}
        onDraftCheckin={() => setShowDraftModal(true)}
        onAnalyzeUpgrade={() => setShowUpgradeModal(true)}
      />

      {isPastExpiry && (
        <div
          id="co-past-expiry-warning"
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border ${
            isDark
              ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-3 text-xs leading-relaxed">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm mb-0.5">
                License Expiry Is in the Past ({pastExpiryDateLabel} · {daysPast}d ago)
              </div>
              <div className="opacity-90">
                This account is still marked <strong>{client.status || 'Active'}</strong>, but its license expiry date has passed — either the account has churned or the updated expiry date is missing.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResyncExpiry}
              disabled={isResyncingExpiry}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'bg-surface-900/70 border-amber-500/40 text-amber-200 hover:bg-surface-800'
                  : 'bg-white border-amber-300 text-amber-900 hover:bg-amber-100'
              }`}
            >
              {isResyncingExpiry ? 'Syncing...' : 'Re-sync'}
            </button>
            {onEditProfile && (
              <button
                type="button"
                onClick={onEditProfile}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Update Date / Status
              </button>
            )}
          </div>
        </div>
      )}

      <MeetingSummarizerModal
        isOpen={showMeetingModal}
        onClose={() => setShowMeetingModal(false)}
        client={client}
        onSuccess={() => window.location.reload()}
      />
      <DraftCheckinModal
        isOpen={showDraftModal}
        onClose={() => setShowDraftModal(false)}
        client={client}
      />
      <UpgradeAnalysisModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        client={client}
      />
      <TodosModal
        isOpen={showTodosModal}
        onClose={() => setShowTodosModal(false)}
        client={client}
      />

      <div id="co-grid-layout" className="grid grid-cols-1 gap-6">
        {/* CSM & AM At-a-Glance Snapshot */}
        <div id="co-csm-am-glance" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`p-3.5 rounded-2xl border ${glassCardClass}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider opacity-70 mb-1">
              <span>Commercials &amp; Renewal</span>
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-base font-bold text-emerald-400">
              ${Number(client.contract_value || 0).toLocaleString()}
              <span className={`ml-1.5 text-[11px] font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>ACV</span>
            </div>
            <div className={`text-[11px] mt-1 truncate ${isPastExpiry ? 'text-rose-400 font-semibold' : (isDark ? 'text-surface-300' : 'text-surface-600')}`}>
              {client.renewal_status || 'Upcoming'}{client.renewal_date ? ` · ${formatDate(client.renewal_date)}` : ''}
            </div>
          </div>

          <div className={`p-3.5 rounded-2xl border ${glassCardClass}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider opacity-70 mb-1">
              <span>Adoption &amp; Users</span>
              <Users className="w-3.5 h-3.5 text-primary-400" />
            </div>
            <div className="text-base font-bold">
              {client.active_users ?? 0} Active
              <span className={`ml-1.5 text-[11px] font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>· {client.usage_cadence || 'Quarterly'}</span>
            </div>
            <div className={`text-[11px] mt-1 truncate ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
              Health: <strong>{client.health_score ?? '—'}/100</strong> ({client.churn_risk || 'Low'} Risk)
            </div>
          </div>

          <div className={`p-3.5 rounded-2xl border ${glassCardClass}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider opacity-70 mb-1">
              <span>QBR &amp; Check-In</span>
              <Calendar className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <div className="text-base font-bold truncate">
              QBR: {client.qbr_status === 'Done' ? 'Completed' : (client.qbr_status || 'Pending')}
            </div>
            <div className={`text-[11px] mt-1 truncate ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
              {client.last_qbr_date ? `Last QBR: ${formatDate(client.last_qbr_date)}` : 'No QBR logged'} · Check-in: {client.monthly_checkin_done ? 'Done' : 'Due'}
            </div>
          </div>

          <div className={`p-3.5 rounded-2xl border ${glassCardClass}`}>
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider opacity-70 mb-1">
              <span>Support &amp; Lead Contact</span>
              <LifeBuoy className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-base font-bold truncate">
              {client.open_tickets ?? 0} Open Tickets
            </div>
            <div className={`text-[11px] mt-1 truncate ${isDark ? 'text-surface-300' : 'text-surface-600'}`} title={client.main_contact_email || ''}>
              {client.main_contact_name || client.main_contact_email || 'No primary contact'}
            </div>
          </div>
        </div>

        <div id="co-main-column" className="grid grid-cols-1 md:grid-cols-2 gap-6 auto-rows-max">
          
          {/* Detailed Churn Analysis (if Churned) */}
          {client.status === 'Churned' && (
            <motion.div 
              id="co-churn-analysis" 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              className={`md:col-span-2 p-6 rounded-2xl border backdrop-blur-xl shadow-lg ${
                isDark ? 'bg-rose-950/20 border-rose-900/60' : 'bg-rose-50 border-rose-200'
              }`}
            >
              <h3 className={`text-base font-bold tracking-tight mb-4 flex items-center gap-2 ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                <ShieldAlert className="w-5 h-5" />
                Detailed Churn Analysis
              </h3>
              <div className="space-y-4">
                {client.manual_risk_reason && (
                  <div id="co-churn-reason">
                    <h4 className={`text-xs uppercase font-bold mb-1 tracking-wider ${isDark ? 'text-rose-300/80' : 'text-rose-800/80'}`}>Primary Reason</h4>
                    <p className={`text-sm whitespace-pre-wrap font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                      {client.manual_risk_reason}
                    </p>
                  </div>
                )}
                {client.ai_summary && (
                  <div id="co-churn-ai-summary">
                    <h4 className={`text-xs uppercase font-bold mb-1 tracking-wider ${isDark ? 'text-rose-300/80' : 'text-rose-800/80'}`}>AI Post-Mortem Assessment</h4>
                    <div 
                      className={`text-sm prose prose-sm max-w-none font-medium [&>p]:mb-4 [&>p:last-child]:mb-0 ${isDark ? 'text-surface-300 prose-invert' : 'text-surface-700'}`}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(client.ai_summary.replace(/&nbsp;/g, ' ')) }}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Row 1: Client Details & Account Overview */}
          <div className={hasOverview ? 'col-span-1 h-full' : 'md:col-span-2 h-full'}>
            <ClientDetailsSidebar 
              client={client} 
              amName={amName} 
              csmName={csmName} 
              isDark={isDark} 
              glassCardClass={glassCardClass} 
              onEditProfile={onEditProfile} 
            />
          </div>

          {hasOverview && (
            <motion.div 
              id="co-account-overview-card" 
              initial={{ opacity: 0, y: 6 }} 
              animate={{ opacity: 1, y: 0 }} 
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: 0.08 }} 
              className={`col-span-1 p-6 flex flex-col rounded-2xl h-full border ${glassCardClass}`}
            >
              <div className="flex justify-between items-center mb-5 pb-3 border-b border-surface-200/60 dark:border-surface-800">
                <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                  <FileText className="w-4 h-4 text-primary-400" />
                  Account Overview
                </h3>
                <Button
                  id="co-refresh-overview-btn"
                  size="sm"
                  variant="ghost"
                  icon={RefreshCw}
                  loading={isRefreshingOverview}
                  onClick={handleRefreshOverview}
                  title="Generate tailored overview from web, surveys & conversations"
                  className="text-[11px]"
                >
                  {isRefreshingOverview ? 'Researching...' : 'Refresh Overview'}
                </Button>
              </div>
              {overviewError && (
                <div className="mb-3 p-2.5 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs">
                  {overviewError}
                </div>
              )}
              <div 
                id="co-account-overview-body"
                className={`text-sm leading-relaxed prose prose-sm max-w-none font-medium flex-1 overflow-auto custom-scrollbar [&>p]:mb-4 [&>p:last-child]:mb-0 ${isDark ? 'text-surface-300 prose-invert' : 'text-surface-700'}`}
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(getCleanOverview(client).replace(/&nbsp;/g, ' ')) }}
              />
            </motion.div>
          )}

          {/* AI Assessment Card */}
          {client.status !== 'Churned' && (
            <motion.div 
              id="co-ai-assessment-card" 
              initial={{ opacity: 0, y: 6 }} 
              animate={{ opacity: 1, y: 0 }} 
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: 0.12 }} 
              className={`md:col-span-2 p-6 h-full flex flex-col rounded-2xl border ${glassCardClass}`}
            >
              <div className="flex justify-between items-center mb-4 pb-3 border-b border-surface-200/60 dark:border-surface-800">
                <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-primary-400' : 'text-primary-600'}`}>
                  <Sparkles className="w-4 h-4 text-primary-400" />
                  AI Health & Account Assessment
                </h3>
                <div className="flex items-center gap-2">
                  {client.ai_summary && client.ai_summary.replace(/<[^>]*>?/gm, '').trim().length > 0 && (
                    <Button
                      id="co-refresh-ai-btn"
                      size="sm"
                      variant="ghost"
                      icon={RefreshCw}
                      loading={isGeneratingAi}
                      onClick={handleGenerateAiSummary}
                      title="Regenerate AI Summary"
                      className="text-[11px]"
                    >
                      Refresh
                    </Button>
                  )}
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    isDark ? 'bg-primary-500/20 text-primary-300 border border-primary-500/30' : 'bg-primary-100 text-primary-700 border border-primary-200'
                  }`}>
                    AI Intelligence
                  </span>
                </div>
              </div>

              {aiError && (
                <div className="mb-3 p-2.5 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs">
                  {aiError}
                </div>
              )}

              {client.ai_summary && client.ai_summary.replace(/<[^>]*>?/gm, '').trim().length > 0 ? (
                <div 
                  className={`text-sm leading-relaxed prose prose-sm max-w-none font-medium flex-1 overflow-auto custom-scrollbar mb-4 [&>p]:mb-4 [&>p:last-child]:mb-0 ${isDark ? 'text-surface-200 prose-invert' : 'text-surface-800'}`}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(client.ai_summary.replace(/&nbsp;/g, ' ')) }}
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <Sparkles className="w-8 h-8 text-primary-400 opacity-60 animate-pulse" />
                  <p className={`text-sm max-w-md ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    AI Summary has not been generated for this client yet. Click below to analyze usage, communications, and tickets.
                  </p>
                  <Button
                    id="co-generate-ai-btn"
                    size="sm"
                    variant="primary"
                    icon={Brain}
                    loading={isGeneratingAi}
                    onClick={handleGenerateAiSummary}
                  >
                    Generate AI Summary
                  </Button>
                </div>
              )}

              {client.next_action &&
                client.status !== 'Churned' &&
                client.status !== 'Inactive' &&
                client.renewal_status !== 'Churned' &&
                client.renewal_status !== 'Cancelled' && (
                <div 
                  id="co-next-action-row"
                  onClick={() => setShowTodosModal(true)} 
                  className={`mt-auto rounded-xl p-3.5 flex items-center justify-between cursor-pointer transition-all border ${
                    isDark 
                      ? 'bg-primary-950/30 hover:bg-primary-950/50 border-primary-900/50 text-surface-200' 
                      : 'bg-primary-50 hover:bg-primary-100/80 border-primary-200 text-surface-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-200 text-primary-700'
                    }`}>
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-primary-400' : 'text-primary-700'}`}>
                        Next Recommended Action
                      </div>
                      <div className="text-xs font-semibold line-clamp-1">{client.next_action}</div>
                    </div>
                  </div>
                  <ArrowRight className={`w-4 h-4 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
                </div>
              )}
            </motion.div>
          )}

          {/* Pain Points & Risks Card */}
          <motion.div 
            id="co-pain-points-card" 
            initial={{ opacity: 0, y: 6 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1], delay: 0.16 }} 
            className={`md:col-span-2 p-6 flex flex-col rounded-2xl h-full border ${glassCardClass}`}
          >
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-surface-200/60 dark:border-surface-800">
              <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                Pain Points & Friction Signals
              </h3>
            </div>
            {client.ai_pain_points && client.ai_pain_points.replace(/<[^>]*>?/gm, '').trim().length > 0 ? (
              <div 
                className={`text-sm leading-relaxed prose prose-sm max-w-none font-medium flex-1 overflow-auto custom-scrollbar ${isDark ? 'text-surface-300 prose-invert' : 'text-surface-700'}`}
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(client.ai_pain_points.replace(/&nbsp;/g, ' ')) }}
              />
            ) : (
              <p className={`text-sm italic font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                No critical technical blockers or unresolved issues logged over the last 90 days.
              </p>
            )}
          </motion.div>

        </div>
      </div>
    </div>
  );
}
