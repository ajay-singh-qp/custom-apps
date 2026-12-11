'use client';
import { useState, useEffect, useContext } from 'react';
import { useNavigate } from '@/components/common/NavigationShim';
import { api } from '../../api/client';
import { AddClientModal } from '../client/AddClientModal';
import { BulkAddModal } from '../client/BulkAddModal';
import { useTheme } from '../../context/ThemeContext';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { AppContext } from '../../context/AppContext';
import { Cloud, Users, Building2, Activity, ShieldAlert, MoreVertical, ChevronDown, ChevronRight, Plus, Trash2, Sliders, Globe, TrendingUp, DollarSign, CheckCircle2, Calendar, AlertTriangle, Zap, Search, UserX, UserCheck } from 'lucide-react';
import { CSMRevenueModal } from './CSMRevenueModal';
import { AdminTaxonomyManager } from './AdminTaxonomyManager';
import { AdminSyncScheduler } from './AdminSyncScheduler';
import { AdminLivePatchManager } from './AdminLivePatchManager';
import { AdminChangeLogs } from './AdminChangeLogs';
import { AdminAuditLogs } from './AdminAuditLogs';
import { AdminEscalationSettings } from './AdminEscalationSettings';
import { AdminThemeCustomizer } from './AdminThemeCustomizer';
import { AdminBackendJobs } from './AdminBackendJobs';
import { AdminFormulasManager } from './AdminFormulasManager';
import { FileText, History, ShieldAlert as ShieldIcon, Palette, Cpu, Calculator } from 'lucide-react';
import { useAlertModal } from '@/context/AlertModalContext';

