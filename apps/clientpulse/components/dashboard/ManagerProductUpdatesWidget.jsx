'use client';
import { useState, useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { api } from '../../api/client';
import { formatDate } from '../../utils/formatters';
import { Sparkles, ExternalLink, Tag, ChevronRight, Zap, GripVertical, Maximize2 } from 'lucide-react';

export function ManagerProductUpdatesWidget({ dragHandleProps, onResize } = {}) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/product-updates')
      .then(res => {
        setUpdates(Array.isArray(res) ? res : res.updates || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div id="manager_product_updates_widget" className="flex flex-col h-full">
      {/* Header */}
      <div id="manager_product_updates_header" className={`p-4 border-b flex items-center justify-between ${
        isDark ? 'border-surface-700/50' : 'border-surface-200'
      }`}>
        <div className="flex items-center gap-2">
          {dragHandleProps && (
            <div className="flex items-center gap-1">
              <button {...dragHandleProps} className={`cursor-grab active:cursor-grabbing p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Drag to reorder">
                <GripVertical className="w-3.5 h-3.5" />
              </button>
              {onResize && (
                <button onClick={onResize} className={`p-0.5 rounded hover:bg-surface-700/50 transition-colors ${isDark ? 'text-surface-600 hover:text-surface-400' : 'text-surface-300 hover:text-surface-500'}`} title="Resize widget">
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
          <Sparkles className="w-4 h-4 text-primary-400" />
          <span className={`font-bold tracking-wide uppercase text-xs ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Product Releases &amp; Rollouts
          </span>
        </div>

        <button
          onClick={() => navigate('/product-updates')}
          className={`text-[11px] font-bold uppercase flex items-center gap-1 cursor-pointer transition-colors ${
            isDark ? 'text-primary-400 hover:text-primary-300' : 'text-primary-600 hover:text-primary-500'
          }`}
        >
          All Updates <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3 overflow-auto max-h-[300px] custom-scrollbar flex-1">
        {updates.slice(0, 5).map((up) => (
          <div
            key={up.id}
            onClick={() => navigate('/product-updates')}
            className={`p-3 rounded-xl border transition-all cursor-pointer ${
              isDark 
                ? 'bg-surface-800/40 border-surface-700/50 hover:border-primary-500/40' 
                : 'bg-surface-50 border-surface-200 hover:border-primary-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className={`font-semibold text-xs leading-snug line-clamp-1 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                {up.title}
              </span>
              <span className={`text-[10px] font-mono shrink-0 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {formatDate(up.release_date || up.created_at)}
              </span>
            </div>

            <p className={`text-[11px] line-clamp-2 leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
              {up.description}
            </p>

            <div className="flex items-center gap-2 mt-2 pt-1 border-t border-surface-700/20">
              <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                up.category?.includes('BI') || up.category?.includes('TextAI')
                  ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                  : up.category === 'Feature'
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-primary-500/10 text-primary-400 border-primary-500/20'
              }`}>
                {up.category || 'Feature'}
              </span>
              <span className={`text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                Edition: {up.edition || 'Enterprise'}
              </span>
            </div>
          </div>
        ))}
        {updates.length === 0 && (
          <div className="text-center py-8 text-xs opacity-50">
            No product updates currently published.
          </div>
        )}
      </div>
    </div>
  );
}
