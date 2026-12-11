import db from '@/lib/db';
import { requireAuth, requireRole, hashPassword } from '@/lib/auth';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  let sql = 'SELECT id, email, name, role, region, manager_id, status FROM users';
  const params = [];

  if (user.role === 'Team Lead' && user.region) {
    sql += ' WHERE region = ?';
    params.push(user.region);
  }

  const users = await db.query(sql, params);
  return Response.json(users);
}

export async function POST(request) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead']);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  if (!payload.email || !payload.name || !payload.password || !payload.role) {
    return Response.json({ detail: 'Email, name, password, and role are required' }, { status: 400 });
  }

  const existing = await db.get('SELECT id FROM users WHERE email = ?', [payload.email.trim()]);
  if (existing) {
    return Response.json({ detail: 'Email already registered' }, { status: 400 });
  }

  const credHash = hashPassword(payload.password);
  const result = await db.run(
    'INSERT INTO users (email, name, credential_hash, role, region, manager_id) VALUES (?, ?, ?, ?, ?, ?)',
    [payload.email.trim(), payload.name.trim(), credHash, payload.role, payload.region || null, payload.manager_id || null]
  );
  await db.flushPersistence?.();

  const newUser = await db.get('SELECT id, email, name, role, region, manager_id FROM users WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newUser, { status: 201 });
}
