import { requireAuth } from '@/lib/auth';
import hubspotClient, { runWithHubspotAuth } from '@/lib/hubspot';
import { getClientHubspotAuth, syncRefreshedAuthCookies } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const hsAuth = getClientHubspotAuth(request, user.id);
  const status = await runWithHubspotAuth(hsAuth, () => hubspotClient.getStatus());
  if (!status.is_authenticated) {
    return Response.json(
      { error: 'Not authenticated with HubSpot. Complete OAuth flow first.' },
      { status: 400 }
    );
  }

  const refreshed = await runWithHubspotAuth(hsAuth, () => hubspotClient.refreshAccessToken());
  if (refreshed || status.connected) {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    syncRefreshedAuthCookies(headers, user.id, null, hsAuth);
    return new Response(
      JSON.stringify({
        status: 'connected',
        tools: ['search_crm_objects', 'get_crm_objects', 'query_crm_data'],
        mode: 'READ-ONLY'
      }),
      { status: 200, headers }
    );
  }

  return Response.json(
    { error: 'Failed to connect to HubSpot MCP server' },
    { status: 502 }
  );
}
