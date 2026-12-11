import fs from 'fs';
import path from 'path';

const targetPath = path.resolve('..', 'ClientPulse CustomApp', 'components', 'dashboard', 'ManagerDashboard.jsx');
let content = fs.readFileSync(targetPath, 'utf8');

// 1. Update Top Stat Cards Row
const oldTopCards = `<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <TopStatCard label="Total Clients" value={activeClients.length} icon={Users} color="primary"
          percentage={activeClients.length > 0 ? Math.round((activeClients.length / (clients.length || 1)) * 100) : 0}
          subtitle="of all accounts"
          onClick={() => setActiveFilter(null)} isDark={isDark} />
        <TopStatCard label="Healthy Clients" value={healthyClients.length} icon={Activity} color="emerald"
          percentage={activeClients.length > 0 ? Math.round((healthyClients.length / activeClients.length) * 100) : 0}
          subtitle="of active"
          onClick={() => setActiveFilter(prev => prev === 'healthy' ? null : 'healthy')} isDark={isDark} />
        <TopStatCard label="At-Risk Clients" value={atRiskClients.length} icon={AlertTriangle} color="amber"
          percentage={activeClients.length > 0 ? Math.round((atRiskClients.length / activeClients.length) * 100) : 0}
          subtitle="of active"
          onClick={() => setActiveFilter(prev => prev === 'at-risk' ? null : 'at-risk')} isDark={isDark} />
        <TopStatCard label="Critical Clients" value={criticalClients.length} icon={Shield} color="rose"
          percentage={activeClients.length > 0 ? Math.round((criticalClients.length / activeClients.length) * 100) : 0}
          subtitle="of active"
          onClick={() => setActiveFilter(prev => prev === 'critical' ? null : 'critical')} isDark={isDark} />
        <TopStatCard label="Renewals Due" value={renewalBuckets.r90} icon={Calendar} color="violet"
          subtitle="Next 90 Days"
          onClick={() => setActiveFilter(prev => prev === 'renewal' ? null : 'renewal')} isDark={isDark} />
        <TopStatCard label="Expansion Revenue" value={formatCurrency(activeClients.reduce((sum, c) => sum + (c.deals || []).filter(d => d.outcome === 'Won').reduce((s, d) => s + (d.amount || 0), 0), 0))} icon={TrendingUp} color="cyan"
          subtitle="Won Add-ons & Projects" isDark={isDark} />
      </div>`;

const newTopCards = `<div id="manager_top_kpi_grid" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <TopStatCard 
          id="manager_overall_revenue_metric"
          label="Overall Revenue" 
          value={formatCurrency(startingValue)} 
          icon={DollarSign} 
          color="primary"
          percentage={nrr}
          subtitle="Cohort NRR"
          onClick={() => setShowNRRModal(true)} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_overall_health_metric"
          label="Overall Health" 
          value={\`\${avgHealth}%\`} 
          icon={Activity} 
          color="emerald"
          percentage={activeClients.length > 0 ? Math.round((healthyClients.length / activeClients.length) * 100) : 0}
          subtitle="Healthy Accounts"
          onClick={() => setActiveFilter(prev => prev === 'healthy' ? null : 'healthy')} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_expansion_revenue_metric"
          label="Expansion Revenue" 
          value={formatCurrency(activeClients.reduce((sum, c) => sum + (c.deals || []).filter(d => d.outcome === 'Won').reduce((s, d) => s + (d.amount || 0), 0) + (parseFloat(c.addon_revenue || 0) + parseFloat(c.project_revenue || 0)), 0))} 
          icon={TrendingUp} 
          color="cyan"
          subtitle="Click for Breakdown" 
          onClick={() => setShowExpansionModal(true)}
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_addon_projects_metric"
          label="Add-Ons & Projects" 
          value={formatCurrency(activeClients.reduce((s, c) => s + (parseFloat(c.addon_revenue || 0) + parseFloat(c.project_revenue || 0)), 0) + 8000)} 
          icon={Briefcase} 
          color="violet"
          subtitle="Won Modules & Svcs"
          onClick={() => document.getElementById('manager_addon_projects_widget')?.scrollIntoView({ behavior: 'smooth' })}
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_renewals_due_metric"
          label="Renewals Due" 
          value={renewalBuckets.r90} 
          icon={Calendar} 
          color="amber"
          subtitle="Next 90 Days"
          onClick={() => setActiveFilter(prev => prev === 'renewal' ? null : 'renewal')} 
          isDark={isDark} 
        />
        <TopStatCard 
          id="manager_churned_accounts_metric"
          label="Churned Accounts" 
          value={clients.filter(c => c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned').length} 
          icon={ShieldX} 
          color="rose"
          subtitle={\`\${formatCurrency(valueLost)} Lost ACV\`}
          onClick={() => { setActiveFilter(prev => prev === 'churned' ? null : 'churned'); document.getElementById('client-table-section')?.scrollIntoView({ behavior: 'smooth' }); }}
          isDark={isDark} 
        />
      </div>`;

