'use client';
import { useState, useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../context/ToastContext';
import { Sun, Moon, Monitor, Palette, Check, Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';

const ACCENT_PALETTES = [
  { id: 'violet', name: 'Classic Violet', primary: '#8b5cf6', ring: 'ring-violet-500', bg: 'bg-violet-500', desc: 'Standard QuestionPro Enterprise brand palette' },
  { id: 'indigo', name: 'Ocean Indigo', primary: '#6366f1', ring: 'ring-indigo-500', bg: 'bg-indigo-500', desc: 'Deep financial & analytics focused theme' },
  { id: 'emerald', name: 'Emerald Retention', primary: '#10b981', ring: 'ring-emerald-500', bg: 'bg-emerald-500', desc: 'Growth, health and high-retention focus' },
  { id: 'slate', name: 'Enterprise Slate', primary: '#64748b', ring: 'ring-slate-500', bg: 'bg-slate-500', desc: 'Neutral, ultra-crisp corporate styling' },
  { id: 'rose', name: 'Royal Crimson', primary: '#f43f5e', ring: 'ring-rose-500', bg: 'bg-rose-500', desc: 'High-contrast executive management theme' },
];

export function AdminThemeCustomizer() {
  const { isDark, toggleTheme, accent, setAccent } = useTheme();
  const { showToast } = useToast();
  const [selectedAccent, setSelectedAccent] = useState(accent || 'violet');

  useEffect(() => {
    if (accent) setSelectedAccent(accent);
  }, [accent]);

  const handleApplyAccent = (paletteId) => {
    setSelectedAccent(paletteId);
    if (setAccent) setAccent(paletteId);
    try {
      localStorage.setItem('clientpulse_accent_palette', paletteId);
      document.documentElement.setAttribute('data-accent', paletteId);
      showToast?.({
        title: 'Theme Palette Applied',
        message: `Accent theme updated to ${ACCENT_PALETTES.find(p => p.id === paletteId)?.name}.`,
        variant: 'success'
      });
    } catch {}
  };

  return (
    <div id="admin_theme_customizer_panel" className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h2 id="admin_theme_title" className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
          Platform Theme &amp; Visual Customizer
        </h2>
        <p id="admin_theme_subtitle" className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Personalize interface contrast, appearance modes, and enterprise brand accents across the application.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className={`p-5 rounded-2xl border space-y-4 ${
        isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
          Display Mode
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            id="admin_theme_mode_dark"
            onClick={() => !isDark && toggleTheme()}
            className={`p-4 rounded-xl border flex items-center gap-3.5 cursor-pointer transition-all ${
              isDark 
                ? 'bg-surface-800/80 border-primary-500 shadow-md ring-1 ring-primary-500/30' 
                : 'bg-surface-100/50 border-surface-200 hover:border-surface-300'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-surface-900 text-violet-400 flex items-center justify-center border border-surface-700 shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-white">Dark Mode</span>
                {isDark && <Check className="w-4 h-4 text-primary-400" />}
              </div>
              <p className="text-xs text-surface-400 mt-0.5">
                Optimized high-contrast dark palette for extended CSM operations.
              </p>
            </div>
          </div>

          <div
            id="admin_theme_mode_light"
            onClick={() => isDark && toggleTheme()}
            className={`p-4 rounded-xl border flex items-center gap-3.5 cursor-pointer transition-all ${
              !isDark 
                ? 'bg-white border-primary-500 shadow-md ring-1 ring-primary-500/30' 
                : 'bg-surface-800/40 border-surface-700 hover:border-surface-600'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className={`font-bold text-sm ${isDark ? 'text-surface-200' : 'text-surface-900'}`}>Light Mode</span>
                {!isDark && <Check className="w-4 h-4 text-primary-600" />}
              </div>
              <p className="text-xs text-surface-500 mt-0.5">
                Clean daylight interface with clear contrast and typography.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Accent Palette Selector */}
      <div className={`p-5 rounded-2xl border space-y-4 ${
        isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'
      }`}>
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-primary-400" />
          <h3 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
            Enterprise Accent Palettes
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          {ACCENT_PALETTES.map((pal) => (
            <div
              key={pal.id}
              onClick={() => handleApplyAccent(pal.id)}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                selectedAccent === pal.id
                  ? isDark 
                    ? 'bg-surface-800 border-primary-400 shadow-sm ring-1 ring-primary-500/30' 
                    : 'bg-surface-50 border-primary-500 shadow-sm ring-1 ring-primary-500/30'
                  : isDark 
                    ? 'bg-surface-800/30 border-surface-700/60 hover:border-surface-600' 
                    : 'bg-white border-surface-200 hover:border-surface-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className={`w-4 h-4 rounded-full ${pal.bg} ring-2 ring-white/20`} />
                  <span className={`font-bold text-xs ${isDark ? 'text-white' : 'text-surface-900'}`}>
                    {pal.name}
                  </span>
                </div>
                {selectedAccent === pal.id && (
                  <Check className="w-4 h-4 text-primary-400" />
                )}
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                {pal.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
