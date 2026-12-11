'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [oauthError, setOauthError] = useState(null);

  useEffect(() => {
    const token = (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);
    if (token) {
      checkAuth();
    } else {
      oauthSignIn();
    }

    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth_unauthorized', handleUnauthorized);
  }, []);

  // QuestionPro OAuth: trade the session cookie for the app JWT. 404 = OAuth
  // is off (password login). Middleware already redirects to QuestionPro when
  // there is no session, so only a 403 (no ClientPulse account) lands here.
  const oauthSignIn = async () => {
    try {
      const res = await fetch('/api/auth/session');
      if (res.status === 404 || res.status === 401) return;
      const data = await res.json();
      if (!res.ok) {
        setOauthError(data.detail || 'Sign-in failed');
        return;
      }
      localStorage.setItem('auth_token', data.access_token);
      localStorage.setItem('oauth_mode', '1');
      await checkAuth();
    } catch (err) {
      console.error('OAuth sign-in failed', err);
    } finally {
      setLoading(false);
    }
  };

  const checkAuth = async () => {
    try {
      const userData = await api.get('/auth/me');
      setUser(userData);
      setIsAuthenticated(true);
    } catch (err) {
      console.error('Failed to verify session', err);
      logout();
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    // URLSearchParams is required by OAuth2PasswordRequestForm
    const formData = new URLSearchParams();
    formData.append('username', email);
    formData.append('password', password);

    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: 'Authentication failed' }));
      throw new Error(error.detail || 'Authentication failed');
    }

    const data = await response.json();
    (typeof window !== 'undefined' && localStorage.setItem('auth_token', data.access_token));
    await checkAuth();
  };

  const logout = () => {
    (typeof window !== 'undefined' && localStorage.removeItem('auth_token'));
    setUser(null);
    setIsAuthenticated(false);
    // OAuth: also end the session cookie, else middleware signs straight back in.
    if (typeof window !== 'undefined' && localStorage.getItem('oauth_mode')) {
      localStorage.removeItem('oauth_mode');
      window.location.href = '/api/logout';
    }
  };

  const updateUser = (updatedFields) => {
    setUser(prev => {
      if (!prev) return updatedFields;
      return { ...prev, ...updatedFields };
    });
  };

  const refreshUser = async () => {
    await checkAuth();
  };

  if (oauthError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-900 text-white">
        <div className="flex flex-col items-center gap-4 max-w-md text-center">
          <p>{oauthError}</p>
          <a href="/api/logout" className="underline">Sign out</a>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-900 text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-violet-500 border-t-transparent rounded-full animate-spin"></div>
          <p>Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, login, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
