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

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[now.getMonth()];
  const year = now.getFullYear();

  const isDone = !client.monthly_checkin_done;
  const checkinMonth = isDone ? currentMonth : null;

  await db.run(
    'UPDATE clients SET monthly_checkin_done = ?, monthly_checkin_month = ? WHERE id = ?',
    [isDone ? 1 : 0, checkinMonth, clientId]
  );

  const titlePattern = `Monthly Check-In — ${monthName} ${year}`;
  if (isDone) {
    await db.run(
      `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        clientId,
        now.toISOString().split('T')[0],
        titlePattern,
        `Monthly check-in completed by ${user.name}`,
        'Check-In',
        now.toISOString()
      ]
    );
  } else {
    await db.run(
      'DELETE FROM timeline_events WHERE client_id = ? AND title = ?',
      [clientId, titlePattern]
    );
  }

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
