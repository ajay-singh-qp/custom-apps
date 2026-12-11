import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[now.getMonth()];
  const year = now.getFullYear();

  await db.run(
    'UPDATE clients SET monthly_checkin_done = 1, monthly_checkin_month = ? WHERE id = ?',
    [currentMonth, clientId]
  );

  const titlePattern = `AI Check-In Email Sent — ${monthName} ${year}`;
  await db.run(
    `INSERT INTO timeline_events (client_id, event_date, title, description, event_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      now.toISOString().split('T')[0],
      titlePattern,
      `AI check-in email dispatched to client by ${user.name}`,
      'Check-In',
      now.toISOString()
    ]
  );

  const updated = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
  return Response.json(updated);
}
