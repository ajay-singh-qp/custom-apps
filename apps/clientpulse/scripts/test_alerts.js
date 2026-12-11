import db from '../lib/db.js';

async function run() {
  const allAlerts = await db.query('SELECT count(*) as count FROM alerts');
  console.log('Total alerts in DB:', allAlerts[0]?.count);

  const manager = await db.get("SELECT * FROM users WHERE role = 'Manager' LIMIT 1");
  console.log('Manager:', manager?.name);

  const tl = await db.get("SELECT * FROM users WHERE role = 'Team Lead' LIMIT 1");
  console.log('Team Lead:', tl?.name);

  // Check how many alerts are linked to clients
  const alertsByClient = await db.query(`
    SELECT a.id, a.alert_type, a.severity, a.title, c.name as client_name, c.csm_id, c.am_id
    FROM alerts a
    LEFT JOIN clients c ON a.client_id = c.id
    LIMIT 10
  `);
  console.log('Sample enriched alerts:', JSON.stringify(alertsByClient, null, 2));

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
