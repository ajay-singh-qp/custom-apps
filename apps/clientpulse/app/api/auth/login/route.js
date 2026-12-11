import db from '@/lib/db';
import { verifyPassword, createToken } from '@/lib/auth';
import { checkRateLimit } from '@/lib/security';
import { isOauthEnabled } from '@/lib/oauth/env';

export async function POST(request) {
  if (isOauthEnabled()) {
    return Response.json({ detail: 'Password login is disabled; use QuestionPro sign-in.' }, { status: 404 });
  }
  const ip = request.headers.get('x-forwarded-for') || 'local';
  if (!checkRateLimit(`login_${ip}`, 20, 60000)) {
    return Response.json({ detail: 'Rate limit exceeded. Please try again later.' }, { status: 429 });
  }

  let username = '';
  let password = '';

  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = await request.json();
    username = body.username || body.email || '';
    password = body.password || '';
  } else {
    // Handle form-urlencoded (FastAPI OAuth2PasswordRequestForm compatibility)
    const formData = await request.formData();
    username = formData.get('username') || formData.get('email') || '';
    password = formData.get('password') || '';
  }

  if (!username || !password) {
    return Response.json({ detail: 'Username and password required' }, { status: 400 });
  }

  const queryVal = username.trim();
  const user = await db.get(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(name) = LOWER(?) OR LOWER(email) LIKE LOWER(?)',
    [queryVal, queryVal, `${queryVal}@%`]
  );
  if (!user || !verifyPassword(password, user.credential_hash)) {
    return Response.json({ detail: 'Incorrect username or password' }, { status: 401 });
  }
  if (user.status === 'Inactive') {
    return Response.json({ detail: 'This account is inactive. Please contact your Administrator.' }, { status: 403 });
  }

  const token = createToken({
    sub: user.email,
    name: user.name || 'Aditya Kumar',
    role: user.role,
    userId: user.id,
    region: user.region || 'US',
    manager_id: user.manager_id
  });

  return Response.json({
    access_token: token,
    token_type: 'bearer'
  });
}
