import crypto from 'node:crypto';
import { CONFIG } from './config.js';

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  EDITOR: 'editor',
  MODERATOR: 'moderator'
};

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hexHash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function buildSessionCookie(rawToken, req, clear = false) {
  const isHttps =
    CONFIG.cookieSecure ||
    req?.headers?.['x-forwarded-proto'] === 'https' ||
    Boolean(req?.socket?.encrypted);

  const attrs = [
    `${CONFIG.sessionCookieName}=${clear ? '' : encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/'
  ];

  attrs.push(clear ? 'Max-Age=0' : `Max-Age=${Math.floor(CONFIG.sessionTtlMs / 1000)}`);
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function hasRole(sessionRole, allowedRoles) {
  if (sessionRole === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(allowedRoles) && allowedRoles.includes(sessionRole);
}

export class RateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  check(key, limit, windowMs) {
    const now = Date.now();
    const entry = this.buckets.get(key);
    if (!entry || now > entry.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
    }
    if (entry.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      };
    }
    entry.count += 1;
    return { allowed: true, remaining: limit - entry.count, retryAfterSec: 0 };
  }

  reset(key) {
    this.buckets.delete(key);
  }
}
