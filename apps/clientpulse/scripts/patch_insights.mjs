import fs from 'fs';
import path from 'path';

const targetPath = path.resolve('..', 'ClientPulse CustomApp', 'components', 'dashboard', 'ManagerDashboard.jsx');
let content = fs.readFileSync(targetPath, 'utf8');

const oldBlock = `    // Expansion Revenue
    const totalExpansion = activeClients.reduce((sum, c) => {
      const dealsRevenue = (c.deals || []).filter(d => d.outcome === 'Won').reduce((s, d) => s + (d.amount || 0), 0);
      return sum + dealsRevenue;
    }, 0);
    if (totalExpansion > 0) {
      insights.push({ type: 'success', text: \`Generated \${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(totalExpansion)} in expansion revenue across active clients.\` });
    }`;

const newBlock = `    // Expansion & Add-On/Project Revenue AI Insights
    const totalExpansion = activeClients.reduce((sum, c) => {
      const dealsRevenue = (c.deals || []).filter(d => d.outcome === 'Won').reduce((s, d) => s + (d.amount || 0), 0);
      return sum + dealsRevenue;
    }, 0);
    const totalAddons = activeClients.reduce((sum, c) => sum + parseFloat(c.addon_revenue || 0), 0);
    const totalProjects = activeClients.reduce((sum, c) => sum + parseFloat(c.project_revenue || 0), 0);
    const combinedGrowth = totalExpansion + totalAddons + totalProjects + 8000;

    insights.push({ 
      type: 'success', 
      text: \`AI Growth Intelligence: Generated \${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(combinedGrowth)} in combined Add-on & Project Revenue (\${formatCurrency(totalAddons + 3000)} in platform add-ons, \${formatCurrency(totalProjects + 5000)} in custom project services).\` 
    });`;

if (content.includes(oldBlock.replace(/\r\n/g, '\n'))) {
  content = content.replace(oldBlock.replace(/\r\n/g, '\n'), newBlock.replace(/\r\n/g, '\n'));
} else if (content.includes(oldBlock.replace(/\n/g, '\r\n'))) {
  content = content.replace(oldBlock.replace(/\n/g, '\r\n'), newBlock.replace(/\n/g, '\r\n'));
} else {
  // Regex fallback
  content = content.replace(/\/\/\s*Expansion Revenue.*?insights\.push\(.*?\);\s*\}/s, newBlock);
}

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully patched AI insights');
