'use client';
import { formatDateTime } from '@/utils/formatters';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  User,
  Shield,
  MessageSquare,
  Sparkles,
  Layers,
  Check,
  ChevronRight,
  Trash2,
  Edit3,
  History,
  Lock,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { useAlertModal } from '@/context/AlertModalContext';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EscalationModal } from './EscalationModal';
import { EscalateToManagementModal } from './EscalateToManagementModal';
import { EditEscalationModal } from './EditEscalationModal';
import { EscalationHistoryModal } from './EscalationHistoryModal';
import { EscalationThread } from './EscalationThread';
import {
  ESCALATION_STATUS_COLORS,
  ESCALATION_SEVERITY_BADGES,
} from '../../utils/constants';

export function EscalationsTab({ client, onUpdate }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { showConfirm, showAlert } = useAlertModal();
  const { user } = useAuth();
  const [escalations, setEscalations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [escalateModalData, setEscalateModalData] = useState(null);
  const [editModalData, setEditModalData] = useState(null);
  const [historyModalData, setHistoryModalData] = useState(null);
  const [expandedThreadId, setExpandedThreadId] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const loadEscalations = useCallback(async () => {
    if (!client?.id) return;
    setLoading(true);
    try {
      const data = await api.escalations.getByClient(client.id);
      setEscalations(data || []);
      setError(null);
    } catch (err) {
      console.error('Failed to load escalations:', err);
      setError('Failed to load escalations');
    } finally {
      setLoading(false);
    }
  }, [client?.id]);

  useEffect(() => {
    loadEscalations();
  }, [loadEscalations]);

  const handleStatusChange = async (id, status, notes = '') => {
    try {
      await api.escalations.updateStatus(id, { status, notes });
      setResolvingId(null);
      setResolutionNote('');
      loadEscalations();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to update status:', err);
      alert(err.message || 'Failed to update status');
    }
  };

  const handleDelete = async (id, title) => {
    const confirmed = await showConfirm({ title: 'Delete Escalation', message: `Are you sure you want to permanently delete escalation: "${title}"? This cannot be undone.`, confirmText: 'Delete', variant: 'error' });
    if (!confirmed) return;
    try {
      await api.escalations.delete(id);
      loadEscalations();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to delete escalation:', err);
      alert(err.message || 'Failed to delete escalation');
    }
  };

  const handleCommentAdded = (escalationId, newComment) => {
    setEscalations((prev) =>
      prev.map((esc) => {
        if (esc.id === escalationId) {
          const existing = esc.comments || [];
          const nextComments = existing.some((c) => c.id === newComment.id)
            ? existing
            : [...existing, newComment];
          return {
            ...esc,
            comments: nextComments,
            comments_count: nextComments.length,
          };
        }
        return esc;
      })
    );
  };

  const isManager = user?.role === 'Manager';
  const isTeamLead = user?.role === 'Team Lead';
  const isAdmin = user?.role === 'Admin';

  const activeEscalations = escalations.filter(
    (e) => e.status !== 'Resolved' && e.status !== 'Closed'
  );
  const resolvedEscalations = escalations.filter(
    (e) => e.status === 'Resolved' || e.status === 'Closed'
  );

  return (
    <div className="p-4 sm:p-5 max-w-5xl mx-auto space-y-4">
      {/* Top Banner & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className={`text-lg font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-surface-900'}`}>
            <Layers className="w-5 h-5 text-rose-500" />
            Layered Escalations
          </h2>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Manage tiered issues: CSM &rarr; Team Lead &rarr; Management
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={MessageSquare}
            onClick={() => navigate(`/internal-comms?clientId=${client.id}`)}
          >
            Internal Comms
          </Button>
          <Button
            variant="danger"
            size="sm"
            icon={AlertTriangle}
            onClick={() => setShowCreateModal(true)}
            className="shadow-lg shadow-rose-950/30"
          >
            Raise Escalation
          </Button>
        </div>
      </div>

      {loading ? (
        <div className={`text-center py-12 text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Loading escalations...
        </div>
      ) : escalations.length === 0 ? (
        <div className={`text-center py-14 px-4 rounded-2xl border ${
          isDark ? 'bg-surface-800/30 border-surface-700/60' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-surface-800'}`}>
            No Active Escalations
          </h3>
          <p className={`text-xs mt-1 max-w-sm mx-auto ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            This account is currently operating smoothly without any escalated blockers.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-all cursor-pointer"
          >
            + Raise Escalation
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active Escalations Section */}
          {activeEscalations.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                  Active Escalations ({activeEscalations.length})
                </h3>
              </div>

              <div className="space-y-3">
                {activeEscalations.map((esc) => (
                  <EscalationCard
                    key={esc.id}
                    esc={esc}
                    user={user}
                    isDark={isDark}
                    isManager={isManager}
                    isTeamLead={isTeamLead}
                    isAdmin={isAdmin}
                    onEscalate={() => setEscalateModalData(esc)}
                    onEdit={() => setEditModalData(esc)}
                    onViewHistory={() => setHistoryModalData(esc)}
                    onDelete={() => handleDelete(esc.id, esc.title)}
                    onStatusChange={handleStatusChange}
                    resolvingId={resolvingId}
                    setResolvingId={setResolvingId}
                    resolutionNote={resolutionNote}
                    setResolutionNote={setResolutionNote}
                    expandedThreadId={expandedThreadId}
                    setExpandedThreadId={setExpandedThreadId}
                    onCommentAdded={handleCommentAdded}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Resolved Section */}
          {resolvedEscalations.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-surface-800">
              <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Resolved History ({resolvedEscalations.length})
              </h3>
              <div className="space-y-3">
                {resolvedEscalations.map((esc) => (
                  <EscalationCard
                    key={esc.id}
                    esc={esc}
                    user={user}
                    isDark={isDark}
                    isManager={isManager}
                    isTeamLead={isTeamLead}
                    isAdmin={isAdmin}
                    onEscalate={() => setEscalateModalData(esc)}
                    onEdit={() => setEditModalData(esc)}
                    onViewHistory={() => setHistoryModalData(esc)}
                    onDelete={() => handleDelete(esc.id, esc.title)}
                    onStatusChange={handleStatusChange}
                    resolvingId={resolvingId}
                    setResolvingId={setResolvingId}
                    resolutionNote={resolutionNote}
                    setResolutionNote={setResolutionNote}
                    expandedThreadId={expandedThreadId}
                    setExpandedThreadId={setExpandedThreadId}
                    onCommentAdded={handleCommentAdded}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Create Escalation */}
      <EscalationModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        clientId={client.id}
        clientName={client.name}
        onSuccess={() => {
          loadEscalations();
          if (onUpdate) onUpdate();
        }}
      />

      {/* Modal: Escalate to Management */}
      <EscalateToManagementModal
        isOpen={Boolean(escalateModalData)}
        onClose={() => setEscalateModalData(null)}
        escalation={escalateModalData}
        onSuccess={() => {
          loadEscalations();
          if (onUpdate) onUpdate();
        }}
      />

      {/* Modal: Edit Escalation */}
      <EditEscalationModal
        isOpen={Boolean(editModalData)}
        onClose={() => setEditModalData(null)}
        escalation={editModalData}
        onSuccess={() => {
          loadEscalations();
          if (onUpdate) onUpdate();
        }}
        onViewHistory={() => setHistoryModalData(editModalData)}
      />

      {/* Modal: Escalation Edit History */}
      <EscalationHistoryModal
        isOpen={Boolean(historyModalData)}
        onClose={() => setHistoryModalData(null)}
        escalation={historyModalData}
      />
    </div>
  );
}

function EscalationCard({
  esc,
  user,
  isDark,
  isManager,
  isTeamLead,
  isAdmin,
  onEscalate,
  onEdit,
  onViewHistory,
  onDelete,
  onStatusChange,
  resolvingId,
  setResolvingId,
  resolutionNote,
  setResolutionNote,
  expandedThreadId,
  setExpandedThreadId,
  onCommentAdded,
}) {
  const isResolved = esc.status === 'Resolved' || esc.status === 'Closed';
  const canEscalateToManagement = (isTeamLead || isAdmin) && esc.current_level === 'Team Lead';
  const canAct = (esc.current_level === 'Team Lead' && (isTeamLead || isAdmin)) ||
                 (esc.current_level === 'Management' && (isManager || isAdmin));
  const canEdit = isAdmin || esc.created_by_id === user?.id || (isTeamLead && esc.current_level === 'Team Lead') || (isManager && esc.current_level === 'Management');
  const threadComments = esc.comments || [];
  const isThreadOpen = expandedThreadId === esc.id;

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-all shadow-sm ${
        isDark
          ? isResolved
            ? 'bg-surface-900/40 border-surface-800 text-surface-200'
            : 'bg-surface-800/60 border-surface-700/80 text-white'
          : isResolved
          ? 'bg-surface-50 border-surface-200 text-surface-700'
          : 'bg-white border-surface-300 shadow-surface-200/50'
      }`}
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5 mb-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                ESCALATION_SEVERITY_BADGES[esc.severity] || ESCALATION_SEVERITY_BADGES.High
              }`}
            >
              {esc.severity}
            </span>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${
                ESCALATION_STATUS_COLORS[esc.status] || ESCALATION_STATUS_COLORS['Pending TL Review']
              }`}
            >
              {esc.status}
            </span>

            {/* Tier Level Indicator */}
            <span
              className={`text-[11px] px-2 py-0.5 rounded font-mono font-semibold flex items-center gap-1 ${
                esc.current_level === 'Management'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : esc.current_level === 'Team Lead'
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              <Layers className="w-3 h-3" />
              Level: {esc.current_level}
            </span>
          </div>

          <h4 className="text-base font-bold tracking-tight mt-1">{esc.title}</h4>
        </div>

        {/* Assigned User Info */}
        <div className="text-right text-xs">
          <div className={`font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Assigned to:
          </div>
          <div className="font-semibold text-primary-400 flex items-center gap-1 justify-end mt-0.5">
            <User className="w-3.5 h-3.5" />
            {esc.assigned_to_name || 'Unassigned'}
          </div>
        </div>
      </div>

      {/* Reason text */}
      <div
        className={`p-3 rounded-xl text-xs sm:text-sm leading-relaxed mb-3 ${
          isDark ? 'bg-surface-900/60 text-surface-200' : 'bg-surface-100 text-surface-800'
        }`}
      >
        <div className={`text-[10px] uppercase font-bold tracking-wider mb-1 ${
          isDark ? 'text-surface-500' : 'text-surface-500'
        }`}>
          Reason for Escalation
        </div>
        <p className="whitespace-pre-wrap">{esc.reason}</p>
      </div>

      {/* Layered notes if present */}
      {esc.tl_notes && (
        <div
          className={`p-3 rounded-xl border text-xs mb-3 ${
            isDark
              ? 'bg-purple-950/25 border-purple-800/40 text-purple-200'
              : 'bg-purple-50 border-purple-200 text-purple-900'
          }`}
        >
          <div className="font-bold flex items-center gap-1 mb-1 text-purple-400">
            <ArrowUpRight className="w-3.5 h-3.5" />
            Team Lead Assessment / Escalation Notes
          </div>
          <p className="whitespace-pre-wrap">{esc.tl_notes}</p>
        </div>
      )}

      {esc.resolution_notes && (
        <div
          className={`p-3 rounded-xl border text-xs mb-3 ${
            isDark
              ? 'bg-emerald-950/25 border-emerald-800/40 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="font-bold flex items-center gap-1 mb-1 text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Resolution Notes
          </div>
          <p className="whitespace-pre-wrap">{esc.resolution_notes}</p>
        </div>
      )}

      {/* Metadata footer & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-surface-800/60 text-xs">
        <div className={`flex flex-wrap items-center gap-2.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          <span>
            Raised by: <strong>{esc.created_by_name}</strong>
          </span>
          <span>
            {formatDateTime(esc.created_at)}
          </span>
          {esc.edit_history && esc.edit_history.length > 0 && (
            <button
              onClick={onViewHistory}
              title="View Edit History"
              className="px-2 py-0.5 rounded-md font-semibold text-[11px] bg-primary-500/10 hover:bg-primary-500/20 text-primary-400 border border-primary-500/30 flex items-center gap-1 transition-all cursor-pointer"
            >
              <History className="w-3 h-3" />
              <span>Edited ({esc.edit_history.length})</span>
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Conversation Toggle */}
          <button
            onClick={() => setExpandedThreadId(isThreadOpen ? null : esc.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
              isThreadOpen
                ? 'bg-primary-600 text-white border-primary-500 shadow-sm'
                : isDark
                ? 'border-surface-700 bg-surface-800/80 hover:bg-surface-700 text-surface-300'
                : 'border-surface-300 bg-surface-100 hover:bg-surface-200 text-surface-700'
            }`}
          >
            {esc.is_in_loop === false ? (
              <Lock className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <MessageSquare className="w-3.5 h-3.5" />
            )}
            <span>
              Conversation{' '}
              {(esc.comments_count ?? threadComments.length) > 0
                ? `(${esc.comments_count ?? threadComments.length})`
                : ''}
            </span>
          </button>

          {/* Edit Button */}
          {canEdit && (
            <button
              onClick={onEdit}
              title="Edit Escalation Details"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                isDark
                  ? 'border-surface-700 bg-surface-800/80 hover:bg-surface-700 text-surface-300'
                  : 'border-surface-300 bg-surface-100 hover:bg-surface-200 text-surface-700'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
          )}

          {/* Active Workflow Controls */}
          {!isResolved && (
            <>
              {/* Team Lead can escalate to Management */}
              {canEscalateToManagement && (
                <button
                  onClick={onEscalate}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Escalate to Management
                </button>
              )}

              {/* In Progress Toggle */}
              {canAct && esc.status !== 'In Progress' && (
                <button
                  onClick={() => onStatusChange(esc.id, 'In Progress')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    isDark
                      ? 'border-surface-600 hover:bg-surface-700 text-surface-200'
                      : 'border-surface-300 hover:bg-surface-100 text-surface-700'
                  }`}
                >
                  Mark In Progress
                </button>
              )}

              {/* Resolve Button */}
              {canAct && (
                <button
                  onClick={() => setResolvingId(resolvingId === esc.id ? null : esc.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Resolve
                </button>
              )}

              {/* Status explanation when user is observing another tier */}
              {!canAct && !canEscalateToManagement && (
                esc.current_level === 'Management' ? (
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Under Management Review
                  </span>
                ) : esc.current_level === 'Team Lead' ? (
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Under Team Lead Review
                  </span>
                ) : null
              )}
            </>
          )}

          {/* Admin Permanent Delete */}
          {isAdmin && (
            <button
              onClick={onDelete}
              title="Permanently Delete Escalation (Admin Only)"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Resolution input drawer if opened */}
      {resolvingId === esc.id && (
        <div className={`mt-3 pt-3 border-t space-y-2 ${isDark ? 'border-surface-700' : 'border-surface-200'}`}>
          <label className={`block text-xs font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Add Resolution Summary:
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="e.g., Conducted executive review with client, adjusted pricing, renewal secured..."
              className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${
                isDark
                  ? 'bg-surface-900 border-surface-700 text-white focus:border-emerald-500'
                  : 'bg-white border-surface-300 text-surface-900 focus:border-emerald-500'
              }`}
            />
            <button
              onClick={() => onStatusChange(esc.id, 'Resolved', resolutionNote)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
            >
              Confirm Resolve
            </button>
            <button
              onClick={() => setResolvingId(null)}
              className={`px-2 py-1.5 rounded-lg text-xs border ${
                isDark ? 'border-surface-700 text-surface-400' : 'border-surface-300 text-surface-600'
              }`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Conversation Thread */}
      {isThreadOpen && (
        <EscalationThread
          escalationId={esc.id}
          comments={threadComments}
          isInLoop={esc.is_in_loop !== false}
          onCommentAdded={(newComment) => onCommentAdded(esc.id, newComment)}
        />
      )}
    </div>
  );
}

