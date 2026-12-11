import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const updateId = parseInt(resolvedParams.id, 10);
  const update = await db.get('SELECT * FROM product_updates WHERE id = ?', [updateId]);
  if (!update) {
    return Response.json({ detail: 'Product Update not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['title', 'description', 'category'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  values.push(updateId);
  await db.run(`UPDATE product_updates SET ${updates.join(', ')} WHERE id = ?`, values);

  const updated = await db.get('SELECT * FROM product_updates WHERE id = ?', [updateId]);
  return Response.json(updated);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const updateId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM client_update_deliveries WHERE product_update_id = ?', [updateId]);
  await db.run('DELETE FROM product_updates WHERE id = ?', [updateId]);
  return Response.json({ message: 'Product Update deleted successfully' });
}
