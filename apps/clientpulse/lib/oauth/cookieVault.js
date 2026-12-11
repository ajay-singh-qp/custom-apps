import crypto from 'node:crypto';

export const QP_OAUTH_COOKIE = 'cp_qp_oauth';
export const QP_TX_COOKIE = 'cp_qp_tx';
export const HS_OAUTH_COOKIE = 'cp_hs_oauth';
export const HS_TX_COOKIE = 'cp_hs_tx';

const CHUNK_SIZE = 3400;
const MAX_CHUNKS = 6;
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;
const TX_TTL_SECONDS = 600;

function getEncryptionKey() {
  let secret =
    process.env.SESSION_PASSWORD ||
    process.env.JWT_SECRET ||
    process.env.SECRET_KEY;
  if (!secret) {
    if (!globalThis.__cp_ephemeral_cookie_secret) {
      globalThis.__cp_ephemeral_cookie_secret = crypto.randomBytes(32).toString('hex');
    }
    secret = globalThis.__cp_ephemeral_cookie_secret;
  }
  return crypto.createHash('sha256').update(String(secret)).digest();
}

export function sealJson(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function unsealJson(sealed) {
  if (!sealed || typeof sealed !== 'string') return null;
  const parts = sealed.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    return null;
  }
}

export function parseCookieHeader(request) {
  const header = request?.headers?.get?.('cookie') || '';
  const map = new Map();
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      map.set(key, decodeURIComponent(rawVal));
    } catch {
      map.set(key, rawVal);
    }
  }
  return map;
}

function buildCookieString(name, value, maxAge) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (process.env.FORCE_HTTPS_COOKIES === 'true') {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

export function readEncryptedCookie(request, cookieName) {
  const cookies = parseCookieHeader(request);
  const direct = cookies.get(cookieName);
  if (direct) {
    if (direct.startsWith('chunked:')) {
      const count = parseInt(direct.slice('chunked:'.length), 10);
      if (!Number.isFinite(count) || count < 1 || count > MAX_CHUNKS) return null;
      let joined = '';
      for (let i = 0; i < count; i += 1) {
        const chunk = cookies.get(`${cookieName}_${i}`);
        if (!chunk) return null;
        joined += chunk;
      }
      return unsealJson(joined);
    }
    return unsealJson(direct);
  }
  return null;
}

export function appendEncryptedCookieHeaders(headers, cookieName, payload, maxAge = THIRTY_DAYS_SECONDS) {
  const sealed = sealJson(payload);
  if (sealed.length <= CHUNK_SIZE) {
    headers.append('Set-Cookie', buildCookieString(cookieName, sealed, maxAge));
    for (let i = 0; i < MAX_CHUNKS; i += 1) {
      headers.append('Set-Cookie', buildCookieString(`${cookieName}_${i}`, '', 0));
    }
    return;
  }

  const chunks = [];
  for (let i = 0; i < sealed.length; i += CHUNK_SIZE) {
    chunks.push(sealed.slice(i, i + CHUNK_SIZE));
  }
  headers.append('Set-Cookie', buildCookieString(cookieName, `chunked:${chunks.length}`, maxAge));
  for (let i = 0; i < MAX_CHUNKS; i += 1) {
    if (i < chunks.length) {
      headers.append('Set-Cookie', buildCookieString(`${cookieName}_${i}`, chunks[i], maxAge));
    } else {
      headers.append('Set-Cookie', buildCookieString(`${cookieName}_${i}`, '', 0));
    }
  }
}

export function appendClearCookieHeaders(headers, cookieName) {
  headers.append('Set-Cookie', buildCookieString(cookieName, '', 0));
  for (let i = 0; i < MAX_CHUNKS; i += 1) {
    headers.append('Set-Cookie', buildCookieString(`${cookieName}_${i}`, '', 0));
  }
}

function getScopedUserTokens(request, cookieName, userId) {
  const data = readEncryptedCookie(request, cookieName);
  if (!data || typeof data !== 'object') return null;
  if (userId != null && data.userId != null && Number(data.userId) !== Number(userId)) {
    return null;
  }
  if (!data.accessToken && !data.refreshToken && !data.access_token && !data.refresh_token) {
    return null;
  }
  return {
    userId: data.userId ?? userId ?? null,
    accessToken: data.accessToken || data.access_token || null,
    refreshToken: data.refreshToken || data.refresh_token || null,
    clientId: data.clientId || data.client_id || null,
    clientSecret: data.clientSecret || data.client_secret || null,
    refreshed: false,
  };
}

export function getClientMcpAuth(request, userId) {
  return getScopedUserTokens(request, QP_OAUTH_COOKIE, userId);
}

export function setClientMcpAuth(headers, userId, tokens) {
  appendEncryptedCookieHeaders(
    headers,
    QP_OAUTH_COOKIE,
    {
      userId: userId ?? tokens.userId ?? null,
      accessToken: tokens.accessToken || tokens.access_token || null,
      refreshToken: tokens.refreshToken || tokens.refresh_token || null,
      clientId: tokens.clientId || tokens.client_id || null,
      clientSecret: tokens.clientSecret || tokens.client_secret || null,
    },
    THIRTY_DAYS_SECONDS
  );
}

export function clearClientMcpAuth(headers) {
  appendClearCookieHeaders(headers, QP_OAUTH_COOKIE);
}

export function getClientHubspotAuth(request, userId) {
  return getScopedUserTokens(request, HS_OAUTH_COOKIE, userId);
}

export function setClientHubspotAuth(headers, userId, tokens) {
  appendEncryptedCookieHeaders(
    headers,
    HS_OAUTH_COOKIE,
    {
      userId: userId ?? tokens.userId ?? null,
      accessToken: tokens.accessToken || tokens.access_token || null,
      refreshToken: tokens.refreshToken || tokens.refresh_token || null,
    },
    THIRTY_DAYS_SECONDS
  );
}

export function clearClientHubspotAuth(headers) {
  appendClearCookieHeaders(headers, HS_OAUTH_COOKIE);
}

export function setOauthTransactionCookie(headers, cookieName, payload) {
  appendEncryptedCookieHeaders(headers, cookieName, payload, TX_TTL_SECONDS);
}

export function readOauthTransactionCookie(request, cookieName) {
  return readEncryptedCookie(request, cookieName);
}

export function clearOauthTransactionCookie(headers, cookieName) {
  appendClearCookieHeaders(headers, cookieName);
}

export function syncRefreshedAuthCookies(headers, userId, mcpAuth, hsAuth) {
  if (mcpAuth?.refreshed) {
    setClientMcpAuth(headers, userId, mcpAuth);
  }
  if (hsAuth?.refreshed) {
    setClientHubspotAuth(headers, userId, hsAuth);
  }
}
