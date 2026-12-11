'use client';

import React, { useEffect } from 'react';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AlertModalProvider } from '@/context/AlertModalContext';
import { AppProvider } from '@/context/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { CommandPalette } from '@/components/search/CommandPalette';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { UpdateNotifier } from '@/components/common/UpdateNotifier';

function AuthGate({ children }) {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // Not signed in: hand off to QuestionPro OAuth (no in-app login form).
  useEffect(() => {
    if (!isAuthenticated) window.location.href = '/api/oauth';
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-900 text-white">
        <div className="w-8 h-8 border-4 border-violet-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <AppProvider>
      <CommandPalette />
      <UpdateNotifier />
      <AppLayout>
        {children}
      </AppLayout>
    </AppProvider>
  );
}

export function RootClientLayout({ children }) {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AlertModalProvider>
          <AuthProvider>
            <ToastProvider>
              <AuthGate>
                {children}
              </AuthGate>
            </ToastProvider>
          </AuthProvider>
        </AlertModalProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
