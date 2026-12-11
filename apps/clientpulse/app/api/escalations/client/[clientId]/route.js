import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.clientId, 10);

  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  let sql = `
    SELECT e.*, c.name as client_name, u1.name as created_by_name, u2.name as assigned_to_name
    FROM escalations e
    JOIN clients c ON e.client_id = c.id
    JOIN users u1 ON e.created_by_id = u1.id
    LEFT JOIN users u2 ON e.assigned_to_id = u2.id
    WHERE e.client_id = ?
  `;
  const queryParams = [clientId];

  if (user.role === 'Admin') {
    // Admin sees all
  } else if (user.role === 'Manager') {
    sql += " AND (e.current_level = 'Management' OR e.escalated_to_management_at IS NOT NULL OR e.assigned_to_id = ?)";
    queryParams.push(user.id);
  } else if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => m.id)];
    const placeholders = teamIds.map(() => '?').join(',');
    sql += ` AND (
      e.assigned_to_id = ?
      OR e.created_by_id IN (${placeholders})
      OR c.csm_id IN (${placeholders})
      OR c.am_id IN (${placeholders})
      OR e.current_level = 'Team Lead'
    )`;
    queryParams.push(user.id, ...teamIds, ...teamIds, ...teamIds);
  } else if (['CSM', 'Account Manager'].includes(user.role)) {
    sql += ' AND (e.created_by_id = ? OR c.csm_id = ? OR c.am_id = ?)';
    queryParams.push(user.id, user.id, user.id);
  }

  sql += ' ORDER BY e.created_at DESC';
  const escalations = await db.query(sql, queryParams);

  const enriched = [];
  for (const esc of escalations) {
    const comments = await db.query(
      `SELECT ec.*, u.name as user_name, u.role as user_role
       FROM escalation_comments ec
       JOIN users u ON ec.user_id = u.id
       WHERE ec.escalation_id = ?
       ORDER BY ec.created_at ASC`,
      [esc.id]
    );
    enriched.push({
      ...esc,
      comments,
      comments_count: comments.length,
      client: { id: esc.client_id, name: esc.client_name },
      created_by: { id: esc.created_by_id, name: esc.created_by_name },
      assigned_to: esc.assigned_to_id ? { id: esc.assigned_to_id, name: esc.assigned_to_name } : null
    });
  }

  return Response.json(enriched);
}
