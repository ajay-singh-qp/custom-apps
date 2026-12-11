'use client';
import { Sun, Moon } from 'lucide-react';
import { motion } from 'motion/react';
import { useTheme } from '../../hooks/useTheme';

export function ThemeToggle({ iconOnly = false }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      className={`
        flex items-center justify-center gap-2 px-2 py-2 rounded-lg text-sm transition-colors cursor-pointer
        ${iconOnly ? 'w-auto' : 'w-full'}
        ${isDark ? 'hover:bg-surface-800 text-surface-400 hover:text-primary-400' : 'hover:bg-surface-100 text-surface-600 hover:text-primary-600'}
      `}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <motion.div
        key={isDark ? 'moon' : 'sun'}
        initial={{ rotate: -90, opacity: 0 }}
        animate={{ rotate: 0, opacity: 1 }}
        exit={{ rotate: 90, opacity: 0 }}
        transition={{ duration: 0.3 }}
      >
        {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </motion.div>
      {!iconOnly && <span>{isDark ? 'Toggle Light Mode' : 'Toggle Dark Mode'}</span>}
    </button>
  );
}
