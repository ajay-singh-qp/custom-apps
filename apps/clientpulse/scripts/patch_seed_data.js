import fs from 'node:fs';
import path from 'node:path';

const seedPath = path.resolve('C:/Users/Admin/Documents/ClientPulse CustomApp/data/seed_data.json');
const raw = fs.readFileSync(seedPath, 'utf8');
const data = JSON.parse(raw);

console.log('Patching seed_data.json...');

// 1. Fix New Account cadences in clients
let newAccountsPatched = 0;
for (const client of data.clients) {
  if (client.renewal_status === 'New Account' && client.usage_cadence === 'Monthly') {
    const isAnnual = (client.license_type || '').toLowerCase().includes('annual');
    client.usage_cadence = isAnnual ? 'Annually' : 'Quarterly';
    newAccountsPatched++;
  }

  // Clean any stale monthly cadence delay signals
  if (client.renewal_status === 'New Account' && client.negative_signals_list) {
    try {
      let signals = typeof client.negative_signals_list === 'string' ? JSON.parse(client.negative_signals_list) : client.negative_signals_list;
      if (Array.isArray(signals)) {
        signals = signals.filter(s => !s.toLowerCase().includes('vs monthly cadence'));
        client.negative_signals_list = JSON.stringify(signals);
      }
    } catch {}
  }
}
console.log(`Patched ${newAccountsPatched} new accounts in seed_data.json.`);

// 2. Add escalations to seed_data if not present
const nowIso = new Date().toISOString();
if (!data.escalations || data.escalations.length === 0) {
  data.escalations = [
    {
      id: 1,
      client_id: 37,
      title: 'Technical Blocker on clonSEQ Cross-Tab Reports',
      reason: 'Client experiencing delayed data sync on production cohort assay surveys. Awaiting Team Lead engineering liaison review.',
      severity: 'High',
      status: 'Pending TL Review',
      current_level: 'Team Lead',
      created_by_id: 2,
      assigned_to_id: 4,
      tl_notes: null,
      management_notes: null,
      resolution_notes: null,
      created_at: nowIso,
      updated_at: nowIso
    },
    {
      id: 2,
      client_id: 26,
      title: 'Annual License Renewal Terms & Airline Coalition Restructure',
      reason: 'Client requested custom SLA addendum and volume tier pricing review before Q4 renewal.',
      severity: 'Critical',
      status: 'Escalated to Management',
      current_level: 'Management',
      created_by_id: 2,
      assigned_to_id: 5,
      tl_notes: 'Discussed with CSM. Requires executive decision on multi-year commitment.',
      management_notes: null,
      resolution_notes: null,
      created_at: nowIso,
      updated_at: nowIso
    },
    {
      id: 3,
      client_id: 212,
      title: 'Contract Inactivity & Churn Recovery Assessment',
      reason: 'Client marked Inactive with zero survey responses in current cycle. Commercial review and disposition required.',
      severity: 'Critical',
      status: 'Escalated to Management',
      current_level: 'Management',
      created_by_id: 16,
      assigned_to_id: 5,
      tl_notes: 'Account deactivated following lack of renewal engagement.',
      management_notes: null,
      resolution_notes: null,
      created_at: nowIso,
      updated_at: nowIso
    }
  ];
  console.log('Added 3 operational escalations to seed_data.json.');
}

// 3. Add Manager, TL and Admin alerts to seed_data.json
const managerAlerts = [
  {
    id: 1001,
    client_id: 212,
    alert_type: 'ChurnRisk',
    severity: 'Critical',
    title: 'Critical Account Inactive: AFJ Consulting',
    message: 'Client account is currently inactive with critical churn risk. Health score is 0. Management intervention required.',
    is_read: false,
    is_archived: false,
    is_snoozed: false,
    snooze_until: null,
    created_at: nowIso
  },
  {
    id: 1002,
    client_id: 26,
    alert_type: 'Management Escalation',
    severity: 'Critical',
    title: 'Executive Escalation: Annual License Renewal Terms — AMFA National',
    message: 'Escalation elevated to Management tier: Client requested custom SLA addendum and volume tier pricing review before Q4 renewal.',
    is_read: false,
    is_archived: false,
    is_snoozed: false,
    snooze_until: null,
    created_at: nowIso
  },
  {
    id: 1003,
    client_id: 37,
    alert_type: 'Escalation',
    severity: 'High',
    title: 'Pending TL Review: Technical Blocker on clonSEQ Cross-Tab Reports — Adaptive BioTech',
    message: 'Escalation requires Team Lead review: Client experiencing delayed data sync on production cohort assay surveys.',
    is_read: false,
    is_archived: false,
    is_snoozed: false,
    snooze_until: null,
    created_at: nowIso
  },
  {
    id: 1004,
    client_id: 242,
    alert_type: 'RevenueAtRisk',
    severity: 'High',
    title: 'Revenue At Risk: 10k Humans ($4,500 ARR)',
    message: 'Enterprise account flagged at low health (41 pts). Proactive manager escalation recommended.',
    is_read: false,
    is_archived: false,
    is_snoozed: false,
    snooze_until: null,
    created_at: nowIso
  },
  {
    id: 1005,
    client_id: 212,
    alert_type: 'Management Escalation',
    severity: 'Critical',
    title: 'Executive Escalation: Contract Inactivity & Churn Recovery — AFJ Consulting',
    message: 'Escalated to Management: Account deactivated following lack of renewal engagement.',
    is_read: false,
    is_archived: false,
    is_snoozed: false,
    snooze_until: null,
    created_at: nowIso
  }
];

for (const a of managerAlerts) {
  if (!data.alerts.some(ex => ex.client_id === a.client_id && ex.alert_type === a.alert_type)) {
    data.alerts.push(a);
  }
}
console.log(`Ensured role-based operational alerts exist in seed_data.json.`);

fs.writeFileSync(seedPath, JSON.stringify(data, null, 2), 'utf8');
console.log('Successfully updated seed_data.json!');
process.exit(0);
