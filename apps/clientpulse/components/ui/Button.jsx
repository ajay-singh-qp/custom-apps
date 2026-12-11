'use client';
import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { motion } from 'motion/react';

const variants = {
  primary: {
    dark: 'bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/20',
    light: 'bg-primary-600 hover:bg-primary-700 text-white shadow-md shadow-primary-600/20',
  },
  success: {
    dark: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20',
    light: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20',
  },
  warning: {
    dark: 'bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20',
    light: 'bg-amber-600 hover:bg-amber-700 text-white shadow-md shadow-amber-600/20',
  },
  secondary: {
    dark: 'bg-surface-700 hover:bg-surface-600 text-surface-200 border border-surface-600',
    light: 'bg-surface-100 hover:bg-surface-200 text-surface-800 border border-surface-300',
  },
  ghost: {
    dark: 'hover:bg-surface-700/50 text-surface-300 hover:text-surface-100',
    light: 'hover:bg-surface-100 text-surface-600 hover:text-surface-900',
  },
  danger: {
    dark: 'bg-danger/20 hover:bg-danger/30 text-danger border border-danger/30',
    light: 'bg-danger/10 hover:bg-danger/20 text-danger-dark border border-danger/30',
  },
  outline: {
    dark: 'bg-transparent hover:bg-surface-800 text-surface-200 border border-surface-600',
    light: 'bg-transparent hover:bg-surface-100 text-surface-800 border border-surface-300',
  },
};

const sizes = {
  sm: 'px-2.5 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-6 py-2.5 text-base gap-2.5',
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading, disabled, icon: Icon, children, className = '', ...props },
  ref
) {
  const themeContext = useTheme();
  const isDark = themeContext?.isDark ?? true;
  const mode = isDark ? 'dark' : 'light';
  const selectedVariant = (variants && variants[variant]) || variants?.primary || {
    dark: 'bg-primary-600 hover:bg-primary-500 text-white shadow-lg shadow-primary-600/20',
    light: 'bg-primary-600 hover:bg-primary-700 text-white shadow-md shadow-primary-600/20',
  };
  const variantClass = selectedVariant?.[mode] || selectedVariant?.dark || selectedVariant?.light || '';

  return (
    <motion.button
      ref={ref}
      whileHover={{ scale: disabled || loading ? 1 : 1.02 }}
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      disabled={disabled || loading}
      className={`
        inline-flex items-center justify-center font-medium rounded-lg
        transition-all duration-200 cursor-pointer
        disabled:opacity-50 disabled:cursor-not-allowed
        ${variantClass}
        ${sizes[size] || sizes.md}
        ${className}
      `}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : Icon ? (
        <Icon className="w-4 h-4" />
      ) : null}
      {children}
    </motion.button>
  );
});

export default Button;
