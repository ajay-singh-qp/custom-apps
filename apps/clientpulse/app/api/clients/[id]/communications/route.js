import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');

  let sql = 'SELECT * FROM communications WHERE client_id = ?';
  const queryParams = [clientId];

  if (type) {
    sql += ' AND type = ?';
    queryParams.push(type);
  }

  sql += ' ORDER BY date DESC';
  const comms = await db.query(sql, queryParams);
  return Response.json(comms);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.summary || !payload.type) {
    return Response.json({ detail: 'Summary and type are required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const dateStr = payload.date || nowStr;

  const result = await db.run(
    `INSERT INTO communications (client_id, date, type, summary, follow_up_required, follow_up_completed, features_of_interest, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      dateStr,
      payload.type,
      payload.summary.trim(),
      payload.follow_up_required ? 1 : 0,
      payload.follow_up_completed ? 1 : 0,
      payload.features_of_interest || null,
      nowStr
    ]
  );

  if (payload.features_of_interest) {
    await db.run('UPDATE clients SET interested_features = ? WHERE id = ?', [payload.features_of_interest, clientId]);
  }

  const newComm = await db.get('SELECT * FROM communications WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newComm, { status: 201 });
}
