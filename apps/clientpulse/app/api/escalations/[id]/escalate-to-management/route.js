import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const esc = await db.get('SELECT * FROM escalations WHERE id = ?', [escalationId]);
  if (!esc) {
    return Response.json({ detail: 'Escalation not found' }, { status: 404 });
  }

  const payload = await request.json();
  const nowStr = new Date().toISOString();

  // Find a manager to assign to
  let managerId = payload.assigned_to_id || null;
  if (!managerId) {
    const defaultManager = await db.get("SELECT id FROM users WHERE role = 'Manager' LIMIT 1");
    if (defaultManager) managerId = defaultManager.id;
  }

  await db.run(
    `UPDATE escalations SET 
      status = 'Escalated to Management',
      current_level = 'Management',
      management_notes = ?,
      assigned_to_id = ?,
      escalated_to_management_at = ?,
      updated_at = ?
     WHERE id = ?`,
    [payload.management_notes || null, managerId, nowStr, nowStr, escalationId]
  );

  await db.run(
    'INSERT INTO escalation_history (escalation_id, user_id, field_name, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [escalationId, user.id, 'status', esc.status, 'Escalated to Management', nowStr]
  );

  if (payload.management_notes) {
    await db.run(
      'INSERT INTO escalation_comments (escalation_id, user_id, message, created_at) VALUES (?, ?, ?, ?)',
      [escalationId, user.id, `[Escalated to Management]: ${payload.management_notes}`, nowStr]
    );
  }

  // Create alert for managers
  await db.run(
    `INSERT INTO alerts (client_id, alert_type, severity, title, message, is_read, is_archived, is_snoozed, created_at)
     VALUES (?, ?, ?, ?, ?, false, false, false, ?)`,
    [
      esc.client_id,
      'Management Escalation',
      esc.severity,
      `Management Escalation: ${esc.title}`,
      `Escalated by ${user.name}: ${payload.management_notes || 'Requires management attention'}`,
      nowStr
    ]
  );

  const updatedEsc = await db.get(
    `SELECT e.*, c.name as client_name, u1.name as created_by_name, u2.name as assigned_to_name
     FROM escalations e
     JOIN clients c ON e.client_id = c.id
     JOIN users u1 ON e.created_by_id = u1.id
     LEFT JOIN users u2 ON e.assigned_to_id = u2.id
     WHERE e.id = ?`,
    [escalationId]
  );

  return Response.json({
    ...updatedEsc,
    client: { id: updatedEsc.client_id, name: updatedEsc.client_name },
    created_by: { id: updatedEsc.created_by_id, name: updatedEsc.created_by_name },
    assigned_to: updatedEsc.assigned_to_id ? { id: updatedEsc.assigned_to_id, name: updatedEsc.assigned_to_name } : null
  });
}
