'use client';
import { useState, useEffect, useMemo } from 'react';
import { Plus, Search, X, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { NoteCard } from './NoteCard';
import { NoteForm } from './NoteForm';

export function NotesList({ clientId, onUpdate }) {
  const { isDark } = useTheme();
  const [notes, setNotes] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editNote, setEditNote] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState(null);

  const fetchNotes = async () => {
    try {
      const data = await api.get(`/clients/${clientId}/notes`);
      setNotes(Array.isArray(data) ? data : []);
    } catch { setNotes([]); }
  };

  useEffect(() => { fetchNotes(); }, [clientId]);

  const allTags = useMemo(() => {
    const tags = new Set();
    notes.forEach(n => {
      if (n.tags) {
        (Array.isArray(n.tags) ? n.tags : n.tags.split(',')).forEach(t => {
          const trimmed = t.trim();
          if (trimmed) tags.add(trimmed);
        });
      }
    });
    return Array.from(tags);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    let result = notes;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(n => n.content?.toLowerCase().includes(q));
    }
    if (selectedTag) {
      result = result.filter(n => {
        const tags = Array.isArray(n.tags) ? n.tags : (n.tags || '').split(',').map(t => t.trim());
        return tags.includes(selectedTag);
      });
    }
    return result;
  }, [notes, search, selectedTag]);

  const handleDelete = async (noteId) => {
    try {
      await api.delete(`/notes/${noteId}`);
      fetchNotes();
      onUpdate?.();
    } catch (err) {
      console.error('Failed to delete note:', err);
    }
  };

  return (
    <div className="p-6 notes_list_container">
      <div className="flex items-center justify-between mb-4">
        <h2 className={`text-lg font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Notes
        </h2>
        <Button size="sm" icon={Plus} onClick={() => { setEditNote(null); setShowForm(true); }}>
          Add Note
        </Button>
      </div>

      {/* Search and Tags */}
      <div className="space-y-3 mb-4 notes_filters_container">
        <div className="relative search_input_container">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search notes..."
            className={`
              w-full pl-10 pr-3 py-2 rounded-lg text-sm border outline-none
              ${isDark
                ? 'bg-surface-800/80 border-surface-700 text-surface-100 placeholder-surface-500'
                : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400'
              }
            `}
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex gap-1.5 flex-wrap tags_container">
            {allTags.map(tag => (
              <button
                key={tag}
                onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                className={`
                  px-2 py-0.5 text-xs rounded-md transition-colors cursor-pointer
                  ${selectedTag === tag
                    ? 'bg-primary-600/20 text-primary-400 border border-primary-500/30'
                    : isDark
                      ? 'bg-surface-800 text-surface-400 border border-surface-700 hover:border-surface-600'
                      : 'bg-surface-100 text-surface-500 border border-surface-200 hover:border-surface-300'
                  }
                `}
              >
                #{tag}
              </button>
            ))}
            {selectedTag && (
              <button
                onClick={() => setSelectedTag(null)}
                className={`px-1.5 py-0.5 text-xs rounded-md cursor-pointer ${isDark ? 'text-surface-500 hover:text-surface-300' : 'text-surface-400 hover:text-surface-600'}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <p className={`text-sm py-8 text-center ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          No notes yet
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 notes_grid">
          {filteredNotes.map(note => (
            <NoteCard
              key={note.id}
              note={note}
              onEdit={() => { setEditNote(note); setShowForm(true); }}
              onDelete={() => handleDelete(note.id)}
            />
          ))}
        </div>
      )}

      <NoteForm
        isOpen={showForm}
        onClose={() => { setShowForm(false); setEditNote(null); }}
        note={editNote}
        clientId={clientId}
        onSaved={() => { setShowForm(false); setEditNote(null); fetchNotes(); onUpdate?.(); }}
      />
    </div>
  );
}
