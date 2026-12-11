import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import mcpClient from '@/lib/mcp';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const status = mcpClient.getSyncStatus(user.id);

  try {
    const row = await db.get('SELECT MAX(last_synced_at) as max_sync FROM clients');
    if (row && row.max_sync) {
      status.global_last_sync = row.max_sync;
    }
  } catch (err) {}

  return Response.json(status);
}
