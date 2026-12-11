import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const dealId = parseInt(resolvedParams.id, 10);
  const deal = await db.get('SELECT * FROM deals WHERE id = ?', [dealId]);
  if (!deal) {
    return Response.json({ detail: 'Deal not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['name', 'description', 'outcome', 'reason', 'owner', 'deal_type', 'project_type', 'addon_type', 'number_of_respondents', 'amount', 'start_date', 'delivery_date'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(dealId);
  await db.run(`UPDATE deals SET ${updates.join(', ')} WHERE id = ?`, values);
  await db.flushPersistence?.();

  const updatedDeal = await db.get('SELECT * FROM deals WHERE id = ?', [dealId]);
  return Response.json(updatedDeal);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const dealId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM deals WHERE id = ?', [dealId]);
  await db.flushPersistence?.();
  return new Response(null, { status: 204 });
}
