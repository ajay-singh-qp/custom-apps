import { requireAuth } from '@/lib/auth';
import mcpClient, { runWithMcpAuth } from '@/lib/mcp';
import hubspotClient, { runWithHubspotAuth } from '@/lib/hubspot';
import db from '@/lib/db';
import {
  getClientMcpAuth,
  getClientHubspotAuth,
  clearClientMcpAuth,
  syncRefreshedAuthCookies,
} from '@/lib/oauth/cookieVault';

export async function POST(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const clientId = parseInt(resolvedParams.id, 10);
  if (isNaN(clientId)) {
    return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
  }

  const client = await db.get('SELECT id, name, is_manually_locked FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }
  if (client.is_manually_locked) {
    return Response.json(
      { detail: `Data Sync is locked for "${client.name}". Uncheck "Lock Data Sync" in Edit Profile to sync.` },
      { status: 409 }
    );
  }

  const mcpAuth = getClientMcpAuth(request, user.id);
  const hsAuth = getClientHubspotAuth(request, user.id);

  const qpAuthed = Boolean(mcpAuth?.accessToken || mcpAuth?.refreshToken);
  const hsAuthed = Boolean(hsAuth?.accessToken || hsAuth?.refreshToken);
  if (!qpAuthed && !hsAuthed) {
    return Response.json(
      { detail: 'Not authenticated with QuestionPro MCP or HubSpot. Please connect Data Sync first.' },
      { status: 400 }
    );
  }

  try {
    const updatedClient = await runWithMcpAuth(mcpAuth, () =>
      runWithHubspotAuth(hsAuth, () => mcpClient.syncClientData(clientId))
    );
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (mcpAuth?.cleared) {
      clearClientMcpAuth(headers);
    } else {
      syncRefreshedAuthCookies(headers, user.id, mcpAuth, hsAuth);
    }
    return new Response(JSON.stringify(updatedClient), { status: 200, headers });
  } catch (err) {
    console.error(`Sync error for client ${clientId}:`, err);
    const isAuthErr = /\b401\b|Not authenticated|Unauthorized|expired/i.test(err.message || '');
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (mcpAuth?.cleared) {
      clearClientMcpAuth(headers);
    }
    return new Response(
      JSON.stringify({ detail: err.message || 'Sync failed', ...(isAuthErr ? { qp_auth_expired: true } : {}) }),
      { status: isAuthErr ? 400 : 500, headers }
    );
  }
}
