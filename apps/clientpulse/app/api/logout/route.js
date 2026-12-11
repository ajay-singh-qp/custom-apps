import { NextResponse } from 'next/server';
import { oauthDisabledResponse } from '@/lib/oauth/disabled';
import { destroySession } from '@/lib/oauth/session';

export async function POST(request) {
  const disabled = oauthDisabledResponse();
  if (disabled) return disabled;

  await destroySession();
  const loginUrl = new URL('/api/oauth', request.url);
  return NextResponse.redirect(loginUrl.toString(), 303);
}

export async function GET(request) {
  const disabled = oauthDisabledResponse();
  if (disabled) return disabled;

  await destroySession();
  const loginUrl = new URL('/api/oauth', request.url);
  return NextResponse.redirect(loginUrl.toString(), 303);
}
