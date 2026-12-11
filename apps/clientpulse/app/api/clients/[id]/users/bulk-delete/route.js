import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recordDeletedSyncKeys, buildContactSuppressionKeys } from '@/lib/syncSuppression';

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  if (isNaN(clientId)) {
    return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
  }

  const payload = await request.json().catch(() => ({}));
  const rawIds = Array.isArray(payload.ids) ? payload.ids : [];
  const validIds = [...new Set(rawIds.map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0))];

  if (validIds.length === 0) {
    return Response.json({ detail: 'Provide at least one contact ID to delete' }, { status: 400 });
  }

  const placeholders = validIds.map(() => '?').join(', ');
  const existing = await db.query(
    `SELECT id, name, email, external_id FROM client_users WHERE client_id = ? AND id IN (${placeholders})`,
    [clientId, ...validIds]
  );
  const ownedIds = existing.map(r => r.id);

  if (ownedIds.length > 0) {
    const tombstoneKeys = existing.flatMap(buildContactSuppressionKeys);
    await recordDeletedSyncKeys(clientId, 'contact', tombstoneKeys);
    const ownedPlaceholders = ownedIds.map(() => '?').join(', ');
    await db.run(
      `DELETE FROM client_users WHERE client_id = ? AND id IN (${ownedPlaceholders})`,
      [clientId, ...ownedIds]
    );
  }

  const activeRes = await db.get(
    'SELECT count(*) as count FROM client_users WHERE client_id = ? AND status = ?',
    [clientId, 'Active']
  );
  const activeCount = Number(activeRes?.count || 0);
  await db.run('UPDATE clients SET active_users = ? WHERE id = ?', [activeCount, clientId]);
  await db.flushPersistence?.();

  return Response.json({
    deleted: ownedIds.length,
    ids: ownedIds,
    active_users: activeCount
  });
}
