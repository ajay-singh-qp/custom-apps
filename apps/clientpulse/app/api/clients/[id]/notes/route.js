import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const { searchParams } = new URL(request.url);
  const tag = searchParams.get('tag');
  const search = searchParams.get('search');

  let sql = 'SELECT * FROM notes WHERE client_id = ?';
  const queryParams = [clientId];

  if (tag) {
    sql += ' AND tags LIKE ?';
    queryParams.push(`%${tag}%`);
  }
  if (search) {
    sql += ' AND content LIKE ?';
    queryParams.push(`%${search}%`);
  }

  sql += ' ORDER BY created_at DESC';
  const notes = await db.query(sql, queryParams);
  return Response.json(notes);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.content) {
    return Response.json({ detail: 'Note content is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO notes (client_id, content, tags, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [clientId, payload.content.trim(), payload.tags || null, nowStr, nowStr]
  );

  const newNote = await db.get('SELECT * FROM notes WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newNote, { status: 201 });
}
