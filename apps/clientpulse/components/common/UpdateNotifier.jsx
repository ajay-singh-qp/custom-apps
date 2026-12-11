'use client';

import { useState, useEffect, useRef } from 'react';
import { Sparkles, RefreshCw, X, ArrowUpCircle } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';

export function UpdateNotifier() {
  const { isDark } = useTheme();
  const [initialBuildId, setInitialBuildId] = useState(null);
  const [newBuildInfo, setNewBuildInfo] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const isFirstCheck = useRef(true);

  const checkVersion = async () => {
    try {
      const res = await fetch('/api/system/version', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      
      if (!data?.buildId) return;

      if (isFirstCheck.current) {
        isFirstCheck.current = false;
        setInitialBuildId(data.buildId);
      } else if (initialBuildId && data.buildId !== initialBuildId) {
        setNewBuildInfo(data);
      }
    } catch {
      // Background check failure is non-critical
    }
  };

  useEffect(() => {
    checkVersion();
    // Check every 45 seconds
    const interval = setInterval(checkVersion, 45000);
    // Also check when tab regains focus
    const handleFocus = () => checkVersion();
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [initialBuildId]);

  if (!newBuildInfo || dismissed) {
    return null;
  }

  const handleReload = () => {
    window.location.reload();
  };

  return (
    <aside 
      aria-label="System update available" 
      className="fixed bottom-6 right-6 z-50 max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300"
    >
      <div className={`p-4 rounded-2xl shadow-2xl border backdrop-blur-xl flex items-start gap-3.5 ${
        isDark 
          ? 'bg-surface-900/95 border-emerald-500/30 text-white shadow-emerald-950/40 ring-1 ring-emerald-500/20' 
          : 'bg-white/95 border-emerald-500/30 text-surface-900 shadow-xl ring-1 ring-emerald-500/20'
      }`}>
        <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex-shrink-0 mt-0.5">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>

        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">Enterprise Patch Applied</span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
              Live
            </span>
          </div>
          <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
            New updates and stability fixes were deployed with zero downtime. Reload to run the latest build.
          </p>

          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={handleReload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 transition-all hover:scale-105 active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload Page
            </button>
            <button
              onClick={() => setDismissed(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isDark ? 'text-surface-400 hover:text-white hover:bg-surface-800' : 'text-surface-500 hover:text-surface-800 hover:bg-surface-100'
              }`}
            >
              Later
            </button>
          </div>
        </div>

        <button
          onClick={() => setDismissed(true)}
          className={`p-1 rounded-lg transition-colors ${
            isDark ? 'text-surface-400 hover:text-white hover:bg-surface-800' : 'text-surface-400 hover:text-surface-700 hover:bg-surface-100'
          }`}
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
