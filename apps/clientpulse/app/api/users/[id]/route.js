import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recordDeletedSyncKeys, buildContactSuppressionKeys } from '@/lib/syncSuppression';

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const userId = parseInt(resolvedParams.id, 10);
  const user = await db.get('SELECT * FROM client_users WHERE id = ?', [userId]);
  if (!user) {
    return Response.json({ detail: 'User not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['name', 'email', 'role', 'description', 'gender', 'external_id', 'status', 'last_contact_channel', 'last_contact_date'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  updates.push('is_manually_edited = ?');
  values.push(true);

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(userId);
  await db.run(`UPDATE client_users SET ${updates.join(', ')} WHERE id = ?`, values);

  const activeRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = ? AND status = ?', [user.client_id, 'Active']);
  const totalRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = ?', [user.client_id]);
  const activeCount = Number(activeRes?.count || 0);
  const totalCount = Number(totalRes?.count || 0);
  await db.run('UPDATE clients SET active_users = ?, licensed_users = ? WHERE id = ?', [activeCount, Math.max(activeCount, totalCount), user.client_id]);
  await db.flushPersistence?.();

  const updatedUser = await db.get('SELECT * FROM client_users WHERE id = ?', [userId]);
  return Response.json(updatedUser);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const userId = parseInt(resolvedParams.id, 10);
  const user = await db.get('SELECT * FROM client_users WHERE id = ?', [userId]);
  if (user) {
    await recordDeletedSyncKeys(user.client_id, 'contact', buildContactSuppressionKeys(user));
    await db.run('DELETE FROM client_users WHERE id = ?', [userId]);
    // update client active users count
    const activeRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = ? AND status = ?', [user.client_id, 'Active']);
    const activeCount = Number(activeRes?.count || 0);
    await db.run('UPDATE clients SET active_users = ? WHERE id = ?', [activeCount, user.client_id]);
  }
  return new Response(null, { status: 204 });
}
