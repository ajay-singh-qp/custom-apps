import db from '../lib/db.js';

async function run() {
  const rows = await db.query('SELECT renewal_status, usage_cadence, count(id) as count FROM clients GROUP BY renewal_status, usage_cadence');
  console.log('Grouped:', JSON.stringify(rows, null, 2));

  const newAccs = await db.query("SELECT id, name, license_type, usage_cadence, renewal_status FROM clients WHERE renewal_status = 'New Account' LIMIT 10");
  console.log('Sample New Accounts:', JSON.stringify(newAccs, null, 2));
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
