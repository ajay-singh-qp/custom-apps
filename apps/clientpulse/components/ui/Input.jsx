'use client';
import { forwardRef } from 'react';
import { useTheme } from '../../hooks/useTheme';

export const Input = forwardRef(function Input(
  { label, error, icon: Icon, className = '', ...props },
  ref
) {
  const { isDark } = useTheme();

  return (
    <div className="space-y-1.5">
      {label && (
        <label className={`block text-sm font-medium ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
        )}
        <input
          ref={ref}
          className={`
            w-full rounded-lg text-sm transition-all duration-200
            ${Icon ? 'pl-10' : 'pl-3'} pr-3 py-2.5
            ${isDark
              ? 'bg-surface-800/80 border-surface-700 text-surface-100 placeholder-surface-500 focus:border-primary-500 focus:ring-1 focus:ring-primary-500/20'
              : 'bg-white border-surface-300 text-surface-900 placeholder-surface-400 focus:border-primary-500 focus:ring-1 focus:ring-primary-500/20'
            }
            border outline-none
            ${error ? 'border-danger' : ''}
            ${className}
          `}
          {...props}
        />
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
});
