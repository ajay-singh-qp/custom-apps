'use client';
import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api/client';
import { formatDate } from '../../utils/formatters';
import { CheckCircle2, Mail, Sparkles, AlertCircle, ShieldAlert, X } from 'lucide-react';

export function ConfirmCheckinModal({ 
  isOpen, 
  onClose, 
  client, 
  onSuccess, 
  onOpenDraftModal 
}) {
  const { isDark } = useTheme();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  if (!client) return null;

  const isAlreadyCheckedIn = Boolean(client.monthly_checkin_done);

  const handleConfirmCheckin = async () => {
    try {
      setLoading(true);
      const updatedClient = await api.post(`/clients/${client.id}/toggle-checkin`);
      showToast?.({
        title: isAlreadyCheckedIn ? 'Check-In Reset' : 'Check-In Confirmed',
        message: isAlreadyCheckedIn
          ? `${client.name} cadence check-in marked as pending.`
          : `Successfully recorded cadence outreach for ${client.name}.`,
        variant: 'success'
      });
      if (onSuccess) onSuccess(updatedClient);
      onClose();
    } catch (err) {
      console.error('Failed to toggle checkin:', err);
      showToast?.({
        title: 'Error',
        message: err.message || 'Failed to update check-in status.',
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      id="csm_checkin_confirmation_modal"
      isOpen={isOpen}
      onClose={onClose}
      title={isAlreadyCheckedIn ? 'Update Check-In Status' : 'Confirm Cadence Check-In Outreach'}
      size="md"
    >
      <div id="csm_checkin_modal_content" className="space-y-5">
        {/* Client Context Card */}
        <div id="csm_checkin_client_summary_card" className={`p-4 rounded-xl border ${
          isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="flex items-center justify-between">
            <div>
              <h4 id="csm_checkin_client_name_header" className={`font-bold text-sm ${isDark ? 'text-white' : 'text-surface-900'}`}>
                {client.name}
              </h4>
              <p id="csm_checkin_cadence_text" className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Cadence: <span className="font-semibold text-primary-400">{client.cadence || 'Monthly'}</span> • Health Score: <span className="font-semibold text-emerald-400">{client.health_score || 0}%</span>
              </p>
            </div>
            <span id="csm_checkin_current_status_badge" className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
              isAlreadyCheckedIn 
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            }`}>
              {isAlreadyCheckedIn ? 'Currently Checked In' : 'Pending Check-In'}
            </span>
          </div>

          {client.last_checkin_date && (
            <div id="csm_checkin_last_date_display" className={`mt-3 pt-2.5 border-t text-xs ${isDark ? 'border-surface-700/50 text-surface-400' : 'border-surface-200 text-surface-500'}`}>
              Last Recorded Check-In: <strong className={isDark ? 'text-surface-200' : 'text-surface-700'}>{formatDate(client.last_checkin_date)}</strong>
            </div>
          )}
        </div>

        {/* Outreach Confirmation Prompt */}
        {!isAlreadyCheckedIn ? (
          <div id="csm_checkin_verification_prompt" className="space-y-3">
            <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${
              isDark ? 'bg-primary-950/20 border-primary-800/40 text-surface-200' : 'bg-primary-50/60 border-primary-200 text-surface-800'
            }`}>
              <Mail className="w-5 h-5 text-primary-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <strong className="block text-sm font-semibold mb-0.5 text-primary-400">
                  Cadence Outreach Verification
                </strong>
                Have you already dispatched the monthly check-in email or conducted cadence outreach for this account?
              </div>
            </div>

            <p id="csm_checkin_guideline_note" className={`text-xs px-1 leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              If you haven't sent the outreach yet, you can launch the AI Check-In Generator below to automatically draft a tailored message with relevant QuestionPro platform updates.
            </p>
          </div>
        ) : (
          <div id="csm_checkin_undo_prompt" className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
            isDark ? 'bg-amber-950/20 border-amber-800/40 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}>
            <AlertCircle className="w-4 h-4 text-amber-400 inline-block mr-1.5 align-text-bottom" />
            This account is currently marked as <strong>Checked In</strong>. Do you want to reset the cadence status to pending?
          </div>
        )}

        {/* Modal Actions */}
        <div id="csm_checkin_actions_row" className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-surface-700/30">
          {!isAlreadyCheckedIn && onOpenDraftModal ? (
            <Button
              id="csm_checkin_draft_email_btn"
              type="button"
              variant="outline"
              icon={Sparkles}
              onClick={() => {
                onClose();
                onOpenDraftModal();
              }}
              className="text-xs"
            >
              Draft Email First
            </Button>
          ) : <div />}

          <div className="flex items-center gap-2 ml-auto">
            <Button
              id="csm_checkin_cancel_btn"
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={loading}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              id="csm_checkin_confirm_btn"
              type="button"
              variant={isAlreadyCheckedIn ? 'danger' : 'success'}
              icon={CheckCircle2}
              loading={loading}
              onClick={handleConfirmCheckin}
              className="text-xs font-semibold"
            >
              {isAlreadyCheckedIn ? 'Reset to Pending' : 'Yes, Confirm & Mark Checked In'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function LeadershipCheckinReadOnlyModal({ isOpen, onClose, client }) {
  const { isDark } = useTheme();

  if (!client) return null;

  return (
    <Modal
      id="manager_checkin_readonly_modal"
      isOpen={isOpen}
      onClose={onClose}
      title="Leadership View: Check-In Status"
      size="sm"
    >
      <div id="manager_checkin_readonly_body" className="space-y-4">
        <div className={`p-4 rounded-xl border flex items-start gap-3 ${
          isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 id="manager_checkin_readonly_client_title" className={`font-semibold text-sm ${isDark ? 'text-white' : 'text-surface-900'}`}>
              {client.name}
            </h4>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                client.monthly_checkin_done
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
                {client.monthly_checkin_done ? 'Checked In' : 'Check-In Due'}
              </span>
              {client.last_checkin_date && (
                <span className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Last: {formatDate(client.last_checkin_date)}
                </span>
              )}
            </div>
          </div>
        </div>

        <p id="manager_checkin_readonly_notice_text" className={`text-xs leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
          <strong>View-Only Notice:</strong> In accordance with QuestionPro CSM governance, cadence check-in outreach must be conducted and confirmed by the assigned Customer Success Manager.
        </p>

        <p className={`text-xs leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Leadership has view-only auditing permissions on check-in states to monitor adherence across portfolio accounts.
        </p>

        <div className="flex justify-end pt-2 border-t border-surface-700/30">
          <Button
            id="manager_checkin_readonly_dismiss_btn"
            variant="primary"
            onClick={onClose}
            className="text-xs"
          >
            Understood
          </Button>
        </div>
      </div>
    </Modal>
  );
}
