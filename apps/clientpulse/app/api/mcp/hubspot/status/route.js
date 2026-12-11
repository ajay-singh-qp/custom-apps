import { requireAuth } from '@/lib/auth';
import hubspotClient, { runWithHubspotAuth } from '@/lib/hubspot';
import { getClientHubspotAuth } from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const hsAuth = getClientHubspotAuth(request, user.id);
    const status = await runWithHubspotAuth(hsAuth, () => hubspotClient.getStatus());
    return Response.json(status);
  } catch (err) {
    return Response.json(
      {
        connected: false,
        authenticated: false,
        is_authenticated: false,
        has_credentials: false,
        error: err.message
      },
      { status: 500 }
    );
  }
}
