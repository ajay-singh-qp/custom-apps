import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const comments = await db.query(
    `SELECT ec.*, u.name as user_name, u.role as user_role
     FROM escalation_comments ec
     JOIN users u ON ec.user_id = u.id
     WHERE ec.escalation_id = ?
     ORDER BY ec.created_at ASC`,
    [escalationId]
  );
  return Response.json(comments);
}

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.message) {
    return Response.json({ detail: 'Message is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    'INSERT INTO escalation_comments (escalation_id, user_id, message, created_at) VALUES (?, ?, ?, ?)',
    [escalationId, user.id, payload.message.trim(), nowStr]
  );

  const newComment = await db.get(
    `SELECT ec.*, u.name as user_name, u.role as user_role
     FROM escalation_comments ec
     JOIN users u ON ec.user_id = u.id
     WHERE ec.id = ?`,
    [result.lastInsertRowid]
  );

  await db.flushPersistence?.();

  return Response.json(newComment, { status: 201 });
}
