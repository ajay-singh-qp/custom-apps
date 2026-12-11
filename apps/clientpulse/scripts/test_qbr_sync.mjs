import db from '../lib/db.js';
import { calculateHealthScore } from '../lib/healthScore.js';

async function testSync() {
  const cBefore = await db.get('SELECT id, name, last_qbr_date, qbr_status FROM clients WHERE id = 26');
  console.log('Before update Client 26:', cBefore);

  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = 26');
  console.log('Checkpoints count:', checkpoints.length);

  // Sync latest completed QBR
  const completedQbrs = checkpoints.filter(cp => 
    (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
    (cp.status === 'Completed' || cp.deck_shared)
  );

  let latestDate = null;
  for (const q of completedQbrs) {
    if (q.date && (!latestDate || new Date(q.date) > new Date(latestDate))) {
      latestDate = q.date;
    }
  }

  if (latestDate) {
    await db.run('UPDATE clients SET last_qbr_date = ?, qbr_status = ? WHERE id = 26', [latestDate, 'Done']);
  }

  const cAfter = await db.get('SELECT id, name, last_qbr_date, qbr_status FROM clients WHERE id = 26');
  console.log('After update Client 26:', cAfter);

  const projects = await db.query('SELECT * FROM projects WHERE client_id = 26');
  const communications = await db.query('SELECT * FROM communications WHERE client_id = 26');
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = 26');

  const health = calculateHealthScore(cAfter, {
    projects,
    communications,
    tickets,
    checkpoints
  });

  console.log('Health Score:', health['Health Score']);
  console.log('Risk Level:', health['Risk Level']);
  console.log('Risk Signals:', health['Risk Signals']);
  console.log('Positive Signals:', health['Positive Signals']);
}

testSync();
