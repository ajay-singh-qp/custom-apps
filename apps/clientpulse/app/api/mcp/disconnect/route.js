import { requireAuth } from '@/lib/auth';
import mcpClient, { runWithMcpAuth } from '@/lib/mcp';
import { getClientMcpAuth, clearClientMcpAuth } from '@/lib/oauth/cookieVault';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const mcpAuth = getClientMcpAuth(request, user.id);
  const res = await runWithMcpAuth(mcpAuth, () => mcpClient.disconnect());
  const headers = new Headers({ 'Content-Type': 'application/json' });
  clearClientMcpAuth(headers);
  return new Response(JSON.stringify(res), { status: 200, headers });
}
