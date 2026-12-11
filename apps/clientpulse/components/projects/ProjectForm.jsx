'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { RichTextEditor } from '../ui/RichTextEditor';
import { Button } from '../ui/Button';
import { PROJECT_STATUS_OPTIONS } from '../../utils/constants';

export function ProjectForm({ isOpen, onClose, project, clientId, onSaved }) {
  const isEdit = !!project?.id;

  const [form, setForm] = useState({
    name: project?.name || '',
    description: project?.description || '',
    owner: project?.owner || '',
    status: project?.status || 'Active(Published)',
    start_date: project?.start_date?.split('T')[0] || '',
    target_date: project?.target_date?.split('T')[0] || '',
    responses_count: project?.responses_count ?? 0,
    progress: project?.progress ?? 0,
    last_response_date: project?.last_response_date?.split('T')[0] || '',
  });

  useEffect(() => {
    if (project && isOpen) {
      setForm({
        name: project.name || '',
        description: project.description || '',
        owner: project.owner || '',
        status: project.status || 'Active(Published)',
        start_date: project.start_date?.split('T')[0] || '',
        target_date: project.target_date?.split('T')[0] || '',
        responses_count: project.responses_count ?? 0,
        progress: project.progress ?? 0,
        last_response_date: project.last_response_date?.split('T')[0] || '',
      });
    } else if (!isEdit && isOpen) {
      setForm({
        name: '', description: '', owner: '', status: 'Active(Published)',
        start_date: '', target_date: '', responses_count: 0, progress: 0, last_response_date: ''
      });
    }
  }, [project, isOpen, isEdit]);

  const [saving, setSaving] = useState(false);

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    setSaving(true);
    try {
      const payload = {
        ...form,
        responses_count: Number(form.responses_count),
        progress: Number(form.progress),
        start_date: form.start_date || null,
        target_date: form.target_date || null,
        last_response_date: form.last_response_date || null,
      };

      if (isEdit) {
        await api.put(`/projects/${project.id}`, payload);
      } else {
        await api.post(`/clients/${clientId}/projects`, payload);
      }
      onSaved?.();
    } catch (err) {
      console.error('Failed to save project:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? 'Edit Survey' : 'New Survey'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Survey Name *"
          value={form.name}
          onChange={e => handleChange('name', e.target.value)}
          placeholder="Q3 Satisfaction Survey"
        />

        <RichTextEditor
          label="Description"
          value={form.description}
          onChange={v => handleChange('description', v)}
          placeholder="Survey details..."
          rows={3}
        />

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Owner"
            value={form.owner}
            onChange={e => handleChange('owner', e.target.value)}
            placeholder="Jane Doe"
          />
          <Select
            label="Status"
            value={form.status}
            onChange={e => handleChange('status', e.target.value)}
            options={PROJECT_STATUS_OPTIONS}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Start Date"
            type="date"
            value={form.start_date}
            onChange={e => handleChange('start_date', e.target.value)}
          />
          <Input
            label="Target Date"
            type="date"
            value={form.target_date}
            onChange={e => handleChange('target_date', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Responses Collected"
            type="number"
            value={form.responses_count}
            onChange={e => handleChange('responses_count', e.target.value)}
          />
          <Input
            label="Progress (%)"
            type="number"
            min="0"
            max="100"
            value={form.progress}
            onChange={e => handleChange('progress', e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Last Response Date"
            type="date"
            value={form.last_response_date}
            onChange={e => handleChange('last_response_date', e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>
            {isEdit ? 'Save' : 'Create Survey'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
