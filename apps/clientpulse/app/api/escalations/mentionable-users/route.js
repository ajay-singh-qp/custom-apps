import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const users = await db.query('SELECT id, name, email, role, region FROM users ORDER BY name ASC');
  return Response.json(users);
}
