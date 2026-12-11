import db from '../lib/db.js';

async function run() {
  const newAccs = await db.query("SELECT id, name, license_type, usage_cadence FROM clients WHERE renewal_status = 'New Account' AND usage_cadence = 'Monthly'");
  console.log(`Found ${newAccs.length} new accounts with Monthly cadence.`);

  let updatedCount = 0;
  for (const acc of newAccs) {
    const isAnnual = (acc.license_type || '').toLowerCase().includes('annual');
    const newCadence = isAnnual ? 'Annually' : 'Quarterly';
    await db.run('UPDATE clients SET usage_cadence = ? WHERE id = ?', [newCadence, acc.id]);
    updatedCount++;
  }

  console.log(`Successfully updated ${updatedCount} accounts to appropriate cadence.`);

  // Verify client 496 specifically
  const c496 = await db.get('SELECT id, name, usage_cadence, renewal_status FROM clients WHERE id = 496');
  console.log('Client 496 status:', JSON.stringify(c496));

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
