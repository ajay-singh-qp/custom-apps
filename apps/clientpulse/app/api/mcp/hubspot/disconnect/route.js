import { requireAuth } from '@/lib/auth';
import { clearClientHubspotAuth } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const headers = new Headers({ 'Content-Type': 'application/json' });
  clearClientHubspotAuth(headers);
  return new Response(JSON.stringify({ status: 'disconnected' }), { status: 200, headers });
}
