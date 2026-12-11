'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeProvider } from '@/context/ThemeContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AlertModalProvider } from '@/context/AlertModalContext';
import { AppProvider } from '@/context/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { CommandPalette } from '@/components/search/CommandPalette';
import { Login } from '@/components/auth/Login';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { UpdateNotifier } from '@/components/common/UpdateNotifier';

function AuthGate({ children }) {
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const isLoginPage = pathname === '/login';

  // If already authenticated and user visits /login, redirect to dashboard
  useEffect(() => {
    if (isAuthenticated && isLoginPage) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoginPage, router]);

  // If not authenticated, render clean full-screen Login without dashboard chrome
  if (!isAuthenticated) {
    return <Login />;
  }

  // If authenticated and on /login, render clean redirect screen rather than embedding login inside AppLayout
  if (isLoginPage) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-surface-400">Redirecting to Dashboard...</p>
        </div>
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
