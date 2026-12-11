import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const esc = await db.get('SELECT * FROM escalations WHERE id = ?', [escalationId]);
  if (!esc) {
    return Response.json({ detail: 'Escalation not found' }, { status: 404 });
  }

  const payload = await request.json();
  if (!payload.status) {
    return Response.json({ detail: 'Status is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  let resolvedAt = esc.resolved_at;
  if (['Resolved', 'Closed'].includes(payload.status) && !resolvedAt) {
    resolvedAt = nowStr;
  }

  await db.run(
    'UPDATE escalations SET status = ?, resolution_notes = ?, resolved_at = ?, updated_at = ? WHERE id = ?',
    [payload.status, payload.resolution_notes || esc.resolution_notes, resolvedAt, nowStr, escalationId]
  );

  await db.run(
    'INSERT INTO escalation_history (escalation_id, user_id, field_name, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [escalationId, user.id, 'status', esc.status, payload.status, nowStr]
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
