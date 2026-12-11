import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const tickets = await db.query('SELECT * FROM tickets WHERE client_id = ? ORDER BY created_at DESC', [clientId]);
  return Response.json(tickets);
}

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const payload = await request.json();

  if (!payload.title) {
    return Response.json({ detail: 'Title is required' }, { status: 400 });
  }

  const nowStr = new Date().toISOString();
  
  let ticketType = payload.ticket_type || 'Support';
  const text = `${payload.title || ''} ${payload.description || ''}`.toLowerCase();
  const billingKeywords = ['invoice', 'quote', 'billing', 'subscription', 'payment', 'refund', 'contract', 'credit card', 'purchase order', 'cancellation', 'pricing', 'cpq', 'ar extension'];
  const meetingKeywords = ['meeting', '[meeting]', 'client call', 'zoom meeting', 'scheduled meeting', 'quick sync', 'quick connect', 'training enablement', 'csm introduction', 'account transition', 'qbr'];

  if (billingKeywords.some(k => text.includes(k))) {
    ticketType = 'Billing';
  } else if (meetingKeywords.some(k => text.includes(k))) {
    ticketType = 'Meeting';
  } else if (text.includes('bug') || text.includes('defect') || text.includes('error')) {
    ticketType = 'Bug';
  }

  const cleanExternalId = payload.external_id ? String(payload.external_id).replace(/^(qp_|hs_)/i, '').trim() : null;

  const result = await db.run(
    `INSERT INTO tickets (client_id, external_id, title, description, status, priority, ticket_type, client_reply, eta, reminder_enabled, is_manually_edited, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      cleanExternalId,
      payload.title.trim(),
      payload.description || null,
      payload.status || 'Open',
      payload.priority || 'Medium',
      ticketType,
      payload.client_reply || null,
      payload.eta || null,
      payload.reminder_enabled !== false ? 1 : 0,
      payload.is_manually_edited ? 1 : 0,
      nowStr,
      nowStr
    ]
  );

  const newTicket = await db.get('SELECT * FROM tickets WHERE id = ?', [result.lastInsertRowid]);

  if (ticketType === 'Meeting') {
    const sLower = payload.title.toLowerCase();
    const isMeeting = sLower.includes('meeting') || sLower.includes('client call') || sLower.includes('zoom') || sLower.includes('sync') || sLower.includes('huddle') || sLower.includes('qbr');
    const commType = isMeeting ? 'Meeting' : 'Ticket';
    const commSummary = `${payload.title.trim()}${cleanExternalId ? ` | ID: ${cleanExternalId}` : ''}`;
    await db.run(
      `INSERT INTO communications (client_id, date, type, summary, follow_up_required, follow_up_completed, created_at)
       VALUES (?, ?, ?, ?, 0, 0, ?)`,
      [clientId, nowStr, commType, commSummary, nowStr]
    );
  }

  return Response.json(newTicket, { status: 201 });
}
