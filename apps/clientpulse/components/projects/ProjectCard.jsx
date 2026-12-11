'use client';
import { useTheme } from '../../hooks/useTheme';
import { Calendar, User, Trash2 } from 'lucide-react';
import { formatDateShort } from '../../utils/formatters';
import { PROJECT_COLUMN_COLORS } from '../../utils/constants';
import { sanitizeHtml } from '../../utils/sanitize';

export function ProjectCard({ project, onEdit, onDelete }) {
  const { isDark } = useTheme();

  return (
    <div
      onClick={onEdit}
      className={`
        group rounded-lg p-3 cursor-pointer transition-all duration-150
        border-l-2 hover:scale-[1.01] hover:shadow-md
        ${isDark ? 'bg-surface-800/80 hover:bg-surface-700/80' : 'bg-white hover:bg-white shadow-sm'}
      `}
      style={{ borderLeftColor: PROJECT_COLUMN_COLORS[project.status] || '#64748b' }}
    >
      <div className="flex justify-between items-start mb-1 gap-2">
        <div className={`text-sm font-medium ${isDark ? 'text-surface-100' : 'text-surface-800'}`}>
          {project.name}
        </div>
        {onDelete && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(project);
            }}
            className={`p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-danger/10 hover:text-danger transition-all duration-150 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {project.description && (
        <div 
          className={`text-xs line-clamp-2 mb-2 prose prose-sm max-w-none ${isDark ? 'text-surface-400 prose-invert' : 'text-surface-500'}`}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(project.description) }}
        />
      )}

      {/* Responses */}
      {project.responses_count != null && (
        <div className={`mb-2 text-xs font-medium ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
          {project.responses_count} Responses
        </div>
      )}

      <div className={`flex items-center gap-3 text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
        {project.owner && (
          <span className="flex items-center gap-1">
            <User className="w-3 h-3" />
            {project.owner}
          </span>
        )}
        {project.target_date && (
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDateShort(project.target_date)}
          </span>
        )}
      </div>
    </div>
  );
}
