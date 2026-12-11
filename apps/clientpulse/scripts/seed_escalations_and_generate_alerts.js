import db from '../lib/db.js';

async function run() {
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Check existing escalations
  const existingEscs = await db.query('SELECT count(id) as count FROM escalations');
  const count = Number(existingEscs[0]?.count || 0);
  console.log(`Current escalations count: ${count}`);

  if (count === 0) {
    console.log('Seeding initial tiered escalations...');
    
    // Seed 1: Adaptive BioTech (client 37) -> Pending TL Review (assigned to Lakhwinder Singh id 4)
    await db.run(`
      INSERT INTO escalations (client_id, title, reason, severity, status, current_level, created_by_id, assigned_to_id, created_at, updated_at)
      VALUES (37, 'Technical Blocker on clonSEQ Cross-Tab Reports', 'Client experiencing delayed data sync on production cohort assay surveys. Awaiting Team Lead engineering liaison review.', 'High', 'Pending TL Review', 'Team Lead', 2, 4, ?, ?)
    `, [nowIso, nowIso]);

    // Seed 2: AMFA National (client 26) -> Escalated to Management (assigned to Aditya Rikame id 5)
    await db.run(`
      INSERT INTO escalations (client_id, title, reason, severity, status, current_level, created_by_id, assigned_to_id, created_at, updated_at)
      VALUES (26, 'Annual License Renewal Terms & Airline Coalition Restructure', 'Client requested custom SLA addendum and volume tier pricing review before Q4 renewal.', 'Critical', 'Escalated to Management', 'Management', 2, 5, ?, ?)
    `, [nowIso, nowIso]);

    // Seed 3: AFJ Consulting (client 212) -> Escalated to Management (assigned to Aditya Rikame id 5)
    await db.run(`
      INSERT INTO escalations (client_id, title, reason, severity, status, current_level, created_by_id, assigned_to_id, created_at, updated_at)
      VALUES (212, 'Contract Inactivity & Churn Recovery Assessment', 'Client marked Inactive with zero survey responses in current cycle. Commercial review and disposition required.', 'Critical', 'Escalated to Management', 'Management', 16, 5, ?, ?)
    `, [nowIso, nowIso]);

    console.log('Seeded 3 operational escalations.');
  }

  // 2. Trigger alert generation
  console.log('Generating alerts for all roles...');
  
  // A. Inactive/Churned accounts
  const inactiveClients = await db.query(
    "SELECT id, name, status, renewal_status, contract_value FROM clients WHERE status = 'Inactive' OR status = 'Churned' OR renewal_status = 'Churned'"
  );

  for (const client of inactiveClients) {
    const existing = await db.get(
      "SELECT id FROM alerts WHERE client_id = ? AND alert_type = 'ChurnRisk' AND is_archived = false",
      [client.id]
    );

    if (!existing) {
      await db.run(
        "INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at) VALUES (?, 'ChurnRisk', ?, ?, 'Critical', false, false, false, ?)",
        [
          client.id,
          `Critical Account Inactive: ${client.name}`,
          `Client account is currently inactive with critical churn risk. Health score is 0. Management intervention required.`,
          nowIso
        ]
      );
    }
  }

  // B. High ARR Revenue at risk
  const highRiskClients = await db.query(
    "SELECT id, name, contract_value, COALESCE(client_health_score, calculated_health_score) as health_score FROM clients WHERE status = 'Active' AND contract_value >= 3000 AND (client_health_score <= 45 OR client_health_score IS NULL)"
  );

  for (const client of highRiskClients) {
    const existing = await db.get(
      "SELECT id FROM alerts WHERE client_id = ? AND alert_type = 'RevenueAtRisk' AND is_archived = false",
      [client.id]
    );

    if (!existing) {
      await db.run(
        "INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at) VALUES (?, 'RevenueAtRisk', ?, ?, 'High', false, false, false, ?)",
        [
          client.id,
          `Revenue At Risk: ${client.name} ($${client.contract_value} ARR)`,
          `Enterprise account flagged at low health (${client.health_score || 0} pts). Proactive manager escalation recommended.`,
          nowIso
        ]
      );
    }
  }

  // C. Open Escalations (TL and Management)
  const openEscalations = await db.query(`
    SELECT e.id, e.client_id, e.title, e.reason, e.status, e.severity, e.current_level, c.name as client_name
    FROM escalations e
    JOIN clients c ON e.client_id = c.id
    WHERE e.status IN ('Pending TL Review', 'Escalated to Management')
  `);

  for (const esc of openEscalations) {
    const isMgmt = esc.status === 'Escalated to Management' || esc.current_level === 'Management';
    const alertType = isMgmt ? 'Management Escalation' : 'Escalation';
    const severity = isMgmt ? 'Critical' : (esc.severity || 'High');

    const existing = await db.get(
      "SELECT id FROM alerts WHERE client_id = ? AND alert_type = ? AND is_archived = false",
      [esc.client_id, alertType]
    );

    if (!existing) {
      await db.run(
        "INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at) VALUES (?, ?, ?, ?, ?, false, false, false, ?)",
        [
          esc.client_id,
          alertType,
          isMgmt ? `Executive Escalation: ${esc.title} — ${esc.client_name}` : `Pending TL Review: ${esc.title} — ${esc.client_name}`,
          esc.reason || 'Escalation requires timely leadership action and resolution plan.',
          severity,
          nowIso
        ]
      );
    }
  }

  // D. Governance / Unassigned accounts
  const unassignedClients = await db.query(
    "SELECT id, name, contract_value FROM clients WHERE status = 'Active' AND contract_value >= 2500 AND (csm_id IS NULL OR am_id IS NULL)"
  );

  for (const client of unassignedClients) {
    const existing = await db.get(
      "SELECT id FROM alerts WHERE client_id = ? AND alert_type = 'Governance' AND is_archived = false",
      [client.id]
    );

    if (!existing) {
      await db.run(
        "INSERT INTO alerts (client_id, alert_type, title, message, severity, is_read, is_archived, is_snoozed, created_at) VALUES (?, 'Governance', ?, ?, 'Medium', false, false, false, ?)",
        [
          client.id,
          `Unassigned Account Governance: ${client.name}`,
          `High-tier account ($${client.contract_value} ARR) lacks dedicated CSM or AM coverage. Admin assignment required.`,
          nowIso
        ]
      );
    }
  }

  const finalAlertsCount = await db.query('SELECT count(id) as count FROM alerts');
  console.log(`Alerts count after generation: ${finalAlertsCount[0]?.count}`);

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
