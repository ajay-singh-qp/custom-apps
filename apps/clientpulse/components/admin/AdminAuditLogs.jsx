'use client';
import { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { formatDateTime } from '../../utils/formatters';
import { History, Search, Filter, ShieldAlert, ArrowRight, User, RefreshCw, FileText } from 'lucide-react';
import { api } from '../../api/client';

export function AdminAuditLogs() {
  const { isDark } = useTheme();
  const [logs, setLogs] = useState([]);
  const [allActions, setAllActions] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [pagination, setPagination] = useState({ page: 1, limit: 100, total: 0, totalAll: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
      action: actionFilter,
    });
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());

    api.get(`/admin/system?${params.toString()}`)
      .then(res => {
        if (!active) return;
        if (res?.audit_logs && Array.isArray(res.audit_logs)) {
          setLogs(res.audit_logs);
        }
        if (Array.isArray(res?.audit_actions)) {
          setAllActions(res.audit_actions);
        }
        if (res?.audit_pagination) {
          setPagination(res.audit_pagination);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [page, pageSize, actionFilter, debouncedSearch]);

  const filteredLogs = logs;

  const uniqueActions = useMemo(() => {
    if (allActions.length > 0) return allActions;
    return Array.from(new Set(logs.map(l => l.action_type).filter(Boolean)));
  }, [allActions, logs]);

  return (
    <div id="admin_audit_logs_container" className="space-y-5">
      {/* Header */}
      <div id="admin_audit_header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 id="admin_audit_title" className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
            Administrative Audit Trail &amp; Edit Logs
          </h2>
          <p id="admin_audit_subtitle" className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Immutable ledger tracking configuration overrides, role adjustments, and account reassignment events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary-500/10 text-primary-400 border border-primary-500/20">
            {(pagination.totalAll || pagination.total || filteredLogs.length).toLocaleString()} Recorded Events
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div id="admin_audit_controls" className={`p-3 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${
        isDark ? 'bg-surface-800/40 border-surface-700/60' : 'bg-surface-50 border-surface-200'
      }`}>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-surface-400" />
          <select
            id="admin_audit_action_filter"
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            className={`text-xs px-2.5 py-1 rounded-lg border outline-none ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          >
            <option value="all">All Action Types</option>
            {uniqueActions.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="admin_audit_search_input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search operator, client, entity..."
            className={`text-xs px-3 py-1 rounded-lg border outline-none w-64 ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          />
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="overflow-auto max-h-[500px] custom-scrollbar rounded-2xl border border-surface-700/40">
        <table id="admin_audit_edit_logs_table" className="w-full text-left text-xs">
          <thead className={`sticky top-0 z-10 backdrop-blur-md ${isDark ? 'bg-surface-900/90' : 'bg-surface-50'}`}>
            <tr>
              <th className={`px-4 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Timestamp</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Operator</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Action</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Target Entity</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Previous Value</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>New Value</th>
              <th className={`px-3 py-3 font-bold uppercase tracking-wider text-[10px] text-center ${isDark ? 'text-surface-400' : 'text-surface-600'}`}>Status</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-surface-700/30' : 'divide-surface-200/60'}`}>
            {filteredLogs.map((log) => (
              <tr 
                key={log.id}
                className={`transition-colors ${isDark ? 'hover:bg-surface-800/40' : 'hover:bg-surface-50'}`}
              >
                <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-surface-400">
                  {formatDateTime(log.timestamp)}
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1.5 font-medium text-white">
                    <User className="w-3.5 h-3.5 text-primary-400" />
                    <span>{log.admin_user}</span>
                  </div>
                </td>
                <td className="px-3 py-3 font-semibold text-primary-400">
                  {log.action_type}
                </td>
                <td className="px-3 py-3">
                  <div>
                    <span className="font-semibold text-surface-200">{log.entity_name}</span>
                    <span className={`block text-[10px] ${isDark ? 'text-surface-500' : 'text-surface-400'}`}>
                      Type: {log.entity_type}{log.entity_subtitle ? ` · ${log.entity_subtitle}` : ''}
                    </span>
                  </div>
                </td>
                <td className={`px-3 py-3 font-mono text-[11px] max-w-[150px] truncate ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {log.previous_value || '—'}
                </td>
                <td className="px-3 py-3 font-mono text-[11px] font-semibold text-emerald-400 max-w-[160px] truncate">
                  {log.new_value}
                </td>
                <td className="px-3 py-3 text-center">
                  <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {log.status || 'Success'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs ${
        isDark ? 'bg-surface-800/40 border-surface-700/60 text-surface-300' : 'bg-surface-50 border-surface-200 text-surface-700'
      }`}>
        <div className="flex items-center gap-2">
          <span>
            Showing{' '}
            <strong>
              {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)}
            </strong>{' '}
            of <strong>{(pagination.total || 0).toLocaleString()}</strong> matching events
          </span>
          {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-primary-400" />}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            className={`px-2 py-1 rounded-lg border outline-none ${
              isDark ? 'bg-surface-800 border-surface-700 text-surface-200' : 'bg-white border-surface-200 text-surface-800'
            }`}
          >
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
            <option value={250}>250 / page</option>
          </select>

          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => setPage(p => Math.max(1, p - 1))}
            className={`px-3 py-1 rounded-lg border font-semibold disabled:opacity-40 cursor-pointer ${
              isDark ? 'bg-surface-800 border-surface-700 hover:bg-surface-700' : 'bg-white border-surface-200 hover:bg-surface-100'
            }`}
          >
            Previous
          </button>
          <span className="font-mono px-1">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
            className={`px-3 py-1 rounded-lg border font-semibold disabled:opacity-40 cursor-pointer ${
              isDark ? 'bg-surface-800 border-surface-700 hover:bg-surface-700' : 'bg-white border-surface-200 hover:bg-surface-100'
            }`}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
