import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get('client_id');
  const outcome = searchParams.get('outcome');

  let sql = 'SELECT * FROM deals WHERE 1=1';
  const params = [];

  if (clientId) {
    sql += ' AND client_id = ?';
    params.push(parseInt(clientId, 10));
  }
  if (outcome) {
    sql += ' AND outcome = ?';
    params.push(outcome);
  }

  sql += ' ORDER BY created_at DESC';
  const deals = await db.query(sql, params);
  return Response.json(deals);
}

export async function POST(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  if (!payload.name || !payload.client_id) {
    return Response.json({ detail: 'Deal name and client_id are required' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const maxDealIdRes = await db.get('SELECT COALESCE(MAX(id), 0) as max_id FROM deals');
  const nextId = Number(maxDealIdRes?.max_id || 0) + 1;

  const result = await db.run(
    `INSERT INTO deals (id, client_id, name, description, outcome, reason, owner, deal_type, project_type, addon_type, number_of_respondents, amount, start_date, delivery_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      nextId,
      payload.client_id,
      payload.name,
      payload.description || '',
      payload.outcome || 'In Pipeline',
      payload.reason || '',
      payload.owner || 'CSM',
      payload.deal_type || 'Add-On',
      payload.project_type || null,
      payload.addon_type || null,
      payload.number_of_respondents || null,
      parseFloat(payload.amount || 0),
      payload.start_date || null,
      payload.delivery_date || null,
      now,
      now
    ]
  );

  const created = await db.get('SELECT * FROM deals WHERE id = ?', [nextId]);
  return Response.json(created, { status: 201 });
}
