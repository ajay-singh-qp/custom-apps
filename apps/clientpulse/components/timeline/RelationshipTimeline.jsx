'use client';
import { useState, useEffect } from 'react';
import { Plus, Calendar, Flag, GitBranch, Mail, Phone, Tag, CheckSquare, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { RichTextEditor } from '../ui/RichTextEditor';
import { Select } from '../ui/Select';
import { formatDate } from '../../utils/formatters';
import { sanitizeHtml } from '../../utils/sanitize';

const EVENT_TYPES = ['Meeting', 'Email', 'Call', 'Ticket', 'Check-In', 'Milestone', 'Note'];

const eventIcons = {
  Milestone: Flag,
  Meeting: Calendar,
  Issue: GitBranch,
  Win: Flag,
  Change: GitBranch,
  Note: Calendar,
  Email: Mail,
  Call: Phone,
  Ticket: Tag,
  'Check-In': CheckSquare,
};

const eventColors = {
  Milestone: 'bg-primary-500',
  Meeting: 'bg-violet-500',
  Issue: 'bg-danger',
  Win: 'bg-healthy',
  Change: 'bg-warning',
  Note: 'bg-surface-500',
  Email: 'bg-blue-500',
  Call: 'bg-teal-500',
  Ticket: 'bg-orange-500',
  'Check-In': 'bg-emerald-500',
};

export function RelationshipTimeline({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const [events, setEvents] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', event_type: 'Milestone', date: '' });
  const [saving, setSaving] = useState(false);

  const fetchEvents = async () => {
    try {
      const data = await api.get(`/clients/${clientId}/timeline`);
      setEvents(Array.isArray(data) ? data : []);
    } catch { setEvents([]); }
  };

  useEffect(() => { fetchEvents(); }, [clientId]);

  const filteredEvents = (Array.isArray(events) ? events : []).filter(e => !e?.title?.startsWith('Invoice'));

  const sortedEvents = [...filteredEvents].sort((a, b) =>
    new Date(b.event_date || b.created_at) - new Date(a.event_date || a.created_at)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        event_type: form.event_type,
        event_date: form.date || new Date().toISOString().split('T')[0],
        remind_me: form.remind_me || false,
      };
      if (form.remind_me && form.reminder_date) {
        payload.reminder_date = new Date(form.reminder_date).toISOString();
      }

      await api.post(`/clients/${clientId}/timeline`, payload);
      setShowForm(false);
      setForm({ title: '', description: '', event_type: 'Milestone', date: '' });
      fetchEvents();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to add event:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="relationship-timeline-wrapper" className="p-6 timeline_main_container">
      <div id="relationship-timeline-header" className="flex items-center justify-between mb-6">
        <h2 id="relationship-timeline-title" className={`text-lg font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Relationship Timeline
        </h2>
        <Button id="relationship-timeline-add-btn" size="sm" icon={Plus} onClick={() => setShowForm(true)}>
          Add Event
        </Button>
      </div>

      {/* Timeline */}
      {sortedEvents.length === 0 ? (
        <p id="relationship-timeline-empty" className={`text-sm py-8 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          No timeline events yet
        </p>
      ) : (
        <div id="relationship-timeline-content" className="relative">
          <div className={`absolute left-4 top-0 bottom-0 w-px ${isDark ? 'bg-surface-700' : 'bg-surface-200'}`} />

          <div id="relationship-timeline-list" className="space-y-6 events_list_container">
            {sortedEvents.map(event => {
              let Icon = eventIcons[event.event_type] || Calendar;
              let dotColor = eventColors[event.event_type] || 'bg-surface-500';

              if (event.event_type === 'Check-In' && event.title?.includes('Missed')) {
                Icon = XCircle;
                dotColor = 'bg-danger';
              }

              return (
                <div key={event.id} className="relative flex gap-4 pl-0 event_item">
                  {/* Dot */}
                  <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${dotColor}`}>
                    <Icon className="w-3.5 h-3.5 text-white" />
                  </div>

                  {/* Content */}
                  <div className={`flex-1 pb-2 ${isDark ? '' : ''}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-medium ${isDark ? 'text-surface-100' : 'text-surface-800'}`}>
                        {event.title}
                      </span>
                      <span className={`text-xs px-1.5 py-0.5 rounded ${isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-100 text-surface-500'}`}>
                        {event.event_type}
                      </span>
                    </div>
                    {event.description && (
                      <div 
                        className={`text-sm mt-1 prose prose-sm max-w-none ${isDark ? 'text-surface-400 prose-invert' : 'text-surface-500'}`}
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(event.description) }}
                      />
                    )}
                    <p className={`text-xs mt-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      {formatDate(event.event_date || event.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Event Modal */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="Add Timeline Event">
        <form id="relationship-timeline-form" onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="relationship-timeline-form-title"
            label="Title *"
            value={form.title}
            onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
            placeholder="Contract signed"
          />
          <RichTextEditor
            label="Description"
            value={form.description}
            onChange={v => setForm(prev => ({ ...prev, description: v }))}
            placeholder="Details..."
            rows={3}
          />
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Event Type"
              value={form.event_type}
              onChange={e => setForm(prev => ({ ...prev, event_type: e.target.value }))}
              options={EVENT_TYPES.map(t => ({value: t, label: t}))}
            />
            <Input
              label="Date"
              type="date"
              value={form.date}
              onChange={e => setForm(prev => ({ ...prev, date: e.target.value }))}
            />
          </div>
          
          <div className="flex flex-col gap-2 pt-2 pb-2">
            <label className={`flex items-center gap-2 text-sm ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              <input
                type="checkbox"
                checked={form.remind_me || false}
                onChange={e => setForm(prev => ({ ...prev, remind_me: e.target.checked }))}
                className="rounded border-surface-300 text-primary-500 focus:ring-primary-500"
              />
              Remind Me
            </label>
            
            {form.remind_me && (
              <Input
                label="Reminder Date"
                type="date"
                value={form.reminder_date || ''}
                onChange={e => setForm(prev => ({ ...prev, reminder_date: e.target.value }))}
              />
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Add Event</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
