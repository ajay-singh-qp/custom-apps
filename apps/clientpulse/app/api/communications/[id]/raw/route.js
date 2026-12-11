import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import hubspotClient, { runWithHubspotAuth } from '@/lib/hubspot';
import { getClientHubspotAuth } from '@/lib/oauth/cookieVault';

export async function GET(request, { params }) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const resolvedParams = await params;
  const commId = parseInt(resolvedParams.id, 10);
  if (!commId) {
    return Response.json({ detail: 'Invalid communication ID' }, { status: 400 });
  }

  const comm = await db.get('SELECT * FROM communications WHERE id = ?', [commId]);
  if (!comm) {
    return Response.json({ detail: 'Communication not found' }, { status: 404 });
  }

  const hsMatch = String(comm.summary || '').match(/\[HS-(\d+)\]/);
  if (!hsMatch) {
    return Response.json({
      source: 'local',
      rawBody: comm.summary || '',
    });
  }

  const hsEmailId = hsMatch[1];
  const cookieAuth = getClientHubspotAuth(request, user?.id);

  try {
    const raw = await runWithHubspotAuth(
      {
        accessToken: cookieAuth?.accessToken || null,
        refreshToken: cookieAuth?.refreshToken || null,
      },
      async () => {
        const res = await hubspotClient.fetchWithAuth(
          `https://api.hubapi.com/crm/v3/objects/emails/${encodeURIComponent(hsEmailId)}?properties=hs_email_subject,hs_email_text,hs_email_html,hs_createdate,hs_email_from_email,hs_email_to_email,hs_email_direction`
        );
        if (!res.ok) {
          throw new Error(`HubSpot returned HTTP ${res.status}`);
        }
        return res.json();
      }
    );

    const p = raw?.properties || {};
    const plain = String(p.hs_email_text || p.hs_email_html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]*>?/gm, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .trim();

    return Response.json({
      source: 'hubspot',
      hsEmailId,
      subject: p.hs_email_subject || 'No Subject',
      direction: p.hs_email_direction === 'INCOMING_EMAIL' ? 'Inbound' : 'Outbound',
      from: p.hs_email_from_email || '',
      to: p.hs_email_to_email || '',
      date: p.hs_createdate || comm.date,
      rawBody: plain || comm.summary || '',
    });
  } catch (err) {
    return Response.json(
      { detail: err.message || 'Unable to fetch raw email from HubSpot' },
      { status: 502 }
    );
  }
}
