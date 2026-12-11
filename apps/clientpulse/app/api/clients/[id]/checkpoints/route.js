import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { isNewClientAccount } from '@/lib/healthScore';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const checkpoints = await db.query(
    'SELECT * FROM checkpoints WHERE client_id = ? ORDER BY order_index ASC, date ASC',
    [clientId]
  );
  return Response.json(checkpoints);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.name || !payload.type) {
    return Response.json({ detail: 'Name and type are required' }, { status: 400 });
  }

  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  const projects = client ? await db.query('SELECT id, start_date, created_at FROM projects WHERE client_id = ?', [clientId]) : [];
  const communications = client ? await db.query('SELECT id, date FROM communications WHERE client_id = ?', [clientId]) : [];
  const isNewClient = isNewClientAccount(client, { projects, communications });
  const includeInScore = 'include_in_score' in payload ? Boolean(payload.include_in_score) : isNewClient;

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO checkpoints (client_id, type, name, status, date, description, meeting_link, deck_shared, is_major_milestone, include_in_score, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      payload.type,
      payload.name.trim(),
      payload.status || 'Pending',
      payload.date ? String(payload.date).split('T')[0] : null,
      payload.description || null,
      payload.meeting_link || null,
      Boolean(payload.deck_shared),
      Boolean(payload.is_major_milestone),
      includeInScore,
      payload.order_index || 0,
      nowStr,
      nowStr
    ]
  );

  const newCheckpoint = await db.get('SELECT * FROM checkpoints WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newCheckpoint, { status: 201 });
}
