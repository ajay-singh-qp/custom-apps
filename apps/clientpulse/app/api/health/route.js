import { NextResponse } from 'next/server';

// Liveness probe for QuestionPro Custom Apps deploy agent (Docker healthcheck on
// http://127.0.0.1:3000/api/health). Deliberately no heavy DB check: a database
// blip must not flip the container to unhealthy and break a deploy swap.
// Public — listed in PUBLIC_ROUTES so OAuth middleware lets it through.
export function GET() {
  return NextResponse.json({
    status: 'ok',
    app: 'ClientPulse',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
}

// Never statically cached: every probe must hit the running server.
export const dynamic = 'force-dynamic';
