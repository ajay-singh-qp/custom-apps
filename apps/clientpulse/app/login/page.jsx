'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Login } from '@/components/auth/Login';
import { useAuth } from '@/context/AuthContext';

export default function LoginPage() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated) {
      router.replace('/');
    }
  }, [isAuthenticated, router]);

  if (isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-violet-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-surface-400">Redirecting to Dashboard...</p>
        </div>
      </div>
    );
  }

  return <Login />;
}
