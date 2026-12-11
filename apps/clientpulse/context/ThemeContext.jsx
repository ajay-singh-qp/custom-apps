'use client';
import { createContext, useState, useEffect, useCallback, useContext } from 'react';
import { api } from '../api/client';

export const ThemeContext = createContext();

export const ACCENT_OPTIONS = [
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'rose', label: 'Rose', hex: '#f43f5e' },
  { id: 'slate', label: 'Slate', hex: '#64748b' },
];

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('clientpulse-theme') : null;
    return saved || 'dark';
  });

  const [accent, setAccentState] = useState(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('clientpulse_accent_palette') : null;
    return saved || 'violet';
  });

  // Load saved per-user theme & accent preference from backend if logged in
  useEffect(() => {
    if (typeof window === 'undefined') return;
    api.get('/auth/me').then((me) => {
      if (me?.theme_preference) {
        try {
          const parsed = typeof me.theme_preference === 'string'
            ? JSON.parse(me.theme_preference)
            : me.theme_preference;
          if (parsed?.theme === 'dark' || parsed?.theme === 'light') setTheme(parsed.theme);
          if (parsed?.accent) setAccentState(parsed.accent);
        } catch {}
      }
    }).catch(() => {});
  }, []);

  const persistUserTheme = useCallback((nextTheme, nextAccent) => {
    if (typeof window === 'undefined') return;
    api.patch('/auth/me', {
      theme_preference: { theme: nextTheme, accent: nextAccent }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    if (typeof window !== 'undefined') localStorage.setItem('clientpulse-theme', theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-accent', accent);
    if (typeof window !== 'undefined') localStorage.setItem('clientpulse_accent_palette', accent);
  }, [accent]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      persistUserTheme(next, accent);
      return next;
    });
  }, [accent, persistUserTheme]);

  const setAccent = useCallback((newAccent) => {
    setAccentState(newAccent);
    persistUserTheme(theme, newAccent);
  }, [theme, persistUserTheme]);

  const isDark = theme === 'dark';

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, isDark, accent, setAccent, ACCENT_OPTIONS }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
