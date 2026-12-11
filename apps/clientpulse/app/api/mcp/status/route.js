import { requireAuth } from '@/lib/auth';
import mcpClient, { runWithMcpAuth } from '@/lib/mcp';
import { getClientMcpAuth } from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const mcpAuth = getClientMcpAuth(request, user.id);
    const status = await runWithMcpAuth(mcpAuth, () => mcpClient.getStatus());
    return Response.json(status);
  } catch (err) {
    return Response.json(
      {
        authenticated: false,
        connected: false,
        error: err.message
      },
      { status: 500 }
    );
  }
}
