'use client';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { Modal } from '../ui/Modal';
import { RichTextEditor } from '../ui/RichTextEditor';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export function NoteForm({ isOpen, onClose, note, clientId, onSaved }) {
  const isEdit = !!note?.id;

  const tagsStr = note?.tags
    ? (Array.isArray(note.tags) ? note.tags.join(', ') : note.tags)
    : '';

  const [form, setForm] = useState({
    content: note?.content || '',
    tags: tagsStr,
  });

  useEffect(() => {
    if (isOpen) {
      if (note) {
        setForm({
          content: note.content || '',
          tags: note.tags ? (Array.isArray(note.tags) ? note.tags.join(', ') : note.tags) : ''
        });
      } else {
        setForm({ content: '', tags: '' });
      }
    }
  }, [note, isOpen]);

  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.content.trim()) return;

    setSaving(true);
    try {
      const payload = {
        content: form.content,
        tags: form.tags,
      };

      if (isEdit) {
        await api.put(`/notes/${note.id}`, payload);
      } else {
        await api.post(`/clients/${clientId}/notes`, payload);
      }
      onSaved?.();
    } catch (err) {
      console.error('Failed to save note:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? 'Edit Note' : 'New Note'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <RichTextEditor
          label="Content *"
          value={form.content}
          onChange={v => setForm(prev => ({ ...prev, content: v }))}
          placeholder="Write your note..."
          rows={6}
        />
        <Input
          label="Tags (comma-separated)"
          value={form.tags}
          onChange={e => setForm(prev => ({ ...prev, tags: e.target.value }))}
          placeholder="strategy, feedback, technical"
        />
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>
            {isEdit ? 'Save Note' : 'Create Note'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
