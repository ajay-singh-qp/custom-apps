import { getSystemVersion } from '@/lib/systemVersion';

export async function GET() {
  const versionInfo = getSystemVersion();
  return Response.json({
    version: versionInfo.version,
    buildId: versionInfo.buildId,
    releasedAt: versionInfo.releasedAt,
    channel: versionInfo.channel,
    lastPatchStatus: versionInfo.lastPatchStatus
  }, {
    headers: {
      'Cache-Control': 'no-store, max-age=0'
    }
  });
}
