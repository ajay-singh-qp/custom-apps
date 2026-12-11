import { requireAuth } from '@/lib/auth';
import mcpClient, { runWithMcpAuth } from '@/lib/mcp';
import { getClientMcpAuth, getClientHubspotAuth, syncRefreshedAuthCookies } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const mcpAuth = getClientMcpAuth(request, user.id);
  const hsAuth = getClientHubspotAuth(request, user.id);

  if (!mcpAuth?.accessToken && !mcpAuth?.refreshToken) {
    return Response.json(
      {
        error: "Not authenticated with QuestionPro Data Sync. Click 'Connect Data' in the left sidebar and sign in first.",
        detail: "Not authenticated with QuestionPro Data Sync. Click 'Connect Data' in the left sidebar and sign in first."
      },
      { status: 400 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch (e) {}

  if (body.mode === 'bugs' || body.mode === 'open_tickets') {
    const result = await runWithMcpAuth(mcpAuth, () =>
      mcpClient.syncNonClosedTickets({ bugOnly: body.mode === 'bugs' })
    );
    const headers = new Headers({ 'Content-Type': 'application/json' });
    syncRefreshedAuthCookies(headers, user.id, mcpAuth, null);
    return new Response(
      JSON.stringify({
        status: 'success',
        mode: body.mode,
        ...result
      }),
      { status: 200, headers }
    );
  }

  let syncRegion = body.region && String(body.region).trim().toLowerCase() !== 'all'
    ? String(body.region).trim()
    : null;
  const syncCsmId = body.csm_id || null;

  if (user.role === 'Team Lead' && user.region) {
    syncRegion = user.region;
  }

  await runWithMcpAuth(mcpAuth, () =>
    mcpClient.syncAll(user.role, user.id, syncRegion, syncCsmId, {
      hubspotAuth: hsAuth,
      statusKeyUserId: user.id,
    })
  );

  return Response.json({
    status: 'success',
    message: 'Background sync started'
  });
}
