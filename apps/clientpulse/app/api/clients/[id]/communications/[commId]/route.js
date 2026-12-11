import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recordDeletedSyncKeys, buildCommSuppressionKeys } from '@/lib/syncSuppression';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const commId = parseInt(resolvedParams.commId, 10);

  if (isNaN(clientId) || isNaN(commId)) {
    return Response.json({ detail: 'Invalid parameters' }, { status: 400 });
  }

  const comm = await db.get(
    'SELECT * FROM communications WHERE id = ? AND client_id = ?',
    [commId, clientId]
  );
  if (!comm) {
    return Response.json({ detail: 'Communication not found' }, { status: 404 });
  }

  return Response.json(comm);
}

export async function PUT(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const commId = parseInt(resolvedParams.commId, 10);

  if (isNaN(clientId) || isNaN(commId)) {
    return Response.json({ detail: 'Invalid parameters' }, { status: 400 });
  }

  const comm = await db.get(
    'SELECT * FROM communications WHERE id = ? AND client_id = ?',
    [commId, clientId]
  );
  if (!comm) {
    return Response.json({ detail: 'Communication not found' }, { status: 404 });
  }

  let payload = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const allowedFields = [
    'date',
    'type',
    'summary',
    'ai_summary',
    'follow_up_required',
    'follow_up_completed',
    'features_of_interest'
  ];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      let val = payload[field];
      if (typeof val === 'boolean') {
        val = val ? 1 : 0;
      }
      values.push(val);
    }
  }

  if (updates.length > 0) {
    values.push(commId, clientId);
    await db.run(
      `UPDATE communications SET ${updates.join(', ')} WHERE id = ? AND client_id = ?`,
      values
    );
  }

  const updatedComm = await db.get(
    'SELECT * FROM communications WHERE id = ? AND client_id = ?',
    [commId, clientId]
  );
  return Response.json(updatedComm);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const commId = parseInt(resolvedParams.commId, 10);

  if (isNaN(clientId) || isNaN(commId)) {
    return Response.json({ detail: 'Invalid parameters' }, { status: 400 });
  }

  const comm = await db.get('SELECT * FROM communications WHERE id = ? AND client_id = ?', [commId, clientId]);
  if (comm) {
    await recordDeletedSyncKeys(clientId, 'comm', buildCommSuppressionKeys(comm));
  }

  await db.run(
    'DELETE FROM communications WHERE id = ? AND client_id = ?',
    [commId, clientId]
  );

  return new Response(null, { status: 204 });
}
