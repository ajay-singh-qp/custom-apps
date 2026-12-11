'use client';
import React from 'react';
import { AlertCircle, RefreshCw, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ClientPulse ErrorBoundary caught error]:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('clientpulse-theme');
      sessionStorage.clear();
    } catch (e) {}
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
      return (
        <div className={`min-h-screen flex items-center justify-center p-6 ${isDark ? 'bg-surface-950 text-surface-50' : 'bg-surface-50 text-surface-900'}`}>
          <div className={`max-w-lg w-full p-8 rounded-2xl border shadow-2xl ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'}`}>
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight">Application Encountered an Error</h2>
                <p className="text-xs text-surface-400 mt-1">ClientPulse Enterprise Error Recovery</p>
              </div>
            </div>

            <div className={`p-4 rounded-xl text-xs font-mono mb-6 overflow-x-auto border ${isDark ? 'bg-surface-950/80 border-surface-800 text-rose-300' : 'bg-surface-50 border-surface-200 text-rose-600'}`}>
              {this.state.error?.message || 'An unexpected rendering error occurred'}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                onClick={this.handleResetAndReload}
                className={`px-4 py-2.5 rounded-xl text-sm font-medium border flex items-center gap-2 transition-colors ${
                  isDark 
                    ? 'border-surface-700 hover:bg-surface-800 text-surface-300' 
                    : 'border-surface-200 hover:bg-surface-100 text-surface-600'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                Reset Session
              </button>
              <button
                onClick={this.handleReload}
                className="px-5 py-2.5 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-600/25 flex items-center gap-2 transition-all"
              >
                <RefreshCw className="w-4 h-4" />
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
