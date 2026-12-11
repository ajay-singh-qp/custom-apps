'use client';
import { useState, useEffect, useContext } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../hooks/useTheme';
import { AppContext } from '../../context/AppContext';
import { api } from '../../api/client';
import { formatDateShort, daysUntil } from '../../utils/formatters';
import { DraftCheckinModal } from '../client/DraftCheckinModal';
import { 
  CheckSquare, 
  Square, 
  Calendar, 
  Clock, 
  Plus, 
  Trash2, 
  ExternalLink, 
  Mail, 
  Sparkles, 
  ListTodo, 
  CheckCircle2, 
  AlertCircle, 
  Edit2, 
  Save, 
  X,
  Filter,
  Check
} from 'lucide-react';

export function TodosModal({ isOpen, onClose, client: initialClient, onUpdated }) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const { clients, refreshAll } = useContext(AppContext);

  // Selected client state
  const [selectedClientId, setSelectedClientId] = useState(initialClient?.id);
  const selectedClient = clients.find(c => c.id === selectedClientId) || initialClient;

  // View Mode: 'client' | 'all'
  const [viewMode, setViewMode] = useState('client');

  // Checklist items
  const [checklist, setChecklist] = useState([]);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'completed'

  // New To-Do State
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [isAddingTask, setIsAddingTask] = useState(false);

  // Next Action Editing
  const [isEditingAction, setIsEditingAction] = useState(false);
  const [actionText, setActionText] = useState(selectedClient?.next_action || '');
  const [actionDueDate, setActionDueDate] = useState(selectedClient?.next_action_due || '');
  const [isSavingAction, setIsSavingAction] = useState(false);

  // Check-In Email Modal Trigger
  const [showCheckinModal, setShowCheckinModal] = useState(false);

  // Sync state when client changes
  useEffect(() => {
    if (initialClient?.id) {
      setSelectedClientId(initialClient.id);
    }
  }, [initialClient?.id]);

  useEffect(() => {
    if (selectedClient) {
      setActionText(selectedClient.next_action || '');
      setActionDueDate(selectedClient.next_action_due || '');
      setIsEditingAction(false);
      fetchChecklist(selectedClient.id);
    }
  }, [selectedClient?.id, selectedClient?.next_action]);

  const fetchChecklist = async (clientId) => {
    if (!clientId) return;
    setLoadingChecklist(true);
    try {
      const data = await api.get(`/clients/${clientId}/checklist`);
      setChecklist(data || []);
    } catch (err) {
      console.error('Failed to load checklist:', err);
    } finally {
      setLoadingChecklist(false);
    }
  };

  // Toggle Checklist Task Completion
  const handleToggleTask = async (task) => {
    const nextCompleted = task.is_completed ? 0 : 1;
    // Optimistic UI update
    setChecklist(prev => prev.map(t => t.id === task.id ? { ...t, is_completed: nextCompleted } : t));

    try {
      await api.patch(`/clients/${selectedClient.id}/checklist/${task.id}`, {
        is_completed: nextCompleted
      });
      fetchChecklist(selectedClient.id);
      if (onUpdated) onUpdated();
    } catch (err) {
      console.error('Failed to update task:', err);
      // Revert on error
      fetchChecklist(selectedClient.id);
    }
  };

  // Delete Checklist Task
  const handleDeleteTask = async (taskId) => {
    try {
      await api.delete(`/clients/${selectedClient.id}/checklist/${taskId}`);
      setChecklist(prev => prev.filter(t => t.id !== taskId));
      if (onUpdated) onUpdated();
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  // Add New Checklist Task
  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || isAddingTask) return;

    setIsAddingTask(true);
    try {
      const payload = {
        task_name: newTaskTitle.trim(),
        due_date: newTaskDueDate || null,
        phase: 'Adoption & Value Realization'
      };
      await api.post(`/clients/${selectedClient.id}/checklist`, payload);
      setNewTaskTitle('');
      setNewTaskDueDate('');
      fetchChecklist(selectedClient.id);
      if (onUpdated) onUpdated();
    } catch (err) {
      console.error('Failed to add task:', err);
    } finally {
      setIsAddingTask(false);
    }
  };

  // Complete Primary Next Action
  const handleCompletePrimaryAction = async () => {
    try {
      await api.patch(`/clients/${selectedClient.id}`, {
        next_action: null,
        next_action_due: null
      });
      setActionText('');
      if (onUpdated) onUpdated();
      if (refreshAll) refreshAll();
    } catch (err) {
      console.error('Failed to complete next action:', err);
    }
  };

  // Save Primary Next Action Edits
  const handleSavePrimaryAction = async () => {
    setIsSavingAction(true);
    try {
      await api.patch(`/clients/${selectedClient.id}`, {
        next_action: actionText.trim() || null,
        next_action_due: actionDueDate || null
      });
      setIsEditingAction(false);
      if (onUpdated) onUpdated();
      if (refreshAll) refreshAll();
    } catch (err) {
      console.error('Failed to save next action:', err);
    } finally {
      setIsSavingAction(false);
    }
  };

  // Clients with upcoming actions for quick switching
  const clientsWithActions = clients.filter(c => c.next_action);

  // Filtered Checklist
  const filteredChecklist = checklist.filter(task => {
    if (filter === 'pending') return !task.is_completed;
    if (filter === 'completed') return task.is_completed;
    return true;
  });

  const completedCount = checklist.filter(t => t.is_completed).length;
  const progressPercent = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Action Items & To-Dos"
        maxWidth="max-w-3xl"
        noBodyScroll={true}
      >
        {/* 1. Header Control Bar */}
        <div className={`px-6 py-3.5 border-b shrink-0 flex flex-wrap items-center justify-between gap-3 ${
          isDark ? 'bg-surface-850 border-surface-700' : 'bg-surface-50 border-surface-200'
        }`}>
          {/* Mode Switcher */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-200/60 dark:bg-surface-900 border border-surface-300/40 dark:border-surface-750">
            <button
              onClick={() => setViewMode('client')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'client'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Client Tasks
            </button>
            <button
              onClick={() => setViewMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <ListTodo className="w-3.5 h-3.5" />
              All Portfolio To-Dos ({clientsWithActions.length})
            </button>
          </div>

          {/* Client Selector (when in Client Mode) */}
          {viewMode === 'client' && (
            <div className="flex items-center gap-2 text-xs">
              <span className={`font-semibold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Client:</span>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(Number(e.target.value))}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold outline-none cursor-pointer max-w-[220px] truncate ${
                  isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                }`}
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.next_action ? '• [Action]' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 2. Scrollable Modal Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 custom-scrollbar space-y-5">
          
          {/* VIEW MODE: ALL PORTFOLIO UPCOMING ACTIONS */}
          {viewMode === 'all' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  Upcoming Actions Across All Accounts ({clientsWithActions.length})
                </h4>
                <span className={`text-[11px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                  Click any item to view details
                </span>
              </div>

              {clientsWithActions.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
                  <p className={`text-sm font-semibold ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                    All caught up! No pending upcoming actions across your accounts.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {clientsWithActions.map(c => {
                    const daysLeft = c.next_action_due ? daysUntil(c.next_action_due) : null;
                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-all ${
                          isDark ? 'bg-surface-900/80 border-surface-750 hover:border-surface-650' : 'bg-white border-surface-200 hover:border-surface-300'
                        }`}
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <button
                            onClick={async () => {
                              await api.patch(`/clients/${c.id}`, { next_action: null, next_action_due: null });
                              if (onUpdated) onUpdated();
                              if (refreshAll) refreshAll();
                            }}
                            className="mt-0.5 text-surface-400 hover:text-emerald-500 transition-colors cursor-pointer"
                            title="Mark as done"
                          >
                            <Square className="w-4 h-4" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-semibold leading-relaxed ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                              {c.next_action}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[11px] font-bold text-primary-500">{c.name}</span>
                              {c.next_action_due && formatDateShort(c.next_action_due) !== '—' && (
                                <>
                                  <span className={`text-[10px] ${isDark ? 'text-surface-600' : 'text-surface-400'}`}>•</span>
                                  <span className={`text-[11px] flex items-center gap-1 ${
                                    daysLeft !== null && daysLeft <= 0 ? 'text-red-500 font-bold' : daysLeft !== null && daysLeft <= 3 ? 'text-amber-500 font-bold' : isDark ? 'text-surface-400' : 'text-surface-500'
                                  }`}>
                                    <Clock className="w-3 h-3" />
                                    {formatDateShort(c.next_action_due)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setSelectedClientId(c.id);
                              setViewMode('client');
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              isDark ? 'bg-surface-800 border-surface-700 text-surface-300 hover:text-white' : 'bg-surface-100 border-surface-200 text-surface-700 hover:bg-surface-200'
                            }`}
                          >
                            Manage Tasks
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* VIEW MODE: CLIENT-SPECIFIC TO-DOS */
            <div className="space-y-5">
              
              {/* PRIMARY NEXT ACTION CARD */}
              <div className={`p-4 rounded-2xl border ${
                isDark ? 'bg-gradient-to-r from-surface-850 to-primary-950/20 border-surface-700' : 'bg-gradient-to-r from-primary-50/70 to-surface-50 border-primary-100'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-primary-500 animate-pulse" />
                    <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-primary-400' : 'text-primary-700'}`}>
                      Active Primary Action
                    </span>
                  </div>

                  {!isEditingAction && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setIsEditingAction(true)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer text-xs flex items-center gap-1 ${
                          isDark ? 'text-surface-400 hover:text-white hover:bg-surface-800' : 'text-surface-600 hover:text-surface-900 hover:bg-white'
                        }`}
                        title="Edit action"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span className="text-[11px]">Edit</span>
                      </button>
                    </div>
                  )}
                </div>

                {isEditingAction ? (
                  <div className="space-y-3 pt-1">
                    <textarea
                      rows={2}
                      value={actionText}
                      onChange={(e) => setActionText(e.target.value)}
                      placeholder="Enter client next action..."
                      className={`w-full p-2.5 rounded-xl border text-xs font-medium outline-none transition-all ${
                        isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
                        <span className={`text-[11px] font-semibold ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Target Due:</span>
                        <input
                          type="date"
                          value={actionDueDate}
                          onChange={(e) => setActionDueDate(e.target.value)}
                          className={`px-2 py-1 rounded-lg border text-xs outline-none ${
                            isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                          }`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setIsEditingAction(false);
                            setActionText(selectedClient?.next_action || '');
                          }}
                          className="text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          icon={Save}
                          loading={isSavingAction}
                          onClick={handleSavePrimaryAction}
                          className="text-xs bg-primary-600 text-white"
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    {selectedClient?.next_action ? (
                      <div className="space-y-3">
                        <p className={`text-sm font-semibold leading-relaxed ${isDark ? 'text-white' : 'text-surface-900'}`}>
                          {selectedClient.next_action}
                        </p>
                        
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-200 dark:border-surface-750">
                          <div className="flex items-center gap-2 text-xs">
                            <Clock className={`w-3.5 h-3.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`} />
                            <span className={`text-[11px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                              Target Due: <strong>{selectedClient.next_action_due ? formatDateShort(selectedClient.next_action_due) : 'Unscheduled'}</strong>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              icon={Mail}
                              onClick={() => setShowCheckinModal(true)}
                              className="text-xs h-8"
                            >
                              Draft Check-In
                            </Button>
                            <Button
                              size="sm"
                              icon={Check}
                              onClick={handleCompletePrimaryAction}
                              className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                            >
                              Mark Completed
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 text-xs flex items-center justify-between">
                        <span className={`italic ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          No active next action assigned for this client.
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={Plus}
                          onClick={() => setIsEditingAction(true)}
                          className="text-xs h-7"
                        >
                          Set Action
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* CHECKLIST & TO-DOS SECTION */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-primary-500" />
                    <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                      Client Tasks & Milestones
                    </h4>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      isDark ? 'bg-surface-800 text-surface-300' : 'bg-surface-200 text-surface-700'
                    }`}>
                      {completedCount} / {checklist.length} ({progressPercent}%)
                    </span>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1 text-xs">
                    <button
                      onClick={() => setFilter('all')}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        filter === 'all'
                          ? 'bg-primary-600 text-white'
                          : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
                      }`}
                    >
                      All
                    </button>
                    <button
                      onClick={() => setFilter('pending')}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        filter === 'pending'
                          ? 'bg-primary-600 text-white'
                          : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
                      }`}
                    >
                      Pending ({checklist.length - completedCount})
                    </button>
                    <button
                      onClick={() => setFilter('completed')}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        filter === 'completed'
                          ? 'bg-primary-600 text-white'
                          : isDark ? 'text-surface-400 hover:text-white' : 'text-surface-600 hover:text-surface-900'
                      }`}
                    >
                      Completed ({completedCount})
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-surface-800' : 'bg-surface-200'}`}>
                  <div 
                    className="h-full bg-emerald-500 transition-all duration-300 rounded-full" 
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Add New Task Form */}
                <form onSubmit={handleAddTask} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add a new to-do or milestone for this client..."
                    className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none transition-colors ${
                      isDark 
                        ? 'bg-surface-900 border-surface-700 text-white placeholder-surface-500 focus:border-primary-500' 
                        : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500'
                    }`}
                  />
                  <input
                    type="date"
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                    className={`px-2.5 py-2 rounded-xl border text-xs outline-none ${
                      isDark ? 'bg-surface-900 border-surface-700 text-white' : 'bg-white border-surface-300 text-surface-900'
                    }`}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    icon={Plus}
                    disabled={!newTaskTitle.trim() || isAddingTask}
                    className="text-xs whitespace-nowrap bg-primary-600 text-white"
                  >
                    Add To-Do
                  </Button>
                </form>

                {/* Tasks List */}
                {loadingChecklist ? (
                  <div className="py-8 text-center text-xs text-surface-400">Loading checklist tasks...</div>
                ) : filteredChecklist.length === 0 ? (
                  <p className={`text-xs py-6 text-center italic ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                    No {filter !== 'all' ? filter : ''} tasks found for this client.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredChecklist.map(task => (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-3 transition-colors ${
                          task.is_completed
                            ? isDark ? 'bg-surface-900/40 border-surface-800 opacity-60' : 'bg-surface-50 border-surface-200 opacity-70'
                            : isDark ? 'bg-surface-900 border-surface-750' : 'bg-white border-surface-200'
                        }`}
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            className="mt-0.5 text-primary-500 hover:text-emerald-500 transition-colors cursor-pointer"
                          >
                            {task.is_completed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Square className="w-4 h-4 text-surface-400 hover:text-primary-500" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <span className={`text-xs font-medium leading-relaxed block ${
                              task.is_completed ? 'line-through text-surface-400' : isDark ? 'text-surface-200' : 'text-surface-800'
                            }`}>
                              {task.task_name}
                            </span>
                            {task.description && (
                              <p className={`text-[11px] mt-0.5 line-clamp-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                                {task.description}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                              <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                                isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-600'
                              }`}>
                                {task.phase}
                              </span>
                              {task.due_date && (
                                <span className={`text-[10px] flex items-center gap-1 ${
                                  task.is_completed ? 'text-surface-400' : 'text-primary-500 font-medium'
                                }`}>
                                  <Clock className="w-2.5 h-2.5" />
                                  {formatDateShort(task.due_date)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeleteTask(task.id)}
                          className={`p-1 rounded opacity-40 hover:opacity-100 hover:text-red-500 transition-all ${
                            isDark ? 'text-surface-400' : 'text-surface-500'
                          }`}
                          title="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

              </div>

            </div>
          )}

        </div>

        {/* 3. Pinned Footer */}
        <div className={`px-6 py-3 border-t shrink-0 flex items-center justify-between ${
          isDark ? 'bg-surface-850 border-surface-700' : 'bg-surface-50 border-surface-200'
        }`}>
          {selectedClient && viewMode === 'client' ? (
            <button
              onClick={() => {
                onClose();
                navigate(`/client/${selectedClient.id}`);
              }}
              className="text-xs font-semibold text-primary-500 hover:underline flex items-center gap-1 cursor-pointer"
            >
              Open Client Full Profile
              <ExternalLink className="w-3 h-3" />
            </button>
          ) : (
            <div />
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            className="text-xs"
          >
            Close
          </Button>
        </div>

      </Modal>

      {/* Embedded Draft Checkin Modal */}
      {showCheckinModal && selectedClient && (
        <DraftCheckinModal
          isOpen={showCheckinModal}
          onClose={() => setShowCheckinModal(false)}
          client={selectedClient}
        />
      )}
    </>
  );
}
