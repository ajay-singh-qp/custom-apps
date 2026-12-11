'use client';
import { useState, useEffect, useContext, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from '@/components/common/NavigationShim';
import { Activity, Search, Plus, PanelLeftClose, PanelLeft, BarChart3, Bell, LayoutDashboard, Cloud, Wrench, LogOut, Trash2, Users, Database, Sparkles, ChevronDown, ChevronUp, XCircle, CheckCircle, Layers, Award, Globe, CheckSquare, Ticket, MessageSquare, Palette, Check } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { ThemeToggle } from './ThemeToggle';
import { BulkAddModal } from '../client/BulkAddModal';
import { api } from '../../api/client';
import { useAlertModal } from '@/context/AlertModalContext';
import { STATUS_DOT_COLORS } from '../../utils/constants';
import { getUserTimeZone, setUserTimeZone, setUserRegion, TIMEZONE_OPTIONS } from '../../utils/formatters';
import { UserProfileModal } from './UserProfileModal';

const FILTER_TABS = ['All', 'Healthy', 'At Risk', 'Renewal', 'Check-ins', 'Churned'];

export function LeftSidebar({ collapsed, onToggle, onMobileClose }) {
  const { isDark, accent, setAccent } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { clients, selectedClientId, setSelectedClientId, alerts, setCommandPaletteOpen, fetchClients, loading } = useContext(AppContext);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [activeTz, setActiveTz] = useState('AUTO');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAccentMenu, setShowAccentMenu] = useState(false);
  const accentMenuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (accentMenuRef.current && !accentMenuRef.current.contains(e.target)) {
        setShowAccentMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setActiveTz(getUserTimeZone());
    const onTz = () => setActiveTz(getUserTimeZone());
    window.addEventListener('timezonechange', onTz);
    return () => window.removeEventListener('timezonechange', onTz);
  }, []);

  useEffect(() => {
    if (user?.region && !localStorage.getItem('user_region')) {
      setUserRegion(user.region);
    }
  }, [user?.region]);
  const [showClientForm, setShowClientForm] = useState(false);
  
  // MCP sync state
  const [mcpStatus, setMcpStatus] = useState('disconnected'); // disconnected, connecting, connected, syncing
  const [syncDetails, setSyncDetails] = useState(null);

  // HubSpot sync state
  const [hsStatus, setHsStatus] = useState('disconnected');
  const [hsSyncDetails, setHsSyncDetails] = useState(null);
  
  // Tools accordion
  const [isToolsOpen, setIsToolsOpen] = useState(true);
  
  // Bulk operations
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedClients, setSelectedClients] = useState(new Set());
  const [isDeleting, setIsDeleting] = useState(false);
  
  // CSM list for AM role
  const [csmList, setCsmList] = useState([]);

  const unreadAlerts = alerts.filter(a => !a.is_read && !a.is_archived).length;

  // Fetch CSM list for Admin/Manager/TL/AM roles
  useEffect(() => {
    if (['Admin', 'Manager', 'Team Lead', 'Account Manager'].includes(user?.role)) {
      api.get('/users').then(data => setCsmList(data || [])).catch(() => {});
    }
  }, [user?.role]);

  const [pendingEscalationsCount, setPendingEscalationsCount] = useState(0);
  const [unreadInternalCommsCount, setUnreadInternalCommsCount] = useState(0);
  const [commsCountsByClient, setCommsCountsByClient] = useState({});
  const [commsUnreadByClient, setCommsUnreadByClient] = useState({});

  useEffect(() => {
    api.escalations.list()
      .then(data => {
        const pending = (data || []).filter(e => e.status !== 'Resolved' && e.status !== 'Closed').length;
        setPendingEscalationsCount(pending);
      })
      .catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const fetchUnreadComms = () => {
      api.get('/internal-comms?summary=unread')
        .then(data => {
          setUnreadInternalCommsCount(data?.unread_total || 0);
          setCommsCountsByClient(data?.counts_by_client || {});
          setCommsUnreadByClient(data?.unread_by_client || {});
        })
        .catch(() => {});
    };
    fetchUnreadComms();
    const timer = setInterval(fetchUnreadComms, 8000);
    return () => clearInterval(timer);
  }, [location.pathname]);

  const filteredClients = useMemo(() => {
    let result = clients;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(c => c.name?.toLowerCase().includes(q) || c.industry?.toLowerCase().includes(q));
    }

    if (activeFilter !== 'All') {
      result = result.filter(c => {
        if (activeFilter === 'Healthy') return c.status !== 'Churned' && (c.is_spark_score || c.health_score >= 60);
        if (activeFilter === 'At Risk') return !c.is_spark_score && (c.status === 'At Risk' || (c.status !== 'Churned' && c.health_score < 60));
        if (activeFilter === 'Renewal') {
          if (!c.renewal_date) return false;
          if (['Churned', 'Inactive'].includes(c.status)) return false;
          if (['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(c.renewal_status)) return false;
          const renewalDate = new Date(c.renewal_date);
          const now = new Date();
          const diffDays = (renewalDate - now) / (1000 * 60 * 60 * 24);
          return diffDays >= 0 && diffDays <= 90;
        }
        if (activeFilter === 'Check-ins') {
          // Dynamic filter for active accounts awaiting monthly check-in outreach this cycle
          return c.status !== 'Churned' && !c.monthly_checkin_done;
        }
        if (activeFilter === 'Churned') return c.status === 'Churned';
        return true;
      });
    }

    return result;
  }, [clients, search, activeFilter, user]);

  const handleClientClick = (client) => {
    if (isSelectionMode) {
      setSelectedClients(prev => {
        const next = new Set(prev);
        if (next.has(client.id)) next.delete(client.id);
        else next.add(client.id);
        return next;
      });
      return;
    }
    setSelectedClientId(client.id);
    navigate(`/client/${client.id}`);
    onMobileClose?.();
  };

  const handleNavClick = (path) => {
    if (path === '/') setSelectedClientId(null);
    navigate(path);
    onMobileClose?.();
  };

  // Listen for OAuth popup messages
  useEffect(() => {
    // Initial status check on mount and whenever logged-in user changes
    const checkStatus = async () => {
      try {
        const qpStatus = await api.get('/mcp/status');
        if (qpStatus?.authenticated) {
          setMcpStatus('connected');
          if (!qpStatus.connected) {
            api.post('/mcp/connect').catch(() => {});
          }
        } else {
          setMcpStatus('disconnected');
        }
      } catch (e) {
        setMcpStatus('disconnected');
      }
      
      try {
        const hsRes = await api.get('/mcp/hubspot/status');
        if (hsRes?.authenticated) {
          setHsStatus('connected');
          if (!hsRes.connected) {
            api.post('/mcp/hubspot/connect').catch(() => {});
          }
        } else {
          setHsStatus('disconnected');
        }
      } catch (e) {
        setHsStatus('disconnected');
      }

      try {
        const syncRes = await api.get('/mcp/sync/status');
        if (syncRes?.is_syncing) {
          setMcpStatus('syncing');
          setSyncDetails(syncRes);
          const pollInterval = setInterval(async () => {
            try {
              const status = await api.get('/mcp/sync/status');
              setSyncDetails(status);
              if (status.completed || status.error) {
                clearInterval(pollInterval);
                setMcpStatus('connected');
                if (status.completed) fetchClients();
              }
            } catch {
              clearInterval(pollInterval);
              setMcpStatus('connected');
            }
          }, 2000);
        }
      } catch (e) {}

      try {
        const hsSyncRes = await api.get('/mcp/hubspot/sync/status');
        if (hsSyncRes?.is_syncing) {
          setHsStatus('syncing');
          setHsSyncDetails(hsSyncRes);
          const pollInterval = setInterval(async () => {
            try {
              const status = await api.get('/mcp/hubspot/sync/status');
              setHsSyncDetails(status);
              if (status.completed || status.error) {
                clearInterval(pollInterval);
                setHsStatus('connected');
                if (status.completed) fetchClients();
              }
            } catch {
              clearInterval(pollInterval);
              setHsStatus('connected');
            }
          }, 2000);
        }
      } catch (e) {}
    };
    checkStatus();

    const handleMessage = async (event) => {
      if (event.data?.type === 'mcp-auth-success') {
        try {
          await api.post('/mcp/connect');
          setMcpStatus('connected');
        } catch (err) {
          console.error('Connection after auth failed:', err);
          setMcpStatus('disconnected');
        }
      } else if (event.data?.type === 'mcp-auth-error') {
        console.error('MCP Auth Error:', event.data.error);
        setMcpStatus('disconnected');
      } else if (event.data?.type === 'hubspot-auth-success') {
        try {
          await api.post('/mcp/hubspot/connect');
          setHsStatus('connected');
        } catch (err) {
          console.error('HS connection after auth failed:', err);
          setHsStatus('disconnected');
        }
      } else if (event.data?.type === 'hubspot-auth-error') {
        console.error('HS Auth Error:', event.data.error);
        setHsStatus('disconnected');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [user?.id]);

  const handleMcpConnect = async () => {
    try {
      setMcpStatus('connecting');
      const res = await api.get('/mcp/sso-url');
      if (res.sso_url) {
        const width = 600;
        const height = 700;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;
        window.open(res.sso_url, 'mcpAuth', `width=${width},height=${height},left=${left},top=${top}`);
      } else {
        setMcpStatus('disconnected');
      }
    } catch (ssoErr) {
      console.error('Failed to get SSO URL:', ssoErr);
      setMcpStatus('disconnected');
      alert(ssoErr?.message || 'Failed to start QuestionPro OAuth connection.');
    }
  };

  const handleHsConnect = async () => {
    try {
      setHsStatus('connecting');
      const res = await api.get('/mcp/hubspot/sso-url');
      if (res.sso_url) {
        const width = 600;
        const height = 700;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;
        window.open(res.sso_url, 'hsAuth', `width=${width},height=${height},left=${left},top=${top}`);
      } else {
        setHsStatus('disconnected');
      }
    } catch (ssoErr) {
      console.error('Failed to get HS URL:', ssoErr);
      if (ssoErr.message === 'MISSING_CREDENTIALS') {
        const clientId = window.prompt("HubSpot MCP requires a Client ID from your Custom App:");
        if (!clientId) {
          setHsStatus('disconnected');
          return;
        }
        const clientSecret = window.prompt("Please enter the Client Secret:");
        if (!clientSecret) {
          setHsStatus('disconnected');
          return;
        }

        try {
          await api.post('/mcp/hubspot/config', { client_id: clientId, client_secret: clientSecret });
          alert("Credentials saved! Please click 'Connect HubSpot' again to authenticate.");
        } catch (configErr) {
          alert("Failed to save credentials.");
        }
      } else {
        alert(ssoErr?.message || 'Failed to start HubSpot OAuth connection.');
      }
      setHsStatus('disconnected');
    }
  };

  const handleMcpSync = async () => {
    let pollInterval = null;
    try {
      setMcpStatus('syncing');
      setSyncDetails({ is_syncing: true, progress: 0, message: 'Starting sync...' });
      
      pollInterval = setInterval(async () => {
        try {
          const status = await api.get('/mcp/sync/status');
          setSyncDetails(status);
          if (status.completed || status.error) {
            clearInterval(pollInterval);
            setMcpStatus('connected');
            if (status.completed) fetchClients();
          }
        } catch (err) {
          clearInterval(pollInterval);
          setMcpStatus('connected');
        }
      }, 2000);
      
      await api.post('/mcp/sync/trigger', {});
    } catch (err) {
      if (pollInterval) clearInterval(pollInterval);
      console.error('Failed to trigger sync:', err);
      const msg = err?.message || 'Failed to trigger sync.';
      const needsReauth = /not authenticated|expired|unauthorized|connect/i.test(msg);
      setSyncDetails(null);
      setMcpStatus(needsReauth ? 'disconnected' : (mcpStatus === 'connected' ? 'connected' : 'disconnected'));
      alert(msg);
    }
  };

  const handleHsSync = async () => {
    let pollInterval = null;
    try {
      setHsStatus('syncing');
      setHsSyncDetails({ is_syncing: true, progress: 0, message: 'Starting HubSpot sync...' });
      
      pollInterval = setInterval(async () => {
        try {
          const status = await api.get('/mcp/hubspot/sync/status');
          setHsSyncDetails(status);
          if (status.completed || status.error) {
            clearInterval(pollInterval);
            setHsStatus('connected');
            if (status.completed) fetchClients();
          }
        } catch (err) {
          clearInterval(pollInterval);
          setHsStatus('connected');
        }
      }, 2000);
      
      await api.post('/mcp/hubspot/sync/trigger', {});
    } catch (err) {
      if (pollInterval) clearInterval(pollInterval);
      console.error('Failed to trigger HS sync:', err);
      const msg = err?.message || 'Failed to trigger HubSpot sync.';
      const needsReauth = /not authenticated|expired|unauthorized|connect/i.test(msg);
      setHsSyncDetails(null);
      setHsStatus(needsReauth ? 'disconnected' : (hsStatus === 'connected' ? 'connected' : 'disconnected'));
      alert(msg);
    }
  };
  
  const handleBulkDelete = async () => {
    if (selectedClients.size === 0) return;
    const confirmed = await showConfirm({
      title: 'Delete Clients',
      message: `Are you sure you want to permanently delete ${selectedClients.size} client(s)? This cannot be undone.`,
      confirmText: 'Delete',
      variant: 'error'
    });
    if (!confirmed) return;
    try {
      setIsDeleting(true);
      for (const clientId of selectedClients) {
        await api.delete(`/clients/${clientId}`);
      }
      setSelectedClients(new Set());
      setIsSelectionMode(false);
      fetchClients();
    } catch (err) {
      console.error('Failed to delete clients:', err);
      showAlert({ title: 'Error', message: 'Failed to delete some clients', variant: 'error' });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className={`h-full w-[280px] flex flex-col overflow-hidden ${isDark ? 'bg-surface-950/80 backdrop-blur-xl border-r border-white/5' : 'bg-surface-50 border-r border-surface-200'}`}>
      {/* Logo */}
      <div className={`flex items-center justify-between px-3.5 py-2.5 border-b shrink-0 ${isDark ? 'border-white/5' : 'border-surface-200'}`}>
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg bg-gradient-to-br from-primary-500 to-violet-500 flex items-center justify-center ${mcpStatus === 'syncing' ? 'animate-pulse' : ''}`}>
            {mcpStatus === 'syncing' ? (
              <Cloud className="w-3.5 h-3.5 text-white animate-bounce" />
            ) : (
              <Activity className="w-3.5 h-3.5 text-white" />
            )}
          </div>
          <span className="font-bold text-base gradient-text">ClientPulse</span>
        </div>
        <button
          onClick={onToggle}
          className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-surface-800 text-surface-500' : 'hover:bg-surface-100 text-surface-400'}`}
        >
          {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Search */}
      <div className="px-3 py-1.5 shrink-0">
        <div
          className={`
            flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors
            ${isDark ? 'bg-surface-800/60 hover:bg-surface-800 text-surface-500' : 'bg-surface-100 hover:bg-surface-200 text-surface-400'}
          `}
          onClick={() => setCommandPaletteOpen(true)}
        >
          <Search className="w-3.5 h-3.5" />
          <span className="text-xs flex-1">Search...</span>
          <kbd className={`text-[10px] px-1 py-0.5 rounded font-mono ${isDark ? 'bg-surface-700 text-surface-400' : 'bg-surface-200 text-surface-500'}`}>⌘K</kbd>
        </div>
      </div>

      {/* Nav Items */}
      <div className="px-3 py-1 space-y-0.5 shrink-0">
        <NavItem
          icon={LayoutDashboard}
          label="Dashboard"
          active={location.pathname === '/' && !selectedClientId}
          onClick={() => handleNavClick('/')}
          isDark={isDark}
        />
        <NavItem
          icon={Bell}
          label="Alerts"
          active={location.pathname === '/alerts'}
          onClick={() => handleNavClick('/alerts')}
          isDark={isDark}
          badge={unreadAlerts > 0 ? unreadAlerts : null}
        />
        <NavItem
          icon={Layers}
          label="Escalations"
          active={location.pathname === '/escalations'}
          onClick={() => handleNavClick('/escalations')}
          isDark={isDark}
          badge={pendingEscalationsCount > 0 ? pendingEscalationsCount : null}
        />
        <NavItem
          icon={MessageSquare}
          label="Internal Comms"
          active={location.pathname === '/internal-comms'}
          onClick={() => handleNavClick('/internal-comms')}
          isDark={isDark}
          badge={unreadInternalCommsCount > 0 ? unreadInternalCommsCount : null}
        />
        <NavItem
          icon={Ticket}
          label="Bugs & Deals"
          active={location.pathname === '/tickets-opportunities'}
          onClick={() => handleNavClick('/tickets-opportunities')}
          isDark={isDark}
        />
        <NavItem
          icon={Award}
          label="Skills & Certs"
          active={location.pathname === '/skills'}
          onClick={() => handleNavClick('/skills')}
          isDark={isDark}
        />
        <NavItem
          icon={Sparkles}
          label="Product Updates"
          active={location.pathname === '/product-updates'}
          onClick={() => handleNavClick('/product-updates')}
          isDark={isDark}
        />
      </div>

      <div className={`mx-3 my-0.5 border-t shrink-0 ${isDark ? 'border-white/5' : 'border-surface-200'}`} />

      {/* Filter tabs */}
      <div className="px-3 py-1 shrink-0">
        <div className="flex flex-wrap gap-1">
          {FILTER_TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveFilter(tab)}
              className={`
                px-2 py-0.5 text-[10px] font-semibold rounded-lg transition-all cursor-pointer
                ${activeFilter === tab
                  ? isDark ? 'bg-primary-600 text-white shadow-sm' : 'bg-primary-600 text-white shadow-sm'
                  : isDark ? 'bg-surface-850 text-surface-400 hover:text-surface-200 hover:bg-surface-800 border border-surface-700/60' : 'bg-surface-100 text-surface-600 hover:text-surface-900 hover:bg-surface-200 border border-surface-200'
                }
              `}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Middle Scrollable Client List (Smooth independent scroll track) */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-2 py-0.5 space-y-0.5">
        {loading && clients.length === 0 ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className={`h-11 rounded-lg animate-pulse ${isDark ? 'bg-surface-800/40' : 'bg-surface-100'}`} />
            ))}
          </div>
        ) : filteredClients.length === 0 ? (
          <div className={`text-center py-8 text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
            No clients found
          </div>
        ) : (
          <div className="space-y-0.5">
            {filteredClients.map(client => (
              <button
                key={client.id}
                onClick={() => handleClientClick(client)}
                className={`
                  w-full text-left px-3 py-2.5 rounded-lg transition-all duration-150 cursor-pointer group
                  ${(isSelectionMode ? selectedClients.has(client.id) : selectedClientId === client.id)
                    ? isDark ? 'bg-primary-600/15 border border-primary-500/20' : 'bg-primary-50 border border-primary-200'
                    : isDark ? 'hover:bg-surface-800/80 border border-transparent' : 'hover:bg-surface-50 border border-transparent'
                  }
                `}
              >
                <div className="flex items-center gap-2.5">
                  {isSelectionMode && (
                    <input 
                      type="checkbox"
                      checked={selectedClients.has(client.id)}
                      readOnly
                      className={`w-4 h-4 rounded focus:ring-primary-500 ${isDark ? 'bg-surface-800 border-surface-600' : 'bg-white border-surface-300'}`}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`text-sm font-medium truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                        {client.name}
                      </span>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {(commsCountsByClient[client.id] > 0) && (
                          <span
                            title={
                              commsUnreadByClient[client.id] > 0
                                ? `${commsUnreadByClient[client.id]} unread internal message(s)`
                                : `${commsCountsByClient[client.id]} internal communication(s)`
                            }
                            className={`inline-flex items-center justify-center p-0.5 rounded ${
                              commsUnreadByClient[client.id] > 0
                                ? 'text-rose-400 animate-pulse'
                                : 'text-primary-400 opacity-80'
                            }`}
                          >
                            <MessageSquare className="w-3 h-3" />
                          </span>
                        )}
                        {(client.status === 'Churned' || client.status === 'Inactive' || client.renewal_status === 'Churned' || client.renewal_status === 'Cancelled') ? (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold flex-shrink-0 border ${
                            isDark ? 'bg-surface-800 text-surface-400 border-surface-700' : 'bg-surface-100 text-surface-600 border-surface-300'
                          }`}>
                            Churned
                          </span>
                        ) : (client.is_spark_score || client.moved_license_label) ? (
                          <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-semibold flex-shrink-0 border ${
                            isDark ? 'bg-violet-500/15 text-violet-300 border-violet-500/30' : 'bg-violet-50 text-violet-700 border-violet-200'
                          }`} title="Client moved to UX License">
                            <Sparkles className="w-2.5 h-2.5" />
                            {client.moved_license_label || 'Moved to UX'}
                          </span>
                        ) : (
                          client.health_score !== null && client.health_score !== undefined && (
                            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold flex-shrink-0 border ${
                              client.health_score >= 75
                                ? isDark ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : client.health_score >= 45
                                ? isDark ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200'
                                : isDark ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {client.health_score}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                    <div className={`text-xs truncate mt-0.5 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      {client.industry || client.status || 'Enterprise'}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tools & Integrations Accordion (Pinned above Profile Footer - Always visible to Manager, TL, Admin, and all roles) */}
      <div className={`shrink-0 pt-1 pb-1 border-t px-2 space-y-0.5 ${isDark ? 'border-white/5 bg-surface-950/40' : 'border-surface-200 bg-surface-100/30'}`}>
        {!isToolsOpen && (
          <div className="px-1 py-0.5 hidden" aria-hidden="true" />
        )}
        <button
          onClick={() => setIsToolsOpen(!isToolsOpen)}
          className={`w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            isToolsOpen 
              ? isDark ? 'bg-surface-800 text-white' : 'bg-surface-100 text-surface-900'
              : isDark ? 'hover:bg-surface-800 text-surface-400 hover:text-surface-300' : 'hover:bg-surface-100 text-surface-500 hover:text-surface-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <Wrench className="w-3.5 h-3.5 text-violet-400" />
            <span className="font-semibold text-xs tracking-wide">Tools & Integrations</span>
          </div>
          {isToolsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
        
        {isToolsOpen && (
          <div className={`pl-2 space-y-0.5 border-l-2 ml-2 mt-0.5 pt-0.5 max-h-52 overflow-y-auto custom-scrollbar ${isDark ? 'border-surface-800' : 'border-surface-200'}`}>
            <div className="flex gap-1.5 px-0.5 pb-0.5">
              {isSelectionMode ? (
                <>
                  <button
                    onClick={() => { setIsSelectionMode(false); setSelectedClients(new Set()); }}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-300' : 'bg-surface-100 hover:bg-surface-200 text-surface-700'}`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleBulkDelete}
                    disabled={isDeleting || selectedClients.size === 0}
                    className="flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer bg-danger/10 hover:bg-danger/20 text-danger disabled:opacity-50"
                  >
                    {isDeleting ? 'Deleting...' : `Delete (${selectedClients.size})`}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => handleNavClick('/client/new')}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-300' : 'bg-surface-100 hover:bg-surface-200 text-surface-700'}`}
                    title="New Client"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                  <button
                    onClick={() => setShowBulkModal(true)}
                    className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-300' : 'bg-surface-100 hover:bg-surface-200 text-surface-700'}`}
                    title="Bulk Import"
                  >
                    📋 <span>Bulk</span>
                  </button>
                  <button
                    onClick={() => setIsSelectionMode(true)}
                    className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-300' : 'bg-surface-100 hover:bg-surface-200 text-surface-700'}`}
                    title="Bulk Delete"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-0.5">
              {['Admin', 'Manager', 'Team Lead'].includes(user?.role) && (
                <NavItem
                  icon={Users}
                  label="Admin Portal"
                  active={location.pathname === '/admin'}
                  onClick={() => handleNavClick('/admin')}
                  isDark={isDark}
                  compact={true}
                />
              )}
              <NavItem
                icon={Database}
                label="Data Feeder"
                active={location.pathname === '/data-feeder'}
                onClick={() => handleNavClick('/data-feeder')}
                isDark={isDark}
                compact={true}
              />
              <NavItem
                icon={Users}
                label="User Activity"
                active={location.pathname === '/user-activity'}
                onClick={() => handleNavClick('/user-activity')}
                isDark={isDark}
                compact={true}
              />
              {mcpStatus === 'disconnected' ? (
                <NavItem
                  icon={Cloud}
                  label="Connect Data"
                  active={false}
                  onClick={handleMcpConnect}
                  isDark={isDark}
                  compact={true}
                />
              ) : mcpStatus === 'connecting' ? (
                <NavItem
                  icon={Cloud}
                  label="Connecting..."
                  active={true}
                  onClick={() => {}}
                  isDark={isDark}
                  compact={true}
                />
              ) : (
                <div className="space-y-0.5">
                  <NavItem
                    icon={Cloud}
                    label={mcpStatus === 'syncing' ? 'Syncing...' : 'Data Connected ✓'}
                    active={true}
                    onClick={handleMcpSync}
                    isDark={isDark}
                    badge={mcpStatus === 'syncing' ? '⟳' : null}
                    compact={true}
                  />
                </div>
              )}

              {hsStatus === 'disconnected' ? (
                <NavItem
                  icon={Cloud}
                  label="Connect HubSpot"
                  active={false}
                  onClick={handleHsConnect}
                  isDark={isDark}
                  compact={true}
                />
              ) : hsStatus === 'connecting' ? (
                <NavItem
                  icon={Cloud}
                  label="Connecting HS..."
                  active={true}
                  onClick={() => {}}
                  isDark={isDark}
                  compact={true}
                />
              ) : (
                <div className="space-y-0.5">
                  <NavItem
                    icon={Cloud}
                    label={hsStatus === 'syncing' ? 'HS Syncing...' : 'HubSpot Connected ✓'}
                    active={true}
                    onClick={handleHsSync}
                    isDark={isDark}
                    badge={hsStatus === 'syncing' ? '⟳' : null}
                    compact={true}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pinned Bottom Footer (Profile & Timezone) - Never Pushed Off Screen */}
      <div id="sidebar-footer-profile" className={`shrink-0 pt-2 border-t space-y-1.5 px-3 pb-2 ${isDark ? 'border-surface-800 bg-surface-950/90' : 'border-surface-200 bg-surface-50'}`}>
          <div className="flex items-center justify-between">
            <button 
              id="sidebar-user-profile-button"
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="flex items-center gap-2 min-w-0 cursor-pointer group hover:opacity-85 text-left transition-all p-1 -m-1 rounded-xl hover:bg-surface-800/40"
              title="Click to edit profile, region & timezone settings"
            >
              <div className="w-8 h-8 rounded-full bg-violet-600/20 text-violet-400 flex items-center justify-center font-bold text-xs shrink-0 ring-1 ring-violet-500/30 group-hover:ring-violet-400 transition-all">
                {(user?.name && !user.name.includes('@') ? (user.name.includes('.') ? user.name.split('.')[0] : user.name) : (user?.email ? user.email.split('@')[0].split('.')[0] : 'Aditya')).charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col min-w-0">
                <span className={`text-xs font-semibold truncate group-hover:text-primary-400 transition-colors ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
                  {user?.name && !user.name.includes('@') 
                    ? (user.name.includes('.') ? user.name.split('.').map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ') : user.name)
                    : (user?.email ? user.email.split('@')[0].split(/[._]/).map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ') : 'Aditya Kumar')
                  }
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[9px] uppercase tracking-wider font-bold truncate ${isDark ? 'text-violet-400' : 'text-violet-600'}`}>{user?.role || 'CSM'}</span>
                  <span className={`text-[9px] font-medium opacity-60 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>• Edit</span>
                </div>
              </div>
            </button>
            
            <div className="flex items-center gap-1 shrink-0 relative" ref={accentMenuRef}>
              <button
                id="sidebar-accent-dropdown-btn"
                type="button"
                onClick={() => setShowAccentMenu(prev => !prev)}
                title="Theme Color"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isDark ? 'hover:bg-surface-800 text-surface-400 hover:text-primary-400' : 'hover:bg-surface-200 text-surface-500 hover:text-primary-600'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
              </button>
              {showAccentMenu && (
                <div
                  id="sidebar-accent-dropdown-menu"
                  className={`absolute bottom-full right-0 mb-2 w-40 rounded-xl border p-1.5 shadow-xl z-50 ${
                    isDark ? 'bg-surface-900 border-surface-700 text-surface-100' : 'bg-white border-surface-200 text-surface-800'
                  }`}
                >
                  <div className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Accent Color
                  </div>
                  {[
                    { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
                    { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
                    { id: 'emerald', label: 'Emerald', hex: '#10b981' },
                    { id: 'rose', label: 'Rose', hex: '#f43f5e' },
                    { id: 'slate', label: 'Slate', hex: '#64748b' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAccent(opt.id);
                        setShowAccentMenu(false);
                      }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                        accent === opt.id
                          ? isDark ? 'bg-surface-800 font-semibold text-white' : 'bg-surface-100 font-semibold text-surface-900'
                          : isDark ? 'hover:bg-surface-800/60 text-surface-300' : 'hover:bg-surface-50 text-surface-700'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: opt.hex }} />
                        <span>{opt.label}</span>
                      </span>
                      {accent === opt.id && <Check className="w-3.5 h-3.5 text-primary-500" />}
                    </button>
                  ))}
                </div>
              )}
              <ThemeToggle iconOnly />
              <button
                id="sidebar-logout-button"
                onClick={logout}
                title="Log Out"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isDark ? 'hover:bg-rose-500/15 text-surface-400 hover:text-rose-400' : 'hover:bg-rose-50 text-surface-400 hover:text-rose-500'}`}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        
        <BulkAddModal isOpen={showBulkModal} onClose={() => setShowBulkModal(false)} />
        <UserProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />

        {/* Bottom-Right Floating Compact Sync Toast (QuestionPro MCP & HubSpot) */}
        <div id="sync-floating-toast-stack" className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-72 max-w-[calc(100vw-2rem)] pointer-events-auto">
          <McpSyncLoader
            label="QuestionPro Sync"
            syncDetails={syncDetails}
            isDark={isDark}
            onStop={async () => {
              await api.post('/mcp/sync/stop').catch(() => {});
              setMcpStatus('connected');
            }}
          />
          <McpSyncLoader
            label="HubSpot Sync"
            syncDetails={hsSyncDetails}
            isDark={isDark}
            onStop={async () => {
              await api.post('/mcp/hubspot/sync/stop').catch(() => {});
              setHsStatus('connected');
            }}
          />
        </div>
      </div>
    );
  }

function McpSyncLoader({ label = 'Data Sync', syncDetails, isDark, onStop }) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (syncDetails?.is_syncing) {
      setDismissed(false);
    }
  }, [syncDetails?.is_syncing]);

  useEffect(() => {
    if (syncDetails?.completed && !syncDetails?.is_syncing && !syncDetails?.error) {
      const timer = setTimeout(() => setDismissed(true), 5000);
      return () => clearTimeout(timer);
    }
  }, [syncDetails?.completed, syncDetails?.is_syncing, syncDetails?.error]);

  if (dismissed || !syncDetails || (!syncDetails.is_syncing && !syncDetails.completed && !syncDetails.error)) {
    return null;
  }

  const progress = Math.min(100, Math.max(0, Number(syncDetails.progress) || 0));
  const isComplete = Boolean(syncDetails.completed && !syncDetails.is_syncing && !syncDetails.error);
  const hasError = Boolean(syncDetails.error);
  const total = Number(syncDetails.total) || 0;
  const processed = Number(syncDetails.processed) || 0;
  const syncedCount = syncDetails.success_count ?? processed;

  if (isComplete) {
    return (
      <div className={`rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md flex items-center gap-2 text-xs ${
        isDark ? 'bg-surface-900/95 border-emerald-500/30 text-surface-100' : 'bg-white/95 border-emerald-200 text-surface-800'
      }`}>
        <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span className="font-medium truncate flex-1">{label}: {syncedCount}/{total} synced</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className={`text-[11px] px-1 rounded cursor-pointer ${isDark ? 'text-surface-400 hover:text-white' : 'text-surface-400 hover:text-surface-700'}`}
          aria-label="Dismiss sync notice"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border p-2.5 space-y-1.5 shadow-xl backdrop-blur-md ${isDark ? 'bg-surface-900/95 border-surface-700' : 'bg-white/95 border-surface-200'}`}>
      <div className="flex items-center gap-2">
        <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
          hasError ? 'bg-rose-500/15 text-rose-500' : 'bg-primary-500/15 text-primary-500'
        }`}>
          {hasError ? <XCircle className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5 animate-pulse" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className={`text-xs font-semibold truncate ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
            {hasError ? `${label} Failed` : label}
          </div>
          <div className={`text-[11px] truncate ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            {syncDetails.current_client || syncDetails.message}
          </div>
        </div>
        <span className={`text-[11px] font-bold ${isDark ? 'text-surface-200' : 'text-surface-700'}`}>
          {progress}%
        </span>
        {syncDetails.is_syncing && onStop && (
          <button
            type="button"
            onClick={onStop}
            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
          >
            Stop
          </button>
        )}
        {hasError && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className={`text-[11px] px-1 rounded cursor-pointer ${isDark ? 'text-surface-400 hover:text-white' : 'text-surface-400 hover:text-surface-700'}`}
          >
            ✕
          </button>
        )}
      </div>

      <div className={`h-1 rounded-full overflow-hidden ${isDark ? 'bg-surface-800' : 'bg-surface-100'}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${hasError ? 'bg-rose-500' : 'bg-primary-500'}`}
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className={`flex items-center justify-between text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
        <span>{total ? `${processed}/${total} clients` : syncDetails.message}</span>
        <span>{syncedCount} synced</span>
      </div>
    </div>
  );
}

function NavItem({ icon: Icon, label, active, onClick, isDark, badge, compact }) {
  return (
    <button
      onClick={onClick}
      className={`
        w-full flex items-center gap-2 ${compact ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm'} rounded-lg font-medium transition-colors cursor-pointer
        ${active
          ? isDark ? 'bg-primary-600/15 text-primary-400' : 'bg-primary-50 text-primary-600'
          : isDark ? 'text-surface-400 hover:text-surface-200 hover:bg-surface-800' : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
        }
      `}
    >
      <Icon className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
      <span className="flex-1 text-left truncate">{label}</span>
      {badge && (
        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-danger text-white shrink-0">{badge}</span>
      )}
    </button>
  );
}

