'use client';
import { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from '@/components/common/NavigationShim';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Edit3, 
  ArrowLeft, 
  Brain, 
  CheckSquare, 
  Cloud, 
  AlertCircle, 
  AlertTriangle, 
  Sparkles,
  ChevronDown,
  Activity,
  History,
  Users,
  ShieldAlert,
  DollarSign,
  Check,
  Globe,
  MessageSquare,
  X
} from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';
import { Button } from '../ui/Button';
import { ClientOverview } from '../../features/client-overview';
import { ClientForm } from './ClientForm';
import { AICompanyResearcher } from './AICompanyResearcher';
import { ProjectBoard } from '../projects/ProjectBoard';
import { CommunicationTimeline } from '../communications/CommunicationTimeline';
import { RelationshipTimeline } from '../timeline/RelationshipTimeline';
import { ClientUserList } from '../users/ClientUserList';
import { TicketsList } from '../tickets/TicketsList';
import { ClientAnalytics } from '../analytics/ClientAnalytics';
import { PaymentsList } from '../payments/PaymentsList';
import { CheckpointsTab } from '../../features/checkpoints';
import { DealsTab } from '../deals/DealsTab';
import { EscalationModal } from '../escalations/EscalationModal';
import { EscalationsTab } from '../escalations/EscalationsTab';
import { InternalCommsThread } from '../communications/InternalCommsThread';
import { ConfirmCheckinModal, LeadershipCheckinReadOnlyModal } from './ConfirmCheckinModal';
import { DraftCheckinModal } from './DraftCheckinModal';
import { CLIENT_STATUS_OPTIONS, RENEWAL_STATUS_OPTIONS, STATUS_COLORS } from '../../utils/constants';

// Primary core tabs in exact sequence requested by user
const PRIMARY_TABS = [
  'Overview', 
  'Analytics', 
  'Checkpoints', 
  'Surveys', 
  'Support', 
  'Activity Logs', 
  'Project Add Ons', 
  'Escalations'
];

// Secondary deep-dive tabs housed in the sleek "More" dropdown
const MORE_TABS = [
  { id: 'Payments', label: 'Payments', icon: DollarSign },
  { id: 'Timeline', label: 'Timeline', icon: History },
  { id: 'Contacts', label: 'Contacts', icon: Users }
];

