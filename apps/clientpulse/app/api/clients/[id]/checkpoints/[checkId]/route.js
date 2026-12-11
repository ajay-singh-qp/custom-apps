import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { isNewClientAccount } from '@/lib/healthScore';

export async function PATCH(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const checkId = parseInt(resolvedParams.checkId, 10);

  const checkpoint = await db.get('SELECT * FROM checkpoints WHERE id = ? AND client_id = ?', [checkId, clientId]);
  if (!checkpoint) {
    return Response.json({ detail: 'Checkpoint not found' }, { status: 404 });
  }

  const payload = await request.json();
  const allowedFields = ['type', 'name', 'status', 'date', 'description', 'meeting_link', 'deck_shared', 'is_major_milestone', 'include_in_score', 'order_index'];
  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (field in payload) {
      updates.push(`${field} = ?`);
      let val = payload[field];
      if (field === 'date') {
        val = val ? String(val).split('T')[0] : null;
      } else if (field === 'deck_shared' || field === 'is_major_milestone' || field === 'include_in_score') {
        val = Boolean(val);
      }
      values.push(val);
    }
  }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(checkId, clientId);
  await db.run(`UPDATE checkpoints SET ${updates.join(', ')} WHERE id = ? AND client_id = ?`, values);

  // Auto-sync client QBR status ONLY for new clients (so checking old client checkpoints stays score-neutral)
  if (payload.status === 'Completed') {
    const cpType = payload.type || checkpoint.type;
    const cpName = payload.name || checkpoint.name;
    const qbrDateRaw = payload.date || checkpoint.date;
    const isPastOrToday = !qbrDateRaw || new Date(qbrDateRaw) <= new Date();
    if (isPastOrToday && (cpType === 'QBR' || (cpName || '').toLowerCase().includes('qbr'))) {
      const client = await db.get('SELECT * FROM clients WHERE id = ?', [clientId]);
      const projects = client ? await db.query('SELECT id, start_date, created_at FROM projects WHERE client_id = ?', [clientId]) : [];
      const communications = client ? await db.query('SELECT id, date FROM communications WHERE client_id = ?', [clientId]) : [];
      if (isNewClientAccount(client, { projects, communications })) {
        const qbrDate = qbrDateRaw || new Date().toISOString();
        await db.run("UPDATE clients SET qbr_status = 'Done', last_qbr_date = ? WHERE id = ?", [qbrDate, clientId]);
      }
    }
  }

  const updatedCheckpoint = await db.get('SELECT * FROM checkpoints WHERE id = ?', [checkId]);
  return Response.json(updatedCheckpoint);
}

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  const checkId = parseInt(resolvedParams.checkId, 10);

  await db.run('DELETE FROM checkpoints WHERE id = ? AND client_id = ?', [checkId, clientId]);
  return new Response(null, { status: 204 });
}
