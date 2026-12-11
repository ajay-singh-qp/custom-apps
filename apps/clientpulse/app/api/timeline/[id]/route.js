import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function DELETE(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const eventId = parseInt(resolvedParams.id, 10);
  await db.run('DELETE FROM timeline_events WHERE id = ?', [eventId]);
  return new Response(null, { status: 204 });
}
