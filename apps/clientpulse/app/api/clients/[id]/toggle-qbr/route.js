import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recomputeAndPersistClientHealth } from '@/lib/clientHealthSync';

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found or access denied' }, { status: 404 });
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const newStatus = client.qbr_status === 'Done' ? 'Pending' : 'Done';

  await db.run(
    'UPDATE clients SET qbr_status = ?, last_qbr_date = ? WHERE id = ?',
    [newStatus, newStatus === 'Done' ? todayStr : client.last_qbr_date, clientId]
  );

  const synced = await recomputeAndPersistClientHealth(clientId);
  const updatedClient = synced?.updatedClient || await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  const health = synced?.health;
  await db.flushPersistence?.();

  return Response.json({
    ...updatedClient,
    health_score: health?.['Health Score'] ?? 0,
    usage_health: health?.['Usage Health'] ?? 0,
    communication_health: health?.['Communication Health'] ?? 0,
    churn_risk: health?.['Risk Level'] ?? updatedClient.risk_level,
    churn_risk_factors: health?.['Risk Signals'] ?? [],
    zero_usage_this_month: health?.['Zero Usage This Month'] || false
  });
}
