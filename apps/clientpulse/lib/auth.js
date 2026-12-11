import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import db from './db.js';

function getJwtSecret() {
  const envSecret = process.env.JWT_SECRET || process.env.SECRET_KEY || process.env.SESSION_PASSWORD;
  if (envSecret) return envSecret;
  if (!globalThis.__cp_ephemeral_jwt_secret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[Auth] JWT_SECRET is not set; using ephemeral runtime key (sessions reset on restart).');
    }
    globalThis.__cp_ephemeral_jwt_secret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__cp_ephemeral_jwt_secret;
}

const TOKEN_EXPIRY = '7d';

export function hashPassword(plainPassword) {
  return bcrypt.hashSync(plainPassword, 10);
}

export function verifyPassword(plainPassword, hashedPassword) {
  if (!plainPassword || !hashedPassword) return false;
  try {
    return bcrypt.compareSync(plainPassword, hashedPassword);
  } catch (err) {
    console.error('Password verification failed:', err);
    return false;
  }
}

export function createToken(payload) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: TOKEN_EXPIRY });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch (err) {
    return null;
  }
}

export function extractBearerToken(request) {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1];
  }
  return null;
}

export function formatUserDisplayName(name, email) {
  if (name && !name.includes('@') && name.trim().length > 0) {
    if (name.includes('.') || name.includes('_')) {
      return name
        .split(/[._]/)
        .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
        .join(' ');
    }
    return name.trim();
  }
  if (email && email.includes('@')) {
    const prefix = email.split('@')[0];
    if (prefix.includes('.') || prefix.includes('_')) {
      return prefix
        .split(/[._]/)
        .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
        .join(' ');
    }
    return prefix.charAt(0).toUpperCase() + prefix.slice(1).toLowerCase();
  }
  return 'Aditya Kumar';
}

export function getAuthUser(request) {
  const token = extractBearerToken(request);
  if (!token) return null;

  const decoded = verifyToken(token);
  if (!decoded || !decoded.sub) return null;

  const cleanName = formatUserDisplayName(decoded.name, decoded.sub);

  return {
    id: decoded.userId || decoded.id || 1,
    email: decoded.sub,
    name: cleanName,
    role: decoded.role || 'CSM',
    region: decoded.region || 'US',
    manager_id: decoded.manager_id || null
  };
}

export function requireAuth(request) {
  const user = getAuthUser(request);
  if (!user) {
    return {
      user: null,
      errorResponse: Response.json({ detail: 'Could not validate credentials' }, { status: 401 })
    };
  }
  return { user, errorResponse: null };
}

export function requireRole(request, allowedRoles = []) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return { user: null, errorResponse };

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      user: null,
      errorResponse: Response.json({ detail: 'Not enough permissions' }, { status: 403 })
    };
  }
  return { user, errorResponse: null };
}
