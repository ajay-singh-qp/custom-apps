import db from '../lib/db.js';

async function showComms() {
  const comms = await db.query('SELECT * FROM communications WHERE client_id = 26');
  console.log('Comms count:', comms.length);
  if (comms.length > 0) {
    console.log('Sample comm:', comms[0]);
  }
}
showComms();