export function AdminPortal() {
  const { isDark } = useTheme();
  const { showConfirm, showAlert } = useAlertModal();
  const navigate = useNavigate();
  const { setSelectedClientId, refreshAll, clients: contextClients } = useContext(AppContext);
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState(contextClients || []);
  const [loading, setLoading] = useState(!contextClients || contextClients.length === 0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [adminTab, setAdminTab] = useState('assignments'); // 'assignments' | 'taxonomy'
  const [isUnassignedModalOpen, setIsUnassignedModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [error, setError] = useState('');
  const [showClientForm, setShowClientForm] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'CSM',
    region: 'US',
    manager_id: ''
  });
  const [expandedCsms, setExpandedCsms] = useState(new Set());
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignCsm, setAssignCsm] = useState(null);
  const [selectedClientToAssign, setSelectedClientToAssign] = useState('');
  const [assignSearch, setAssignSearch] = useState('');
  const [assignFilterMode, setAssignFilterMode] = useState('unassigned');
  const [assigningClientId, setAssigningClientId] = useState(null);
  const [reassignConfirm, setReassignConfirm] = useState(null);
  const [selectedToUnassign, setSelectedToUnassign] = useState(new Set());
  const [selectedToAssign, setSelectedToAssign] = useState(new Set());
  const [bulkAssignCsmId, setBulkAssignCsmId] = useState('');
  const [selectedRevenueCsm, setSelectedRevenueCsm] = useState(null);
  const [revenueInitialFilter, setRevenueInitialFilter] = useState('all');
  const [csmClientFilters, setCsmClientFilters] = useState({});

  const regions = ["US", "Canada", "EU Region", "AMEA"];
  const roles = ["Admin", "Manager", "Team Lead", "CSM", "Account Manager"];

  useEffect(() => {
    if (contextClients && contextClients.length > 0) {
      setClients(contextClients);
    }
  }, [contextClients]);

  useEffect(() => {
    setSelectedClientId(null);
    fetchData();
  }, [setSelectedClientId]);

  const fetchData = async () => {
    try {
      if (!contextClients || contextClients.length === 0) {
        setLoading(true);
      }
      const [usersData, clientsData] = await Promise.all([
        api.get('/admin/users'),
        (!contextClients || contextClients.length === 0) ? api.get('/clients') : Promise.resolve(contextClients)
      ]);
      setUsers(usersData || []);
      setClients(clientsData || []);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...formData };
      if (payload.manager_id) payload.manager_id = parseInt(payload.manager_id);
      else payload.manager_id = null;

      if (selectedUser && isModalOpen) {
        delete payload.email;
        if (!payload.password) delete payload.password;
        await api.put(`/admin/users/${selectedUser.id}`, payload);
      } else {
        await api.post('/admin/users', payload);
      }
      setIsModalOpen(false);
      setSelectedUser(null);
      setFormData({ name: '', email: '', password: '', role: 'CSM', region: 'US', manager_id: '' });
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to save user');
    }
  };

  const openCreateModal = () => {
    setSelectedUser(null);
    setFormData({ name: '', email: '', password: '', role: 'CSM', region: 'US', manager_id: '' });
    setIsModalOpen(true);
  };

  const openEditModal = (user) => {
    setSelectedUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role,
      region: user.region || 'US',
      manager_id: user.manager_id || ''
    });
    setIsModalOpen(true);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/users/${selectedUser.id}`, { password: resetPassword });
      setIsResetModalOpen(false);
      setResetPassword('');
      setSelectedUser(null);
      showAlert({ title: 'Password Reset', message: 'Password reset successfully!', variant: 'success' });
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to reset password');
    }
  };

  const toggleExpand = (csmId) => {
    const next = new Set(expandedCsms);
    if (next.has(csmId)) next.delete(csmId);
    else next.add(csmId);
    setExpandedCsms(next);
  };

  const handleRemoveClient = async (clientId) => {
    const confirmed = await showConfirm({
      title: 'Unassign Client',
      message: 'Are you sure you want to unassign this client from this CSM?',
      confirmText: 'Unassign',
      variant: 'warning'
    });
    if (!confirmed) return;
    try {
      await api.patch(`/clients/${clientId}`, { csm_id: null });
      await fetchData();
      await refreshAll();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to unassign client');
    }
  };

  const handleDeleteClient = async (clientId) => {
    const confirmed = await showConfirm({
      title: 'Delete Client',
      message: 'Are you sure you want to permanently delete this client? This cannot be undone.',
      confirmText: 'Delete',
      variant: 'error'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/clients/${clientId}`);
      await fetchData();
      await refreshAll();
    } catch (err) {
      showAlert({ title: 'Delete Failed', message: err.message || 'Failed to remove client', variant: 'error' });
    }
  };

  const handleBulkUnassign = async (csmId, isAM = false) => {
    const clientsToUnassign = Array.from(selectedToUnassign).filter(id => {
      const c = clients.find(cl => cl.id === id);
      return isAM ? c?.am_id === csmId : c?.csm_id === csmId;
    });
    if (clientsToUnassign.length === 0) return;
    try {
      await api.patch('/clients/bulk/unassign', { client_ids: clientsToUnassign, is_am: isAM });
      const newSet = new Set(selectedToUnassign);
      clientsToUnassign.forEach(id => newSet.delete(id));
      setSelectedToUnassign(newSet);
      fetchData();
      refreshAll();
    } catch (err) {
      showAlert({ title: 'Unassign Failed', message: err.message || 'Failed to unassign clients', variant: 'error' });
    }
  };

  const handleBulkCrossAssign = async (sourceId, targetId, isAMBlock) => {
    if (!targetId) return;
    const clientsToReassign = Array.from(selectedToUnassign).filter(id => {
      const c = clients.find(cl => cl.id === id);
      return isAMBlock ? c?.am_id === sourceId : c?.csm_id === sourceId;
    });
    if (clientsToReassign.length === 0) return;
    
    try {
      const endpoint = isAMBlock ? '/api/clients/bulk/assign' : '/api/clients/bulk/assign-am';
      const payload = isAMBlock 
        ? { client_ids: clientsToReassign, csm_id: parseInt(targetId, 10) }
        : { client_ids: clientsToReassign, am_id: parseInt(targetId, 10) };
        
      const token = (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);
      await fetch(endpoint, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify(payload)
      });
      
      const newSet = new Set(selectedToUnassign);
      clientsToReassign.forEach(id => newSet.delete(id));
      setSelectedToUnassign(newSet);
      fetchData();
      refreshAll();
    } catch (err) {
      showAlert({ title: 'Assignment Failed', message: err.message || 'Failed to assign clients', variant: 'error' });
    }
  };

  const handleBulkAssign = async () => {
    if (selectedToAssign.size === 0 || !bulkAssignCsmId) return;
    try {
      await api.patch('/clients/bulk/assign', { 
        client_ids: Array.from(selectedToAssign), 
        csm_id: parseInt(bulkAssignCsmId, 10) 
      });
      setSelectedToAssign(new Set());
      setBulkAssignCsmId('');
      fetchData();
      refreshAll();
    } catch (err) {
      showAlert({ title: 'Assignment Failed', message: err.message || 'Failed to assign clients', variant: 'error' });
    }
  };

  const handleBulkDelete = async () => {
    if (selectedToAssign.size === 0) return;
    const confirmed = await showConfirm({
      title: 'Delete Clients',
      message: `Are you sure you want to permanently delete ${selectedToAssign.size} clients? This cannot be undone.`,
      confirmText: 'Delete',
      variant: 'error'
    });
    if (!confirmed) return;
    try {
      await Promise.all(Array.from(selectedToAssign).map(id => api.delete(`/clients/${id}`)));
      setSelectedToAssign(new Set());
      fetchData();
      refreshAll();
    } catch (err) {
      showAlert({ title: 'Delete Failed', message: 'Failed to delete some or all clients', variant: 'error' });
    }
  };

  const executeAssignClient = async (client, fieldKey, assigneeId) => {
    try {
      setAssigningClientId(client.id);
      await api.patch(`/clients/${client.id}`, { [fieldKey]: assigneeId });
      setReassignConfirm(null);
      await fetchData();
      await refreshAll();
      showAlert({
        title: 'Client Assigned',
        message: `${client.name} has been assigned to ${assignCsm?.name}.`,
        variant: 'success'
      });
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to assign client');
    } finally {
      setAssigningClientId(null);
    }
  };

  const handleSelectClientToAssign = async (client) => {
    if (!assignCsm || !client) return;
    const isAMTarget = assignCsm.role === 'Account Manager';
    const fieldKey = isAMTarget ? 'am_id' : 'csm_id';
    const roleLabel = isAMTarget ? 'AM' : 'CSM';
    const currentAssigneeId = client[fieldKey];
    if (currentAssigneeId && currentAssigneeId === assignCsm.id) return;
    if (currentAssigneeId) {
      const existingUser = users.find(u => u.id === currentAssigneeId);
      setReassignConfirm({
        client,
        roleLabel,
        fieldKey,
        existingName: existingUser?.name || `User #${currentAssigneeId}`
      });
      return;
    }
    await executeAssignClient(client, fieldKey, assignCsm.id);
  };

  const handleToggleUserStatus = async (user) => {
    const isCurrentlyInactive = user.status === 'Inactive';
    const nextStatus = isCurrentlyInactive ? 'Active' : 'Inactive';
    const confirmed = await showConfirm({
      title: isCurrentlyInactive ? `Activate ${user.name}?` : `Deactivate ${user.name}?`,
      message: isCurrentlyInactive
        ? `This will re-enable login access for ${user.name}.`
        : `Deactivating ${user.name} will block login access and unassign all of their AM/CSM accounts.`,
      confirmText: isCurrentlyInactive ? 'Activate' : 'Deactivate',
      variant: isCurrentlyInactive ? 'info' : 'warning'
    });
    if (!confirmed) return;
    try {
      await api.put(`/admin/users/${user.id}`, { status: nextStatus });
      await fetchData();
      await refreshAll();
      showAlert({
        title: `User ${nextStatus}`,
        message: isCurrentlyInactive
          ? `${user.name} is now Active.`
          : `${user.name} has been marked Inactive and their clients are now unassigned.`,
        variant: 'success'
      });
    } catch (err) {
      showAlert({ title: 'Update Failed', message: err.response?.data?.detail || err.message || 'Failed to update user status', variant: 'error' });
    }
  };

  const handleDeleteUser = async (user) => {
    const confirmed = await showConfirm({
      title: `Delete ${user.name}?`,
      message: `Permanently delete ${user.name} (${user.role})? All clients currently assigned to them as AM or CSM will become unassigned.`,
      confirmText: 'Delete User',
      variant: 'error'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/admin/users/${user.id}`);
      await fetchData();
      await refreshAll();
      showAlert({
        title: 'User Deleted',
        message: `${user.name} has been removed and their assigned clients are now unassigned.`,
        variant: 'success'
      });
    } catch (err) {
      showAlert({ title: 'Delete Failed', message: err.response?.data?.detail || err.message || 'Failed to delete user', variant: 'error' });
    }
  };

  // Derived stats
  const assignedClientsList = clients.filter(c => c.csm_id || c.am_id);
  const totalClients = assignedClientsList.length;
  const csms = users.filter(u => u.role === 'CSM' && u.status !== 'Inactive');
  const ams = users.filter(u => u.role === 'Account Manager' && u.status !== 'Inactive');
  const avgHealth = Math.round(assignedClientsList.reduce((acc, c) => acc + (c.health_score || 0), 0) / (totalClients || 1));
  const atRisk = assignedClientsList.filter(c => c.churn_risk?.toUpperCase() === 'HIGH' || c.churn_risk?.toUpperCase() === 'CRITICAL').length;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold bg-gradient-to-r from-primary-400 to-indigo-500 bg-clip-text text-transparent">
            Admin Portal
          </h1>
          <p className={`text-sm mt-1 font-medium ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            System-wide overview of users and client assignments.
          </p>
        </div>
        <Button 
          onClick={openCreateModal}
          className="shadow-lg shadow-primary-500/20 hover:shadow-primary-500/40 transition-all duration-300"
        >
          Create User
        </Button>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Admin Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-surface-200 dark:border-white/5 pb-3">
        <button
          onClick={() => setAdminTab('assignments')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            adminTab === 'assignments'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-500/20'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Users className="w-4 h-4" />
          CSM Allocations & Teams
        </button>
        <button
          onClick={() => setAdminTab('sync_schedules')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            adminTab === 'sync_schedules'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-500/20'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Globe className="w-4 h-4" />
          Automated Regional Syncs (IST)
        </button>
        <button
          onClick={() => setAdminTab('taxonomy')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            adminTab === 'taxonomy'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-500/20'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Taxonomy & System Options
        </button>
        <button
          id="admin_tab_changelogs"
          onClick={() => setAdminTab('changelogs')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            adminTab === 'changelogs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Change Logs
        </button>
        <button
          id="admin_tab_edit_logs"
          onClick={() => setAdminTab('edit_logs')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            adminTab === 'edit_logs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Edit Logs
        </button>
        <button
          id="admin_tab_backend_jobs"
          onClick={() => setAdminTab('backend_jobs')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            adminTab === 'backend_jobs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          Processes &amp; Jobs
        </button>
        <button
          id="admin_tab_theme"
          onClick={() => setAdminTab('theme')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
            adminTab === 'theme'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          Theme
        </button>
        <button
          id="admin_tab_formulas"
          onClick={() => setAdminTab('formulas')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            adminTab === 'formulas'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-500/20'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Calculator className="w-4 h-4" />
          Formulas &amp; Equations
        </button>
        <button
          onClick={() => setAdminTab('live_patch')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            adminTab === 'live_patch'
              ? 'bg-amber-600 text-white shadow-md shadow-amber-500/20'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }`}
        >
          <Zap className="w-4 h-4" />
          Live Patch & Release Control
        </button>
      </div>

      {adminTab === 'changelogs' ? (
        <AdminChangeLogs />
      ) : adminTab === 'edit_logs' ? (
        <AdminAuditLogs />
      ) : adminTab === 'backend_jobs' ? (
        <AdminBackendJobs />
      ) : adminTab === 'theme' ? (
        <AdminThemeCustomizer />
      ) : adminTab === 'formulas' ? (
        <AdminFormulasManager />
      ) : adminTab === 'live_patch' ? (
        <AdminLivePatchManager />
      ) : adminTab === 'sync_schedules' ? (
        <AdminSyncScheduler />
      ) : adminTab === 'taxonomy' ? (
        <AdminTaxonomyManager />
      ) : (
        <>
      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className={`p-5 rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5 hover:border-primary-500/30' : 'bg-white border-surface-200 hover:border-primary-200 hover:shadow-primary-500/10'}`}>
          <div className="flex items-center gap-3 mb-3">
            <div className={`p-2.5 rounded-xl ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-50 text-primary-600'}`}>
              <Building2 className="w-5 h-5" />
            </div>
            <div className={`text-sm font-semibold tracking-wide uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Total Clients</div>
          </div>
          <div className="text-3xl font-black">{totalClients}</div>
        </div>
        <div className={`p-5 rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5 hover:border-emerald-500/30' : 'bg-white border-surface-200 hover:border-emerald-200 hover:shadow-emerald-500/10'}`}>
          <div className="flex items-center gap-3 mb-3">
            <div className={`p-2.5 rounded-xl ${isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-50 text-emerald-600'}`}>
              <Users className="w-5 h-5" />
            </div>
            <div className={`text-sm font-semibold tracking-wide uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Total CSMs / AMs</div>
          </div>
          <div className="text-3xl font-black">{csms.length + ams.length}</div>
        </div>
        <div className={`p-5 rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5 hover:border-blue-500/30' : 'bg-white border-surface-200 hover:border-blue-200 hover:shadow-blue-500/10'}`}>
          <div className="flex items-center gap-3 mb-3">
            <div className={`p-2.5 rounded-xl ${isDark ? 'bg-blue-500/20 text-blue-400' : 'bg-blue-50 text-blue-600'}`}>
              <Activity className="w-5 h-5" />
            </div>
            <div className={`text-sm font-semibold tracking-wide uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Avg Health</div>
          </div>
          <div className="text-3xl font-black">{avgHealth}<span className={`text-lg ml-1 ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>/100</span></div>
        </div>
        <div className={`p-5 rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${isDark ? 'bg-surface-800/40 backdrop-blur-md border-white/5 hover:border-rose-500/30' : 'bg-white border-surface-200 hover:border-rose-200 hover:shadow-rose-500/10'}`}>
          <div className="flex items-center gap-3 mb-3">
            <div className={`p-2.5 rounded-xl ${isDark ? 'bg-rose-500/20 text-rose-400' : 'bg-rose-50 text-rose-600'}`}>
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className={`text-sm font-semibold tracking-wide uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>At Risk</div>
          </div>
          <div className="text-3xl font-black">{atRisk}</div>
        </div>
      </div>

      {loading ? (
        <div className="text-center p-8 opacity-50">Loading admin data...</div>
      ) : (
        <div className="space-y-6">
          {[...csms, ...ams].map(csm => {
            const isAM = csm.role === 'Account Manager';
            const assignedClients = isAM 
              ? clients.filter(c => c.am_id === csm.id)
              : clients.filter(c => c.csm_id === csm.id);
            const isExpanded = expandedCsms.has(csm.id);
            const bookValue = assignedClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
            const avgCsmHealth = Math.round(assignedClients.reduce((sum, c) => sum + (c.health_score || 0), 0) / (assignedClients.length || 1));
            const csmAtRisk = assignedClients.filter(c => c.churn_risk?.toUpperCase() === 'HIGH' || c.churn_risk?.toUpperCase() === 'CRITICAL').length;
            const atRiskClients = assignedClients.filter(c => c.churn_risk?.toUpperCase() === 'HIGH' || c.churn_risk?.toUpperCase() === 'CRITICAL' || c.status === 'At Risk');
            const atRiskRevenue = atRiskClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
            const renewedClients = assignedClients.filter(c => c.renewal_status === 'Renewed');
            const renewedRevenue = renewedClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
            const now = new Date();
            const upcomingClients = assignedClients.filter(c => {
              if (!c.renewal_date || ['Churned', 'Inactive'].includes(c.status)) return false;
              if (['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(c.renewal_status)) return false;
              const days = (new Date(c.renewal_date) - now) / (1000 * 60 * 60 * 24);
              return days >= 0 && days <= 90;
            });
            const upcomingRevenue = upcomingClients.reduce((sum, c) => sum + (c.contract_value || 0), 0);
            const activeFilter = csmClientFilters[csm.id] || 'all';
            const displayedClients = assignedClients.filter(c => {
              if (activeFilter === 'at_risk') return c.churn_risk?.toUpperCase() === 'HIGH' || c.churn_risk?.toUpperCase() === 'CRITICAL' || c.status === 'At Risk';
              if (activeFilter === 'renewed') return c.renewal_status === 'Renewed';
              if (activeFilter === 'upcoming') {
                if (!c.renewal_date || ['Churned', 'Inactive'].includes(c.status)) return false;
                if (['Renewed', 'Upgraded', 'Cancelled', 'Churned'].includes(c.renewal_status)) return false;
                const days = (new Date(c.renewal_date) - now) / (1000 * 60 * 60 * 24);
                return days >= 0 && days <= 90;
              }
              return true;
            });
            
            return (
              <div key={csm.id} className={`rounded-2xl border ${isExpanded ? 'shadow-2xl' : 'hover:shadow-lg'} transition-all duration-300 overflow-hidden ${isDark ? 'bg-surface-800/30 backdrop-blur-md border-white/5' : 'bg-white border-surface-200'}`}>
                {/* CSM Header (Clickable) */}
                <div 
                  className={`px-6 py-5 flex flex-col xl:flex-row xl:items-center justify-between cursor-pointer transition-colors ${isExpanded ? (isDark ? 'bg-surface-800/60 border-b border-white/5' : 'bg-surface-50 border-b border-surface-200') : (isDark ? 'hover:bg-surface-700/40' : 'hover:bg-surface-50')}`}
                  onClick={() => toggleExpand(csm.id)}
                >
                  <div className="flex items-center gap-5 mb-4 xl:mb-0">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-black shadow-inner ${isDark ? 'bg-gradient-to-br from-primary-600/40 to-indigo-600/40 text-primary-300 border border-white/10' : 'bg-gradient-to-br from-primary-100 to-indigo-100 text-primary-700 border border-primary-200'}`}>
                      {csm.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <h3 className="font-bold text-xl flex items-center gap-3">
                        {csm.name} 
                        <Badge variant="primary" className="px-2 py-0.5 text-xs">{assignedClients.length} Clients</Badge>
                        {isAM && <Badge color="indigo" className="px-2 py-0.5 text-xs">AM</Badge>}
                      </h3>
                      <div className={`text-sm font-medium mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                        {csm.email} • {csm.region || 'No region'}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center flex-wrap gap-3 md:gap-5">
                    {/* Interactive Book Value Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRevenueCsm(csm);
                        setRevenueInitialFilter('all');
                      }}
                      className={`flex flex-col text-left px-3.5 py-2 rounded-xl border transition-all duration-200 cursor-pointer group ${
                        isDark 
                          ? 'bg-surface-700/50 hover:bg-primary-500/15 border-white/5 hover:border-primary-500/40 hover:shadow-lg hover:shadow-primary-500/10' 
                          : 'bg-surface-50 hover:bg-primary-50 border-surface-200 hover:border-primary-300 hover:shadow-sm'
                      }`}
                      title={`Click to view Revenue & Churn Analysis for ${csm.name}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-semibold ${isDark ? 'text-surface-400 group-hover:text-primary-300' : 'text-surface-500 group-hover:text-primary-600'}`}>
                          Book Value
                        </span>
                        <TrendingUp className="w-3.5 h-3.5 text-primary-500 opacity-70 group-hover:opacity-100 group-hover:scale-110 transition-all" />
                      </div>
                      <span className="font-black text-sm sm:text-base text-primary-500 dark:text-primary-400 underline decoration-dotted decoration-primary-400/50 underline-offset-2">
                        ${bookValue.toLocaleString()}
                      </span>
                    </button>

                    <div className="flex flex-col px-2 py-1.5">
                      <span className={`text-xs ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Avg Health</span>
                      <span className="font-semibold text-sm sm:text-base">{avgCsmHealth}/100</span>
                    </div>

                    {/* Interactive At Risk Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRevenueCsm(csm);
                        setRevenueInitialFilter('at_risk');
                      }}
                      className={`flex flex-col text-left px-3.5 py-2 rounded-xl border transition-all duration-200 cursor-pointer group ${
                        csmAtRisk > 0
                          ? (isDark 
                              ? 'bg-rose-950/25 hover:bg-rose-950/45 border-rose-500/30 hover:border-rose-500/60 hover:shadow-lg hover:shadow-rose-500/10' 
                              : 'bg-rose-50 hover:bg-rose-100 border-rose-200 hover:border-rose-300 hover:shadow-sm')
                          : (isDark ? 'bg-surface-700/30 border-white/5' : 'bg-surface-50 border-surface-200')
                      }`}
                      title={`Click to view ${csmAtRisk} At-Risk Accounts & Churn details for ${csm.name}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-semibold ${csmAtRisk > 0 ? 'text-rose-400' : isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                          At Risk
                        </span>
                        {csmAtRisk > 0 && <ShieldAlert className="w-3.5 h-3.5 text-rose-500 animate-pulse" />}
                      </div>
                      <span className={`font-black text-sm sm:text-base ${csmAtRisk > 0 ? 'text-rose-500 underline decoration-dotted decoration-rose-400/50 underline-offset-2' : ''}`}>
                        {csmAtRisk}
                      </span>
                    </button>
                    
                    <div className="flex items-center gap-2 ml-4">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={Plus}
                        onClick={(e) => {
                          e.stopPropagation();
                          setAssignCsm(csm);
                          setAssignSearch('');
                          setAssignFilterMode('unassigned');
                          setReassignConfirm(null);
                          setIsAssignModalOpen(true);
                        }}
                      >
                        Assign
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedUser(csm);
                          setIsResetModalOpen(true);
                        }}
                      >
                        Reset Pwd
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={Cloud}
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            const mcpSt = await api.get('/mcp/status').catch(() => ({ connected: false }));
                            if (!mcpSt?.connected && !mcpSt?.is_authenticated) {
                              showAlert({
                                title: 'Connect Data First',
                                message: "Click 'Connect Data' in the left sidebar first to authenticate QuestionPro MCP before syncing.",
                                variant: 'warning'
                              });
                              return;
                            }
                            await api.post('/mcp/sync/trigger', { csm_id: csm.id });
                            await fetchData();
                            await refreshAll();
                            showAlert({ title: 'Sync Triggered', message: 'Sync started for ' + csm.name, variant: 'success' });
                          } catch (err) {
                            showAlert({ title: 'Sync Failed', message: err.message || 'Failed to trigger sync. Ensure MCP is connected.', variant: 'error' });
                          }
                        }}
                        title="Sync CSM Accounts via MCP"
                      />
                      <div className={`p-1 rounded-md ${isDark ? 'hover:bg-surface-700' : 'hover:bg-surface-200'}`}>
                        {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* Clients Table (Collapsible) */}
                {isExpanded && (
                  <div className={`overflow-x-auto ${isDark ? 'bg-surface-900/40' : 'bg-surface-50/50'}`}>
                    {/* Inline Revenue & Churn Quick Bar */}
                    <div className={`p-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      isDark ? 'bg-surface-850/80 border-white/5' : 'bg-surface-100/70 border-surface-200'
                    }`}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>
                          Revenue Filters:
                        </span>
                        <button
                          type="button"
                          onClick={() => setCsmClientFilters(prev => ({ ...prev, [csm.id]: 'all' }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            activeFilter === 'all'
                              ? 'bg-primary-600 text-white shadow-sm'
                              : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-white text-surface-700 border border-surface-200 hover:bg-surface-50'
                          }`}
                        >
                          All ({assignedClients.length}) • ${bookValue.toLocaleString()}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCsmClientFilters(prev => ({ ...prev, [csm.id]: 'at_risk' }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            activeFilter === 'at_risk'
                              ? 'bg-rose-600 text-white shadow-sm'
                              : isDark 
                                ? 'bg-rose-950/40 text-rose-300 border border-rose-500/20 hover:bg-rose-900/50' 
                                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3 text-rose-500" />
                          At Risk ({atRiskClients.length}) • ${atRiskRevenue.toLocaleString()}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCsmClientFilters(prev => ({ ...prev, [csm.id]: 'renewed' }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            activeFilter === 'renewed'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-white text-surface-700 border border-surface-200 hover:bg-surface-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          Renewed ({renewedClients.length}) • ${renewedRevenue.toLocaleString()}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCsmClientFilters(prev => ({ ...prev, [csm.id]: 'upcoming' }))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            activeFilter === 'upcoming'
                              ? 'bg-sky-600 text-white shadow-sm'
                              : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-white text-surface-700 border border-surface-200 hover:bg-surface-50'
                          }`}
                        >
                          <Calendar className="w-3 h-3 text-sky-500" />
                          Due in 90d ({upcomingClients.length}) • ${upcomingRevenue.toLocaleString()}
                        </button>
                      </div>

                      <Button
                        size="sm"
                        variant="primary"
                        icon={TrendingUp}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRevenueCsm(csm);
                          setRevenueInitialFilter('all');
                        }}
                        className="text-xs self-start lg:self-center font-bold shadow-md shadow-primary-600/20"
                      >
                        Detailed Revenue & Churn Analysis
                      </Button>
                    </div>

                    <table className="w-full text-left text-sm">
                      <thead className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'bg-surface-900/80 text-surface-400 border-b border-white/5' : 'bg-surface-100 text-surface-500 border-b border-surface-200'}`}>
                        <tr>
                          <th className="px-6 py-3 font-medium w-10">
                            <input 
                              type="checkbox" 
                              className="rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                              onChange={(e) => {
                                const newSet = new Set(selectedToUnassign);
                                if (e.target.checked) {
                                  assignedClients.forEach(c => newSet.add(c.id));
                                } else {
                                  assignedClients.forEach(c => newSet.delete(c.id));
                                }
                                setSelectedToUnassign(newSet);
                              }}
                              checked={assignedClients.length > 0 && assignedClients.every(c => selectedToUnassign.has(c.id))}
                            />
                          </th>
                          <th className="px-6 py-3 font-medium">Client Name</th>
                          <th className="px-6 py-3 font-medium">ACV</th>
                          <th className="px-6 py-3 font-medium">Renewal Date</th>
                          <th className="px-6 py-3 font-medium">Health Score</th>
                          <th className="px-6 py-3 font-medium">Churn Risk</th>
                          <th className="px-6 py-3 font-medium">Renewal Status</th>
                          <th className="px-6 py-3 font-medium text-center">Check-In</th>
                          <th className="px-6 py-3 font-medium text-right">
                            {Array.from(selectedToUnassign).filter(id => {
                              const c = clients.find(cl => cl.id === id);
                              return isAM ? c?.am_id === csm.id : c?.csm_id === csm.id;
                            }).length > 0 ? (
                                <div className="flex items-center justify-end gap-2">
                                  <select
                                    onChange={(e) => {
                                      if(e.target.value) {
                                        handleBulkCrossAssign(csm.id, e.target.value, isAM);
                                        e.target.value = '';
                                      }
                                    }}
                                    className={`px-2 py-1.5 text-xs rounded-md border ${isDark ? 'bg-surface-800 border-surface-600 text-surface-200' : 'bg-white border-surface-300 text-surface-700'}`}
                                  >
                                    <option value="">{isAM ? 'Bulk Assign CSM...' : 'Bulk Assign AM...'}</option>
                                    {(isAM ? csms : ams).map(u => (
                                      <option key={u.id} value={u.id}>{u.name} {u.region ? `(${u.region})` : ''}</option>
                                    ))}
                                  </select>
                                  <Button size="sm" variant="outline" className="text-danger hover:bg-danger/10 border-danger/30" onClick={() => handleBulkUnassign(csm.id, isAM)}>
                                    Unassign ({Array.from(selectedToUnassign).filter(id => {
                                      const c = clients.find(cl => cl.id === id);
                                      return isAM ? c?.am_id === csm.id : c?.csm_id === csm.id;
                                    }).length})
                                  </Button>
                                </div>
                              ) : "Actions"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-200 dark:divide-surface-700/50">
                        {displayedClients.length === 0 ? (
                          <tr>
                            <td colSpan="8" className={`px-6 py-6 text-center text-sm ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                              {assignedClients.length === 0 
                                ? 'No clients assigned to this CSM'
                                : (
                                  <span>
                                    No accounts match this filter. 
                                    <button 
                                      type="button"
                                      onClick={() => setCsmClientFilters(prev => ({ ...prev, [csm.id]: 'all' }))}
                                      className="text-primary-500 underline ml-1.5 font-semibold cursor-pointer"
                                    >
                                      Show all {assignedClients.length} accounts
                                    </button>
                                  </span>
                                )}
                            </td>
                          </tr>
                        ) : (
                          displayedClients.map(client => (
                            <tr key={client.id} className={`${isDark ? 'hover:bg-surface-700/30' : 'hover:bg-surface-50'}`}>
                              <td className="px-6 py-3">
                                <input 
                                  type="checkbox"
                                  className="rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                                  checked={selectedToUnassign.has(client.id)}
                                  onChange={(e) => {
                                    const newSet = new Set(selectedToUnassign);
                                    if (e.target.checked) newSet.add(client.id);
                                    else newSet.delete(client.id);
                                    setSelectedToUnassign(newSet);
                                  }}
                                />
                              </td>
                              <td className="px-6 py-3 font-medium">
                                <button
                                  onClick={() => navigate(`/client/${client.id}`)}
                                  className={`text-left hover:underline ${isDark ? 'text-primary-400' : 'text-primary-600'}`}
                                >
                                  {client.name}
                                </button>
                                <div className={`text-xs font-normal ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                                  {client.industry || '-'}
                                </div>
                              </td>
                              <td className={`px-6 py-3 font-medium`}>
                                ${client.contract_value ? client.contract_value.toLocaleString() : '0'}
                              </td>
                              <td className={`px-6 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                {client.renewal_date || '-'}
                              </td>
                              <td className="px-6 py-3">
                                <Badge variant={
                                  client.health_score >= 70 ? 'success' :
                                  client.health_score >= 40 ? 'warning' : 'error'
                                }>
                                  {client.health_score}/100
                                </Badge>
                              </td>
                              <td className="px-6 py-3">
                                {client.churn_risk?.toUpperCase() === 'CRITICAL' || client.churn_risk?.toUpperCase() === 'HIGH' ? (
                                  <div title={(client.churn_risk_factors || []).filter(f => !f.toLowerCase().includes('objective health score indicates')).join(', ')} className="inline-block cursor-help">
                                    <Badge 
                                      variant="error"
                                      className={client.churn_risk?.toUpperCase() === 'CRITICAL' ? 'bg-red-600 border-red-700 text-white !text-white' : ''}
                                    >
                                      {client.churn_risk?.toUpperCase()}
                                    </Badge>
                                  </div>
                                ) : (
                                  <span className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                                    {client.churn_risk || 'LOW'}
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-3">
                                <Badge variant={
                                  client.renewal_status === 'Renewed' ? 'success' :
                                  client.renewal_status === 'Pending' ? 'warning' : 'default'
                                }>
                                  {client.renewal_status || 'Unknown'}
                                </Badge>
                              </td>
                              <td className="px-6 py-3 text-center cursor-pointer hover:bg-surface-200 dark:hover:bg-surface-700/50 rounded transition-colors" 
                                  onClick={async (e) => {
                                      e.stopPropagation();
                                      try {
                                          await api.post(`/clients/${client.id}/toggle-checkin`);
                                          await fetchData();
                                      } catch (err) {
                                          console.error(err);
                                          showAlert({ title: 'Error', message: 'Failed to toggle check-in', variant: 'error' });
                                      }
                                  }}>
                                {client.monthly_checkin_done ? '✅' : '❌'}
                              </td>
                              <td className="px-6 py-3 text-right">
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  icon={Trash2}
                                  className="text-danger hover:bg-danger/10"
                                  onClick={() => handleRemoveClient(client.id)}
                                  title="Remove from CSM"
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          
          {/* Unassigned Clients Trigger */}
          {clients.filter(c => !c.csm_id).length > 0 && (
            <div className={`p-6 rounded-2xl border flex items-center justify-between ${isDark ? 'bg-surface-800/40 border-white/5' : 'bg-surface-50 border-surface-200'}`}>
              <div>
                <h3 className="font-bold text-lg text-danger flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5" />
                  Unassigned Clients
                </h3>
                <p className={`text-sm mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  These clients are not assigned to any CSM and do not count towards system metrics.
                </p>
              </div>
              <Button 
                variant="outline" 
                className="text-danger border-danger/30 hover:bg-danger/10"
                onClick={() => setIsUnassignedModalOpen(true)}
              >
                View {clients.filter(c => !c.csm_id).length} Unassigned Clients
              </Button>
            </div>
          )}
          
          <Modal
            isOpen={isUnassignedModalOpen}
            onClose={() => setIsUnassignedModalOpen(false)}
            title="Unassigned Clients"
            size="4xl"
          >
            <div className={`overflow-x-auto rounded-xl border ${isDark ? 'bg-surface-900/40 border-surface-700' : 'bg-surface-50 border-surface-200'}`}>
              <table className="w-full text-left text-sm">
                <thead className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'bg-surface-800 text-surface-400 border-b border-surface-700' : 'bg-surface-100 text-surface-500 border-b border-surface-200'}`}>
                  <tr>
                    <th className="px-6 py-3 font-medium w-10">
                      <input 
                        type="checkbox" 
                        className="rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                        onChange={(e) => {
                          const newSet = new Set(selectedToAssign);
                          const unassigned = clients.filter(c => !c.csm_id);
                          if (e.target.checked) {
                            unassigned.forEach(c => newSet.add(c.id));
                          } else {
                            unassigned.forEach(c => newSet.delete(c.id));
                          }
                          setSelectedToAssign(newSet);
                        }}
                        checked={clients.filter(c => !c.csm_id).length > 0 && clients.filter(c => !c.csm_id).every(c => selectedToAssign.has(c.id))}
                      />
                    </th>
                    <th className="px-6 py-3 font-medium">Client Name</th>
                    <th className="px-6 py-3 font-medium">ACV</th>
                    <th className="px-6 py-3 font-medium">Health Score</th>
                    <th className="px-6 py-3 font-medium text-right">
                      {selectedToAssign.size > 0 ? (
                        <div className="flex items-center justify-end gap-2">
                          <select 
                            value={bulkAssignCsmId}
                            onChange={(e) => setBulkAssignCsmId(e.target.value)}
                            className={`px-2 py-1 text-sm rounded border ${isDark ? 'bg-surface-800 border-surface-600' : 'bg-white border-surface-300'}`}
                          >
                            <option value="">Select CSM...</option>
                            {users.filter(u => u.role === 'CSM' || u.role === 'Team Lead').map(u => (
                              <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                          </select>
                          <Button size="sm" onClick={handleBulkAssign} disabled={!bulkAssignCsmId}>
                            Assign ({selectedToAssign.size})
                          </Button>
                        </div>
                      ) : "Actions"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-200 dark:divide-surface-700/50">
                  {clients.filter(c => !c.csm_id).map(client => (
                    <tr key={client.id} className={`${isDark ? 'hover:bg-surface-700/30' : 'hover:bg-surface-50'}`}>
                      <td className="px-6 py-3">
                        <input 
                          type="checkbox"
                          className="rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                          checked={selectedToAssign.has(client.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedToAssign);
                            if (e.target.checked) newSet.add(client.id);
                            else newSet.delete(client.id);
                            setSelectedToAssign(newSet);
                          }}
                        />
                      </td>
                      <td className="px-6 py-3 font-medium">
                        <button
                          onClick={() => {
                            setIsUnassignedModalOpen(false);
                            navigate(`/client/${client.id}`);
                          }}
                          className={`text-left hover:underline ${isDark ? 'text-primary-400' : 'text-primary-600'}`}
                        >
                          {client.name}
                        </button>
                      </td>
                      <td className="px-6 py-3 font-medium">
                        ${client.contract_value ? client.contract_value.toLocaleString() : '0'}
                      </td>
                      <td className="px-6 py-3">
                        <Badge variant={client.health_score >= 70 ? 'success' : client.health_score >= 40 ? 'warning' : 'error'}>
                          {client.health_score}/100
                        </Badge>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          icon={Trash2}
                          className="text-danger hover:bg-danger/10"
                          onClick={() => handleDeleteClient(client.id)}
                          title="Delete Client Permanently"
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Modal>
          
          {/* All System Users */}
          {users.length > 0 && (
            <div className={`rounded-2xl border transition-all duration-300 overflow-hidden mt-8 ${isDark ? 'bg-surface-800/30 backdrop-blur-md border-white/5 shadow-lg' : 'bg-white border-surface-200 shadow-sm'}`}>
              <div className={`px-6 py-5 border-b flex items-center ${isDark ? 'bg-surface-800/60 border-white/5' : 'bg-surface-50 border-surface-200'}`}>
                <h3 className="font-bold text-lg">All System Users</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className={`text-xs uppercase tracking-wider font-semibold ${isDark ? 'bg-surface-900/80 text-surface-400' : 'bg-surface-50 text-surface-500'}`}>
                    <tr>
                      <th className="px-6 py-3 font-medium">Name</th>
                      <th className="px-6 py-3 font-medium">Email</th>
                      <th className="px-6 py-3 font-medium">Role</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium">Region</th>
                      <th className="px-6 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-200 dark:divide-surface-700">
                    {users.map(user => {
                      const isInactive = user.status === 'Inactive';
                      return (
                      <tr key={user.id} className={`${isDark ? 'hover:bg-surface-700/30' : 'hover:bg-surface-50'} ${isInactive ? 'opacity-65' : ''}`}>
                        <td className="px-6 py-3 font-medium">{user.name}</td>
                        <td className={`px-6 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{user.email}</td>
                        <td className="px-6 py-3">
                          <Badge variant={user.role === 'Admin' ? 'error' : user.role === 'Manager' ? 'warning' : 'success'}>
                            {user.role}
                          </Badge>
                        </td>
                        <td className="px-6 py-3">
                          <Badge variant={isInactive ? 'secondary' : 'success'}>
                            {user.status || 'Active'}
                          </Badge>
                        </td>
                        <td className={`px-6 py-3 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>{user.region || '-'}</td>
                        <td className="px-6 py-3">
                          <div className="flex flex-wrap gap-2">
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => openEditModal(user)}
                            >
                              Edit
                            </Button>
                            <Button 
                              variant="outline" 
                              size="sm"
                              onClick={() => {
                                setSelectedUser(user);
                                setIsResetModalOpen(true);
                              }}
                            >
                              Reset Password
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              icon={isInactive ? UserCheck : UserX}
                              className={isInactive ? 'text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/10' : 'text-amber-500 border-amber-500/30 hover:bg-amber-500/10'}
                              onClick={() => handleToggleUserStatus(user)}
                            >
                              {isInactive ? 'Activate' : 'Deactivate'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={Trash2}
                              className="text-danger hover:bg-danger/10"
                              onClick={() => handleDeleteUser(user)}
                              title="Delete User"
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* Create / Edit User Modal */}
      <Modal isOpen={isModalOpen} onClose={() => {setIsModalOpen(false); setSelectedUser(null);}} title={selectedUser && isModalOpen ? "Edit User" : "Create New User"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input 
            label="Name" 
            value={formData.name} 
            onChange={(e) => setFormData({...formData, name: e.target.value})} 
            required 
          />
          <Input 
            label="Email" 
            type="email"
            value={formData.email} 
            onChange={(e) => setFormData({...formData, email: e.target.value})} 
            required
          />
          <Input 
            label={selectedUser ? "Password (leave blank to keep unchanged)" : "Password"} 
            type="password"
            value={formData.password} 
            onChange={(e) => setFormData({...formData, password: e.target.value})} 
            required={!selectedUser} 
          />
          <Select 
            label="Role" 
            value={formData.role} 
            onChange={(e) => setFormData({...formData, role: e.target.value})}
            options={roles.map(r => ({ value: r, label: r }))}
          />
          <Select 
            label="Region" 
            value={formData.region} 
            onChange={(e) => setFormData({...formData, region: e.target.value})}
            options={regions.map(r => ({ value: r, label: r }))}
          />
          <Input 
            label="Manager ID (Optional)" 
            type="number"
            value={formData.manager_id} 
            onChange={(e) => setFormData({...formData, manager_id: e.target.value})} 
          />
          <div className="pt-4 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => {setIsModalOpen(false); setSelectedUser(null);}}>Cancel</Button>
            <Button type="submit">{selectedUser ? "Save Changes" : "Create User"}</Button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal isOpen={isResetModalOpen} onClose={() => setIsResetModalOpen(false)} title={`Reset Password for ${selectedUser?.name}`}>
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Input 
            label="New Password" 
            type="password"
            value={resetPassword} 
            onChange={(e) => setResetPassword(e.target.value)} 
            required 
          />
          <div className="pt-4 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setIsResetModalOpen(false)}>Cancel</Button>
            <Button type="submit">Reset Password</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Client Modal (Searchable + AM/CSM Conflict Confirmation) */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => { setIsAssignModalOpen(false); setReassignConfirm(null); }}
        title={`Assign Client to ${assignCsm?.name} (${assignCsm?.role === 'Account Manager' ? 'AM' : 'CSM'})`}
        size="3xl"
      >
        {(() => {
          const isAMTarget = assignCsm?.role === 'Account Manager';
          const fieldKey = isAMTarget ? 'am_id' : 'csm_id';
          const roleLabel = isAMTarget ? 'AM' : 'CSM';
          const q = assignSearch.trim().toLowerCase();

          const filteredList = clients
            .filter(c => {
              if (assignFilterMode === 'unassigned' && c[fieldKey]) return false;
              if (!q) return true;
              const currentUser = users.find(u => u.id === c[fieldKey]);
              return (
                c.name?.toLowerCase().includes(q) ||
                c.industry?.toLowerCase().includes(q) ||
                c.region?.toLowerCase().includes(q) ||
                currentUser?.name?.toLowerCase().includes(q)
              );
            })
            .sort((a, b) => {
              const aUnassigned = !a[fieldKey] ? 0 : 1;
              const bUnassigned = !b[fieldKey] ? 0 : 1;
              if (aUnassigned !== bUnassigned) return aUnassigned - bUnassigned;
              return (a.name || '').localeCompare(b.name || '');
            });

          return (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border ${
                  isDark ? 'bg-surface-900/60 border-surface-700' : 'bg-surface-50 border-surface-300'
                }`}>
                  <Search className="w-4 h-4 text-surface-400 shrink-0" />
                  <input
                    id="admin_assign_client_search"
                    type="text"
                    value={assignSearch}
                    onChange={(e) => setAssignSearch(e.target.value)}
                    placeholder={`Search clients by name, region, or current ${roleLabel}...`}
                    className={`w-full bg-transparent text-sm outline-none ${isDark ? 'text-white placeholder:text-surface-500' : 'text-surface-900 placeholder:text-surface-400'}`}
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAssignFilterMode('unassigned')}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      assignFilterMode === 'unassigned'
                        ? 'bg-primary-600 text-white'
                        : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-surface-100 text-surface-700 hover:bg-surface-200'
                    }`}
                  >
                    No {roleLabel} ({clients.filter(c => !c[fieldKey]).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignFilterMode('all')}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      assignFilterMode === 'all'
                        ? 'bg-primary-600 text-white'
                        : isDark ? 'bg-surface-800 text-surface-300 hover:bg-surface-700' : 'bg-surface-100 text-surface-700 hover:bg-surface-200'
                    }`}
                  >
                    All Clients ({clients.length})
                  </button>
                </div>
              </div>

              <div className={`max-h-[380px] overflow-y-auto rounded-xl border divide-y ${
                isDark ? 'border-surface-700 divide-surface-800 bg-surface-900/40' : 'border-surface-200 divide-surface-200 bg-white'
              }`}>
                {filteredList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-surface-400">
                    No clients match your search.
                  </div>
                ) : (
                  filteredList.map(client => {
                    const currentAssignee = users.find(u => u.id === client[fieldKey]);
                    const isAlreadyThisUser = client[fieldKey] === assignCsm?.id;
                    return (
                      <div
                        key={client.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 ${
                          isDark ? 'hover:bg-surface-800/50' : 'hover:bg-surface-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className={`font-semibold text-sm truncate ${isDark ? 'text-white' : 'text-surface-900'}`}>
                            {client.name}
                          </div>
                          <div className={`text-xs flex flex-wrap items-center gap-2 mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                            <span>{client.region || 'No Region'}</span>
                            <span>•</span>
                            <span>${Number(client.contract_value || 0).toLocaleString()}</span>
                            <span>•</span>
                            {currentAssignee ? (
                              <span className="text-amber-400 font-medium">
                                Current {roleLabel}: {currentAssignee.name}
                              </span>
                            ) : (
                              <span className="text-emerald-400 font-medium">
                                Unassigned ({roleLabel})
                              </span>
                            )}
                          </div>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant={isAlreadyThisUser ? 'ghost' : currentAssignee ? 'outline' : 'primary'}
                          disabled={isAlreadyThisUser || assigningClientId === client.id}
                          loading={assigningClientId === client.id}
                          onClick={() => handleSelectClientToAssign(client)}
                          className="shrink-0"
                        >
                          {isAlreadyThisUser ? 'Assigned' : currentAssignee ? 'Update' : 'Assign'}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="button" variant="ghost" onClick={() => setIsAssignModalOpen(false)}>Close</Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Reassignment Conflict Confirmation Modal */}
      <Modal
        isOpen={!!reassignConfirm}
        onClose={() => setReassignConfirm(null)}
        title={`Existing ${reassignConfirm?.roleLabel || 'Assignee'} Found`}
      >
        <div className="space-y-4">
          <div className={`p-4 rounded-xl border flex items-start gap-3 ${
            isDark ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}>
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-sm leading-relaxed">
              <strong>{reassignConfirm?.client?.name}</strong> already has {reassignConfirm?.roleLabel === 'AM' ? 'an AM' : 'a CSM'}:{' '}
              <strong>&ldquo;{reassignConfirm?.existingName}&rdquo;</strong>.
              <br />
              Do you want to update it to <strong>{assignCsm?.name}</strong> or cancel?
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setReassignConfirm(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={assigningClientId === reassignConfirm?.client?.id}
              onClick={() => executeAssignClient(reassignConfirm.client, reassignConfirm.fieldKey, assignCsm.id)}
            >
              Update {reassignConfirm?.roleLabel}
            </Button>
          </div>
        </div>
      </Modal>
      <AddClientModal isOpen={showClientForm} onClose={() => setShowClientForm(false)} onSaved={() => { setShowClientForm(false); fetchData(); refreshAll(); }} />
      <BulkAddModal isOpen={showBulkModal} onClose={() => { setShowBulkModal(false); fetchData(); refreshAll(); }} />
      
      {/* Revenue & Churn Intelligence Modal */}
      <CSMRevenueModal
        isOpen={!!selectedRevenueCsm}
        onClose={() => setSelectedRevenueCsm(null)}
        user={selectedRevenueCsm}
        clients={
          selectedRevenueCsm
            ? (selectedRevenueCsm.role === 'Account Manager'
                ? clients.filter(c => c.am_id === selectedRevenueCsm.id)
                : clients.filter(c => c.csm_id === selectedRevenueCsm.id))
            : []
        }
        initialFilter={revenueInitialFilter}
      />
    </div>
  );
}
