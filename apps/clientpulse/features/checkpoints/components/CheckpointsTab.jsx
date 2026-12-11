'use client';
import { formatDate } from '@/utils/formatters';
import React, { useState, useMemo } from 'react';
import { Plus, MapPin, CheckSquare, Target, Calendar, Flag, Sparkles } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useTheme } from '../../../context/ThemeContext';
import { useCheckpoints } from '../hooks/useCheckpoints';
import { INITIAL_FORM_DATA } from '../utils/constants';
import { generateVirtualAnniversaries, filterCheckpoints, generateCalendarQbrSlots } from '../utils/helpers';
import { CheckpointTimeline } from './CheckpointTimeline';
import { CheckpointModal } from './CheckpointModal';
import { StandardCsmChecklist } from './StandardCsmChecklist';

export function CheckpointsTab({ client, onUpdate }) {
  const { isDark } = useTheme();
  const [activeSubTab, setActiveSubTab] = useState('journey'); // 'journey' | 'checklist'
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCheckpoint, setEditingCheckpoint] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));

  const { saveCheckpoint, deleteCheckpoint, error } = useCheckpoints(client, onUpdate);

  const [internalCheckpoints, setInternalCheckpoints] = useState(client?.checkpoints || []);
  const [isLoadingCheckpoints, setIsLoadingCheckpoints] = useState(!client?.checkpoints && !!client?.id);

  React.useEffect(() => {
    if (client?.checkpoints) {
      setInternalCheckpoints(client.checkpoints);
      setIsLoadingCheckpoints(false);
    } else if (client?.id) {
      setIsLoadingCheckpoints(true);
      fetch(`/api/clients/${client.id}/checkpoints`, {
        headers: {
          'Authorization': typeof window !== 'undefined' && localStorage.getItem('auth_token') ? `Bearer ${localStorage.getItem('auth_token')}` : ''
        }
      })
      .then(res => res.json())
      .then(data => {
        setInternalCheckpoints(Array.isArray(data) ? data : []);
      })
      .catch(() => {})
      .finally(() => setIsLoadingCheckpoints(false));
    }
  }, [client?.id, client?.checkpoints]);

  const checkpoints = internalCheckpoints;
  
  const uniqueYears = useMemo(() => {
    const allDates = [
      new Date().getFullYear(),
      client?.csm_assigned_at,
      client?.contract_start,
      client?.renewal_date,
      ...checkpoints.map(c => c.date)
    ].filter(Boolean).map(d => typeof d === 'number' ? d : new Date(d).getFullYear());
    return [...new Set(allDates)].sort((a, b) => b - a);
  }, [client, checkpoints]);

  const virtualAnniversaries = useMemo(() => generateVirtualAnniversaries(client, selectedYear), [client, selectedYear]);
  const calendarQbrSlots = useMemo(() => generateCalendarQbrSlots(client, checkpoints, selectedYear), [client, checkpoints, selectedYear]);
  const baseCheckpoints = useMemo(() => filterCheckpoints(checkpoints, client, selectedYear), [checkpoints, client, selectedYear]);

  const allDisplayCheckpoints = useMemo(() => {
    return [...baseCheckpoints, ...calendarQbrSlots, ...virtualAnniversaries].sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date) - new Date(b.date);
    });
  }, [baseCheckpoints, calendarQbrSlots, virtualAnniversaries]);

  const showCsmAssigned = client?.csm_assigned_at && (selectedYear === 'All' || new Date(client.csm_assigned_at).getFullYear() === Number(selectedYear));
  const showContractStart = client?.contract_start && (selectedYear === 'All' || new Date(client.contract_start).getFullYear() === Number(selectedYear));

  // Milestone Stats
  const completedMilestones = checkpoints.filter(c => c.status === 'Completed').length;
  const totalMilestones = checkpoints.length;

  const handleSave = async (e) => {
    e.preventDefault();
    const success = await saveCheckpoint(formData, editingCheckpoint?.id);
    if (success) {
      setShowAddModal(false);
      setEditingCheckpoint(null);
    }
  };

  const handleDelete = async (id) => {
    await deleteCheckpoint(id);
  };

  const openEdit = (cp) => {
    setFormData({
      type: cp.type,
      name: cp.name,
      status: cp.status,
      date: cp.date ? cp.date.split('T')[0] : '',
      description: cp.description || '',
      meeting_link: cp.meeting_link || '',
      deck_shared: cp.deck_shared || false,
      is_major_milestone: cp.is_major_milestone || false,
      include_in_score: Boolean(client?.is_new_client) ? (cp.include_in_score !== false) : false
    });
    setEditingCheckpoint(cp.is_virtual ? null : cp);
    setShowAddModal(true);
  };

  const handleToggleStatus = async (checkpoint, newStatus) => {
    const targetStatus = newStatus || (checkpoint.status === 'Completed' ? 'Scheduled' : 'Completed');
    const updated = await saveCheckpoint({
      ...checkpoint,
      status: targetStatus,
      deck_shared: targetStatus === 'Completed' && checkpoint.type === 'QBR' ? true : checkpoint.deck_shared
    }, checkpoint.is_virtual ? null : checkpoint.id);

    if (updated) {
      setInternalCheckpoints(prev => prev.map(c => c.id === checkpoint.id ? {
        ...c,
        status: targetStatus,
        deck_shared: targetStatus === 'Completed' && checkpoint.type === 'QBR' ? true : c.deck_shared
      } : c));
      if (onUpdate) onUpdate();
    }
  };

  return (
    <div id="checkpoints-tab-container" className="h-full flex flex-col relative pt-6 px-6 max-w-6xl mx-auto space-y-6">
      
      {/* Top Header & Sub-Nav Switcher */}
      <div className={`p-5 rounded-2xl border ${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-primary-500/10 text-primary-500 font-bold">
                <Target className="w-5 h-5" />
              </span>
              <h2 className="text-xl font-bold tracking-tight">
                {activeSubTab === 'journey' ? 'Customer Journey Road' : 'Standard CSM Operational Checklist'}
              </h2>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                isDark ? 'bg-primary-900/40 text-primary-300 border border-primary-700/40' : 'bg-primary-50 text-primary-700 border border-primary-200'
              }`}>
                {activeSubTab === 'journey' ? `${allDisplayCheckpoints.length} Milestones` : 'Governance Matrix'}
              </span>
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              {activeSubTab === 'journey' 
                ? 'Chronological roadmap of client milestones, kickoff sessions, QBRs, and contract anniversaries.' 
                : 'Lifecycle phase checklist to guide CSM execution from onboarding through renewal.'}
            </p>
          </div>

          {/* Sub-Tab Navigation Toggle */}
          <div className="flex items-center gap-3">
            <div className={`flex rounded-xl p-1 border ${isDark ? 'bg-surface-800 border-surface-700' : 'bg-surface-100 border-surface-200'}`}>
              <button
                onClick={() => setActiveSubTab('journey')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'journey'
                    ? isDark ? 'bg-primary-600 text-white shadow-md' : 'bg-white text-primary-700 shadow-sm'
                    : isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Customer Journey</span>
              </button>

              <button
                onClick={() => setActiveSubTab('checklist')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'checklist'
                    ? isDark ? 'bg-primary-600 text-white shadow-md' : 'bg-white text-primary-700 shadow-sm'
                    : isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>CSM Checklist</span>
              </button>
            </div>

            {activeSubTab === 'journey' && (
              <Button 
                id="checkpoints-add-btn" 
                size="sm" 
                icon={Plus} 
                onClick={() => {
                  setEditingCheckpoint(null);
                  setFormData({ ...INITIAL_FORM_DATA, include_in_score: Boolean(client?.is_new_client) });
                  setShowAddModal(true);
                }}
              >
                Add Milestone
              </Button>
            )}
          </div>

        </div>

        {/* Milestone Stats Bar (Journey Road) */}
        {activeSubTab === 'journey' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t mt-4 border-surface-200 dark:border-surface-800 text-xs">
            <div>
              <span className={`block uppercase font-bold tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Contract Start</span>
              <span className="font-semibold text-surface-800 dark:text-surface-200">
                {client.contract_start ? formatDate(client.contract_start) : 'N/A'}
              </span>
            </div>

            <div>
              <span className={`block uppercase font-bold tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>License Renewal</span>
              <span className="font-semibold text-surface-800 dark:text-surface-200">
                {client.renewal_date ? formatDate(client.renewal_date) : 'N/A'}
              </span>
            </div>

            <div>
              <span className={`block uppercase font-bold tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Completed Points</span>
              <span className="font-semibold text-emerald-500">
                {completedMilestones} of {totalMilestones} Completed
              </span>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className={`block uppercase font-bold tracking-wider ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>Filter Year</span>
                {uniqueYears.length > 0 ? (
                  <select
                    id="checkpoints-year-filter"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className={`mt-0.5 py-0.5 px-2 text-xs rounded border outline-none font-semibold ${
                      isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-surface-50 border-surface-300 text-surface-700'
                    }`}
                  >
                    <option value="All">All Years</option>
                    {uniqueYears.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                ) : (
                  <span className="font-semibold text-surface-500">All</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeSubTab === 'journey' ? (
        <div id="checkpoints-timeline-container" className="flex-1 relative pb-12 overflow-y-auto">
          <CheckpointTimeline 
            client={client}
            displayCheckpoints={allDisplayCheckpoints}
            showCsmAssigned={showCsmAssigned}
            showContractStart={showContractStart}
            isLoading={isLoadingCheckpoints}
            onEdit={openEdit}
            onDelete={handleDelete}
            onToggle={handleToggleStatus}
          />
        </div>
      ) : (
        <div id="checkpoints-checklist-container" className="flex-1 relative pb-12 overflow-y-auto">
          <StandardCsmChecklist 
            client={client}
            isDark={isDark}
            onUpdate={onUpdate}
          />
        </div>
      )}

      {/* Add / Edit Checkpoint Modal */}
      <CheckpointModal 
        isOpen={showAddModal}
        isEditing={!!editingCheckpoint}
        isNewClient={Boolean(client?.is_new_client)}
        formData={formData}
        setFormData={setFormData}
        error={error}
        onClose={() => {
          setShowAddModal(false);
          setEditingCheckpoint(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
}
