import { NextResponse } from 'next/server';
import { OAUTH_DISABLED_ERROR, OAUTH_DISABLED_STATUS } from './constants.js';
import { isOauthEnabled } from './env.js';

export function oauthDisabledResponse() {
  if (isOauthEnabled()) return null;
  return NextResponse.json(
    { error: OAUTH_DISABLED_ERROR },
    { status: OAUTH_DISABLED_STATUS },
  );
}
