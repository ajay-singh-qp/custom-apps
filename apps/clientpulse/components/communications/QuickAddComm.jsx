'use client';
import { useState } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { COMMUNICATION_TYPES } from '../../utils/constants';
import { Send } from 'lucide-react';

export function QuickAddComm({ clientId, onSaved, onCancel, initialData, defaultType = 'Email' }) {
  const { isDark } = useTheme();
  const [form, setForm] = useState(initialData ? {
    type: initialData.type,
    summary: initialData.summary,
    features_of_interest: initialData.features_of_interest || '',
    follow_up_required: initialData.follow_up_required,
    date: initialData.date 
      ? new Date(initialData.date).toISOString().slice(0, 16) 
      : new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  } : {
    type: defaultType,
    summary: '',
    features_of_interest: '',
    follow_up_required: false,
    date: new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.summary.trim()) return;

    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.type === 'Internal Note' && !initialData?.id) {
        payload.date = new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
      if (initialData?.id) {
        await api.put(`/clients/${clientId}/communications/${initialData.id}`, payload);
      } else {
        await api.post(`/clients/${clientId}/communications`, payload);
      }
      onSaved?.();
    } catch (err) {
      console.error('Failed to add communication:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSubmit();
    }
  };

  return (
    <div className={`rounded-xl p-4 ${isDark ? 'glass-card-dark' : 'glass-card-light'}`}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex gap-3">
          <div className="w-36">
            <Select
              value={form.type}
              onChange={e => setForm(prev => ({ ...prev, type: e.target.value }))}
              options={COMMUNICATION_TYPES}
            />
          </div>
          {form.type !== 'Internal Note' && (
            <input
              type="datetime-local"
              value={form.date}
              onChange={e => setForm(prev => ({ ...prev, date: e.target.value }))}
              className={`
                rounded-lg text-sm px-3 py-2 border outline-none
                ${isDark
                  ? 'bg-surface-800/80 border-surface-700 text-surface-100'
                  : 'bg-white border-surface-300 text-surface-900'
                }
              `}
            />
          )}
        </div>

        <textarea
          value={form.summary}
          onChange={e => setForm(prev => ({ ...prev, summary: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="What happened? (Ctrl+Enter to save)"
          rows={2}
          autoFocus
          className={`
            w-full rounded-lg text-sm px-3 py-2.5 resize-none border outline-none
            ${isDark
              ? 'bg-surface-800/80 border-surface-700 text-surface-100 placeholder-surface-500'
              : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400'
            }
          `}
        />

        <input
          type="text"
          value={form.features_of_interest || ''}
          onChange={e => setForm(prev => ({ ...prev, features_of_interest: e.target.value }))}
          placeholder="Features of interest or need (e.g. BI Dashboards, SSO)"
          className={`
            w-full rounded-lg text-sm px-3 py-2 border outline-none
            ${isDark
              ? 'bg-surface-800/80 border-surface-700 text-surface-100 placeholder-surface-500'
              : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400'
            }
          `}
        />

        <div className="flex items-center justify-between">
          <label className={`flex items-center gap-2 text-sm cursor-pointer ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
            <input
              type="checkbox"
              checked={form.follow_up_required}
              onChange={e => setForm(prev => ({ ...prev, follow_up_required: e.target.checked }))}
              className="rounded border-surface-500 accent-primary-500"
            />
            Follow-up required
          </label>

          <div className="flex gap-2">
            <Button variant="ghost" size="sm" type="button" onClick={onCancel}>Cancel</Button>
            <Button size="sm" type="submit" loading={saving} icon={Send}>Save</Button>
          </div>
        </div>
      </form>
    </div>
  );
}
