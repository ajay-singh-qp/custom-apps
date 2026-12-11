import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const commId = parseInt(resolvedParams.id, 10);
  const comm = await db.get('SELECT * FROM communications WHERE id = ?', [commId]);
  if (!comm) {
    return Response.json({ detail: 'Communication not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['date', 'type', 'summary', 'follow_up_required', 'follow_up_completed', 'features_of_interest'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      values.push(payload[field]);
    }
  }

  values.push(commId);
  await db.run(`UPDATE communications SET ${updates.join(', ')} WHERE id = ?`, values);

  const updatedComm = await db.get('SELECT * FROM communications WHERE id = ?', [commId]);
  return Response.json(updatedComm);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const commId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM communications WHERE id = ?', [commId]);
  return new Response(null, { status: 204 });
}
