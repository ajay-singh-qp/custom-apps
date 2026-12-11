import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  let sql = `
    SELECT u.*, c.name as client_name
    FROM client_users u
    JOIN clients c ON u.client_id = c.id
    WHERE 1=1
  `;
  const params = [];

  if (user.role === 'CSM' || user.role === 'Account Manager') {
    // Show users across assigned CSM and AM clients
    sql += ' AND (c.csm_id = ? OR c.am_id = ?)';
    params.push(user.id, user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (c.csm_id IN (${placeholders}) OR c.am_id IN (${placeholders}))`;
    params.push(...teamIds, ...teamIds);
  }

  const users = await db.query(sql, params);

  // 4 months cutoff: Capped strictly to the last 4 months (120 days) threshold
  const fourMonthsAgo = new Date();
  fourMonthsAgo.setMonth(fourMonthsAgo.getMonth() - 4);
  const fourMonthsMs = fourMonthsAgo.getTime();

  function getContactTimestamp(u) {
    if (!u.last_contact_date) return 0;
    const time = new Date(u.last_contact_date).getTime();
    return isNaN(time) ? 0 : time;
  }

  // Filter only real active user contacts strictly within the last 4 months (exclude placeholder "User <id>" rows without email)
  const activeUsersOnly = users.filter((u) => {
    const name = String(u.name || '').trim();
    const hasEmail = Boolean(u.email && u.email.trim());
    if (!hasEmail && /^User\s+\d+$/i.test(name)) return false;
    const ts = getContactTimestamp(u);
    return ts >= fourMonthsMs;
  });

  // Deduplicate user entries (e.g. Gurleen.bhullar vs User 6496921 for same client)
  const dedupedMap = new Map();
  for (const u of activeUsersOnly) {
    let key = null;
    if (u.email && u.email.trim()) {
      key = `email:${u.client_id}:${u.email.toLowerCase().trim()}`;
    } else if (u.external_id && u.external_id.trim()) {
      key = `ext:${u.client_id}:${u.external_id.trim()}`;
    } else if (u.name && !u.name.startsWith('User ')) {
      key = `name:${u.client_id}:${u.name.toLowerCase().trim()}`;
    }

    if (key) {
      const existing = dedupedMap.get(key);
      if (!existing) {
        dedupedMap.set(key, u);
      } else {
        const existingScore = (existing.email ? 2 : 0) + (!existing.name.startsWith('User ') ? 2 : 0);
        const newScore = (u.email ? 2 : 0) + (!u.name.startsWith('User ') ? 2 : 0);
        if (newScore > existingScore) {
          dedupedMap.set(key, u);
        }
      }
    } else {
      // Check if another user for this client exists with same contact timestamp (placeholder user duplicate)
      const uTs = getContactTimestamp(u);
      let isDuplicate = false;
      for (const existing of dedupedMap.values()) {
        if (existing.client_id === u.client_id && Math.abs(getContactTimestamp(existing) - uTs) < 3600000) {
          isDuplicate = true;
          break;
        }
      }
      if (!isDuplicate) {
        dedupedMap.set(`id:${u.id}`, u);
      }
    }
  }

  const uniqueUsers = Array.from(dedupedMap.values());

  const mostActive = [...uniqueUsers].sort((a, b) => getContactTimestamp(b) - getContactTimestamp(a)).slice(0, 50);
  const leastActive = [...uniqueUsers].sort((a, b) => getContactTimestamp(a) - getContactTimestamp(b)).slice(0, 50);

  return Response.json({
    most_active: mostActive,
    least_active: leastActive
  });
}
