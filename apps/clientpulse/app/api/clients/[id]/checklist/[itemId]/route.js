import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const itemId = parseInt(resolvedParams.itemId, 10);

  const existing = await db.get('SELECT * FROM client_checklists WHERE id = ? AND client_id = ?', [itemId, clientId]);
  if (!existing) {
    return Response.json({ detail: 'Checklist item not found' }, { status: 404 });
  }

  const payload = await request.json();
  const updates = [];
  const values = [];

  const allowedFields = ['task_name', 'description', 'due_date', 'meeting_link', 'phase', 'target_days', 'include_in_score'];
  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      if (field === 'due_date') {
        values.push(payload.due_date ? String(payload.due_date).split('T')[0] : null);
      } else if (field === 'include_in_score') {
        values.push(Boolean(payload.include_in_score));
      } else {
        values.push(payload[field]);
      }
    }
  }

  if ('is_completed' in payload) {
    const isCompleted = Boolean(payload.is_completed);
    updates.push('is_completed = ?');
    values.push(isCompleted);

    updates.push('completed_at = ?');
    values.push(isCompleted ? new Date().toISOString() : null);
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(itemId, clientId);
  await db.run(`UPDATE client_checklists SET ${updates.join(', ')} WHERE id = ? AND client_id = ?`, values);

  const updated = await db.get('SELECT * FROM client_checklists WHERE id = ?', [itemId]);
  return Response.json(updated);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const itemId = parseInt(resolvedParams.itemId, 10);

  await db.run('DELETE FROM client_checklists WHERE id = ? AND client_id = ?', [itemId, clientId]);
  return new Response(null, { status: 204 });
}
