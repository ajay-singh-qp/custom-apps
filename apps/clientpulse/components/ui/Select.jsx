'use client';
import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export const Select = forwardRef(function Select(
  { label, options = [], error, className = '', placeholder, ...props },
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
        <select
          ref={ref}
          className={`
            w-full rounded-lg text-sm transition-all duration-200
            pl-3 pr-10 py-2.5 appearance-none cursor-pointer
            ${isDark
              ? 'bg-surface-800/80 border-surface-700 text-surface-100 focus:border-primary-500 focus:ring-1 focus:ring-primary-500/20'
              : 'bg-white border-surface-300 text-surface-900 focus:border-primary-500 focus:ring-1 focus:ring-primary-500/20'
            }
            border outline-none
            ${error ? 'border-danger' : ''}
            ${className}
          `}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map(opt => {
            const value = typeof opt === 'string' ? opt : opt.value;
            const label = typeof opt === 'string' ? opt : opt.label;
            return (
              <option key={value} value={value}>{label}</option>
            );
          })}
        </select>
        <ChevronDown className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${isDark ? 'text-surface-500' : 'text-surface-400'}`} />
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
});
