'use client';
import { formatDate } from '@/utils/formatters';
import { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  Video, 
  ExternalLink, 
  Plus, 
  Trash2, 
  Edit3, 
  Calendar, 
  CheckSquare, 
  Target, 
  Sparkles, 
  AlertCircle,
  X,
  Copy,
  Check
} from 'lucide-react';
import { api } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { useAlertModal } from '@/context/AlertModalContext';

const PHASES = [
  'All Phases',
  'Onboarding & Kickoff',
  'Adoption & Value Realization',
  'Maturity & Governance',
  'Renewal & Growth'
];

export function StandardCsmChecklist({ client, isDark, onUpdate }) {
  const { showConfirm, showAlert } = useAlertModal();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPhase, setSelectedPhase] = useState('All Phases');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const isNewClient = Boolean(client?.is_new_client);

  const [formData, setFormData] = useState({
    task_name: '',
    phase: 'Onboarding & Kickoff',
    description: '',
    due_date: '',
    meeting_link: '',
    include_in_score: isNewClient
  });

  const fetchChecklist = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/clients/${client.id}/checklist`);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load checklist:', err);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (client?.id) {
      fetchChecklist();
    }
  }, [client?.id]);

  // Filter items
  const filteredItems = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    if (selectedPhase === 'All Phases') return safeItems;
    return safeItems.filter(i => i.phase === selectedPhase);
  }, [items, selectedPhase]);

  // Group by Phase
  const groupedPhases = useMemo(() => {
    const map = new Map();
    const phaseOrder = [
      'Onboarding & Kickoff',
      'Adoption & Value Realization',
      'Maturity & Governance',
      'Renewal & Growth'
    ];

    for (const p of phaseOrder) {
      map.set(p, []);
    }

    const safeList = Array.isArray(filteredItems) ? filteredItems : [];
    for (const item of safeList) {
      if (!map.has(item.phase)) {
        map.set(item.phase, []);
      }
      map.get(item.phase).push(item);
    }

    return Array.from(map.entries()).filter(([_, taskList]) => taskList.length > 0);
  }, [filteredItems]);

  // Progress metrics
  const totalCount = items.length;
  const completedCount = items.filter(i => Boolean(i.is_completed)).length;
  const scoreEligibleCount = isNewClient ? items.filter(i => i.include_in_score !== false).length : 0;
  const percentComplete = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Toggle completion
  const handleToggle = async (item) => {
    const nextStatus = !Boolean(item.is_completed);
    // Optimistic UI update
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_completed: nextStatus } : i));

    try {
      const updated = await api.patch(`/clients/${client.id}/checklist/${item.id}`, {
        is_completed: nextStatus
      });
      setItems(prev => prev.map(i => i.id === item.id ? updated : i));
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error('Failed to update checklist item:', err);
      // Revert on error
      setItems(prev => prev.map(i => i.id === item.id ? item : i));
      showAlert?.({
        title: 'Checklist Error',
        message: err.message || 'Could not update checklist item.',
        variant: 'error'
      });
    }
  };

  // Toggle whether item counts toward health score (New Clients only)
  const handleToggleScoreCount = async (item) => {
    if (!isNewClient) return;
    const nextVal = !(item.include_in_score !== false);
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, include_in_score: nextVal } : i));
    try {
      const updated = await api.patch(`/clients/${client.id}/checklist/${item.id}`, {
        include_in_score: nextVal
      });
      setItems(prev => prev.map(i => i.id === item.id ? updated : i));
      if (onUpdate) onUpdate();
    } catch (err) {
      setItems(prev => prev.map(i => i.id === item.id ? item : i));
      showAlert?.({
        title: 'Checklist Error',
        message: err.message || 'Could not update score preference.',
        variant: 'error'
      });
    }
  };

  // Submit Add / Edit
  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const cleanData = {
        ...formData,
        due_date: formData.due_date ? String(formData.due_date).split('T')[0] : null,
        include_in_score: isNewClient ? Boolean(formData.include_in_score) : false
      };
      if (editingItem) {
        const updated = await api.patch(`/clients/${client.id}/checklist/${editingItem.id}`, cleanData);
        setItems(prev => prev.map(i => i.id === editingItem.id ? updated : i));
      } else {
        const created = await api.post(`/clients/${client.id}/checklist`, cleanData);
        setItems(prev => [...prev, created]);
      }
      setShowAddModal(false);
      setEditingItem(null);
      resetForm();
      if (onUpdate) onUpdate();
    } catch (err) {
      showAlert?.({
        title: 'Checklist Error',
        message: err.message || 'Failed to save checklist item',
        variant: 'error'
      });
    }
  };

  const handleDelete = async (itemId) => {
    const confirmed = await showConfirm({ title: 'Delete Checklist Task', message: 'Are you sure you want to delete this checklist task?', confirmText: 'Delete', variant: 'error' });
    if (!confirmed) return;
    try {
      await api.delete(`/clients/${client.id}/checklist/${itemId}`);
      setItems(prev => prev.filter(i => i.id !== itemId));
      if (onUpdate) onUpdate();
    } catch (err) {
      showAlert?.({
        title: 'Checklist Error',
        message: err.message || 'Failed to delete item',
        variant: 'error'
      });
    }
  };

  const resetForm = () => {
    setFormData({
      task_name: '',
      phase: 'Onboarding & Kickoff',
      description: '',
      due_date: '',
      meeting_link: '',
      include_in_score: isNewClient
    });
  };

  const copyLink = (id, link) => {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      
      {/* Progress & Overview Card */}
      <div className={`p-5 rounded-2xl border ${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 rounded-lg bg-primary-500/10 text-primary-500">
                <CheckSquare className="w-5 h-5" />
              </span>
              <h3 className="text-base font-bold">Standard CSM Operational Checklist</h3>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                percentComplete === 100 
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-primary-500/15 text-primary-500 border border-primary-500/20'
              }`}>
                {percentComplete}% Completed ({completedCount}/{totalCount})
              </span>
              <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                isNewClient
                  ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25'
                  : isDark ? 'bg-surface-800 text-surface-400 border-surface-700' : 'bg-surface-100 text-surface-600 border-surface-200'
              }`}>
                {isNewClient ? `New Client · ${scoreEligibleCount}/${totalCount} Included in Score` : 'Established Account · Governance Only'}
              </span>
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              {isNewClient
                ? `Onboarding milestones and operational steps for ${client.name}. Checked boxes marked "Include in Score" contribute directly to the balanced Health Score.`
                : `Established account governance steps for ${client.name}. Checks are tracked for audit purposes and do not inflate Health Score.`}
            </p>
          </div>

          <Button
            size="sm"
            icon={Plus}
            onClick={() => {
              resetForm();
              setEditingItem(null);
              setShowAddModal(true);
            }}
          >
            Add Custom Task
          </Button>
        </div>

        {/* Live Progress Bar */}
        <div className={`w-full h-2 rounded-full overflow-hidden mt-4 ${isDark ? 'bg-surface-800' : 'bg-surface-100'}`}>
          <div 
            className="h-full bg-gradient-to-r from-primary-500 via-teal-500 to-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${percentComplete}%` }}
          />
        </div>

        {/* Phase Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-4 border-t mt-4 border-surface-200 dark:border-surface-800">
          {PHASES.map((ph) => (
            <button
              key={ph}
              onClick={() => setSelectedPhase(ph)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedPhase === ph
                  ? isDark ? 'bg-primary-600 text-white shadow-md' : 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'bg-surface-800/60 text-surface-400 hover:text-surface-200 hover:bg-surface-800' : 'bg-surface-100 text-surface-600 hover:text-surface-900 hover:bg-surface-200'
              }`}
            >
              {ph}
            </button>
          ))}
        </div>
      </div>

      {/* Checklist Items Grouped by Phase */}
      {loading ? (
        <div className="text-center py-12 text-sm text-surface-500">
          Loading CSM checklist...
        </div>
      ) : groupedPhases.length === 0 ? (
        <div className={`p-8 rounded-2xl border text-center ${isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200'}`}>
          <Target className="w-10 h-10 mx-auto text-surface-400 mb-2" />
          <p className="text-sm font-semibold">No tasks found for this phase.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedPhases.map(([phaseName, phaseTasks]) => {
            const phaseCompleted = phaseTasks.filter(t => Boolean(t.is_completed)).length;
            const phaseTotal = phaseTasks.length;

            return (
              <div 
                key={phaseName} 
                className={`rounded-2xl border overflow-hidden transition-all ${
                  isDark ? 'bg-surface-900/40 border-surface-800' : 'bg-white border-surface-200 shadow-sm'
                }`}
              >
                {/* Phase Header */}
                <div className={`px-5 py-3.5 border-b flex items-center justify-between ${
                  isDark ? 'bg-surface-800/40 border-surface-800' : 'bg-surface-50 border-surface-200'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary-500" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-surface-800 dark:text-surface-200">
                      {phaseName}
                    </h4>
                  </div>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    phaseCompleted === phaseTotal 
                      ? 'bg-emerald-500/15 text-emerald-500' 
                      : isDark ? 'bg-surface-700 text-surface-300' : 'bg-surface-200 text-surface-700'
                  }`}>
                    {phaseCompleted} / {phaseTotal} Completed
                  </span>
                </div>

                {/* Tasks List */}
                <div className="divide-y divide-surface-200 dark:divide-surface-800/80">
                  {phaseTasks.map((task) => {
                    const isDone = Boolean(task.is_completed);

                    return (
                      <div 
                        key={task.id}
                        className={`p-4 flex items-start gap-3.5 transition-colors group ${
                          isDone 
                            ? isDark ? 'bg-emerald-500/5' : 'bg-emerald-50/40' 
                            : isDark ? 'hover:bg-surface-800/30' : 'hover:bg-surface-50/80'
                        }`}
                      >
                        {/* Interactive Checkbox */}
                        <button
                          type="button"
                          onClick={() => handleToggle(task)}
                          className="mt-0.5 focus:outline-none flex-shrink-0 cursor-pointer"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 hover:scale-110 transition-transform" />
                          ) : (
                            <Circle className={`w-5 h-5 transition-transform hover:scale-110 ${
                              isDark ? 'text-surface-600 hover:text-primary-400' : 'text-surface-300 hover:text-primary-600'
                            }`} />
                          )}
                        </button>

                        {/* Task Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`text-sm font-semibold transition-all ${
                              isDone ? 'line-through text-surface-400 dark:text-surface-500' : 'text-surface-900 dark:text-surface-100'
                            }`}>
                              {task.task_name}
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              {task.due_date && (
                                <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md ${
                                  isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-600'
                                }`}>
                                  <Calendar className="w-3 h-3" />
                                  Target: {formatDate(task.due_date)}
                                </span>
                              )}

                              {task.completed_at && isDone && (
                                <span className="text-[11px] font-medium text-emerald-500">
                                  ✓ Done {formatDate(task.completed_at)}
                                </span>
                              )}

                              <label
                                onClick={(e) => e.stopPropagation()}
                                title={
                                  isNewClient
                                    ? 'Include this check in the Health Score calculation'
                                    : 'Score weighting applies to new clients only (prevents score inflation on established accounts)'
                                }
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border select-none ${
                                  isNewClient
                                    ? (task.include_in_score !== false
                                        ? isDark ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25 cursor-pointer' : 'bg-cyan-50 text-cyan-700 border-cyan-200 cursor-pointer'
                                        : isDark ? 'bg-surface-800/70 text-surface-400 border-surface-700 cursor-pointer' : 'bg-surface-100 text-surface-500 border-surface-200 cursor-pointer')
                                    : isDark ? 'bg-surface-800/40 text-surface-500 border-surface-800 opacity-60 cursor-not-allowed' : 'bg-surface-50 text-surface-400 border-surface-200 opacity-60 cursor-not-allowed'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={!isNewClient}
                                  checked={isNewClient ? task.include_in_score !== false : false}
                                  onChange={() => handleToggleScoreCount(task)}
                                  className="w-3 h-3 rounded accent-cyan-500 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <span>Include in Score</span>
                              </label>
                            </div>
                          </div>

                          {task.description && (
                            <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                              {task.description}
                            </p>
                          )}

                          {/* Meeting Link Pill */}
                          {task.meeting_link && (
                            <div className="flex items-center gap-2 mt-2">
                              <a
                                href={task.meeting_link.startsWith('http') ? task.meeting_link : `https://${task.meeting_link}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                                  isDark ? 'bg-primary-900/30 text-primary-300 hover:bg-primary-800/40 border border-primary-700/40' : 'bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200'
                                }`}
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span>Join Meeting</span>
                                <ExternalLink className="w-3 h-3 opacity-70" />
                              </a>

                              <button
                                onClick={() => copyLink(task.id, task.meeting_link)}
                                className={`p-1 rounded text-xs transition-colors ${isDark ? 'hover:bg-surface-700 text-surface-400' : 'hover:bg-surface-200 text-surface-500'}`}
                                title="Copy Meeting URL"
                              >
                                {copiedId === task.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => {
                              setEditingItem(task);
                              setFormData({
                                task_name: task.task_name,
                                phase: task.phase,
                                description: task.description || '',
                                due_date: task.due_date ? String(task.due_date).split('T')[0] : '',
                                meeting_link: task.meeting_link || '',
                                include_in_score: isNewClient ? task.include_in_score !== false : false
                              });
                              setShowAddModal(true);
                            }}
                            className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-surface-700 text-surface-400' : 'hover:bg-surface-200 text-surface-600'}`}
                            title="Edit Task"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleDelete(task.id)}
                            className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-rose-500/20 text-rose-400' : 'hover:bg-rose-50 text-rose-600'}`}
                            title="Delete Task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Checklist Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className={`w-full max-w-md rounded-2xl border p-6 space-y-4 shadow-2xl ${
            isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 border-surface-200 dark:border-surface-800">
              <h3 className="text-base font-bold">
                {editingItem ? 'Edit CSM Checklist Task' : 'Add Custom Checklist Task'}
              </h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className={`p-1 rounded-lg ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Lifecycle Phase</label>
                <select
                  value={formData.phase}
                  onChange={(e) => setFormData({ ...formData, phase: e.target.value })}
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-300'
                  }`}
                >
                  <option value="Onboarding & Kickoff">Onboarding & Kickoff (Day 0 - 30)</option>
                  <option value="Adoption & Value Realization">Adoption & Value Realization (Day 31 - 90)</option>
                  <option value="Maturity & Governance">Maturity & Governance (Day 91 - 180)</option>
                  <option value="Renewal & Growth">Renewal & Growth (Day 181 - 365)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Task Title</label>
                <input
                  type="text"
                  value={formData.task_name}
                  onChange={(e) => setFormData({ ...formData, task_name: e.target.value })}
                  placeholder="e.g. Schedule Mid-Term Executive Touchpoint"
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-300'
                  }`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Description / Goal</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  placeholder="Key deliverables and discussion agenda..."
                  className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-300'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Target Due Date</label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider mb-1 text-surface-500">Meeting Link (Optional)</label>
                  <input
                    type="url"
                    value={formData.meeting_link}
                    onChange={(e) => setFormData({ ...formData, meeting_link: e.target.value })}
                    placeholder="https://meet.google.com/..."
                    className={`w-full px-3 py-2 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                      isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-50 border-surface-300'
                    }`}
                  />
                </div>
              </div>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border ${
                  isNewClient
                    ? isDark ? 'bg-surface-800/60 border-surface-700 cursor-pointer' : 'bg-surface-50 border-surface-200 cursor-pointer'
                    : isDark ? 'bg-surface-800/30 border-surface-800 opacity-65 cursor-not-allowed' : 'bg-surface-50 border-surface-200 opacity-65 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!isNewClient}
                  checked={isNewClient ? Boolean(formData.include_in_score) : false}
                  onChange={(e) => setFormData({ ...formData, include_in_score: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded accent-primary-500 cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="text-xs">
                  <div className={`font-semibold ${isDark ? 'text-surface-200' : 'text-surface-800'}`}>
                    Include in Health Score
                  </div>
                  <div className={isDark ? 'text-surface-400' : 'text-surface-500'}>
                    {isNewClient
                      ? 'When checked, completing this task contributes to this new client’s balanced Health Score.'
                      : 'Disabled for established accounts so historical health stays balanced without score inflation.'}
                  </div>
                </div>
              </label>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-surface-200 dark:border-surface-800">
                <Button variant="outline" size="sm" type="button" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit">
                  {editingItem ? 'Save Changes' : 'Create Task'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
