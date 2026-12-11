import { OAUTH_TOKEN_PATH } from './constants.js';

const TOKEN_ERROR_PREFIX = 'Token exchange failed';
const REFRESH_ERROR_PREFIX = 'Token refresh failed';

async function postToken(url, body, errorPrefix) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
  } catch (err) {
    throw new Error(`${errorPrefix}: network error - ${err.message}`);
  }
  if (!response.ok) {
    throw new Error(`${errorPrefix}: status ${response.status}`);
  }
  const parsed = await response.json();
  if (!parsed.access_token) {
    throw new Error(`${errorPrefix}: response missing access_token`);
  }
  return parsed;
}

export async function exchangeCodeForTokens(host, code, clientId, redirectUri) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    redirect_uri: redirectUri,
    code,
  });
  return postToken(`${host}${OAUTH_TOKEN_PATH}`, body, TOKEN_ERROR_PREFIX);
}

export async function refreshAccessToken(host, refreshToken, clientId) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: refreshToken,
  });
  return postToken(`${host}${OAUTH_TOKEN_PATH}`, body, REFRESH_ERROR_PREFIX);
}
