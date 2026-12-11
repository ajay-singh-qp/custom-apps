// QuestionPro Global OAuth Constants
export const OAUTH_AUTHORIZE_PATH = '/a/oauth2/authorize';
export const OAUTH_TOKEN_PATH = '/a/oauth2/token';
export const OAUTH_ME_PATH = '/a/oauth2/me';

export const APP_ORIGIN_QUERY_PARAM = 'appOrigin';

export const STATE_CIPHER_ALGORITHM = 'aes-256-gcm';
export const STATE_IV_LENGTH_BYTES = 12;
export const STATE_ENCRYPTION_KEY_BYTES = 32;

// Feature flag: OAuth runs only when QUESTIONPRO_OAUTH_ENABLED is exactly "true".
export const OAUTH_ENABLED_ENV = 'QUESTIONPRO_OAUTH_ENABLED';
export const OAUTH_ENABLED_VALUE = 'true';

export const OAUTH_DISABLED_STATUS = 404;
export const OAUTH_DISABLED_ERROR = 'oauth_disabled';

export const SESSION_PASSWORD_MIN_LENGTH = 32;

// Routes exempt from auth middleware
export const PUBLIC_ROUTES = [
  '/api/oauth',
  '/api/oauth/callback',
  '/api/logout',
  '/api/health',
  '/api/auth/login',
  '/api/auth/verify',
  '/api/auth/change-password',
  '/login',
  '/_next',
  '/favicon.ico',
];
