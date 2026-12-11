import db from '../lib/db.js';

async function run() {
  const users = await db.query('SELECT id, name, email, role, manager_id FROM users');
  console.log('Users:', JSON.stringify(users, null, 2));

  const alerts = await db.query('SELECT id, client_id, alert_type, title, severity FROM alerts LIMIT 10');
  console.log('Sample Alerts:', JSON.stringify(alerts, null, 2));

  const escalations = await db.query('SELECT id, client_id, title, status, severity, escalated_to FROM escalations');
  console.log('Escalations:', JSON.stringify(escalations, null, 2));

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
