import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function PATCH(request) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const clientIds = payload.client_ids;
  const csmId = payload.csm_id !== undefined && payload.csm_id !== '' && payload.csm_id !== null 
    ? parseInt(payload.csm_id, 10) 
    : null;

  if (!Array.isArray(clientIds) || clientIds.length === 0) {
    return Response.json({ detail: 'client_ids must be a non-empty array' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  await db.transaction(async () => {
    for (const cid of clientIds) {
      if (csmId) {
        await db.run(
          `UPDATE clients 
           SET csm_id = ?, csm_assigned_at = ?, updated_at = ? 
           WHERE id = ?`,
          [csmId, nowStr, nowStr, cid]
        );
      } else {
        await db.run(
          `UPDATE clients 
           SET csm_id = NULL, updated_at = ? 
           WHERE id = ?`,
          [nowStr, cid]
        );
      }
    }
  });

  return Response.json({ success: true, count: clientIds.length, csm_id: csmId });
}

export const POST = PATCH;
