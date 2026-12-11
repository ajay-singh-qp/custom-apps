'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Edit3, AlertTriangle, History } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { ESCALATION_TITLES, ESCALATION_SEVERITIES } from '../../utils/constants';
import { useSystemOptions } from '@/hooks/useSystemOptions';

export function EditEscalationModal({ isOpen, onClose, escalation, onSuccess, onViewHistory }) {
  const { isDark } = useTheme();
  const { labels: escalationTitles } = useSystemOptions('escalation_type', ESCALATION_TITLES);
  const [title, setTitle] = useState(ESCALATION_TITLES[0]);
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState('High');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (escalation) {
      setTitle(escalation.title || ESCALATION_TITLES[0]);
      setReason(escalation.reason || '');
      setSeverity(escalation.severity || 'High');
      setError(null);
    }
  }, [escalation]);

  if (!isOpen || !escalation) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please provide a reason for the escalation.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await api.escalations.update(escalation.id, {
        title,
        reason: reason.trim(),
        severity,
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to update escalation:', err);
      setError(err.message || 'Failed to update escalation.');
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
            isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-surface-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Edit Escalation #{escalation.id}</h3>
                <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {escalation.client_name || `Client #${escalation.client_id}`}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isDark ? 'border-surface-700 hover:bg-surface-800 text-surface-400' : 'border-surface-200 hover:bg-surface-100 text-surface-500'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Title Dropdown */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                Escalation Type / Title <span className="text-rose-500">*</span>
              </label>
              <select
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border text-sm outline-none cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white focus:border-blue-500'
                    : 'bg-white border-surface-300 text-surface-900 focus:border-blue-500'
                }`}
              >
                {escalationTitles.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Severity Pills */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                Severity Level <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {ESCALATION_SEVERITIES.map((s) => {
                  const isSelected = severity === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSeverity(s)}
                      className={`py-2 px-2.5 rounded-xl border text-xs text-center transition-all cursor-pointer ${
                        isSelected ? activeSeverityColors[s] : severityColors[s]
                      } ${isDark ? 'bg-surface-800/60' : 'bg-surface-50'}`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reason Textarea */}
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                Reason & Details <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                placeholder="Detail the issue, blockers, and expectations..."
                className={`w-full p-3 rounded-xl border text-sm outline-none resize-none transition-colors ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white focus:border-blue-500'
                    : 'bg-white border-surface-300 text-surface-900 focus:border-blue-500'
                }`}
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-surface-800">
              <div>
                {onViewHistory && escalation.edit_history && escalation.edit_history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewHistory();
                    }}
                    className="text-xs font-semibold text-primary-400 hover:text-primary-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>View Edit History ({escalation.edit_history.length})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    isDark ? 'border-surface-700 hover:bg-surface-800 text-surface-300' : 'border-surface-300 hover:bg-surface-100 text-surface-700'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-950/30 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
