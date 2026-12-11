import { requireAuth } from '@/lib/auth';
import mcpClient from '@/lib/mcp';

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const status = mcpClient.cancelSync(user?.id);
  return Response.json({ status: 'stopped', sync: status });
}
