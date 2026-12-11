import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { recordDeletedSyncKeys, buildTicketSuppressionKeys } from '@/lib/syncSuppression';

export async function PUT(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const ticketId = parseInt(resolvedParams.id, 10);
  const ticket = await db.get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
  if (!ticket) {
    return Response.json({ detail: 'Ticket not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['title', 'description', 'status', 'priority', 'ticket_type', 'client_reply', 'eta', 'reminder_enabled', 'is_manually_edited', 'is_critical'];
  const booleanFields = new Set(['reminder_enabled', 'is_manually_edited', 'is_critical']);
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      let val = payload[field];
      if (booleanFields.has(field)) {
        val = Boolean(val);
      }
      values.push(val);

      if (['status', 'title', 'priority', 'ticket_type'].includes(field) && !('is_manually_edited' in payload)) {
        updates.push('is_manually_edited = ?');
        values.push(true);
      }

      // Record admin log if changed
      if (String(Boolean(ticket[field])) !== String(Boolean(val)) && booleanFields.has(field) || (!booleanFields.has(field) && String(ticket[field]) !== String(payload[field]))) {
        await db.run(
          `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            user.id,
            'Edit Ticket',
            'Ticket',
            ticketId,
            `${field}: ${ticket[field]}`,
            `${field}: ${val}`,
            new Date().toISOString()
          ]
        );
      }
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(ticketId);
  await db.run(`UPDATE tickets SET ${updates.join(', ')} WHERE id = ?`, values);
  await db.flushPersistence?.();

  const updatedTicket = await db.get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
  return Response.json(updatedTicket);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const ticketId = parseInt(resolvedParams.id, 10);
  const ticket = await db.get('SELECT client_id, external_id, title FROM tickets WHERE id = ?', [ticketId]);
  if (ticket) {
    await recordDeletedSyncKeys(ticket.client_id, 'ticket', buildTicketSuppressionKeys(ticket));
  }
  await db.run('DELETE FROM tickets WHERE id = ?', [ticketId]);
  await db.flushPersistence?.();
  return new Response(null, { status: 204 });
}
