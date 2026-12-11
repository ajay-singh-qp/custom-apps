'use client';
import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';

export function Tooltip({ children, content, position = 'top' }) {
  const [show, setShow] = useState(false);
  const { isDark } = useTheme();

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && content && (
        <div
          className={`
            absolute z-50 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap pointer-events-none
            ${positionClasses[position]}
            ${isDark
              ? 'bg-surface-700 text-surface-200 shadow-lg border border-surface-600'
              : 'bg-surface-800 text-white shadow-lg'
            }
          `}
        >
          {content}
        </div>
      )}
    </div>
  );
}
