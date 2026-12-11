import { requireAuth } from '@/lib/auth';
import hubspotClient from '@/lib/hubspot';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  return Response.json(hubspotClient.getSyncStatus(user.id));
}
