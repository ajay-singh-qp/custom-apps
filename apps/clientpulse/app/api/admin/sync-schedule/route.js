import { requireAuth, requireRole } from '@/lib/auth';
import {
  getScheduleStatus,
  executeRegionalSync,
  REGIONAL_SYNC_SCHEDULES,
  updateRegionalSchedule
} from '@/lib/scheduler';
import { runWithMcpAuth } from '@/lib/mcp';
import { runWithHubspotAuth } from '@/lib/hubspot';
import { getClientMcpAuth, getClientHubspotAuth } from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const status = await getScheduleStatus();
  return Response.json(status);
}

export async function PUT(request) {
  const { errorResponse } = requireRole(request, ['Admin', 'Manager']);
  if (errorResponse) return errorResponse;

  try {
    const payload = await request.json();
    const { id, timeIST } = payload;
    if (!id || !timeIST) {
      return Response.json({ detail: 'id and timeIST (HH:MM) are required' }, { status: 400 });
    }

    const updated = updateRegionalSchedule(id, timeIST);
    const status = await getScheduleStatus();
    return Response.json({
      success: true,
      message: `Schedule for ${updated.name} updated to ${updated.timeIST} IST`,
      schedule: updated,
      status
    });
  } catch (err) {
    return Response.json({ detail: err.message || 'Failed to update schedule' }, { status: 400 });
  }
}

export async function POST(request) {
  const { user, errorResponse } = requireRole(request, ['Admin', 'Manager', 'Team Lead', 'Leadership']);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const region = (payload.region || '').trim();

  const scheduleConfig = REGIONAL_SYNC_SCHEDULES.find(s => 
    s.region.toLowerCase() === region.toLowerCase() ||
    s.id.toLowerCase() === region.toLowerCase() ||
    s.targetRegions.some(tr => tr.toLowerCase() === region.toLowerCase())
  );

  if (!scheduleConfig) {
    return Response.json(
      { detail: `Invalid region. Choose from: ${REGIONAL_SYNC_SCHEDULES.map(s => s.region).join(', ')}` },
      { status: 400 }
    );
  }

  const mcpAuth = getClientMcpAuth(request, user.id);
  const hsAuth = getClientHubspotAuth(request, user.id);

  if (!mcpAuth?.accessToken && !mcpAuth?.refreshToken && !hsAuth?.accessToken && !hsAuth?.refreshToken) {
    return Response.json(
      { detail: "Not authenticated with QuestionPro Data or HubSpot in this browser. Click 'Connect Data' or 'Connect HubSpot' in the left sidebar first." },
      { status: 400 }
    );
  }

  // Trigger asynchronously under the caller's own client OAuth tokens
  runWithMcpAuth(mcpAuth, () =>
    runWithHubspotAuth(hsAuth, () => executeRegionalSync(scheduleConfig, true))
  ).catch(err => {
    console.error('[Manual Regional Sync] Error:', err);
  });

  return Response.json({
    message: `Regional sync for ${scheduleConfig.name} initiated`,
    region: scheduleConfig.region,
    schedule: scheduleConfig
  });
}
