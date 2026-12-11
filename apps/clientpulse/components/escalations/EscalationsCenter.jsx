'use client';
import { formatDateTime } from '@/utils/formatters';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  User,
  Shield,
  Layers,
  Search,
  Filter,
  Check,
  Building,
  ChevronRight,
  ExternalLink,
  Trash2,
  Edit3,
  History,
  MessageSquare,
  Lock,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { useAlertModal } from '@/context/AlertModalContext';
import { EscalateToManagementModal } from './EscalateToManagementModal';
import { EditEscalationModal } from './EditEscalationModal';
import { EscalationHistoryModal } from './EscalationHistoryModal';
import { EscalationThread } from './EscalationThread';
import {
  ESCALATION_STATUS_COLORS,
  ESCALATION_SEVERITY_BADGES,
} from '../../utils/constants';

export function EscalationsCenter() {
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [escalations, setEscalations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');

  const [escalateModalData, setEscalateModalData] = useState(null);
  const [editModalData, setEditModalData] = useState(null);
  const [historyModalData, setHistoryModalData] = useState(null);
  const [expandedThreadId, setExpandedThreadId] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const loadAllEscalations = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.escalations.list();
      setEscalations(data || []);
    } catch (err) {
      console.error('Failed to load escalations:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllEscalations();
  }, [loadAllEscalations]);

  const handleStatusChange = async (id, status, notes = '') => {
    try {
      await api.escalations.updateStatus(id, { status, notes });
      setResolvingId(null);
      setResolutionNote('');
      loadAllEscalations();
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
      loadAllEscalations();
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

  // Counts
  const counts = useMemo(() => {
    return {
      all: escalations.length,
      pendingTl: escalations.filter((e) => e.status === 'Pending TL Review').length,
      management: escalations.filter((e) => e.status === 'Escalated to Management').length,
      inProgress: escalations.filter((e) => e.status === 'In Progress').length,
      resolved: escalations.filter((e) => e.status === 'Resolved' || e.status === 'Closed').length,
    };
  }, [escalations]);

  const filteredEscalations = useMemo(() => {
    return escalations.filter((esc) => {
      // Tab filter
      if (activeTab === 'Pending TL Review' && esc.status !== 'Pending TL Review') return false;
      if (activeTab === 'Management' && esc.status !== 'Escalated to Management') return false;
      if (activeTab === 'In Progress' && esc.status !== 'In Progress') return false;
      if (activeTab === 'Resolved' && esc.status !== 'Resolved' && esc.status !== 'Closed') return false;

      // Severity filter
      if (severityFilter !== 'All' && esc.severity !== severityFilter) return false;

      // Search
      if (search) {
        const q = search.toLowerCase();
        const clientMatch = esc.client_name?.toLowerCase().includes(q);
        const titleMatch = esc.title?.toLowerCase().includes(q);
        const reasonMatch = esc.reason?.toLowerCase().includes(q);
        const creatorMatch = esc.created_by_name?.toLowerCase().includes(q);
        if (!clientMatch && !titleMatch && !reasonMatch && !creatorMatch) return false;
      }

      return true;
    });
  }, [escalations, activeTab, severityFilter, search]);

  return (
    <div className="h-full flex flex-col p-6 overflow-y-auto">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-rose-950/20">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className={`text-2xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
                Escalations Command Center
              </h1>
              <p className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Tiered issue resolution: CSM &rarr; Team Lead &rarr; Management
              </p>
            </div>
          </div>
        </div>

        {/* Quick Summary Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/internal-comms')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDark
                ? 'bg-primary-500/15 border-primary-500/30 text-primary-300 hover:bg-primary-500/25'
                : 'bg-primary-50 border-primary-200 text-primary-700 hover:bg-primary-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Internal Comms
          </button>
          {!isManager && counts.pendingTl > 0 && (
            <div className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-semibold flex items-center gap-1.5 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              {counts.pendingTl} Pending TL Review
            </div>
          )}
          {counts.management > 0 && (
            <div className="px-3 py-1 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              {counts.management} Escalated to Management
            </div>
          )}
        </div>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        {/* Tabs */}
        <div className={`p-1 rounded-xl border flex gap-1 ${
          isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-surface-100 border-surface-200'
        }`}>
          {(isManager && !isAdmin
            ? [
                { id: 'All', label: 'All Management', count: counts.all },
                { id: 'Management', label: 'Needs Action', count: counts.management },
                { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
                { id: 'Resolved', label: 'Resolved', count: counts.resolved },
              ]
            : isTeamLead
            ? [
                { id: 'All', label: 'All', count: counts.all },
                { id: 'Pending TL Review', label: 'TL Review', count: counts.pendingTl },
                { id: 'Management', label: 'Escalated to Mgmt', count: counts.management },
                { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
                { id: 'Resolved', label: 'Resolved', count: counts.resolved },
              ]
            : isAdmin
            ? [
                { id: 'All', label: 'All', count: counts.all },
                { id: 'Pending TL Review', label: 'TL Review', count: counts.pendingTl },
                { id: 'Management', label: 'Management', count: counts.management },
                { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
                { id: 'Resolved', label: 'Resolved', count: counts.resolved },
              ]
            : [
                { id: 'All', label: 'All', count: counts.all },
                { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
                { id: 'Resolved', label: 'Resolved', count: counts.resolved },
              ]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? isDark
                    ? 'bg-surface-800 text-white shadow-sm'
                    : 'bg-white text-surface-900 shadow-sm'
                  : isDark
                  ? 'text-surface-400 hover:text-surface-200'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                activeTab === tab.id
                  ? isDark ? 'bg-surface-700 text-surface-300' : 'bg-surface-200 text-surface-700'
                  : isDark ? 'bg-surface-800 text-surface-500' : 'bg-surface-200 text-surface-500'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Severity Filter */}
        <div className="flex items-center gap-2">
          {/* Severity selector */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-medium outline-none cursor-pointer ${
              isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
            }`}
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          {/* Search input */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
            isDark ? 'bg-surface-900 border-surface-700 text-surface-300' : 'bg-white border-surface-300 text-surface-700'
          }`}>
            <Search className="w-3.5 h-3.5 opacity-60" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search escalations..."
              className="bg-transparent text-xs outline-none w-36 sm:w-52"
            />
          </div>
        </div>
      </div>

      {/* Escalation Cards Grid */}
      {loading ? (
        <div className={`text-center py-16 text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Loading escalations...
        </div>
      ) : filteredEscalations.length === 0 ? (
        <div className={`text-center py-20 px-4 rounded-3xl border ${
          isDark ? 'bg-surface-900/30 border-surface-800' : 'bg-surface-50 border-surface-200'
        }`}>
          <div className="w-14 h-14 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h3 className={`text-base font-semibold ${isDark ? 'text-white' : 'text-surface-800'}`}>
            No Escalations Found
          </h3>
          <p className={`text-xs mt-1 max-w-sm mx-auto ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            No escalations matching your selected filter criteria.
          </p>
        </div>
      ) : (
        <div className="space-y-4 max-w-5xl">
          {filteredEscalations.map((esc) => {
            const isResolved = esc.status === 'Resolved' || esc.status === 'Closed';
            const canEscalateToManagement = (isTeamLead || isAdmin) && esc.current_level === 'Team Lead';
            const canAct = (esc.current_level === 'Team Lead' && (isTeamLead || isAdmin)) ||
                           (esc.current_level === 'Management' && (isManager || isAdmin));
            const canEdit = isAdmin || esc.created_by_id === user?.id || (isTeamLead && esc.current_level === 'Team Lead') || (isManager && esc.current_level === 'Management');
            const threadComments = esc.comments || [];
            const isThreadOpen = expandedThreadId === esc.id;

            return (
              <div
                key={esc.id}
                className={`rounded-2xl border p-5 transition-all shadow-sm ${
                  isDark
                    ? isResolved
                      ? 'bg-surface-900/40 border-surface-800 text-surface-300'
                      : 'bg-surface-900/80 border-surface-700 text-white'
                    : isResolved
                    ? 'bg-surface-50 border-surface-200 text-surface-700'
                    : 'bg-white border-surface-300 shadow-surface-200/50'
                }`}
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      {/* Client Link */}
                      <button
                        onClick={() => navigate(`/client/${esc.client_id}`)}
                        className="text-xs font-bold text-primary-400 hover:text-primary-300 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Building className="w-3.5 h-3.5" />
                        {esc.client_name}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </button>

                      <span className="text-surface-600">&bull;</span>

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

                    <h3 className="text-base font-bold tracking-tight">{esc.title}</h3>
                  </div>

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

                {/* Reason */}
                <div
                  className={`p-3.5 rounded-xl text-sm leading-relaxed mb-3 ${
                    isDark ? 'bg-surface-950/60 text-surface-200' : 'bg-surface-100 text-surface-800'
                  }`}
                >
                  <div className={`text-[10px] uppercase font-bold tracking-wider mb-1 ${
                    isDark ? 'text-surface-500' : 'text-surface-500'
                  }`}>
                    Reason for Escalation
                  </div>
                  <p className="whitespace-pre-wrap">{esc.reason}</p>
                </div>

                {/* TL notes if present */}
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
                      Team Lead Assessment
                    </div>
                    <p className="whitespace-pre-wrap">{esc.tl_notes}</p>
                  </div>
                )}

                {/* Resolution notes if present */}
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
                      Resolution
                    </div>
                    <p className="whitespace-pre-wrap">{esc.resolution_notes}</p>
                  </div>
                )}

                {/* Footer and Actions */}
                {/* Metadata footer & Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-surface-800/60 text-xs">
                  <div className={`flex flex-wrap items-center gap-2.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    <span>
                      Raised by: <strong>{esc.created_by_name}</strong>
                    </span>
                    <span>
                      {formatDateTime(esc.created_at)}
                    </span>
                    {esc.edit_history && esc.edit_history.length > 0 && (
                      <button
                        onClick={() => setHistoryModalData(esc)}
                        title="View Edit History"
                        className="px-2 py-0.5 rounded-md font-semibold text-[11px] bg-primary-500/10 hover:bg-primary-500/20 text-primary-400 border border-primary-500/30 flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        <span>Edited ({esc.edit_history.length})</span>
                      </button>
                    )}
                  </div>

                  {/* Actions Header & Workflow */}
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

                    {/* Edit Details */}
                    {canEdit && (
                      <button
                        onClick={() => setEditModalData(esc)}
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
                        {canEscalateToManagement && (
                          <button
                            onClick={() => setEscalateModalData(esc)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Escalate to Management
                          </button>
                        )}

                        {canAct && esc.status !== 'In Progress' && (
                          <button
                            onClick={() => handleStatusChange(esc.id, 'In Progress')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                              isDark
                                ? 'border-surface-600 hover:bg-surface-700 text-surface-200'
                                : 'border-surface-300 hover:bg-surface-100 text-surface-700'
                            }`}
                          >
                            Mark In Progress
                          </button>
                        )}

                        {canAct && (
                          <button
                            onClick={() => setResolvingId(resolvingId === esc.id ? null : esc.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Resolve
                          </button>
                        )}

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
                        onClick={() => handleDelete(esc.id, esc.title)}
                        title="Permanently Delete Escalation (Admin Only)"
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Resolution input drawer */}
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
                        placeholder="Resolution summary..."
                        className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${
                          isDark
                            ? 'bg-surface-900 border-surface-700 text-white focus:border-emerald-500'
                            : 'bg-white border-surface-300 text-surface-900 focus:border-emerald-500'
                        }`}
                      />
                      <button
                        onClick={() => handleStatusChange(esc.id, 'Resolved', resolutionNote)}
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
                    onCommentAdded={(newComment) => handleCommentAdded(esc.id, newComment)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Escalate to Management */}
      <EscalateToManagementModal
        isOpen={Boolean(escalateModalData)}
        onClose={() => setEscalateModalData(null)}
        escalation={escalateModalData}
        onSuccess={loadAllEscalations}
      />

      {/* Modal: Edit Escalation */}
      <EditEscalationModal
        isOpen={Boolean(editModalData)}
        onClose={() => setEditModalData(null)}
        escalation={editModalData}
        onSuccess={loadAllEscalations}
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
