'use client';
import { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, Bell, X, ExternalLink, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useNavigate } from '@/components/common/NavigationShim';
import { useTheme } from '../hooks/useTheme';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, type = 'thread', clientId = null, clientName = null, duration = 6000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newToast = { id, title, message, type, clientId, clientName };

      setToasts((prev) => [newToast, ...prev].slice(0, 5)); // Keep max 5 toasts

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
      return id;
    },
    [removeToast]
  );

  const getToastIcon = (type) => {
    switch (type) {
      case 'thread':
      case 'message':
        return <MessageSquare className="w-4 h-4 text-primary-400" />;
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
      case 'warning':
        return <AlertCircle className="w-4 h-4 text-amber-400" />;
      default:
        return <Bell className="w-4 h-4 text-primary-400" />;
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}

      {/* Floating Notifications Container */}
      <div
        className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-full px-3 pointer-events-none"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -25, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.9 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className={`pointer-events-auto p-3.5 rounded-2xl border shadow-2xl backdrop-blur-md transition-all ${
                isDark
                  ? 'bg-surface-900/95 border-surface-700 text-white shadow-black/60'
                  : 'bg-white/95 border-surface-200 text-surface-900 shadow-surface-400/30'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                    toast.type === 'thread' || toast.type === 'message'
                      ? 'bg-primary-500/15 border-primary-500/30 text-primary-400'
                      : toast.type === 'warning'
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      : 'bg-surface-700/30 border-surface-600/40'
                  }`}
                >
                  {getToastIcon(toast.type)}
                </div>

                <div className="flex-1 min-w-0 pr-1">
                  <h4 className="text-xs font-bold leading-snug line-clamp-1">{toast.title}</h4>
                  <p
                    className={`text-xs mt-1 leading-relaxed line-clamp-2 ${
                      isDark ? 'text-surface-300' : 'text-surface-600'
                    }`}
                  >
                    {toast.message}
                  </p>

                  {toast.clientId && (
                    <button
                      onClick={() => {
                        navigate(`/client/${toast.clientId}`);
                        removeToast(toast.id);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-400 hover:text-primary-300 cursor-pointer transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>View Escalation &bull; {toast.clientName || `Client #${toast.clientId}`}</span>
                    </button>
                  )}
                </div>

                <button
                  onClick={() => removeToast(toast.id)}
                  className={`p-1 rounded-lg border transition-colors cursor-pointer flex-shrink-0 ${
                    isDark
                      ? 'border-surface-700 hover:bg-surface-800 text-surface-400'
                      : 'border-surface-200 hover:bg-surface-100 text-surface-500'
                  }`}
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: () => {},
      removeToast: () => {},
    };
  }
  return context;
}
