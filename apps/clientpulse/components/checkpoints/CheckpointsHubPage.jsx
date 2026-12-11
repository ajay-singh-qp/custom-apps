'use client';

import React, { useState, useContext, useMemo, useEffect } from 'react';
import { 
  CheckSquare, AlertCircle, Building2, ChevronRight, 
  Search, ExternalLink, Filter, Calendar, Sparkles, CheckCircle2 
} from 'lucide-react';
import { AppContext } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/hooks/useTheme';
import { useNavigate } from '@/components/common/NavigationShim';
import { CheckpointsTab } from '@/features/checkpoints';
import { formatDate } from '@/utils/formatters';

export function CheckpointsHubPage() {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { clients, loading, fetchClients } = useContext(AppContext);

  const [selectedClientId, setSelectedClientId] = useState(null);
  const [filterMode, setFilterMode] = useState('pending'); // 'pending' | 'all'
  const [searchQuery, setSearchQuery] = useState('');

  // Assigned clients
  const assignedClients = useMemo(() => {
    if (!clients || clients.length === 0) return [];
    if (user?.role === 'Manager' || user?.role === 'Admin') return clients;
    if (user?.role === 'Team Lead') {
      return clients.filter(c => c.region === user.region || c.csm_id === user.id);
    }
    return clients.filter(c => c.csm_id === user?.id || c.am_id === user?.id);
  }, [clients, user]);

  // Clients with pending checkpoints - synchronized strictly with Dashboard Cadence action required
  const pendingClients = useMemo(() => {
    return assignedClients.filter(c => {
      if (c.status === 'Churned') return false;
      return !c.monthly_checkin_done;
    });
  }, [assignedClients]);

  // Filtered list based on tab & search
  const displayedClients = useMemo(() => {
    const list = filterMode === 'pending' ? pendingClients : assignedClients;
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(c => c.name.toLowerCase().includes(q) || (c.industry || '').toLowerCase().includes(q));
  }, [filterMode, pendingClients, assignedClients, searchQuery]);

  // Set default selected client
  useEffect(() => {
    if (displayedClients.length > 0 && (!selectedClientId || !displayedClients.some(c => c.id === selectedClientId))) {
      setSelectedClientId(displayedClients[0].id);
    }
  }, [displayedClients, selectedClientId]);

  const selectedClient = useMemo(() => {
    return assignedClients.find(c => c.id === selectedClientId) || displayedClients[0] || null;
  }, [assignedClients, displayedClients, selectedClientId]);

  return (
    <div id="checkpoints_hub_root" className="p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* ═══ HEADER ═══ */}
      <div id="checkpoints_hub_header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <CheckSquare className="w-6 h-6" />
            </div>
            <div>
              <h1 id="checkpoints_hub_heading" className={`text-2xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
                Cadence Checkpoints Hub
              </h1>
              <p id="checkpoints_hub_subtext" className={`text-sm mt-0.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                Monitor customer onboarding, review milestone progress, and record proactive cadence checkpoints.
              </p>
            </div>
          </div>
        </div>

        <div id="checkpoints_hub_kpis" className="flex items-center gap-3">
          <div className={`px-4 py-2 rounded-xl border flex items-center gap-2.5 ${
            isDark ? 'bg-surface-800/60 border-surface-700/60' : 'bg-white border-surface-200 shadow-sm'
          }`}>
            <span className="text-xs font-semibold text-amber-500">Action Required:</span>
            <span className="text-sm font-extrabold text-amber-400">{pendingClients.length} Accounts Pending</span>
          </div>
        </div>
      </div>

      {/* ═══ TWO-COLUMN LAYOUT: ACCOUNTS SELECTOR + ACTIVE CHECKPOINT WORKSPACE ═══ */}
      <div id="checkpoints_hub_layout" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Account Directory */}
        <div id="checkpoints_accounts_sidebar" className="lg:col-span-4 space-y-4">
          <div className={`p-4 rounded-2xl border ${
            isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-white border-surface-200 shadow-sm'
          }`}>
            {/* Filter Pills */}
            <div className="flex items-center gap-2 mb-3">
              <button
                id="checkpoints_filter_pending_btn"
                onClick={() => setFilterMode('pending')}
                className={`flex-1 py-1.5 px-3 text-xs font-bold rounded-lg transition-all ${
                  filterMode === 'pending'
                    ? 'bg-amber-500 text-surface-950 shadow-md shadow-amber-500/20'
                    : isDark ? 'bg-surface-800 text-surface-400 hover:text-surface-200' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                }`}
              >
                Pending ({pendingClients.length})
              </button>
              <button
                id="checkpoints_filter_all_btn"
                onClick={() => setFilterMode('all')}
                className={`flex-1 py-1.5 px-3 text-xs font-bold rounded-lg transition-all ${
                  filterMode === 'all'
                    ? 'bg-primary-500 text-white shadow-md shadow-primary-500/20'
                    : isDark ? 'bg-surface-800 text-surface-400 hover:text-surface-200' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                }`}
              >
                All Accounts ({assignedClients.length})
              </button>
            </div>

            {/* Search Input */}
            <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border mb-3 ${
              isDark ? 'bg-surface-900/60 border-surface-700/80 text-surface-200' : 'bg-surface-50 border-surface-200 text-surface-800'
            }`}>
              <Search className="w-3.5 h-3.5 opacity-50 shrink-0" />
              <input
                id="checkpoints_account_search_input"
                type="text"
                placeholder="Search account name..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="bg-transparent text-xs w-full outline-none placeholder:text-surface-500"
              />
            </div>

            {/* Client List */}
            <div id="checkpoints_client_scroll_list" className="space-y-1.5 max-h-[620px] overflow-y-auto pr-1 custom-scrollbar">
              {displayedClients.length === 0 ? (
                <div className="py-12 text-center opacity-50 text-xs">No accounts match the selected filter.</div>
              ) : (
                displayedClients.map(c => {
                  const isSelected = c.id === selectedClientId;
                  const cps = Array.isArray(c.checkpoints) ? c.checkpoints : [];
                  const pendingCount = cps.filter(cp => cp.status !== 'Completed').length;
                  const totalCount = cps.length;

                  return (
                    <div
                      key={c.id}
                      id={`checkpoint_client_item_${c.id}`}
                      onClick={() => setSelectedClientId(c.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-amber-500/60 bg-amber-500/10 shadow-sm'
                          : isDark ? 'border-surface-700/40 bg-surface-800/30 hover:border-surface-600' : 'border-surface-200 bg-white hover:border-surface-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className={`text-xs font-bold truncate ${
                            isSelected ? 'text-amber-400 font-extrabold' : isDark ? 'text-surface-200' : 'text-surface-800'
                          }`}>
                            {c.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] opacity-70">
                          <span>Health: <strong className={c.health_score >= 70 ? 'text-emerald-400' : c.health_score >= 40 ? 'text-amber-400' : 'text-rose-400'}>{c.health_score || 0}%</strong></span>
                          <span>•</span>
                          <span>{c.region || 'US'}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          !c.monthly_checkin_done
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        }`}>
                          {!c.monthly_checkin_done ? 'Check-In Due' : 'Up to Date'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Client Checkpoints Tab */}
        <div id="checkpoints_detail_workspace" className="lg:col-span-8 space-y-4">
          {selectedClient ? (
            <div className={`p-6 rounded-2xl border ${
              isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-white border-surface-200 shadow-sm'
            }`}>
              {/* Client Top Header */}
              <div className="flex items-center justify-between pb-5 mb-5 border-b border-surface-700/40 flex-wrap gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 id="checkpoints_active_client_name" className={`text-xl font-extrabold ${isDark ? 'text-white' : 'text-surface-900'}`}>
                      {selectedClient.name}
                    </h2>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                      selectedClient.health_score >= 70 ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25' :
                      selectedClient.health_score >= 40 ? 'bg-amber-500/15 text-amber-400 border-amber-500/25' :
                      'bg-rose-500/15 text-rose-400 border-rose-500/25'
                    }`}>
                      Health: {selectedClient.health_score || 0}%
                    </span>
                  </div>
                  <p className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                    Contract Value: ${selectedClient.contract_value?.toLocaleString() || '0'} • Renewal: {selectedClient.renewal_date ? formatDate(selectedClient.renewal_date) : '—'}
                  </p>
                </div>

                <button
                  id="checkpoints_open_client_profile_button"
                  onClick={() => navigate(`/client/${selectedClient.id}?tab=checkpoints`)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    isDark 
                      ? 'bg-surface-800 border-surface-700 text-surface-200 hover:bg-surface-700 hover:text-white'
                      : 'bg-surface-100 border-surface-200 text-surface-700 hover:bg-surface-200'
                  }`}
                  title="Open this client's full profile page"
                >
                  <span>Open Client Profile</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Checkpoints Tab Component */}
              <div id="checkpoints_tab_embedded_container">
                <CheckpointsTab 
                  key={`checkpoints-hub-${selectedClient.id}`}
                  client={selectedClient}
                  onUpdate={fetchClients}
                />
              </div>
            </div>
          ) : (
            <div className={`p-16 rounded-2xl border text-center ${
              isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-white border-surface-200'
            }`}>
              <CheckSquare className="w-12 h-12 text-surface-500 mx-auto mb-3" />
              <h3 className="text-base font-bold">No Account Selected</h3>
              <p className="text-xs text-surface-400 mt-1">Select an account from the left panel to review and fill its checkpoints.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
