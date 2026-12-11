import { requireAuth } from '@/lib/auth';
import hubspotClient from '@/lib/hubspot';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const status = hubspotClient.cancelSync(user?.id);
  return Response.json({ status: 'stopped', sync: status });
}
