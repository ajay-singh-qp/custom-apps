'use client';
import { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { formatDate } from '../../utils/formatters';
import { GitCommit, Sparkles, Shield, Wrench, Plus, Check, Tag, Calendar, User } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

const INITIAL_CHANGELOGS = [
  {
    id: 1,
    version: 'v2.4.0',
    date: '2026-11-10',
    category: 'Enterprise Release',
    title: 'Executive Manager View & Universal Timezone Engine',
    description: 'Delivered in-depth Expansion Revenue analytics, CSM & Value-wise Add-On/Projects breakdown, Leaderboard, QBR/Meetings tracking, role-based check-in protection, and universal localized DD Month YYYY timestamps across all platforms.',
    author: 'QuestionPro Platform Team',
    tags: ['Manager View', 'Expansion', 'Localization', 'Checkpoints']
  },
  {
    id: 2,
    version: 'v2.3.2',
    date: '2026-11-06',
    category: 'Quality & Governance',
    title: 'Individual Renewal Alerts & Compact Desktop Notifications',
    description: 'Refined proactive alerts feed with 14 individual renewable account notifications sorted nearest-first, removed inappropriate overdue badges on upcoming accounts, and enforced single consolidated desktop notification delivery.',
    author: 'Aditya Kumar',
    tags: ['Alerts', 'Renewals', 'Notifications']
  },
  {
    id: 3,
    version: 'v2.2.0',
    date: '2026-11-03',
    category: 'Integrations',
    title: 'Dual MCP Ingestion & Live HubSpot Synchronization',
    description: 'Integrated live Model Context Protocol (MCP) data sync for QuestionPro usage telemetry and HubSpot CRM ticket/communication ingestion.',
    author: 'Engineering Core',
    tags: ['MCP', 'HubSpot', 'Sync']
  },
  {
    id: 4,
    version: 'v2.1.0',
    date: '2026-10-28',
    category: 'Analytics',
    title: 'QuestionPro Cohort NRR & CHS 100-Point Model',
    description: 'Implemented strict cohort separation for Net Revenue Retention (NRR) and the 5-category cadence-normalized Customer Health Score (CHS).',
    author: 'Finance & CS Ops',
    tags: ['NRR', 'Health Score', 'Retention']
  }
];

export function AdminChangeLogs() {
  const { isDark } = useTheme();
  const [logs, setLogs] = useState(INITIAL_CHANGELOGS);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newVersion, setNewVersion] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('Enhancement');

  const handleAddLog = (e) => {
    e.preventDefault();
    if (!newVersion || !newTitle) return;

    const newEntry = {
      id: Date.now(),
      version: newVersion.startsWith('v') ? newVersion : `v${newVersion}`,
      date: new Date().toISOString().slice(0, 10),
      category: newCategory,
      title: newTitle,
      description: newDescription,
      author: 'Admin',
      tags: ['Admin Release', newCategory]
    };

    setLogs([newEntry, ...logs]);
    setIsAddModalOpen(false);
    setNewVersion('');
    setNewTitle('');
    setNewDescription('');
  };

  return (
    <div id="admin_changelog_container" className="space-y-6">
      {/* Header */}
      <div id="admin_changelog_header_section" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 id="admin_changelog_title" className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-surface-900'}`}>
            System Change Logs &amp; Version History
          </h2>
          <p id="admin_changelog_subtitle" className={`text-xs mt-1 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
            Audit trail of platform deployments, feature rollouts, and configuration revisions.
          </p>
        </div>

        <Button
          id="admin_changelog_add_btn"
          variant="primary"
          icon={Plus}
          onClick={() => setIsAddModalOpen(true)}
          className="text-xs"
        >
          Publish Release Log
        </Button>
      </div>

      {/* Timeline List */}
      <div id="admin_changelog_timeline_list" className="space-y-4">
        {logs.map((log, index) => (
          <div
            key={log.id}
            id={`admin_changelog_entry_${log.id}`}
            className={`p-5 rounded-2xl border transition-all ${
              isDark 
                ? 'bg-surface-900/60 border-surface-800 hover:border-surface-700/80' 
                : 'bg-white border-surface-200 hover:border-surface-300 shadow-sm'
            }`}
          >
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-primary-500/15 text-primary-400 border border-primary-500/25">
                  {log.version}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  log.category.includes('Release')
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-violet-500/10 text-violet-400 border-violet-500/20'
                }`}>
                  {log.category}
                </span>
                <span className={`text-xs font-mono ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                  {formatDate(log.date)}
                </span>
              </div>

              <div className={`text-xs flex items-center gap-1.5 ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
                <User className="w-3.5 h-3.5" />
                <span>{log.author}</span>
              </div>
            </div>

            <h3 className={`text-base font-bold mt-2.5 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
              {log.title}
            </h3>

            <p className={`text-xs leading-relaxed mt-1.5 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
              {log.description}
            </p>

            {log.tags && log.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-surface-700/30">
                {log.tags.map((t, i) => (
                  <span
                    key={i}
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                      isDark ? 'bg-surface-800/80 border-surface-700 text-surface-400' : 'bg-surface-100 border-surface-200 text-surface-600'
                    }`}
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add Log Modal */}
      <Modal
        id="admin_changelog_modal"
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Publish Release Change Log"
        size="md"
      >
        <form onSubmit={handleAddLog} className="space-y-4">
          <div>
            <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Version Number (e.g. 2.5.0)
            </label>
            <input
              type="text"
              value={newVersion}
              onChange={(e) => setNewVersion(e.target.value)}
              placeholder="v2.5.0"
              required
              className={`w-full px-3 py-2 text-xs rounded-xl border outline-none ${
                isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
              }`}
            />
          </div>

          <div>
            <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Category
            </label>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className={`w-full px-3 py-2 text-xs rounded-xl border outline-none ${
                isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
              }`}
            >
              <option value="Feature Release">Feature Release</option>
              <option value="Enhancement">Enhancement</option>
              <option value="Security & Compliance">Security &amp; Compliance</option>
              <option value="Bug Fix">Bug Fix</option>
              <option value="Hotfix">Hotfix</option>
            </select>
          </div>

          <div>
            <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Release Title
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Summary headline"
              required
              className={`w-full px-3 py-2 text-xs rounded-xl border outline-none ${
                isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
              }`}
            />
          </div>

          <div>
            <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
              Detailed Description &amp; Scope
            </label>
            <textarea
              rows={4}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Describe what changed..."
              required
              className={`w-full px-3 py-2 text-xs rounded-xl border outline-none ${
                isDark ? 'bg-surface-800 border-surface-700 text-white' : 'bg-white border-surface-200 text-surface-900'
              }`}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-700/30">
            <Button variant="ghost" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" icon={Check}>
              Save Change Log
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
