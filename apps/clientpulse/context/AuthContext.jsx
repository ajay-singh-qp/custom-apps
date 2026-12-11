'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);
    if (token) {
      checkAuth();
    } else {
      setLoading(false);
    }

    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth_unauthorized', handleUnauthorized);
  }, []);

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
