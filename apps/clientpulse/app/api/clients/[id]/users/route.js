import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const users = await db.query('SELECT * FROM client_users WHERE client_id = ? ORDER BY name ASC', [clientId]);
  return Response.json(users);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.name) {
    return Response.json({ detail: 'Name is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO client_users (client_id, name, email, role, description, gender, external_id, status, last_contact_channel, last_contact_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      payload.name.trim(),
      payload.email || null,
      payload.role || null,
      payload.description || null,
      payload.gender || 'N/A',
      payload.external_id || null,
      payload.status || 'Active',
      payload.last_contact_channel || null,
      payload.last_contact_date || null,
      nowStr,
      nowStr
    ]
  );

  // Update active users count on client
  const activeRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = ? AND status = ?', [clientId, 'Active']);
  const totalRes = await db.get('SELECT count(*) as count FROM client_users WHERE client_id = ?', [clientId]);
  const activeCount = Number(activeRes?.count || 0);
  const totalCount = Number(totalRes?.count || 0);
  await db.run('UPDATE clients SET active_users = ?, licensed_users = ? WHERE id = ?', [activeCount, Math.max(activeCount, totalCount), clientId]);
  await db.flushPersistence?.();

  const newUser = await db.get('SELECT * FROM client_users WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newUser, { status: 201 });
}
