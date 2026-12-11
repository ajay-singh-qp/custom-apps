import { NextResponse } from 'next/server';
import { PUBLIC_ROUTES } from './lib/oauth/constants.js';
import { isOauthEnabled } from './lib/oauth/env.js';
import { getSession } from './lib/oauth/session.js';

export async function middleware(request) {
  // OAuth off (QUESTIONPRO_OAUTH_ENABLED unset): every page and route is public
  if (!isOauthEnabled()) {
    return NextResponse.next();
  }

  const pathname = request.nextUrl.pathname;
  if (PUBLIC_ROUTES.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  try {
    const session = await getSession();
    if (!session?.user) {
      const loginUrl = new URL('/api/oauth', request.url);
      return NextResponse.redirect(loginUrl);
    }
  } catch (err) {
    // If session reading fails, redirect to OAuth
    const loginUrl = new URL('/api/oauth', request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico).*)'],
};
