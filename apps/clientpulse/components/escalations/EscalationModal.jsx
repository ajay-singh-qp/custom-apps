'use client';
import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertTriangle, ShieldAlert, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { ESCALATION_TITLES, ESCALATION_SEVERITIES } from '../../utils/constants';
import { useSystemOptions } from '@/hooks/useSystemOptions';

export function EscalationModal({ isOpen, onClose, clientId, clientName, client, onSuccess, onCreated }) {
  const { isDark } = useTheme();
  const { labels: escalationTitles } = useSystemOptions('escalation_type', ESCALATION_TITLES);
  const [title, setTitle] = useState(ESCALATION_TITLES[0]);
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState('High');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const effectiveClientId = clientId ?? client?.id;
  const effectiveClientName = clientName ?? client?.name ?? '';
  const handleCompleted = onSuccess || onCreated;

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!effectiveClientId) {
      setError('Client context is missing. Please reopen from a client profile.');
      return;
    }
    if (!reason.trim()) {
      setError('Please provide a reason for the escalation.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await api.escalations.create({
        client_id: effectiveClientId,
        title,
        reason: reason.trim(),
        severity,
      });

      if (handleCompleted) handleCompleted();
      onClose();
    } catch (err) {
      console.error('Failed to create escalation:', err);
      setError(err.message || 'Failed to submit escalation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const severityColors = {
    Low: 'border-slate-500/40 text-slate-300 hover:border-slate-400',
    Medium: 'border-amber-500/40 text-amber-400 hover:border-amber-400',
    High: 'border-orange-500/40 text-orange-400 hover:border-orange-400',
    Critical: 'border-rose-500/50 text-rose-400 hover:border-rose-400 bg-rose-500/10',
  };

  const activeSeverityColors = {
    Low: 'bg-slate-500/30 border-slate-400 text-white font-semibold',
    Medium: 'bg-amber-500/30 border-amber-400 text-amber-300 font-semibold',
    High: 'bg-orange-500/30 border-orange-400 text-orange-200 font-semibold',
    Critical: 'bg-rose-500/30 border-rose-500 text-rose-200 font-semibold shadow-lg shadow-rose-950/40',
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
            isDark
              ? 'bg-surface-900 border-surface-700 text-surface-100'
              : 'bg-white border-surface-200 text-surface-900'
          }`}
        >
          {/* Header */}
          <div className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-surface-800 bg-surface-800/40' : 'border-surface-200 bg-surface-50'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  Raise Escalation
                </h3>
                <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Client: <span className="font-semibold">{effectiveClientName}</span>
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className={`p-1.5 rounded-lg transition-colors ${
                isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Workflow Routing Explanation */}
          <div className="px-6 pt-4">
            <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              isDark
                ? 'bg-primary-950/30 border-primary-800/40 text-primary-300'
                : 'bg-primary-50 border-primary-200 text-primary-800'
            }`}>
              <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-primary-400" />
              <div>
                <div className="font-semibold mb-0.5">Layered Escalation Workflow</div>
                <div>
                  This escalation goes directly to your <strong>Team Lead</strong> for initial review and assistance. The Team Lead can resolve it or escalate further to <strong>Management</strong>.
                </div>
              </div>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Title (Dropdown) */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-surface-300' : 'text-surface-600'
              }`}>
                Escalation Title <span className="text-rose-400">*</span>
              </label>
              <select
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium outline-none transition-all cursor-pointer ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white focus:border-primary-500'
                    : 'bg-surface-50 border-surface-300 text-surface-900 focus:border-primary-600'
                }`}
              >
                {escalationTitles.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Severity */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-surface-300' : 'text-surface-600'
              }`}>
                Severity Level <span className="text-rose-400">*</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {ESCALATION_SEVERITIES.map((s) => {
                  const isSelected = severity === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSeverity(s)}
                      className={`px-3 py-2 text-xs rounded-xl border transition-all text-center cursor-pointer ${
                        isSelected
                          ? activeSeverityColors[s]
                          : `${isDark ? 'bg-surface-800/60' : 'bg-surface-50'} ${severityColors[s]}`
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reason */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-surface-300' : 'text-surface-600'
              }`}>
                Reason & Details <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                required
                placeholder="Explain the background, why assistance is required, and what outcome or support is needed from the Team Lead / Management..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all resize-none ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white focus:border-primary-500 placeholder-surface-500'
                    : 'bg-surface-50 border-surface-300 text-surface-900 focus:border-primary-600 placeholder-surface-400'
                }`}
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-800">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className={`px-4 py-2 text-sm font-medium rounded-xl border transition-colors ${
                  isDark
                    ? 'border-surface-700 text-surface-300 hover:bg-surface-800'
                    : 'border-surface-300 text-surface-600 hover:bg-surface-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white shadow-lg shadow-rose-950/40 flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>Submitting...</>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4" />
                    Submit Escalation
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
