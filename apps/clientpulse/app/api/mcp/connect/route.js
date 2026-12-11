import { requireAuth } from '@/lib/auth';
import mcpClient, { runWithMcpAuth } from '@/lib/mcp';
import { getClientMcpAuth, syncRefreshedAuthCookies } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const mcpAuth = getClientMcpAuth(request, user.id);
  try {
    const res = await runWithMcpAuth(mcpAuth, () => mcpClient.connect());
    const headers = new Headers({ 'Content-Type': 'application/json' });
    syncRefreshedAuthCookies(headers, user.id, mcpAuth, null);
    return new Response(JSON.stringify(res), { status: 200, headers });
  } catch (err) {
    return Response.json(
      { error: err.message },
      { status: 400 }
    );
  }
}