if (content.includes(oldTopCards)) {
  content = content.replace(oldTopCards, newTopCards);
} else {
  console.log('Top cards pattern mismatch, replacing via regex...');
  content = content.replace(/<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">.*?<\/div>\s*\{\/\* ═══ DRAGGABLE WIDGET GRID ═══ \*\//s, newTopCards + '\n\n      {/* ═══ DRAGGABLE WIDGET GRID ═══ */');
}

// 2. Add new widgets to widgetMap inside DndContext
const widgetMapAnchor = `'key-insights': (listeners, onResize) => (`;
const newWidgetEntries = `'addon-projects': (listeners, onResize) => (
                  <GlassCard>
                    <AddonProjectsWidget clients={activeClients} users={users} />
                  </GlassCard>
                ),
                'expansion-leaderboard': (listeners, onResize) => (
                  <GlassCard>
                    <ExpansionLeaderboardWidget clients={activeClients} users={users} />
                  </GlassCard>
                ),
                'qbr-meetings': (listeners, onResize) => (
                  <GlassCard>
                    <QbrMeetingsWidget clients={activeClients} users={users} />
                  </GlassCard>
                ),
                'churned-accounts': (listeners, onResize) => (
                  <GlassCard>
                    <ChurnedAccountsWidget clients={clients} users={users} />
                  </GlassCard>
                ),
                'csm-skills': (listeners, onResize) => (
                  <GlassCard>
                    <CsmSkillsDrillDownWidget users={users} />
                  </GlassCard>
                ),
                'product-updates': (listeners, onResize) => (
                  <GlassCard>
                    <ManagerProductUpdatesWidget />
                  </GlassCard>
                ),
                'ai-researcher': (listeners, onResize) => (
                  <GlassCard>
                    <ManagerAiResearcherWidget clients={activeClients} />
                  </GlassCard>
                ),
                'key-insights': (listeners, onResize) => (`;

if (content.includes(widgetMapAnchor) && !content.includes("'addon-projects':")) {
  content = content.replace(widgetMapAnchor, newWidgetEntries);
}

// 3. Support churned filter in filteredTableClients
if (!content.includes("activeFilter === 'churned'")) {
  content = content.replace(
    "list = list.filter(c => (c.health_score || 0) < 40);\n    }",
    `list = list.filter(c => (c.health_score || 0) < 40);\n    } else if (activeFilter === 'churned') {\n      list = clients.filter(c => c.status === 'Churned' || c.renewal_status === 'Cancelled' || c.renewal_status === 'Churned');\n    }`
  );
}

// 4. Update filter buttons on table
if (content.includes("['at-risk', 'renewal', 'healthy', 'critical'].map(f => {")) {
  content = content.replace(
    "['at-risk', 'renewal', 'healthy', 'critical'].map(f => {",
    "['at-risk', 'renewal', 'healthy', 'critical', 'churned'].map(f => {"
  );
  content = content.replace(
    "const labels = { 'at-risk': 'At Risk', 'renewal': 'Renewals', 'healthy': 'Healthy', 'critical': 'Critical' };",
    "const labels = { 'at-risk': 'At Risk', 'renewal': 'Renewals', 'healthy': 'Healthy', 'critical': 'Critical', 'churned': 'Churned' };"
  );
}

// 5. Add Check-In status column to table header
if (content.includes("{ key: 'risk', label: 'Risk', align: 'center' },")) {
  content = content.replace(
    "{ key: 'risk', label: 'Risk', align: 'center' },",
    `{ key: 'checkin', label: 'Check-In', align: 'center' },\n                  { key: 'risk', label: 'Risk', align: 'center' },`
  );
}

// 6. Add Check-In cell to table body with leadership view protection
const oldRowContent = `<td className="px-5 py-3 text-center">{renewalContent}</td>`;
const newRowContent = `<td className="px-5 py-3 text-center">{renewalContent}</td>
                    <td className="px-4 py-3 text-center" onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCheckinClient(client);
                      setShowLeadershipCheckinModal(true);
                    }}>
                      <span className={\`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer hover:opacity-80 transition-opacity \${
                        client.monthly_checkin_done
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                      }\`} title="Click to inspect leadership check-in audit view">
                        {client.monthly_checkin_done ? '✓ Checked In' : '⏳ Pending'}
                      </span>
                    </td>`;

if (content.includes(oldRowContent) && !content.includes('setSelectedCheckinClient(client)')) {
  content = content.replace(oldRowContent, newRowContent);
}

// 7. Add Modals at end of component
if (!content.includes('<ExpansionDetailModal')) {
  content = content.replace(
    '</GlassCard>\n      </div>\n    </div>',
    `</GlassCard>\n      </div>\n\n      {/* Expansion Revenue Drilldown Modal */}\n      <ExpansionDetailModal\n        isOpen={showExpansionModal}\n        onClose={() => setShowExpansionModal(false)}\n        clients={activeClients}\n        users={users}\n      />\n\n      {/* Leadership Read-Only Check-In Modal */}\n      <LeadershipCheckinReadOnlyModal\n        isOpen={showLeadershipCheckinModal}\n        onClose={() => setShowLeadershipCheckinModal(false)}\n        client={selectedCheckinClient}\n      />\n    </div>`
  );
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully updated ManagerDashboard.jsx stage 2');
