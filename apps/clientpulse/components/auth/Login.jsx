'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

export function Login() {
  const { isDark } = useTheme();
  const { login, isAuthenticated } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // If already authenticated, redirect to dashboard
  useEffect(() => {
    if (isAuthenticated) {
      if (typeof window !== 'undefined') {
        window.location.href = '/';
      } else {
        router.replace('/');
      }
    }
  }, [isAuthenticated, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      await login(email, password);
      // Immediately navigate to dashboard
      if (typeof window !== 'undefined') {
        window.location.href = '/';
      } else {
        router.replace('/');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
      setLoading(false);
    }
  };

  return (
    <div id="login-page-root" className={`min-h-screen flex items-center justify-center p-4 ${isDark ? 'bg-surface-950 text-surface-50' : 'bg-surface-50 text-surface-900'}`}>
      <div id="login-card" className={`max-w-md w-full p-8 rounded-2xl border shadow-2xl transition-all ${isDark ? 'bg-surface-900 border-surface-800' : 'bg-white border-surface-200'}`}>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-violet-600 text-white mb-4 shadow-lg shadow-violet-500/30">
            <Lock className="w-6 h-6" />
          </div>
          <h2 id="login-title" className="text-2xl font-bold tracking-tight">ClientPulse Secure</h2>
          <p id="login-subtitle" className={`text-sm mt-1.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Sign in to your account
          </p>
        </div>

        <form id="login-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              id="login-email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className={`w-full px-4 py-3 rounded-xl border text-sm transition-all ${
                isDark 
                  ? 'bg-surface-800/80 border-surface-700 text-white placeholder-surface-500 focus:border-violet-500 focus:ring-1 focus:ring-violet-500' 
                  : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-violet-500 focus:ring-1 focus:ring-violet-500'
              } outline-none`}
              required
            />
          </div>
          <div className="relative">
            <input
              id="login-password-input"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className={`w-full px-4 py-3 rounded-xl border text-sm transition-all ${
                isDark 
                  ? 'bg-surface-800/80 border-surface-700 text-white placeholder-surface-500 focus:border-violet-500 focus:ring-1 focus:ring-violet-500' 
                  : 'bg-surface-50 border-surface-200 text-surface-900 placeholder-surface-400 focus:border-violet-500 focus:ring-1 focus:ring-violet-500'
              } outline-none pr-12`}
              required
            />
            <button
              id="login-toggle-password-btn"
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className={`absolute right-4 top-1/2 -translate-y-1/2 transition-colors cursor-pointer ${
                isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-500 hover:text-surface-700'
              }`}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <div id="login-error-alert" className="p-3 text-xs font-medium text-rose-400 bg-rose-500/10 rounded-xl border border-rose-500/20">
              {error}
            </div>
          )}

          <button
            id="login-submit-btn"
            type="submit"
            disabled={loading}
            className={`w-full py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              loading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-violet-700'
            } bg-violet-600 text-white shadow-lg shadow-violet-600/25 active:scale-[0.99]`}
          >
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>
        
        <div id="login-gdpr-notice" className={`mt-8 text-center text-xs flex items-center justify-center gap-1.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <span>Protected by GDPR-Compliant End-to-End Encryption</span>
        </div>
      </div>
    </div>
  );
}
