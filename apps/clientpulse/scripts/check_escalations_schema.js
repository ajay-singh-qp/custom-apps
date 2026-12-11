import db from '../lib/db.js';

async function run() {
  const escalations = await db.query('SELECT * FROM escalations LIMIT 3');
  console.log('Escalations cols and sample:', JSON.stringify(escalations, null, 2));
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
