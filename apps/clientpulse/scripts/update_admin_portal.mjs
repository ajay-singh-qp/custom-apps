import fs from 'fs';
import path from 'path';

const targetPath = path.resolve('..', 'ClientPulse CustomApp', 'components', 'admin', 'AdminPortal.jsx');
let content = fs.readFileSync(targetPath, 'utf8');

// 1. Add imports
if (!content.includes('AdminChangeLogs')) {
  content = content.replace(
    "import { AdminLivePatchManager } from './AdminLivePatchManager';",
    `import { AdminLivePatchManager } from './AdminLivePatchManager';
import { AdminChangeLogs } from './AdminChangeLogs';
import { AdminAuditLogs } from './AdminAuditLogs';
import { AdminEscalationSettings } from './AdminEscalationSettings';
import { AdminThemeCustomizer } from './AdminThemeCustomizer';
import { AdminBackendJobs } from './AdminBackendJobs';
import { FileText, History, ShieldAlert as ShieldIcon, Palette, Cpu } from 'lucide-react';`
  );
}

// 2. Add Tab buttons
const oldTabsEnd = `<button
          onClick={() => setAdminTab('live_patch')}`;

const newTabs = `<button
          id="admin_tab_changelogs"
          onClick={() => setAdminTab('changelogs')}
          className={\`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all \${
            adminTab === 'changelogs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }\`}
        >
          <FileText className="w-3.5 h-3.5" />
          Change Logs
        </button>
        <button
          id="admin_tab_edit_logs"
          onClick={() => setAdminTab('edit_logs')}
          className={\`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all \${
            adminTab === 'edit_logs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }\`}
        >
          <History className="w-3.5 h-3.5" />
          Edit Logs
        </button>
        <button
          id="admin_tab_escalation_settings"
          onClick={() => setAdminTab('escalation_settings')}
          className={\`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all \${
            adminTab === 'escalation_settings'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }\`}
        >
          <ShieldIcon className="w-3.5 h-3.5" />
          Escalation Settings
        </button>
        <button
          id="admin_tab_backend_jobs"
          onClick={() => setAdminTab('backend_jobs')}
          className={\`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all \${
            adminTab === 'backend_jobs'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }\`}
        >
          <Cpu className="w-3.5 h-3.5" />
          Processes &amp; Jobs
        </button>
        <button
          id="admin_tab_theme"
          onClick={() => setAdminTab('theme')}
          className={\`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all \${
            adminTab === 'theme'
              ? 'bg-primary-600 text-white shadow-md'
              : isDark
                ? 'bg-surface-800 text-surface-400 hover:text-white'
                : 'bg-surface-100 text-surface-600 hover:text-surface-900'
          }\`}
        >
          <Palette className="w-3.5 h-3.5" />
          Theme
        </button>
        <button
          onClick={() => setAdminTab('live_patch')}`;

if (content.includes(oldTabsEnd) && !content.includes('admin_tab_changelogs')) {
  content = content.replace(oldTabsEnd, newTabs);
}

// 3. Render Tab contents
const tabSwitchAnchor = `{adminTab === 'live_patch' ? (
        <AdminLivePatchManager />
      ) : adminTab === 'sync_schedules' ? (
        <AdminSyncScheduler />
      ) : adminTab === 'taxonomy' ? (
        <AdminTaxonomyManager />
      ) : (`;

const newTabSwitch = `{adminTab === 'changelogs' ? (
        <AdminChangeLogs />
      ) : adminTab === 'edit_logs' ? (
        <AdminAuditLogs />
      ) : adminTab === 'escalation_settings' ? (
        <AdminEscalationSettings />
      ) : adminTab === 'backend_jobs' ? (
        <AdminBackendJobs />
      ) : adminTab === 'theme' ? (
        <AdminThemeCustomizer />
      ) : adminTab === 'live_patch' ? (
        <AdminLivePatchManager />
      ) : adminTab === 'sync_schedules' ? (
        <AdminSyncScheduler />
      ) : adminTab === 'taxonomy' ? (
        <AdminTaxonomyManager />
      ) : (`;

if (content.includes(tabSwitchAnchor.replace(/\n/g, '\r\n'))) {
  content = content.replace(tabSwitchAnchor.replace(/\n/g, '\r\n'), newTabSwitch.replace(/\n/g, '\r\n'));
} else if (content.includes(tabSwitchAnchor.replace(/\r\n/g, '\n'))) {
  content = content.replace(tabSwitchAnchor.replace(/\r\n/g, '\n'), newTabSwitch.replace(/\r\n/g, '\n'));
} else {
  content = content.replace(/{adminTab === 'live_patch'\s*\?\s*\(.*?AdminTaxonomyManager \/>\s*\)\s*:\s*\(/s, newTabSwitch);
}

// 4. Add UI Overhaul enterprise KPI metrics strip right before tabs
const oldHeader = `<div className="flex flex-col gap-2">`;
if (content.includes(oldHeader) && !content.includes('id="admin_portal_kpi_strip"')) {
  content = content.replace(
    oldHeader,
    `<div id="admin_portal_kpi_strip" className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-2">
        <div className={\`p-4 rounded-2xl border \${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}\`}>
          <div className="flex items-center justify-between">
            <span className={\`text-[10px] font-bold uppercase tracking-wider \${isDark ? 'text-surface-400' : 'text-surface-500'}\`}>Total Team Users</span>
            <Users className="w-4 h-4 text-primary-400" />
          </div>
          <div className="text-2xl font-extrabold mt-1 text-white">{users.length}</div>
          <div className="text-[10px] text-surface-400 mt-0.5">CSMs, AMs &amp; Leaders</div>
        </div>

        <div className={\`p-4 rounded-2xl border \${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}\`}>
          <div className="flex items-center justify-between">
            <span className={\`text-[10px] font-bold uppercase tracking-wider \${isDark ? 'text-surface-400' : 'text-surface-500'}\`}>Managed Accounts</span>
            <Building2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-400">{clients.length}</div>
          <div className="text-[10px] text-surface-400 mt-0.5">Portfolio Allocation</div>
        </div>

        <div className={\`p-4 rounded-2xl border \${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}\`}>
          <div className="flex items-center justify-between">
            <span className={\`text-[10px] font-bold uppercase tracking-wider \${isDark ? 'text-surface-400' : 'text-surface-500'}\`}>Active Workers</span>
            <Cpu className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-extrabold mt-1 text-violet-400">6</div>
          <div className="text-[10px] text-surface-400 mt-0.5">Continuous Daemons</div>
        </div>

        <div className={\`p-4 rounded-2xl border \${isDark ? 'bg-surface-900/60 border-surface-800' : 'bg-white border-surface-200 shadow-sm'}\`}>
          <div className="flex items-center justify-between">
            <span className={\`text-[10px] font-bold uppercase tracking-wider \${isDark ? 'text-surface-400' : 'text-surface-500'}\`}>System Health</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold mt-1 text-emerald-400">100%</div>
          <div className="text-[10px] text-surface-400 mt-0.5">Zero Downtime</div>
        </div>
      </div>\n\n      ` + oldHeader
  );
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully updated AdminPortal.jsx with all new Admin views');
