'use client';
import { useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export function Modal({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  size = 'md', 
  maxWidth, 
  footer, 
  noBodyScroll = false, 
  bodyClassName = '' 
}) {
  const { isDark } = useTheme();

  const handleEscape = useCallback((e) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleEscape]);

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  const widthClass = maxWidth || sizeClasses[size] || 'max-w-lg';

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              onClose?.();
            }}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`
              relative z-10 w-full ${widthClass} rounded-2xl overflow-hidden flex flex-col max-h-[92vh]
              ${isDark
                ? 'bg-surface-800 border border-surface-700 shadow-2xl'
                : 'bg-white border border-surface-200 shadow-2xl'
              }
            `}
          >
            {title && (
              <div className={`flex items-center justify-between px-6 py-4 border-b shrink-0 ${isDark ? 'border-surface-700' : 'border-surface-200'}`}>
                <h2 className={`text-lg font-semibold ${isDark ? 'text-surface-50' : 'text-surface-900'}`}>
                  {title}
                </h2>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose?.();
                  }}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isDark ? 'hover:bg-surface-700 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            
            {/* Modal Body */}
            {noBodyScroll ? (
              <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${bodyClassName}`}>
                {children}
              </div>
            ) : (
              <div className={`px-6 py-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 ${bodyClassName}`}>
                {children}
              </div>
            )}

            {/* Optional Pinned Footer */}
            {footer && (
              <div className={`px-6 py-3.5 border-t shrink-0 ${isDark ? 'border-surface-700 bg-surface-850/80' : 'border-surface-200 bg-surface-50/80'}`}>
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
