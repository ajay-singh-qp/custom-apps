'use client';
import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { AlertModal } from '@/components/ui/AlertModal';

const AlertModalContext = createContext({
  showAlert: () => Promise.resolve(),
  showConfirm: () => Promise.resolve(false),
  closeAlert: () => {},
});

export function AlertModalProvider({ children }) {
  const [modalState, setModalState] = useState({
    isOpen: false,
    title: '',
    message: '',
    variant: 'info',
    confirmText: 'OK',
    cancelText: 'Cancel',
    showCancel: false,
    resolvePromise: null,
  });

  const closeAlert = useCallback(() => {
    setModalState((prev) => {
      if (prev.resolvePromise) {
        prev.resolvePromise(false);
      }
      return { ...prev, isOpen: false, resolvePromise: null };
    });
  }, []);

  const handleConfirm = useCallback(() => {
    setModalState((prev) => {
      if (prev.resolvePromise) {
        prev.resolvePromise(true);
      }
      return { ...prev, isOpen: false, resolvePromise: null };
    });
  }, []);

  const handleCancel = useCallback(() => {
    setModalState((prev) => {
      if (prev.resolvePromise) {
        prev.resolvePromise(false);
      }
      return { ...prev, isOpen: false, resolvePromise: null };
    });
  }, []);

  const showAlert = useCallback((messageOrOptions) => {
    return new Promise((resolve) => {
      let title = 'Notice';
      let message = '';
      let variant = 'info';
      let confirmText = 'OK';

      if (typeof messageOrOptions === 'string') {
        message = messageOrOptions;
        const lower = message.toLowerCase();
        if (lower.includes('fail') || lower.includes('error') || lower.includes('invalid') || lower.includes('cannot')) {
          variant = 'error';
          title = 'Error';
        } else if (lower.includes('success') || lower.includes('saved') || lower.includes('created') || lower.includes('updated')) {
          variant = 'success';
          title = 'Success';
        } else if (lower.includes('warning') || lower.includes('caution')) {
          variant = 'warning';
          title = 'Warning';
        }
      } else if (typeof messageOrOptions === 'object' && messageOrOptions !== null) {
        title = messageOrOptions.title || title;
        message = messageOrOptions.message || '';
        variant = messageOrOptions.variant || variant;
        confirmText = messageOrOptions.confirmText || confirmText;
      }

      setModalState({
        isOpen: true,
        title,
        message,
        variant,
        confirmText,
        cancelText: 'Cancel',
        showCancel: false,
        resolvePromise: resolve,
      });
    });
  }, []);

  const showConfirm = useCallback((messageOrOptions) => {
    return new Promise((resolve) => {
      let title = 'Please Confirm';
      let message = '';
      let variant = 'confirm';
      let confirmText = 'Confirm';
      let cancelText = 'Cancel';

      if (typeof messageOrOptions === 'string') {
        message = messageOrOptions;
      } else if (typeof messageOrOptions === 'object' && messageOrOptions !== null) {
        title = messageOrOptions.title || title;
        message = messageOrOptions.message || '';
        variant = messageOrOptions.variant || variant;
        confirmText = messageOrOptions.confirmText || confirmText;
        cancelText = messageOrOptions.cancelText || cancelText;
      }

      setModalState({
        isOpen: true,
        title,
        message,
        variant,
        confirmText,
        cancelText,
        showCancel: true,
        resolvePromise: resolve,
      });
    });
  }, []);

  // Intercept native window.alert globally on browser mount
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const originalAlert = window.alert;
    window.alert = (message) => {
      showAlert(message);
    };

    return () => {
      window.alert = originalAlert;
    };
  }, [showAlert]);

  return (
    <AlertModalContext.Provider value={{ showAlert, showConfirm, closeAlert }}>
      {children}
      <AlertModal
        isOpen={modalState.isOpen}
        onClose={closeAlert}
        title={modalState.title}
        message={modalState.message}
        variant={modalState.variant}
        confirmText={modalState.confirmText}
        cancelText={modalState.cancelText}
        showCancel={modalState.showCancel}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </AlertModalContext.Provider>
  );
}

export function useAlertModal() {
  const context = useContext(AlertModalContext);
  if (!context) {
    throw new Error('useAlertModal must be used within an AlertModalProvider');
  }
  return context;
}
