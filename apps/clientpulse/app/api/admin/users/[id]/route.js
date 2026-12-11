import db from '@/lib/db';
import { requireRole, hashPassword } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const userId = parseInt(resolvedParams.id, 10);
  const user = await db.get('SELECT id FROM users WHERE id = ?', [userId]);
  if (!user) {
    return Response.json({ detail: 'User not found' }, { status: 404 });
  }

  const payload = await request.json();
  const updates = [];
  const values = [];

  if (payload.name) {
    updates.push('name = ?');
    values.push(payload.name);
  }
  if (payload.email) {
    updates.push('email = ?');
    values.push(payload.email.trim().toLowerCase());
  }
  if (payload.role) {
    updates.push('role = ?');
    values.push(payload.role);
  }
  if (payload.region !== undefined) {
    updates.push('region = ?');
    values.push(payload.region);
  }
  if (payload.manager_id !== undefined) {
    updates.push('manager_id = ?');
    values.push(payload.manager_id);
  }
  if (payload.status && ['Active', 'Inactive'].includes(payload.status)) {
    updates.push('status = ?');
    values.push(payload.status);
  }
  if (payload.password) {
    updates.push('credential_hash = ?');
    values.push(hashPassword(payload.password));
  }

  if (updates.length > 0) {
    values.push(userId);
    await db.run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
    if (payload.status === 'Inactive') {
      await db.run('UPDATE clients SET csm_id = NULL WHERE csm_id = ?', [userId]);
      await db.run('UPDATE clients SET am_id = NULL WHERE am_id = ?', [userId]);
    }
    await db.flushPersistence?.();
  }

  return Response.json({ status: 'updated' });
}

export async function PATCH(request, context) {
  return PUT(request, context);
}

export async function DELETE(request, { params }) {
  const { user: currentUser, errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead']);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const userId = parseInt(resolvedParams.id, 10);
  if (userId === currentUser.id) {
    return Response.json({ detail: 'You cannot delete your own active account.' }, { status: 400 });
  }

  const target = await db.get('SELECT id, name FROM users WHERE id = ?', [userId]);
  if (!target) {
    return Response.json({ detail: 'User not found' }, { status: 404 });
  }

  await db.run('UPDATE clients SET csm_id = NULL WHERE csm_id = ?', [userId]);
  await db.run('UPDATE clients SET am_id = NULL WHERE am_id = ?', [userId]);
  await db.run('UPDATE users SET manager_id = NULL WHERE manager_id = ?', [userId]);
  await db.run('DELETE FROM users WHERE id = ?', [userId]);
  await db.flushPersistence?.();

  return Response.json({ status: 'deleted', id: userId });
}
