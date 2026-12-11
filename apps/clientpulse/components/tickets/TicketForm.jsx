'use client';
import { useState } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';

export function TicketForm({ clientId, initialData, onSaved, onCancel }) {
  const { isDark } = useTheme();
  const [form, setForm] = useState(initialData ? {
    title: initialData.title || '',
    description: initialData.description || '',
    status: initialData.status || 'Open',
    priority: initialData.priority || 'Medium',
    ticket_type: initialData.ticket_type || 'Bug',
    client_reply: initialData.client_reply || '',
    eta: initialData.eta || '',
    reminder_enabled: initialData.reminder_enabled ?? true
  } : {
    title: '',
    description: '',
    status: 'Open',
    priority: 'Medium',
    ticket_type: 'Bug',
    client_reply: '',
    eta: '',
    reminder_enabled: true
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    
    setSaving(true);
    try {
      const payload = { ...form };
      if (!payload.eta) {
        payload.eta = null;
      }

      if (initialData?.id) {
        await api.put(`/tickets/${initialData.id}`, payload);
      } else {
        await api.post(`/clients/${clientId}/tickets`, payload);
      }
      onSaved?.();
    } catch (err) {
      console.error('Failed to save ticket:', err);
    } finally {
      setSaving(false);
    }
  };

  const inputClass = `w-full rounded-lg text-sm px-3 py-2 border outline-none transition-colors ${
    isDark 
      ? 'bg-surface-800/80 border-surface-700 text-surface-100 placeholder-surface-500' 
      : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400'
  }`;

  return (
    <div className={`p-5 rounded-xl border ${isDark ? 'bg-surface-800/30 border-surface-800' : 'bg-surface-50 border-surface-200'}`}>
      <h3 className={`text-base font-semibold mb-4 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
        {initialData ? 'Edit Ticket' : 'New Ticket'}
      </h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Title</label>
          <input
            type="text"
            required
            value={form.title}
            onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
            className={inputClass}
            placeholder="E.g., SSO Login Failing"
          />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Type</label>
            <Select
              value={form.ticket_type}
              onChange={e => setForm(prev => ({ ...prev, ticket_type: e.target.value }))}
              options={['Bug', 'Support', 'Feature Request']}
            />
          </div>
          <div>
            <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Priority</label>
            <Select
              value={form.priority}
              onChange={e => setForm(prev => ({ ...prev, priority: e.target.value }))}
              options={['Low', 'Medium', 'High', 'Critical']}
            />
          </div>
          <div>
            <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Status</label>
            <Select
              value={form.status}
              onChange={e => setForm(prev => ({ ...prev, status: e.target.value }))}
              options={['Open', 'In Progress', 'Resolved', 'Closed']}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>ETA</label>
            <input
              type="date"
              value={form.eta}
              onChange={e => setForm(prev => ({ ...prev, eta: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex items-center">
            <label className={`flex items-center gap-2 mt-5 cursor-pointer text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              <input
                type="checkbox"
                checked={form.reminder_enabled}
                onChange={e => setForm(prev => ({ ...prev, reminder_enabled: e.target.checked }))}
                className="w-4 h-4 rounded accent-primary-500"
              />
              Enable Weekly/ETA Reminders
            </label>
          </div>
        </div>

        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Description</label>
          <textarea
            value={form.description}
            onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
            className={`${inputClass} min-h-[80px] resize-y`}
            placeholder="Details about the issue..."
          />
        </div>
        
        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>Client Reply (AI Context)</label>
          <textarea
            value={form.client_reply}
            onChange={e => setForm(prev => ({ ...prev, client_reply: e.target.value }))}
            className={`${inputClass} min-h-[60px] resize-y`}
            placeholder="Paste the client's recent reply here..."
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" type="button" onClick={onCancel}>Cancel</Button>
          <Button size="sm" type="submit" loading={saving}>Save Ticket</Button>
        </div>
      </form>
    </div>
  );
}
