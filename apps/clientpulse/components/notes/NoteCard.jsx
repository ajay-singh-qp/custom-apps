'use client';
import { useTheme } from '../../hooks/useTheme';
import { relativeTime } from '../../utils/formatters';
import { Trash2 } from 'lucide-react';

export function NoteCard({ note, onEdit, onDelete }) {
  const { isDark } = useTheme();

  const tags = Array.isArray(note.tags)
    ? note.tags
    : (note.tags || '').split(',').map(t => t.trim()).filter(Boolean);

  return (
    <div
      className={`
        rounded-xl p-4 transition-all duration-150 cursor-pointer group relative
        hover:scale-[1.01] hover:shadow-md
        ${isDark ? 'glass-card-dark' : 'glass-card-light'}
      `}
      onClick={onEdit}
    >
      <p className={`text-sm line-clamp-4 whitespace-pre-wrap ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
        {note.content}
      </p>

      {tags.length > 0 && (
        <div className="flex gap-1 flex-wrap mt-3">
          {tags.map(tag => (
            <span
              key={tag}
              className={`px-1.5 py-0.5 text-[10px] rounded ${isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-100 text-surface-500'}`}
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className={`flex items-center justify-between mt-3 text-xs ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
        <span>{relativeTime(note.updated_at || note.created_at)}</span>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className={`opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-danger/20 hover:text-danger cursor-pointer`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
