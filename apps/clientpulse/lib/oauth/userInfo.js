import { OAUTH_ME_PATH } from './constants.js';

const USER_INFO_ERROR_PREFIX = 'User info fetch failed';

export async function fetchUserInfo(host, accessToken) {
  let response;
  try {
    response = await fetch(`${host}${OAUTH_ME_PATH}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    throw new Error(`${USER_INFO_ERROR_PREFIX}: network error - ${err.message}`);
  }
  if (!response.ok) {
    throw new Error(`${USER_INFO_ERROR_PREFIX}: status ${response.status}`);
  }
  const parsed = await response.json();
  if (!parsed.userID || !parsed.emailAddress) {
    throw new Error(`${USER_INFO_ERROR_PREFIX}: response missing required fields`);
  }
  return parsed;
}
