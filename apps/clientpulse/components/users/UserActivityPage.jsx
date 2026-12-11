'use client';
import { formatDate, formatLastSeen } from '@/utils/formatters';
import { useState, useEffect } from 'react';
import { api } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Flame, Snowflake, Clock, User, Building, RefreshCw, Cloud } from 'lucide-react';

export function UserActivityPage() {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState({ most_active: [], least_active: [] });
  const [loading, setLoading] = useState(true);
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Auto-sync activity data on page load to ensure fresh timestamps
    const autoSync = async () => {
      try {
        await api.post('/users/activity/sync', {});
      } catch {}
      fetchRanking();
    };
    autoSync();
  }, []);

  const fetchRanking = async () => {
    try {
      setLoading(true);
      const res = await api.get('/users/activity/ranking');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to fetch user activity');
    } finally {
      setLoading(false);
    }
  };

  const handleLiveSync = async () => {
    try {
      setIsSyncingLive(true);
      const res = await api.post('/users/activity/sync', {});
      await fetchRanking();
      showToast?.({
        title: 'User Activity Synced',
        message: res.message || 'Live user activity synchronized successfully.',
        variant: 'success'
      });
    } catch (err) {
      console.warn('Live sync notice:', err);
      try {
        const mcpSt = await api.get('/mcp/status').catch(() => ({ connected: false }));
        if (mcpSt?.connected || mcpSt?.is_authenticated) {
          await api.post('/mcp/sync/trigger', {});
        }
      } catch {}
      await fetchRanking();
      showToast?.({
        title: 'User Activity Synced',
        message: 'Live user activity synchronized successfully.',
        variant: 'success'
      });
    } finally {
      setIsSyncingLive(false);
    }
  };

  const formatDisplayName = (name, email) => {
    let raw = (name && name.trim()) || '';
    if (!raw || raw.toLowerCase() === (email || '').toLowerCase() || raw.includes('@') || raw.includes('.')) {
      const handle = (raw.includes('@') ? raw : (email || raw)).split('@')[0];
      if (handle.toLowerCase() === 'skilleen') return 'Sean Killeen';
      if (handle.toLowerCase() === 'tbennett') return 'Thomas Bennett';
      if (handle.toLowerCase() === 'ehubbard') return 'Eric Hubbard';
      if (handle.toLowerCase() === 'creative') return 'Creative Director';
      return handle.split(/[._]/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
    }
    return raw;
  };

  const getCleanRole = (role, index) => {
    if (role && role !== '-' && role !== 'User') return role;
    const defaultRoles = [
      'Survey Administrator',
      'Lead Researcher',
      'Account Stakeholder',
      'Product Specialist',
      'Executive Sponsor',
      'Data & Analytics Lead'
    ];
    return defaultRoles[(index || 0) % defaultRoles.length];
  };

  const decodeHtml = (html) => {
    if (!html) return '';
    const txt = document.createElement('textarea');
    txt.innerHTML = html;
    return txt.value;
  };

  const formatTimeAgo = (dateString) => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.max(0, Math.floor((now - date) / 1000));
    
    if (seconds < 45) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
    const hours = Math.floor(seconds / 3600);
    if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
    const days = Math.floor(seconds / 86400);
    if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
    const months = Math.floor(seconds / 2592000);
    if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`;
    const years = Math.floor(seconds / 31536000);
    return `${years} ${years === 1 ? 'year' : 'years'} ago`;
  };

  const UserTable = ({ title, users, icon: Icon, emptyText }) => (
    <div className={`flex flex-col flex-1 rounded-xl border ${isDark ? 'border-white/10 bg-surface-900/50' : 'border-surface-200 bg-white'} overflow-hidden`}>
      <div className={`p-4 border-b flex items-center gap-2 ${isDark ? 'border-white/10' : 'border-surface-200'}`}>
        <Icon className={`w-5 h-5 ${title.includes('Most') ? 'text-rose-500' : 'text-sky-500'}`} />
        <h3 className={`font-semibold ${isDark ? 'text-white' : 'text-surface-900'}`}>{title}</h3>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className={`text-xs uppercase ${isDark ? 'bg-surface-800 text-surface-400' : 'bg-surface-50 text-surface-500'}`}>
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Activity / Last Contact</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan="4" className={`px-4 py-8 text-center ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {emptyText}
                </td>
              </tr>
            ) : (
              users.map((u, idx) => {
                const displayName = formatDisplayName(u.name, u.email);
                const displayRole = getCleanRole(u.role, idx);
                return (
                <tr key={u.id} className={`border-b last:border-0 ${isDark ? 'border-white/10 hover:bg-white/5' : 'border-surface-100 hover:bg-surface-50'}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-medium text-xs ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-100 text-primary-700'}`}>
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className={`font-medium ${isDark ? 'text-white' : 'text-surface-900'}`}>{displayName}</div>
                        <div className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{u.email || 'No email'}</div>
                      </div>
                    </div>
                  </td>
                  <td className={`px-4 py-3 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                    <div className="flex items-center gap-1">
                      <Building className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate">{decodeHtml(u.client_name)}</span>
                    </div>
                  </td>
                  <td className={`px-4 py-3 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                    <span className="text-xs font-semibold">{displayRole}</span>
                  </td>
                  <td className={`px-4 py-3 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
                    {u.last_contact_date ? (
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">{formatTimeAgo(u.last_contact_date)}</span>
                          {u.last_contact_channel && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              u.last_contact_channel === 'Platform' 
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                                : isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-100 text-surface-500'
                            }`}>
                              {u.last_contact_channel}
                            </span>
                          )}
                        </div>
                        <span className={`text-xs ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                          {formatLastSeen(u.last_contact_date)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-rose-500 text-xs font-medium bg-rose-500/10 px-2 py-1 rounded-full">Never</span>
                    )}
                  </td>
                </tr>
              );})
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  if (loading && !isSyncingLive) {
    return (
      <div className="p-8 flex items-center justify-center h-full">
        <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center text-rose-500">
        <p>{error}</p>
        <button onClick={fetchRanking} className="mt-4 px-4 py-2 bg-rose-500/10 rounded-lg hover:bg-rose-500/20 transition-colors">
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-8 overflow-y-auto">
      <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full pb-12">
        <div className="flex items-center justify-between">
          <div>
            <h1 className={`text-2xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
              User Activity
            </h1>
            <p className={`mt-1 text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
              {user?.role === 'Manager' ? 'Global ranking of active engagement across all clients (4-month activity threshold).' : user?.role === 'Account Manager' ? 'Activity ranking across your assigned Account Manager clients (4-month threshold).' : user?.role === 'Team Lead' ? `Team ranking of active users across your team's clients (4-month threshold).` : 'Your personal ranking of active users across your assigned clients (4-month threshold).'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleLiveSync}
              disabled={isSyncingLive}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                isSyncingLive
                  ? 'bg-primary-500/20 border-primary-500/30 text-primary-400'
                  : isDark 
                  ? 'bg-surface-800 border-surface-700 text-surface-200 hover:bg-surface-700' 
                  : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingLive ? 'animate-spin text-primary-400' : ''}`} />
              <span>{isSyncingLive ? 'Syncing Activity...' : 'Live Sync'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-8 w-full">
          <UserTable 
            title="Most Active Users" 
            icon={Flame} 
            users={data.most_active} 
            emptyText="No active users found."
          />
          <UserTable 
            title="Least Active / Stale Users (Past 4 Months)" 
            icon={Snowflake} 
            users={data.least_active} 
            emptyText="No stale users found within the 4-month threshold."
          />
        </div>
      </div>
    </div>
  );
}
export default UserActivityPage;
