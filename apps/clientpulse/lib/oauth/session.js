import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { getOauthEnv } from './env.js';

function sessionOptions() {
  const env = getOauthEnv();
  return {
    password: env.sessionPassword,
    cookieName: env.sessionCookieName,
    cookieOptions: {
      httpOnly: true,
      // Browsers drop `Secure` cookies over plain HTTP LAN IPs (e.g. http://172.16.x.x:3000)
      secure: process.env.FORCE_HTTPS_COOKIES === 'true',
      sameSite: 'lax',
      path: '/',
    },
  };
}

export async function getSession() {
  const cookieStore = await cookies();
  return getIronSession(cookieStore, sessionOptions());
}

export async function destroySession() {
  const session = await getSession();
  session.destroy();
}