export function ClientProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { selectedClient, setSelectedClientId, fetchClients } = useContext(AppContext);
  
  const [activeTab, setActiveTab] = useState('Overview');
  const [showEditForm, setShowEditForm] = useState(false);
  const [client, setClient] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [accountManagerName, setAccountManagerName] = useState('');
  const [customerSuccessManagerName, setCustomerSuccessManagerName] = useState('');
  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [showConfirmCheckinModal, setShowConfirmCheckinModal] = useState(false);
  const [showLeadershipCheckinModal, setShowLeadershipCheckinModal] = useState(false);
  const [showDraftCheckinModal, setShowDraftCheckinModal] = useState(false);
  const [activeEscalations, setActiveEscalations] = useState([]);
  const [showCommsDrawer, setShowCommsDrawer] = useState(false);
  const [commsSummary, setCommsSummary] = useState({ total: 0, unread: 0 });
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const moreMenuRef = useRef(null);

  const isMoreTabActive = MORE_TABS.some(tab => tab.id === activeTab);

  // Close "More" dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setIsMoreMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-switch tab or open comms drawer based on URL query param (e.g. ?tab=checkpoints or ?comms=1)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const commsParam = params.get('comms');
      if (commsParam === '1' || (tabParam && tabParam.toLowerCase() === 'team comms')) {
        setShowCommsDrawer(true);
      }
      if (tabParam) {
        const matched = PRIMARY_TABS.find(t => t.toLowerCase() === tabParam.toLowerCase())
          || MORE_TABS.find(t => t.id.toLowerCase() === tabParam.toLowerCase() || t.label.toLowerCase() === tabParam.toLowerCase())?.id;
        if (matched) {
          setActiveTab(matched);
        }
      }
    }
  }, [id]);

  const loadCommsSummary = useCallback(() => {
    if (!id || id === 'new') return;
    api.get(`/internal-comms?client_id=${id}`)
      .then((res) => {
        setCommsSummary({
          total: res?.message_count || (res?.messages || []).length || 0,
          unread: res?.unread_count || 0,
        });
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    loadCommsSummary();
    const timer = setInterval(loadCommsSummary, 6000);
    return () => clearInterval(timer);
  }, [loadCommsSummary]);

  const loadClientEscalations = useCallback(() => {
    if (!id || id === 'new') return;
    api.escalations.getByClient(id)
      .then(data => {
        const active = (Array.isArray(data) ? data : []).filter(e => e.status !== 'Resolved' && e.status !== 'Closed');
        setActiveEscalations(active);
      })
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    loadClientEscalations();
  }, [loadClientEscalations]);

  useEffect(() => {
    if (id === 'new') {
      setShowEditForm(true);
      return;
    }
    setSelectedClientId(Number(id) || id);
  }, [id, setSelectedClientId]);

  useEffect(() => {
    if (id === 'new') return;
    setIsLoading(true);
    setLoadError(null);
    setLogoFailed(false);
    api.get(`/clients/${id}`)
      .then(data => {
        setClient(data);
        if (data.am_id || data.csm_id) {
          api.get('/admin/users').then(users => {
            if (!Array.isArray(users)) return;
            if (data.am_id) {
              const am = users.find(u => u.id === data.am_id);
              if (am) setAccountManagerName(am.name);
            }
            if (data.csm_id) {
              const csm = users.find(u => u.id === data.csm_id);
              if (csm) setCustomerSuccessManagerName(csm.name);
            }
          }).catch(() => {});
        }
      })
      .catch(err => {
        console.error('Failed to load client:', err);
        setLoadError(err.message || 'Client not found or you do not have permission to view it.');
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [id]);

  const displayClient = client || selectedClient;

  const handleAiAnalysis = async () => {
    setIsAnalyzing(true);
    try {
      const updatedClient = await api.post(`/clients/${id}/ai-analyze`);
      setClient(prev => (prev ? { ...prev, ...updatedClient } : updatedClient));
      await handleDataUpdate();
      showToast({
        title: 'AI Summary Updated',
        message: `Generated AI health assessment for ${displayClient?.name || 'client'}`,
        type: 'success'
      });
    } catch (err) {
      console.error('AI Analysis failed:', err);
      showToast({
        title: 'AI Analysis Failed',
        message: err.message || 'AI Analysis failed.',
        type: 'error'
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const [isSyncingMcp, setIsSyncingMcp] = useState(false);
  const [syncKey, setSyncKey] = useState(0);

  const handleSyncMcp = async () => {
    setIsSyncingMcp(true);
    try {
      const [mcpSt, hsSt] = await Promise.all([
        api.get('/mcp/status').catch(() => ({ connected: false })),
        api.get('/mcp/hubspot/status').catch(() => ({ connected: false }))
      ]);
      if (!mcpSt?.connected && !mcpSt?.is_authenticated && !hsSt?.connected && !hsSt?.is_authenticated) {
        showToast({
          title: 'Connect Integration First',
          message: "Click 'Connect Data' or 'Connect HubSpot' in the left sidebar first to sync this client.",
          type: 'warning'
        });
        return;
      }

      const updatedClient = await api.post(`/mcp/sync/client/${id}`, {});
      setClient(prev => (prev ? { ...prev, ...updatedClient } : updatedClient));
      await handleDataUpdate();
      setSyncKey(prev => prev + 1);
      showToast({
        title: 'Sync Completed',
        message: `${displayClient?.name || 'Client'} synchronized with QuestionPro & HubSpot`,
        type: 'success'
      });
    } catch (err) {
      if (err.message && /401|not authenticated|expired|connect/i.test(err.message)) {
        // Refresh UI first in case HubSpot communications/deals/contacts synced before QuestionPro 401
        await handleDataUpdate();
        setSyncKey(prev => prev + 1);
        showToast({
          title: 'Re-Authentication Required',
          message: err.message || 'Access token expired. Reconnect Data Sync or HubSpot in the left sidebar.',
          type: 'warning'
        });
      } else {
        console.error('Failed to sync client with MCP', err);
        showToast({
          title: 'Sync Failed',
          message: err.message || 'Sync failed. Check your Data Sync / HubSpot connection.',
          type: 'error'
        });
      }
    } finally {
      setIsSyncingMcp(false);
    }
  };

  const handleCheckinClick = () => {
    if (user?.role === 'Manager' || user?.role === 'Team Lead') {
      setShowLeadershipCheckinModal(true);
    } else {
      setShowConfirmCheckinModal(true);
    }
  };

  const handleCheckInToggle = async () => {
    try {
      const updatedClient = await api.post(`/clients/${id}/toggle-checkin`);
      setClient(updatedClient);
      fetchClients();
    } catch (err) {
      console.error('Failed to toggle check-in', err);
    }
  };

  const handleStatusChange = async (field, newValue) => {
    try {
      const payload = { [field]: newValue };
      if (field === 'status') {
        if (newValue === 'Active') payload.renewal_status = 'Active';
        if (newValue === 'Churned' || newValue === 'Inactive') payload.renewal_status = 'Cancelled';
      } else if (field === 'renewal_status') {
        if (newValue === 'Cancelled') payload.status = 'Churned';
        else payload.status = 'Active'; 
      }

      const updatedClient = await api.patch(`/clients/${id}`, payload);
      setClient(updatedClient);
      fetchClients();
    } catch (err) {
      console.error(`Failed to update ${field}`, err);
    }
  };

  const handleDataUpdate = async () => {
    fetchClients();
    try {
      const fresh = await api.get(`/clients/${id}`);
      setClient(fresh);
    } catch {}
  };

  if (id === 'new') {
    return (
      <ClientForm
        isOpen={true}
        onClose={() => navigate('/')}
        onSaved={() => {
          fetchClients();
          navigate('/');
        }}
      />
    );
  }

  if (loadError) {
    return (
      <div id="client-profile-error" className="flex flex-col items-center justify-center h-full p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-surface-900'}`}>
          Unable to Load Client
        </h2>
        <p className={`text-sm max-w-md ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          {loadError}
        </p>
        <button
          onClick={() => { setSelectedClientId(null); navigate('/'); }}
          className="px-4 py-2 text-sm font-medium rounded-xl bg-primary-600 hover:bg-primary-700 text-white transition-colors cursor-pointer"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  if (isLoading || !displayClient) {
    return (
      <div id="client-profile-loading" className="flex items-center justify-center h-full">
        <div className={`text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
          Loading client...
        </div>
      </div>
    );
  }

  const isChurnedOrInactive =
    displayClient?.status === 'Churned' ||
    displayClient?.status === 'Inactive' ||
    displayClient?.renewal_status === 'Churned' ||
    displayClient?.renewal_status === 'Cancelled';

  return (
    <div id="client-profile-root" data-component="ClientProfile" className="client-profile-container h-full flex flex-col relative z-0">

      {/* Decluttered Header */}
      <div id="client-profile-header" className={`sticky top-0 z-30 px-3 sm:px-6 pt-3 sm:pt-4 border-b ${isDark ? 'border-surface-800 bg-surface-900' : 'border-surface-200 bg-white shadow-xs'}`}>
        
        <div id="client-header-top-row" className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 mb-3">
          
          {/* Identity & Status Stack */}
          <div id="client-identity-group" className="flex items-center gap-3">
            <button
              id="client-back-btn"
              onClick={() => { setSelectedClientId(null); navigate('/'); }}
              className={`p-2 rounded-xl border transition-all ${isDark ? 'border-surface-700 bg-surface-800 hover:bg-surface-700 text-surface-400' : 'border-surface-200 bg-surface-50 hover:bg-surface-100 text-surface-500'}`}
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            
            {displayClient.logo_url && !logoFailed ? (
              <img 
                id="client-logo-img"
                src={displayClient.logo_url} 
                alt={`${displayClient.name} logo`} 
                onError={() => setLogoFailed(true)}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-surface-200 dark:border-surface-700 flex-shrink-0 p-0.5"
              />
            ) : (
              <div 
                id="client-logo-fallback"
                className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs bg-primary-600 text-white flex-shrink-0 shadow-xs"
              >
                {displayClient.name ? displayClient.name.charAt(0).toUpperCase() : 'C'}
              </div>
            )}
            
            <div>
              <div className="flex items-center gap-2.5">
                <h1 id="client-name-title" className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
                  {displayClient.name}
                </h1>
                {displayClient.external_id && (
                  <span id="client-org-id-badge" className={`text-[11px] font-mono px-2 py-0.5 rounded-md border ${isDark ? 'bg-surface-800/80 border-surface-700 text-surface-400' : 'bg-surface-100 border-surface-200 text-surface-600'}`}>
                    Org: {displayClient.external_id}
                  </span>
                )}
              </div>

              {/* Status Selectors */}
              <div id="client-status-selectors" className="flex flex-wrap items-center gap-2 mt-1">
                <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] ${isDark ? 'bg-surface-800/60 border-surface-700' : 'bg-surface-50 border-surface-200'}`}>
                  <span className={`uppercase font-bold tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Status:</span>
                  <select
                    id="client-status-dropdown"
                    value={displayClient.status}
                    onChange={(e) => handleStatusChange('status', e.target.value)}
                    className={`text-[11px] font-semibold cursor-pointer outline-none bg-transparent ${STATUS_COLORS[displayClient.status] || STATUS_COLORS.Active}`}
                  >
                    {CLIENT_STATUS_OPTIONS.map(opt => <option key={opt} value={opt} className={isDark ? 'bg-surface-900 text-white' : 'bg-white text-surface-900'}>{opt}</option>)}
                  </select>
                </div>
                
                <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] ${isDark ? 'bg-surface-800/60 border-surface-700' : 'bg-surface-50 border-surface-200'}`}>
                  <span className={`uppercase font-bold tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Renewal:</span>
                  <select
                    id="client-renewal-dropdown"
                    value={displayClient.renewal_status || 'Active'}
                    onChange={(e) => handleStatusChange('renewal_status', e.target.value)}
                    className={`text-[11px] font-semibold cursor-pointer outline-none bg-transparent ${STATUS_COLORS[displayClient.renewal_status || 'Active'] || STATUS_COLORS.Active}`}
                  >
                    {RENEWAL_STATUS_OPTIONS.map(opt => <option key={opt} value={opt} className={isDark ? 'bg-surface-900 text-white' : 'bg-white text-surface-900'}>{opt}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Decluttered Header Actions */}
          <div id="client-header-actions" className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:ml-auto">
            {/* Internal Communication Top Icon Button (exact indicator for account comms) */}
            <div className="relative group">
              <Button
                id="client-internal-comms-top-btn"
                variant={showCommsDrawer ? 'primary' : 'outline'}
                size="sm"
                icon={MessageSquare}
                onClick={() => setShowCommsDrawer((prev) => !prev)}
                className={`p-2 relative transition-all ${
                  showCommsDrawer
                    ? 'bg-primary-600 text-white shadow-xs ring-2 ring-primary-500/50'
                    : commsSummary.unread > 0
                      ? isDark
                        ? 'bg-rose-500/15 border-rose-500/50 text-rose-300 hover:bg-rose-500/25'
                        : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                      : commsSummary.total > 0
                        ? isDark
                          ? 'bg-primary-500/15 border-primary-500/50 text-primary-300 hover:bg-primary-500/25'
                          : 'bg-primary-50 border-primary-300 text-primary-700 hover:bg-primary-100'
                        : isDark
                          ? 'bg-surface-800/80 border-surface-700 text-surface-300 hover:text-primary-300 hover:bg-surface-700'
                          : 'bg-white border-surface-200 text-surface-600 hover:text-primary-600 hover:bg-primary-50'
                }`}
                title={
                  commsSummary.unread > 0
                    ? `${commsSummary.unread} unread internal communication(s)`
                    : commsSummary.total > 0
                      ? `${commsSummary.total} internal communication(s) on this account`
                      : 'Open internal communication thread'
                }
              />
              {(commsSummary.unread > 0 || commsSummary.total > 0) && (
                <span
                  className={`pointer-events-none absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center shadow-md ${
                    commsSummary.unread > 0
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-primary-500 text-white'
                  }`}
                >
                  {commsSummary.unread > 0 ? commsSummary.unread : commsSummary.total}
                </span>
              )}
              <div className="pointer-events-none absolute -bottom-9 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 bg-surface-900 text-surface-100 border border-surface-700 shadow-2xl flex flex-col items-center">
                <span>Internal Comms</span>
                <span className="text-[9px] font-normal text-surface-400">
                  {commsSummary.total > 0 ? `${commsSummary.total} msg${commsSummary.total === 1 ? '' : 's'} on account` : 'Start Team Thread'}
                </span>
              </div>
            </div>

            {/* Researcher Top Icon Button */}
            {!isChurnedOrInactive && (
              <div className="relative group">
                <Button
                  id="client-ai-researcher-top-btn"
                  variant={activeTab === 'AI Researcher' ? 'primary' : 'outline'}
                  size="sm"
                  icon={Globe}
                  onClick={() => setActiveTab(activeTab === 'AI Researcher' ? 'Overview' : 'AI Researcher')}
                  className={`p-2 transition-all ${
                    activeTab === 'AI Researcher'
                      ? 'bg-primary-600 text-white shadow-xs ring-2 ring-primary-500/50'
                      : isDark ? 'bg-surface-800/80 border-surface-700 text-primary-400 hover:text-primary-300 hover:bg-surface-700' : 'bg-white border-surface-200 text-primary-600 hover:bg-primary-50'
                  }`}
                  title="AI Researcher: Finds about company from Web & checks answers live"
                />
                <div className="pointer-events-none absolute -bottom-9 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 bg-surface-900 text-surface-100 border border-surface-700 shadow-2xl flex flex-col items-center">
                  <span>AI Researcher</span>
                  <span className="text-[9px] font-normal text-surface-400">Web Intel & Live Answers</span>
                </div>
              </div>
            )}

            <Button
              id="client-ai-analysis-btn"
              variant="outline"
              size="sm"
              icon={Brain}
              loading={isAnalyzing}
              onClick={handleAiAnalysis}
              className={`ai-analyze-action-btn ${isDark ? 'bg-primary-950/40 border-primary-800/70 text-primary-300 hover:bg-primary-900/50' : 'bg-primary-50 border-primary-200 text-primary-700 hover:bg-primary-100'}`}
            >
              {isChurnedOrInactive ? 'Run Churn Analysis' : 'Run AI Analysis'}
            </Button>

            {!isChurnedOrInactive && user?.role !== 'Account Manager' && (
              <Button
                id="client_checkin_action_btn"
                variant={displayClient.monthly_checkin_done ? 'success' : 'danger'}
                size="sm"
                icon={CheckSquare}
                onClick={handleCheckinClick}
                className="client-checkin-action-btn font-medium"
              >
                {displayClient.monthly_checkin_done ? 'Checked In' : 'Check-In'}
              </Button>
            )}

            {!isChurnedOrInactive && user?.role === 'Account Manager' && (
              <Button
                id="client-qbr-btn"
                variant={displayClient.qbr_status === 'Done' ? 'success' : 'outline'}
                size="sm"
                icon={CheckSquare}
                onClick={async () => {
                  try {
                    const updated = await api.post(`/clients/${id}/toggle-qbr`);
                    setClient(updated);
                    fetchClients();
                  } catch (err) {
                    console.error('QBR toggle failed', err);
                  }
                }}
                className="client-qbr-action-btn font-medium"
              >
                {displayClient.qbr_status === 'Done' ? 'QBR Completed' : 'QBR Review'}
              </Button>
            )}

            {!isChurnedOrInactive && (
              <Button
                id="client-escalate-btn"
                variant="danger"
                size="sm"
                icon={AlertTriangle}
                onClick={() => setShowEscalateModal(true)}
                className="client-escalate-action-btn shadow-xs"
              >
                Escalate
              </Button>
            )}

            {/* Subtle Utility Actions Group */}
            <div className="flex items-center gap-1 pl-1 border-l border-surface-200 dark:border-surface-700">
              <Button
                id="client-sync-mcp-btn"
                variant="ghost"
                size="sm"
                icon={Cloud}
                loading={isSyncingMcp}
                onClick={handleSyncMcp}
                title="Sync MCP & HubSpot Data"
                className="p-2 text-surface-400 hover:text-surface-200"
              />
              
              <Button
                id="client-edit-profile-btn"
                variant="ghost"
                size="sm"
                icon={Edit3}
                onClick={() => setShowEditForm(true)}
                title="Edit Client Profile"
                className="p-2 text-surface-400 hover:text-surface-200"
              />
            </div>
          </div>

        </div>

        {/* Clean, Non-Wrapping Single-Row Navigation Bar */}
        <div id="client-nav-bar" className="client-nav-tabs flex items-center justify-between border-t border-surface-200/60 dark:border-surface-800 pt-1 relative">
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <div id="client-primary-tabs" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {PRIMARY_TABS.map(tab => (
                <button
                  key={tab}
                  id={`tab-btn-${tab.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`
                    px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5
                    ${activeTab === tab
                      ? isDark
                        ? 'border-primary-500 text-primary-400 font-bold'
                        : 'border-primary-500 text-primary-600 font-bold'
                      : isDark
                        ? 'border-transparent text-surface-400 hover:text-surface-200 hover:border-surface-700'
                        : 'border-transparent text-surface-500 hover:text-surface-800 hover:border-surface-300'
                    }
                  `}
                >
                  <span>{tab}</span>
                  {tab === 'Escalations' && activeEscalations.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                      {activeEscalations.length}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Sleek "More" Dropdown: Outside horizontal scroll container so popup is 100% visible and unclipped */}
            <div className="relative shrink-0 ml-1" ref={moreMenuRef}>
              <button
                id="tab-more-dropdown-btn"
                type="button"
                onClick={() => setIsMoreMenuOpen(prev => !prev)}
                className={`
                  px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap
                  ${isMoreTabActive
                    ? isDark
                      ? 'border-primary-500 text-primary-400 font-bold'
                      : 'border-primary-500 text-primary-600 font-bold'
                    : isDark
                      ? 'border-transparent text-surface-400 hover:text-surface-200 hover:border-surface-700'
                      : 'border-transparent text-surface-500 hover:text-surface-800 hover:border-surface-300'
                  }
                `}
              >
                <span>More</span>
                {isMoreTabActive && (
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide ${
                    isDark ? 'bg-primary-500/20 text-primary-300 border border-primary-500/30' : 'bg-primary-100 text-primary-700 border border-primary-200'
                  }`}>
                    {activeTab}
                  </span>
                )}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isMoreMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMoreMenuOpen && (
                <div 
                  id="tab-more-menu-popup"
                  className={`absolute right-0 top-full mt-1.5 w-56 rounded-xl border shadow-2xl z-[100] py-1.5 backdrop-blur-2xl ${
                    isDark ? 'bg-surface-900/95 border-surface-700 text-surface-200' : 'bg-white/95 border-surface-200 text-surface-800'
                  }`}
                  style={{ boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4)' }}
                >
                  <div className={`px-3.5 py-1 text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Additional Modules
                  </div>
                  {MORE_TABS.map(tab => {
                    const TabIcon = tab.icon;
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`more-tab-btn-${tab.id.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id);
                          setIsMoreMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? isDark ? 'bg-primary-950/70 text-primary-400 font-bold' : 'bg-primary-50 text-primary-700 font-bold'
                            : isDark ? 'text-surface-300 hover:bg-surface-800/80 hover:text-white' : 'text-surface-700 hover:bg-surface-100'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <TabIcon className="w-4 h-4 opacity-80" />
                          <span>{tab.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {tab.id === 'Escalations' && activeEscalations.length > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                              {activeEscalations.length}
                            </span>
                          )}
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-primary-400" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Missing Primary Contact Prompt Banner (Item 3) */}
        {!displayClient.main_contact_email && (!displayClient.users || displayClient.users.length === 0) && (
          <div
            id="client-missing-contacts-banner"
            className={`mb-4 px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
              isDark ? 'bg-amber-950/30 border-amber-800/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                <strong>Primary Contact missing:</strong> Please add the Primary Contact Name &amp; Email so QuestionPro Org ID matching and HubSpot Activity Logs sync accurately.
              </span>
            </div>
            <button
              id="client-add-primary-contact-btn"
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="px-3 py-1 rounded-lg text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors cursor-pointer"
            >
              Add Contact
            </button>
          </div>
        )}

        {/* Active Escalation Quick Banner */}
        {activeEscalations.length > 0 && activeTab !== 'Escalations' && (
          <div
            id="active-escalation-banner"
            onClick={() => setActiveTab('Escalations')}
            className={`mx-1 my-2 p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
              isDark
                ? 'bg-rose-950/30 border-rose-800/40 hover:bg-rose-950/40 text-rose-200'
                : 'bg-rose-50 border-rose-200 hover:bg-rose-100/70 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
              <span>{activeEscalations.length} active escalation(s) pending review</span>
            </div>
            <span className="text-xs font-bold underline">View Escalation &rarr;</span>
          </div>
        )}

      </div>

      {/* Tab Content Area: Instant & Flicker-Free Transitions */}
      <div id="client-profile-content-area" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar relative z-0">
        <div
          id={`tab-content-panel-${activeTab.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
          className="min-h-full flex flex-col"
        >
              {activeTab === 'Overview' && (
                <ClientOverview 
                  key={`overview-${displayClient.id}-${syncKey}`} 
                  client={displayClient} 
                  amName={accountManagerName} 
                  csmName={customerSuccessManagerName} 
                  onEditProfile={() => setShowEditForm(true)} 
                  onUpdate={async (updatedClient) => {
                    if (updatedClient) {
                      setClient(prev => (prev ? { ...prev, ...updatedClient } : updatedClient));
                    }
                    await handleDataUpdate();
                  }} 
                />
              )}
              {activeTab === 'AI Researcher' && (
                <AICompanyResearcher 
                  key={`ai-research-${displayClient.id}`} 
                  clientId={displayClient.id} 
                  client={displayClient} 
                />
              )}
              {activeTab === 'Checkpoints' && (
                <CheckpointsTab 
                  key={`checkpoints-${displayClient.id}-${syncKey}`} 
                  client={displayClient} 
                  onUpdate={() => {
                    fetchClients();
                    if (id !== 'new') {
                      api.get(`/clients/${id}`).then(data => setClient(data));
                    }
                  }} 
                />
              )}
              {activeTab === 'Analytics' && (
                <ClientAnalytics 
                  key={`analytics-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  client={displayClient} 
                />
              )}
              {activeTab === 'Surveys' && (
                <ProjectBoard 
                  key={`surveys-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {activeTab === 'Support' && (
                <TicketsList 
                  key={`tickets-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {activeTab === 'Payments' && (
                <PaymentsList 
                  key={`payments-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {(activeTab === 'Project Add Ons' || activeTab === 'Projects/Add-Ons') && (
                <DealsTab 
                  key={`deals-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {activeTab === 'Escalations' && (
                <EscalationsTab 
                  key={`esc-${displayClient.id}-${syncKey}`} 
                  client={displayClient} 
                  onUpdate={loadClientEscalations} 
                />
              )}
              {activeTab === 'Activity Logs' && (
                <CommunicationTimeline 
                  key={`comms-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {activeTab === 'Timeline' && (
                <RelationshipTimeline 
                  key={`timeline-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  onUpdate={handleDataUpdate} 
                />
              )}
              {activeTab === 'Contacts' && (
                <ClientUserList 
                  key={`contacts-${displayClient.id}-${syncKey}`} 
                  clientId={displayClient.id} 
                  client={displayClient} 
                  onUpdate={handleDataUpdate} 
                />
              )}
        </div>
      </div>

      {/* Edit Modal */}
      <ClientForm
        isOpen={showEditForm}
        onClose={() => setShowEditForm(false)}
        client={displayClient}
        onSaved={(savedClient) => {
          setShowEditForm(false);
          if (savedClient?.id) setClient(savedClient);
          setSyncKey(k => k + 1);
          fetchClients();
          api.get(`/clients/${id}`).then(setClient).catch(() => {});
        }}
      />

      {/* Escalate Modal */}
      <EscalationModal
        isOpen={showEscalateModal}
        onClose={() => setShowEscalateModal(false)}
        clientId={displayClient?.id}
        clientName={displayClient?.name}
        onSuccess={() => {
          loadClientEscalations();
          handleDataUpdate();
        }}
      />

      {/* CSM Check-In Outreach Confirmation Modal */}
      <ConfirmCheckinModal
        isOpen={showConfirmCheckinModal}
        onClose={() => setShowConfirmCheckinModal(false)}
        client={displayClient}
        onSuccess={(updated) => {
          setClient(updated);
          fetchClients();
        }}
        onOpenDraftModal={() => setShowDraftCheckinModal(true)}
      />

      {/* Leadership View-Only Check-In Modal */}
      <LeadershipCheckinReadOnlyModal
        isOpen={showLeadershipCheckinModal}
        onClose={() => setShowLeadershipCheckinModal(false)}
        client={displayClient}
      />

      {/* AI Draft Check-In Email Modal */}
      <DraftCheckinModal
        isOpen={showDraftCheckinModal}
        onClose={() => setShowDraftCheckinModal(false)}
        client={displayClient}
        onEmailSent={() => {
          fetchClients();
          api.get(`/clients/${id}`).then(setClient).catch(() => {});
        }}
      />

      {/* Floating Non-Blocking Internal Communication Window (Portaled above all sidebars, single clean header, zero page blur) */}
      {typeof document !== 'undefined' && showCommsDrawer && createPortal(
        <div
          id="internal_comms_floating_panel"
          className={`fixed bottom-5 right-5 z-[9999] w-[520px] max-w-[calc(100vw-2rem)] h-[580px] max-h-[82vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
            isDark
              ? 'bg-surface-950 border-surface-700 shadow-black/70'
              : 'bg-white border-surface-300 shadow-surface-900/20'
          }`}
        >
          <InternalCommsThread
            clientId={displayClient.id}
            clientName={displayClient.name}
            onThreadUpdated={loadCommsSummary}
            headerActions={
              <button
                id="internal_comms_close_btn"
                type="button"
                onClick={() => setShowCommsDrawer(false)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'bg-surface-800 border-surface-700 text-surface-200 hover:bg-surface-700 hover:text-white'
                    : 'bg-white border-surface-300 text-surface-700 hover:bg-surface-100 hover:text-surface-900'
                }`}
                title="Close"
              >
                <span>Close</span>
                <X className="w-3.5 h-3.5" />
              </button>
            }
          />
        </div>,
        document.body
      )}
    </div>
  );
}
