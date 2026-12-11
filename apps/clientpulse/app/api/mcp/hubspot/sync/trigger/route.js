import { requireAuth } from '@/lib/auth';
import hubspotClient, { runWithHubspotAuth } from '@/lib/hubspot';
import { getClientHubspotAuth } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const hsAuth = getClientHubspotAuth(request, user.id);
  const status = await runWithHubspotAuth(hsAuth, () => hubspotClient.getStatus());
  if (!status.is_authenticated) {
    return Response.json(
      {
        error: "Not authenticated with HubSpot. Click 'Connect HubSpot' in the left sidebar first.",
        detail: "Not authenticated with HubSpot. Click 'Connect HubSpot' in the left sidebar first."
      },
      { status: 400 }
    );
  }

  let body = {};
  try {
    body = await request.json();
  } catch (e) {}

  const requestedRegion = body.region && String(body.region).trim().toLowerCase() !== 'all'
    ? String(body.region).trim()
    : null;
  const region = user.role === 'Team Lead' ? user.region : requestedRegion;
  const syncStatus = await runWithHubspotAuth(hsAuth, () =>
    hubspotClient.syncAll(user.role, user.id, region, { statusKeyUserId: user.id })
  );

  return Response.json({
    status: 'success',
    message: 'HubSpot sync started',
    sync: syncStatus
  });
}
