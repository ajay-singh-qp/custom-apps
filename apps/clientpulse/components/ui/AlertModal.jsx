'use client';
import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  AlertCircle, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  HelpCircle, 
  X 
} from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/Button';

export function AlertModal({
  isOpen,
  onClose,
  title,
  message,
  variant = 'info', // 'info' | 'success' | 'warning' | 'error' | 'confirm'
  confirmText = 'OK',
  cancelText = 'Cancel',
  showCancel = false,
  onConfirm,
  onCancel,
}) {
  const { isDark } = useTheme();
  const confirmButtonRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          if (showCancel && onCancel) {
            onCancel();
          } else {
            onClose();
          }
        } else if (e.key === 'Enter' && !e.shiftKey) {
          if (onConfirm) {
            onConfirm();
          } else {
            onClose();
          }
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      setTimeout(() => confirmButtonRef.current?.focus(), 50);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose, onConfirm, onCancel, showCancel]);

  if (!isOpen) return null;

  const variantConfig = {
    info: {
      icon: Info,
      colorClass: isDark ? 'text-blue-400 bg-blue-500/10 border-blue-500/20' : 'text-blue-600 bg-blue-50 border-blue-200',
      badgeBorder: 'border-blue-500/30',
      btnVariant: 'primary',
      defaultTitle: 'Notice'
    },
    success: {
      icon: CheckCircle2,
      colorClass: isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-600 bg-emerald-50 border-emerald-200',
      badgeBorder: 'border-emerald-500/30',
      btnVariant: 'success',
      defaultTitle: 'Success'
    },
    warning: {
      icon: AlertTriangle,
      colorClass: isDark ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' : 'text-amber-600 bg-amber-50 border-amber-200',
      badgeBorder: 'border-amber-500/30',
      btnVariant: 'warning',
      defaultTitle: 'Warning'
    },
    error: {
      icon: AlertCircle,
      colorClass: isDark ? 'text-rose-400 bg-rose-500/10 border-rose-500/20' : 'text-rose-600 bg-rose-50 border-rose-200',
      badgeBorder: 'border-rose-500/30',
      btnVariant: 'danger',
      defaultTitle: 'Error'
    },
    confirm: {
      icon: HelpCircle,
      colorClass: isDark ? 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' : 'text-indigo-600 bg-indigo-50 border-indigo-200',
      badgeBorder: 'border-indigo-500/30',
      btnVariant: 'primary',
      defaultTitle: 'Confirm Action'
    }
  };

  const current = variantConfig[variant] || variantConfig.info;
  const IconComponent = current.icon;
  const modalTitle = title || current.defaultTitle;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 10 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
            isDark 
              ? 'bg-surface-900/95 border-surface-700/80 text-surface-100 shadow-surface-950/80' 
              : 'bg-white/95 border-surface-200 text-surface-900 shadow-surface-300/40'
          }`}
          role="dialog"
          aria-modal="true"
        >
          {/* Header */}
          <div className="p-6 pb-4 flex items-start gap-4">
            <div className={`p-3 rounded-2xl border flex-shrink-0 ${current.colorClass}`}>
              <IconComponent className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0 pr-6">
              <h3 className="text-lg font-bold tracking-tight">
                {modalTitle}
              </h3>
              <div className={`mt-2 text-sm whitespace-pre-wrap leading-relaxed ${
                isDark ? 'text-surface-300' : 'text-surface-600'
              }`}>
                {message}
              </div>
            </div>
            <button
              onClick={() => {
                if (showCancel && onCancel) {
                  onCancel();
                } else {
                  onClose();
                }
              }}
              className={`p-1 rounded-lg transition-colors ${
                isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Action Footer */}
          <div className={`px-6 py-4 flex items-center justify-end gap-3 border-t ${
            isDark ? 'bg-surface-950/40 border-surface-800' : 'bg-surface-50/70 border-surface-100'
          }`}>
            {showCancel && (
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  if (onCancel) onCancel();
                  else onClose();
                }}
              >
                {cancelText}
              </Button>
            )}
            <Button
              ref={confirmButtonRef}
              variant={current.btnVariant}
              size="md"
              onClick={() => {
                if (onConfirm) onConfirm();
                else onClose();
              }}
              className="min-w-[80px]"
            >
              {confirmText}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default AlertModal;
