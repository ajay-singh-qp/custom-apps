import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);

  const esc = await db.get(
    `SELECT e.*, c.name as client_name, u1.name as created_by_name, u2.name as assigned_to_name
     FROM escalations e
     JOIN clients c ON e.client_id = c.id
     JOIN users u1 ON e.created_by_id = u1.id
     LEFT JOIN users u2 ON e.assigned_to_id = u2.id
     WHERE e.id = ?`,
    [escalationId]
  );
  if (!esc) {
    return Response.json({ detail: 'Escalation not found' }, { status: 404 });
  }

  const comments = await db.query(
    `SELECT ec.*, u.name as user_name, u.role as user_role
     FROM escalation_comments ec
     JOIN users u ON ec.user_id = u.id
     WHERE ec.escalation_id = ?
     ORDER BY ec.created_at ASC`,
    [escalationId]
  );

  const editHistory = await db.query(
    `SELECT eh.*, u.name as user_name, u.role as user_role
     FROM escalation_history eh
     JOIN users u ON eh.user_id = u.id
     WHERE eh.escalation_id = ?
     ORDER BY eh.created_at DESC`,
    [escalationId]
  );

  return Response.json({
    ...esc,
    client: { id: esc.client_id, name: esc.client_name },
    created_by: { id: esc.created_by_id, name: esc.created_by_name },
    assigned_to: esc.assigned_to_id ? { id: esc.assigned_to_id, name: esc.assigned_to_name } : null,
    comments,
    edit_history: editHistory
  });
}

export async function PUT(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const esc = await db.get('SELECT * FROM escalations WHERE id = ?', [escalationId]);
  if (!esc) {
    return Response.json({ detail: 'Escalation not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['title', 'reason', 'severity', 'assigned_to_id', 'tl_notes', 'management_notes', 'resolution_notes'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);

      if (String(esc[field]) !== String(payload[field])) {
        await db.run(
          `INSERT INTO escalation_history (escalation_id, user_id, field_name, old_value, new_value, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [escalationId, user.id, field, String(esc[field]), String(payload[field]), new Date().toISOString()]
        );
      }
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(escalationId);
  await db.run(`UPDATE escalations SET ${updates.join(', ')} WHERE id = ?`, values);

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

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM escalations WHERE id = ?', [escalationId]);
  return new Response(null, { status: 204 });
}
