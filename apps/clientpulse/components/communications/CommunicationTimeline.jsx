'use client';
import { useState, useEffect } from 'react';
import { Plus, Filter } from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { CommunicationEntry } from './CommunicationEntry';
import { QuickAddComm } from './QuickAddComm';
import { COMMUNICATION_TYPES } from '../../utils/constants';
import { useAlertModal } from '@/context/AlertModalContext';

export function CommunicationTimeline({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const { showConfirm } = useAlertModal();
  const [comms, setComms] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editComm, setEditComm] = useState(null);
  const [filter, setFilter] = useState('All');

  const fetchComms = async () => {
    try {
      const data = await api.get(`/clients/${clientId}/communications`);
      setComms(Array.isArray(data) ? data : []);
    } catch { setComms([]); }
  };

  useEffect(() => { fetchComms(); }, [clientId]);

  const commsList = Array.isArray(comms) ? comms : [];
  const filteredComms = filter === 'All' ? commsList : commsList.filter(c => c.type === filter);
  const sortedComms = [...filteredComms].sort((a, b) =>
    new Date(b.date || b.created_at) - new Date(a.date || a.created_at)
  );

  const handleDelete = async (commId) => {
    const confirmed = await showConfirm({
      title: 'Delete Communication',
      message: 'Are you sure you want to delete this communication entry?',
      confirmText: 'Delete',
      variant: 'error',
    });
    if (!confirmed) return;
    try {
      try {
        await api.delete(`/clients/${clientId}/communications/${commId}`);
      } catch (subErr) {
        // Fallback to top-level endpoint
        await api.delete(`/communications/${commId}`);
      }
      await fetchComms();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to delete communication:', err);
      alert(err.message || 'Failed to delete communication');
    }
  };

  const [summarizingId, setSummarizingId] = useState(null);

  const handleResolveFollowUp = async (commId) => {
    try {
      try {
        await api.put(`/clients/${clientId}/communications/${commId}`, { follow_up_completed: true });
      } catch (subErr) {
        await api.put(`/communications/${commId}`, { follow_up_completed: true });
      }
      await fetchComms();
    } catch (err) {
      console.error('Failed to resolve follow-up:', err);
    }
  };

  const handleSummarize = async (commId) => {
    try {
      setSummarizingId(commId);
      await api.post(`/clients/${clientId}/communications/${commId}/summarize`);
      await fetchComms();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to summarize communication:', err);
      alert(err.message || 'Failed to summarize communication.');
    } finally {
      setSummarizingId(null);
    }
  };

  return (
    <div id="communication-timeline-wrapper" className="p-6 comms_timeline_container">
      {/* Header */}
      <div id="communication-header-section" className="flex items-center justify-between mb-4">
        <h2 id="communication-title" className={`text-lg font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Communications
        </h2>
        <Button id="communication-quick-add-btn" size="sm" icon={Plus} onClick={() => setShowAdd(!showAdd)}>
          Quick Add
        </Button>
      </div>

      {/* Filter */}
      <div id="communication-filters" className="flex gap-1 mb-4 flex-wrap comms_filters_container">
        <FilterButton label="All" active={filter === 'All'} onClick={() => setFilter('All')} isDark={isDark} id="filter-all" />
        {COMMUNICATION_TYPES.map(type => (
          <FilterButton key={type} label={type} active={filter === type} onClick={() => setFilter(type)} isDark={isDark} id={`filter-${type.toLowerCase()}`} />
        ))}
      </div>

      {/* Quick Add */}
      {(showAdd || editComm) && (
        <div id="communication-quick-add-form" className="mb-4 quick_add_comm_container">
          <QuickAddComm
            clientId={clientId}
            initialData={editComm}
            defaultType={filter === 'All' ? 'Email' : filter}
            onSaved={() => { setShowAdd(false); setEditComm(null); fetchComms(); onUpdate?.(); }}
            onCancel={() => { setShowAdd(false); setEditComm(null); }}
          />
        </div>
      )}

      {/* Timeline */}
      <div id="communication-timeline-list-container" className="relative timeline_container">
        {sortedComms.length > 1 && (
          <div className={`absolute left-[15px] top-0 bottom-0 w-px ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />
        )}
        <div id="communication-timeline-list" className="space-y-2 comms_list_container">
          {sortedComms.length === 0 ? (
            <p className={`text-sm py-8 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
              No communications recorded yet
            </p>
          ) : (
            sortedComms.map(comm => (
              <CommunicationEntry 
                key={comm.id} 
                comm={comm} 
                isSummarizing={summarizingId === comm.id}
                onEdit={() => { setEditComm(comm); setShowAdd(false); }}
                onDelete={() => handleDelete(comm.id)}
                onResolveFollowUp={() => handleResolveFollowUp(comm.id)}
                onSummarize={() => handleSummarize(comm.id)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function FilterButton({ label, active, onClick, isDark, id }) {
  return (
    <button
      id={id}
      onClick={onClick}
      className={`
        px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer
        ${active
          ? isDark ? 'bg-primary-600/20 text-primary-400' : 'bg-primary-50 text-primary-600'
          : isDark ? 'text-surface-500 hover:bg-surface-800' : 'text-surface-500 hover:bg-surface-100'
        }
      `}
    >
      {label}
    </button>
  );
}
