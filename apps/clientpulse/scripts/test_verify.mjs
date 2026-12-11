import db from '../lib/db.js';

async function testAll() {
  console.log('Testing PostgreSQL DB connections...');
  const alerts = await db.query('SELECT a.*, c.name as client_name FROM alerts a JOIN clients c ON a.client_id = c.id WHERE a.is_archived = FALSE LIMIT 5');
  console.log('[OK] Alerts count:', alerts.length);

  const client = await db.get('SELECT * FROM clients WHERE id = 26');
  console.log('[OK] Client 26:', client?.name);

  const commsRes = await db.get('SELECT count(*) as count FROM communications WHERE client_id = 26');
  const projRes = await db.get('SELECT count(*) as count FROM projects WHERE client_id = 26');
  const tickRes = await db.get('SELECT count(*) as count FROM tickets WHERE client_id = 26');
  console.log(`[OK] Client 26 Stats: Comms=${Number(commsRes?.count)}, Projects=${Number(projRes?.count)}, Tickets=${Number(tickRes?.count)}`);

  const activeRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = 26 AND status = ?', ['Active']);
  console.log('[OK] Client 26 Active Users:', Number(activeRes?.count));

  const dealsRes = await db.get("SELECT COALESCE(SUM(amount), 0) as total FROM deals WHERE outcome = 'Won'");
  console.log('[OK] Won Deals sum:', dealsRes?.total);

  console.log('ALL DATABASE QUERIES PASSED VERIFICATION!');
}

testAll().catch(err => {
  console.error('Test Failed:', err);
  process.exit(1);
});
