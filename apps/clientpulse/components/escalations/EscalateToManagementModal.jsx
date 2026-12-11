'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ArrowUpRight, ShieldAlert, AlertTriangle } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';

export function EscalateToManagementModal({ isOpen, onClose, escalation, onSuccess }) {
  const { isDark } = useTheme();
  const [tlNotes, setTlNotes] = useState('');
  const [managerId, setManagerId] = useState('');
  const [managers, setManagers] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      api.get('/admin/users')
        .then((users) => {
          const mgrs = users.filter((u) => u.role === 'Manager' || u.role === 'Admin');
          setManagers(mgrs);
          if (mgrs.length > 0) {
            setManagerId(String(mgrs[0].id));
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen || !escalation) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      await api.escalations.escalateToManagement(escalation.id, {
        tl_notes: tlNotes.trim() || undefined,
        manager_id: managerId ? Number(managerId) : undefined,
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to escalate to management:', err);
      setError(err.message || 'Failed to escalate to management.');
    } finally {
      setIsSubmitting(false);
    }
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
              <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center">
                <ArrowUpRight className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  Escalate to Management
                </h3>
                <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {escalation.title} — {escalation.client_name}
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

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              isDark
                ? 'bg-purple-950/30 border-purple-800/40 text-purple-300'
                : 'bg-purple-50 border-purple-200 text-purple-800'
            }`}>
              <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-purple-400" />
              <div>
                <div className="font-semibold mb-0.5">Management Escalation Level</div>
                <div>
                  This moves the escalation to <strong>Level 2 (Management)</strong>. An alert will be issued to the selected manager and management leadership.
                </div>
              </div>
            </div>

            {/* Target Manager */}
            {managers.length > 0 && (
              <div>
                <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                  isDark ? 'text-surface-300' : 'text-surface-600'
                }`}>
                  Assign To Manager
                </label>
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium outline-none transition-all cursor-pointer ${
                    isDark
                      ? 'bg-surface-800 border-surface-700 text-white focus:border-purple-500'
                      : 'bg-surface-50 border-surface-300 text-surface-900 focus:border-purple-600'
                  }`}
                >
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role}{m.region ? ` - ${m.region}` : ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Team Lead Notes */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1.5 ${
                isDark ? 'text-surface-300' : 'text-surface-600'
              }`}>
                Team Lead Assessment & Escalation Notes
              </label>
              <textarea
                value={tlNotes}
                onChange={(e) => setTlNotes(e.target.value)}
                rows={4}
                required
                placeholder="Explain why Team Lead intervention was insufficient, what senior management decision or executive outreach is required..."
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition-all resize-none ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-white focus:border-purple-500 placeholder-surface-500'
                    : 'bg-surface-50 border-surface-300 text-surface-900 focus:border-purple-600 placeholder-surface-400'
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
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/40 flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>Escalating...</>
                ) : (
                  <>
                    <ArrowUpRight className="w-4 h-4" />
                    Escalate to Management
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
