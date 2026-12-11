import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const events = await db.query('SELECT * FROM timeline_events WHERE client_id = ? ORDER BY event_date DESC', [clientId]);
  return Response.json(events);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.title || !payload.event_date) {
    return Response.json({ detail: 'Title and event_date are required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, remind_me, reminder_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      payload.event_date,
      payload.title.trim(),
      payload.description || null,
      payload.event_type || 'General',
      payload.remind_me ? 1 : 0,
      payload.reminder_date || null,
      nowStr
    ]
  );

  const newEvent = await db.get('SELECT * FROM timeline_events WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newEvent, { status: 201 });
}
