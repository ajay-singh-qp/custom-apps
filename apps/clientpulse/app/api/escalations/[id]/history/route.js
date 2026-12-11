import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const escalationId = parseInt(resolvedParams.id, 10);
  const history = await db.query(
    `SELECT eh.*, u.name as user_name, u.role as user_role
     FROM escalation_history eh
     JOIN users u ON eh.user_id = u.id
     WHERE eh.escalation_id = ?
     ORDER BY eh.created_at DESC`,
    [escalationId]
  );
  return Response.json(history);
}
