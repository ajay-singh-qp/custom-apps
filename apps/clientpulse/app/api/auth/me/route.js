import db from '@/lib/db';
import { requireAuth, hashPassword } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const dbUser = await db.get('SELECT id, email, name, role, region, manager_id, status, theme_preference FROM users WHERE id = ?', [user.id]);
  if (dbUser && dbUser.status === 'Inactive') {
    return Response.json({ detail: 'Account is inactive' }, { status: 403 });
  }

  return Response.json(dbUser || {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    region: user.region || null,
    manager_id: user.manager_id || null,
  });
}

export async function PATCH(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { name, region, email, password, theme_preference } = body;

    const updates = [];
    const values = [];

    if (name && name.trim()) {
      updates.push('name = ?');
      values.push(name.trim());
    }
    if (region !== undefined && region !== null) {
      updates.push('region = ?');
      values.push(region);
    }
    if (email && email.trim()) {
      updates.push('email = ?');
      values.push(email.trim().toLowerCase());
    }
    if (password && password.trim()) {
      updates.push('credential_hash = ?');
      values.push(hashPassword(password.trim()));
    }
    if (theme_preference !== undefined) {
      updates.push('theme_preference = ?');
      values.push(typeof theme_preference === 'string' ? theme_preference : JSON.stringify(theme_preference));
    }

    if (updates.length > 0) {
      values.push(user.id);
      await db.run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
      await db.flushPersistence?.();
    }

    const updatedUser = await db.get('SELECT id, email, name, role, region, manager_id, theme_preference FROM users WHERE id = ?', [user.id]);

    return Response.json({
      success: true,
      user: updatedUser || {
        ...user,
        name: name ? name.trim() : user.name,
        region: region !== undefined ? region : user.region
      }
    });
  } catch (err) {
    console.error('Error updating profile in /api/auth/me:', err);
    return Response.json({ detail: err.message || 'Failed to update profile' }, { status: 500 });
  }
}

export async function PUT(request) {
  return PATCH(request);
}
