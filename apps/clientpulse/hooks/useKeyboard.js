'use client';
import { useEffect } from 'react';

export function useKeyboard(handlers = {}) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ctrl+K or Cmd+K → command palette
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        handlers.onCommandPalette?.();
      }
      // Escape
      if (e.key === 'Escape') {
        handlers.onEscape?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
}
