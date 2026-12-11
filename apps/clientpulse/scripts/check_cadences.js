import db from '../lib/db.js';
async function test() {
  const newAccounts = await db.query("SELECT id, name, renewal_status, license_type, description, usage_cadence FROM clients WHERE renewal_status = 'New Account' OR renewal_status = 'Pending'");
  console.log('New/Pending Accounts count:', newAccounts.length);
  for (const a of newAccounts) {
    console.log(a.id, a.name, a.renewal_status, a.license_type, a.usage_cadence);
  }
}
test().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
