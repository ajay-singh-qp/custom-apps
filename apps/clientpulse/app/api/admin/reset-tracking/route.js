import db from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function POST(request) {
  const { user, errorResponse } = requireRole(request, ['Admin']);
  if (errorResponse) return errorResponse;

  const nowStr = new Date().toISOString();
  await db.transaction(async () => {
    await db.run(
      'UPDATE clients SET monthly_checkin_done = false, monthly_checkin_month = NULL, last_qbr_date = NULL, next_qbr_date = NULL, qbr_status = NULL, previous_health_score = NULL, trend = NULL, updated_at = ?',
      [nowStr]
    );
    await db.run('DELETE FROM health_history');
    await db.run('DELETE FROM checkpoints');
    await db.run('DELETE FROM internal_messages');
    await db.run('DELETE FROM escalation_comments');
    await db.run('DELETE FROM escalation_history');
    await db.run('DELETE FROM escalations');
    await db.run('DELETE FROM alerts');
    await db.run(
      `INSERT INTO admin_logs (user_id, action_type, entity_type, entity_id, previous_value, new_value, timestamp)
       VALUES (?, 'Reset Tracking Data', 'System', 'all', 'historical', 'clean_slate', ?)`,
      [user.id, nowStr]
    );
  });

  await db.flushPersistence?.();
  return Response.json({
    success: true,
    message: 'Reset QBR, Check-ins, Threads, Escalations, Checkpoints, and Alerts cleanly.',
    resetAt: nowStr,
  });
}
