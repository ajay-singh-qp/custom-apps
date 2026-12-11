import db from '../lib/db.js';

async function testEngine() {
  const client = await db.get('SELECT * FROM clients WHERE id = 26');
  const checkpoints = await db.query('SELECT * FROM checkpoints WHERE client_id = 26');
  const projects = await db.query('SELECT * FROM projects WHERE client_id = 26');
  const communications = await db.query('SELECT * FROM communications WHERE client_id = 26');
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = 26');

  const now = new Date();
  function daysSince(d) {
    if (!d) return 9999;
    const dateObj = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(dateObj.getTime())) return 9999;
    const diffTime = Math.abs(now.getTime() - dateObj.getTime());
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
  }

  // 1. Projects
  let newestProjectDays = 9999;
  let newestProjectName = null;
  for (const p of projects) {
    const candidateDates = [p.last_response_date, p.updated_at, p.start_date, p.created_at].filter(Boolean);
    for (const d of candidateDates) {
      const days = daysSince(d);
      if (days < newestProjectDays) {
        newestProjectDays = days;
        newestProjectName = p.name;
      }
    }
  }
  console.log('Newest Project Days:', newestProjectDays, 'Name:', newestProjectName);

  // 2. QBRs
  let qbrDays = daysSince(client.last_qbr_date);
  const completedQbrs = checkpoints.filter(cp => 
    (cp.type === 'QBR' || (cp.name || '').toLowerCase().includes('qbr')) &&
    (cp.status === 'Completed' || cp.deck_shared)
  );
  for (const q of completedQbrs) {
    if (q.date) {
      qbrDays = Math.min(qbrDays, daysSince(q.date));
    }
  }
  console.log('Completed QBR count:', completedQbrs.length, 'QBR Days:', qbrDays);

  // 3. Meetings
  const commMeetings = communications.filter(c => c.type === 'Meeting');
  const milestoneMeetings = checkpoints.filter(cp => 
    (cp.status === 'Completed' || cp.deck_shared) && cp.date
  );
  let newestMeetingDays = 9999;
  for (const m of commMeetings) {
    newestMeetingDays = Math.min(newestMeetingDays, daysSince(m.date));
  }
  for (const cp of milestoneMeetings) {
    newestMeetingDays = Math.min(newestMeetingDays, daysSince(cp.date));
  }
  console.log('Newest Meeting Days:', newestMeetingDays);
}

testEngine();
