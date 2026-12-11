'use client';
import { formatDateTime } from '@/utils/formatters';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, History, Clock, ArrowRight, User, AlertCircle, FileText, Tag } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { ESCALATION_SEVERITY_BADGES } from '../../utils/constants';

export function EscalationHistoryModal({ isOpen, onClose, escalation }) {
  const { isDark } = useTheme();
  const [items, setItems] = useState(escalation?.edit_history || []);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && escalation?.id) {
      setItems(escalation.edit_history || []);
      setLoading(true);
      api.escalations
        .getHistory(escalation.id)
        .then((res) => {
          if (Array.isArray(res)) {
            setItems(res);
          }
        })
        .catch((err) => console.error('Failed to fetch escalation history:', err))
        .finally(() => setLoading(false));
    }
  }, [isOpen, escalation]);

  if (!isOpen || !escalation) return null;

  const history = items;

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'Admin':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      case 'Manager':
        return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
      case 'Team Lead':
        return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
      case 'CSM':
      case 'Account Manager':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      default:
        return 'bg-surface-700/50 text-surface-300 border-surface-600';
    }
  };

  const formatFieldName = (field) => {
    switch (field) {
      case 'title':
        return 'Escalation Title';
      case 'severity':
        return 'Severity Level';
      case 'reason':
        return 'Problem Description';
      case 'assigned_to':
        return 'Assigned Member';
      default:
        return field;
    }
  };

  const getFieldIcon = (field) => {
    switch (field) {
      case 'title':
        return <Tag className="w-3.5 h-3.5 text-blue-400" />;
      case 'severity':
        return <AlertCircle className="w-3.5 h-3.5 text-amber-400" />;
      case 'reason':
        return <FileText className="w-3.5 h-3.5 text-purple-400" />;
      case 'assigned_to':
        return <User className="w-3.5 h-3.5 text-emerald-400" />;
      default:
        return <History className="w-3.5 h-3.5 text-primary-400" />;
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className={`w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
            isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-surface-800 flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary-500/20 text-primary-400 flex items-center justify-center">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  Edit History
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-primary-500/15 border border-primary-500/30 text-primary-400">
                    {history.length} {history.length === 1 ? 'change' : 'changes'}
                  </span>
                </h3>
                <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Escalation #{escalation.id} &bull; {escalation.client_name || `Client #${escalation.client_id}`}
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

          {/* Timeline Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
            {history.length === 0 ? (
              <div
                className={`text-center py-12 px-4 rounded-xl border border-dashed ${
                  isDark ? 'border-surface-800 text-surface-400 bg-surface-950/40' : 'border-surface-200 text-surface-500 bg-surface-50'
                }`}
              >
                <History className="w-8 h-8 opacity-40 mx-auto mb-2" />
                <p className="text-sm font-semibold">No Edit History</p>
                <p className="text-xs mt-1 opacity-70">
                  This escalation retains its original submitted values without prior edits.
                </p>
              </div>
            ) : (
              <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-700/60">
                {history.map((item, idx) => (
                  <div key={item.id || idx} className="relative">
                    {/* Timeline Node Dot */}
                    <div className="absolute -left-6 top-1.5 w-3 h-3 rounded-full bg-primary-500 border-2 border-surface-900 shadow-sm" />

                    <div
                      className={`p-3.5 rounded-xl border text-xs transition-all ${
                        isDark ? 'bg-surface-800/70 border-surface-700/80' : 'bg-surface-50 border-surface-200'
                      }`}
                    >
                      {/* Entry Header: Author & Time */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-surface-700/40">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-surface-100">{item.user_name}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium border ${getRoleBadgeColor(item.user_role)}`}>
                            {item.user_role}
                          </span>
                        </div>
                        <span className={`text-[10px] flex items-center gap-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          <Clock className="w-2.5 h-2.5" />
                          {formatDateTime(item.created_at)}
                        </span>
                      </div>

                      {/* Field Changed Label */}
                      <div className="flex items-center gap-1.5 font-semibold text-primary-400 mb-2">
                        {getFieldIcon(item.field_name)}
                        <span>{formatFieldName(item.field_name)}</span>
                      </div>

                      {/* Before / After Diff */}
                      {item.field_name === 'severity' ? (
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border opacity-60 line-through ${ESCALATION_SEVERITY_BADGES[item.old_value] || ''}`}>
                            {item.old_value || 'None'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-surface-400" />
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${ESCALATION_SEVERITY_BADGES[item.new_value] || ''}`}>
                            {item.new_value}
                          </span>
                        </div>
                      ) : item.field_name === 'reason' ? (
                        <div className="space-y-1.5">
                          {item.old_value && (
                            <div className={`p-2 rounded-lg border text-[11px] opacity-70 ${isDark ? 'bg-surface-900/60 border-surface-700/60' : 'bg-surface-100 border-surface-200'}`}>
                              <span className="text-[10px] uppercase font-bold text-surface-400 block mb-0.5">Previous Reason:</span>
                              <p className="line-through whitespace-pre-wrap">{item.old_value}</p>
                            </div>
                          )}
                          <div className={`p-2 rounded-lg border text-[11px] ${isDark ? 'bg-primary-950/20 border-primary-800/40 text-primary-200' : 'bg-primary-50 border-primary-200 text-primary-900'}`}>
                            <span className="text-[10px] uppercase font-bold text-primary-400 block mb-0.5">Updated Reason:</span>
                            <p className="whitespace-pre-wrap">{item.new_value}</p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {item.old_value && (
                            <span className={`px-2 py-1 rounded-md border text-[11px] opacity-70 line-through ${isDark ? 'bg-surface-900 border-surface-700' : 'bg-surface-100 border-surface-300'}`}>
                              {item.old_value}
                            </span>
                          )}
                          <ArrowRight className="w-3.5 h-3.5 text-surface-400" />
                          <span className={`px-2 py-1 rounded-md border text-[11px] font-medium ${isDark ? 'bg-primary-950/30 border-primary-800 text-primary-200' : 'bg-primary-50 border-primary-300 text-primary-800'}`}>
                            {item.new_value}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end p-4 border-t border-surface-800 flex-shrink-0">
            <button
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                isDark ? 'border-surface-700 hover:bg-surface-800 text-surface-300' : 'border-surface-200 hover:bg-surface-100 text-surface-700'
              }`}
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
