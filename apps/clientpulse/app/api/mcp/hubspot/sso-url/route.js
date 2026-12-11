import { requireAuth } from '@/lib/auth';
import hubspotClient from '@/lib/hubspot';
import { getPublicOrigin } from '@/lib/requestOrigin';
import { HS_TX_COOKIE, setOauthTransactionCookie } from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const url = new URL(request.url);
    const redirectUri =
      url.searchParams.get('redirect_uri') ||
      process.env.HUBSPOT_REDIRECT_URI ||
      `${getPublicOrigin(request)}/api/mcp/hubspot/auth/callback`;

    const tx = hubspotClient.getAuthUrl(redirectUri);
    const headers = new Headers({ 'Content-Type': 'application/json' });
    setOauthTransactionCookie(headers, HS_TX_COOKIE, {
      state: tx.state,
      codeVerifier: tx.codeVerifier,
      redirectUri,
      userId: user.id,
    });
    return new Response(JSON.stringify({ sso_url: tx.url }), { status: 200, headers });
  } catch (err) {
    if (err.message === 'MISSING_CREDENTIALS') {
      return Response.json(
        { detail: 'MISSING_CREDENTIALS', error: 'MISSING_CREDENTIALS' },
        { status: 400 }
      );
    }
    return Response.json(
      { detail: err.message, error: err.message },
      { status: 500 }
    );
  }
}
