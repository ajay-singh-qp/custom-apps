import { requireAuth } from '@/lib/auth';
import mcpClient from '@/lib/mcp';
import { getPublicOrigin } from '@/lib/requestOrigin';
import { QP_TX_COOKIE, setOauthTransactionCookie } from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const url = new URL(request.url);
    const redirectUri =
      url.searchParams.get('redirect_uri') ||
      `${getPublicOrigin(request)}/api/mcp/auth/callback`;

    const tx = await mcpClient.getAuthUrl(redirectUri);
    const headers = new Headers({ 'Content-Type': 'application/json' });
    setOauthTransactionCookie(headers, QP_TX_COOKIE, {
      state: tx.state,
      pkceVerifier: tx.pkceVerifier,
      redirectUri,
      clientId: tx.clientId,
      clientSecret: tx.clientSecret,
      userId: user.id,
    });
    return new Response(JSON.stringify({ sso_url: tx.url }), { status: 200, headers });
  } catch (err) {
    return Response.json(
      { error: err.message, detail: err.message },
      { status: 500 }
    );
  }
}
