import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const deals = await db.query('SELECT * FROM deals WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  return Response.json(deals);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.name) {
    return Response.json({ detail: 'Deal name is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO deals (client_id, name, description, outcome, reason, owner, deal_type, project_type, addon_type, number_of_respondents, amount, start_date, delivery_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      payload.name.trim(),
      payload.description || null,
      payload.outcome || 'Open',
      payload.reason || null,
      payload.owner || null,
      payload.deal_type || null,
      payload.project_type || null,
      payload.addon_type || null,
      payload.number_of_respondents || null,
      payload.amount || 0.0,
      payload.start_date || null,
      payload.delivery_date || null,
      nowStr,
      nowStr
    ]
  );

  const newDeal = await db.get('SELECT * FROM deals WHERE id = ?', [result.lastInsertRowid]);
  return Response.json(newDeal, { status: 201 });
}
