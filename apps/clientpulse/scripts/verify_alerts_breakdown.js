import db from '../lib/db.js';

async function testAlerts() {
  const types = await db.query('SELECT alert_type, severity, count(id) as count FROM alerts GROUP BY alert_type, severity');
  console.log('Alerts Breakdown:', JSON.stringify(types, null, 2));

  // Check AFJ Consulting alert
  const afjAlert = await db.query('SELECT * FROM alerts WHERE client_id = 212');
  console.log('AFJ Consulting alerts:', JSON.stringify(afjAlert, null, 2));

  // Check Escalation alerts
  const escAlerts = await db.query("SELECT * FROM alerts WHERE alert_type LIKE '%Escalation%'");
  console.log('Escalation alerts:', JSON.stringify(escAlerts, null, 2));

  process.exit(0);
}

testAlerts().catch(console.error);
