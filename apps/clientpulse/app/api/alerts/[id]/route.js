import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const alertId = parseInt(resolvedParams.id, 10);
  const alert = await db.get('SELECT * FROM alerts WHERE id = ?', [alertId]);
  if (!alert) {
    return Response.json({ detail: 'Alert not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['is_read', 'is_archived', 'is_snoozed', 'snooze_until'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      let val = payload[field];
      if (typeof val === 'boolean') val = val ? 1 : 0;
      values.push(val);
    }
  }

  values.push(alertId);
  await db.run(`UPDATE alerts SET ${updates.join(', ')} WHERE id = ?`, values);

  const updatedAlert = await db.get(
    `SELECT a.*, c.name as client_name
     FROM alerts a
     LEFT JOIN clients c ON a.client_id = c.id
     WHERE a.id = ?`,
    [alertId]
  );
  return Response.json(updatedAlert);
}
