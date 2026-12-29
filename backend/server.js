import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.js';
import { initDatabase, dbRepo } from './db.js';
import {
  ROLES,
  hasRole,
  verifyPassword,
  parseCookies,
  buildSessionCookie,
  RateLimiter
} from './auth.js';
import {
  cleanText,
  sanitizeUrl,
  validateInquiryPayload,
  validateNotificationPayload,
  validateServicePayload,
  validateGalleryPayload,
  validateSocialLinkPayload
} from './validators.js';
import { runAutomaticUpdateCycle } from './scheduled-updates/engine.js';

const loginLimiter = new RateLimiter();
const inquiryLimiter = new RateLimiter();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf'
};

// Explicit static file allowlist — never serve /backend/, /data/, /scripts/, or dotfiles!
const PUBLIC_STATIC_PREFIXES = ['/css/', '/js/', '/assets/', '/admin/'];
const PUBLIC_ROOT_ALLOWLIST = new Set([
  'index.html',
  'about.html',
  'services.html',
  'jobs.html',
  'upcoming-jobs.html',
  'admission.html',
  'results.html',
  'admit-cards.html',
  'answer-keys.html',
  'scholarships.html',
  'schemes.html',
  'bihar-services.html',
  'university-updates.html',
  'lnmu-updates.html',
  'certificates.html',
  'online-assistance.html',
  'printing-stationery.html',
  'graphic-designing.html',
  'video-editing.html',
  'contact.html',
  'gallery.html',
  'profile.html',
  'inquiry.html',
  'privacy.html',
  'terms.html',
  'disclaimer.html',
  'sitemap.xml',
  'robots.txt',
  'manifest.json'
]);

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || '127.0.0.1';
}

function setSecurityHeaders(res, isPdf = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isPdf) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return;
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https:",
      "connect-src 'self'",
      "frame-src https://www.openstreetmap.org https://maps.google.com https://www.google.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join('; ')
  );
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  setSecurityHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!aborted) resolve(Buffer.concat(chunks)); });
    req.on('error', (err) => { if (!aborted) reject(err); });
  });
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, CONFIG.maxJsonBytes);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 });
  }
}

function extractMultipartFile(bodyBuffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!match) throw Object.assign(new Error('Missing multipart boundary'), { statusCode: 400 });
  const delimiter = Buffer.from(`--${match[1] || match[2]}`);
  const sep = Buffer.from('\r\n\r\n');

  let pos = bodyBuffer.indexOf(delimiter);
  while (pos !== -1) {
    const start = pos + delimiter.length;
    if (bodyBuffer.subarray(start, start + 2).equals(Buffer.from('--'))) break;
    const partStart = bodyBuffer.subarray(start, start + 2).equals(Buffer.from('\r\n')) ? start + 2 : start;
    const nextBoundary = bodyBuffer.indexOf(delimiter, partStart);
    if (nextBoundary === -1) break;
    const partBuf = bodyBuffer.subarray(partStart, nextBoundary);
    const headerEnd = partBuf.indexOf(sep);
    if (headerEnd !== -1) {
      const hdr = partBuf.subarray(0, headerEnd).toString('utf8');
      const fn = /filename="([^"]+)"/i.exec(hdr);
      if (fn) {
        let data = partBuf.subarray(headerEnd + sep.length);
        if (data.length >= 2 && data.subarray(data.length - 2).equals(Buffer.from('\r\n'))) {
          data = data.subarray(0, data.length - 2);
        }
        return { originalName: fn[1], data };
      }
    }
    pos = nextBoundary;
  }
  throw Object.assign(new Error('No uploaded file found in request'), { statusCode: 400 });
}

function detectImageExtension(buf) {
  if (!buf || buf.length < 12) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  return '';
}

function getAuthenticatedSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[CONFIG.sessionCookieName];
  if (!rawToken) return null;
  const session = dbRepo.findValidSession(rawToken);
  if (!session) return null;
  return { ...session, rawToken };
}

function requireAdminAuth(req, res, allowedRoles = [ROLES.SUPER_ADMIN, ROLES.EDITOR, ROLES.MODERATOR]) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    sendJson(res, 401, { error: 'Authentication required. Please sign in.' });
    return null;
  }
  if (!hasRole(session.role, allowedRoles)) {
    sendJson(res, 403, { error: 'Insufficient role privileges for this operation.' });
    return null;
  }
  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const csrfHeader = String(req.headers['x-csrf-token'] || '');
    const a = Buffer.from(csrfHeader);
    const b = Buffer.from(session.csrf_token);
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      sendJson(res, 403, { error: 'Invalid or missing CSRF token.' });
      return null;
    }
  }
  return session;
}

function serveStaticFile(req, res, filePath, isPdf = false) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      setSecurityHeaders(res);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    setSecurityHeaders(res, isPdf);
    const headers = { 'Content-Type': mime, 'Content-Length': stats.size };
    if (isPdf) {
      headers['Content-Disposition'] = 'inline';
    } else if (['.html', '.js', '.css', '.json'].includes(ext)) {
      headers['Cache-Control'] = 'no-cache';
    } else {
      headers['Cache-Control'] = 'public, max-age=3600';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

function isAllowedPublicPath(pathname) {
  if (pathname === '/' || pathname === '') return 'index.html';
  if (pathname === '/admin' || pathname === '/admin/') return 'admin/index.html';
  const clean = pathname.replace(/^\/+/, '');
  if (!clean || clean.includes('..') || path.basename(clean).startsWith('.')) return null;
  if (PUBLIC_ROOT_ALLOWLIST.has(clean)) return clean;
  if (PUBLIC_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const ext = path.extname(clean).toLowerCase();
    if (['.html', '.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico', '.json'].includes(ext)) {
      return clean;
    }
  }
  return null;
}

export function createAppServer({ enableScheduler = true } = {}) {
  initDatabase();

  let updateIntervalHandle = null;
  if (enableScheduler && CONFIG.autoUpdateMinutes > 0) {
    updateIntervalHandle = setInterval(() => {
      runAutomaticUpdateCycle({ triggeredBy: 'interval' }).catch(() => {});
    }, CONFIG.autoUpdateMinutes * 60 * 1000);
    updateIntervalHandle.unref?.();
  }

  const server = http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: 'Malformed URL' });
      return;
    }
    const pathname = urlObj.pathname;

    try {
      // ================== PUBLIC API ROUTES ==================
      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/health' && method === 'GET') {
          sendJson(res, 200, { ok: true, business: CONFIG.business.nameEnglish });
          return;
        }

        if (pathname === '/api/portal-data' && method === 'GET') {
          sendJson(res, 200, {
            business: CONFIG.business,
            settings: dbRepo.getSettings(),
            services: dbRepo.listServices({ includeInactive: false }),
            notifications: dbRepo.listNotifications({ approvalStatus: 'Published' }),
            announcements: dbRepo.listAnnouncements({ includeExpired: false }),
            gallery: dbRepo.listGallery({ includeInactive: false }),
            socialLinks: dbRepo.listSocialLinks({ includeInactive: false })
          });
          return;
        }

        if (pathname === '/api/social-links' && method === 'GET') {
          sendJson(res, 200, {
            socialLinks: dbRepo.listSocialLinks({ includeInactive: false })
          });
          return;
        }

        if (pathname === '/api/gallery' && method === 'GET') {
          sendJson(res, 200, {
            gallery: dbRepo.listGallery({
              includeInactive: false,
              category: urlObj.searchParams.get('category') || ''
            })
          });
          return;
        }

        if (pathname === '/api/services' && method === 'GET') {
          sendJson(res, 200, {
            services: dbRepo.listServices({
              includeInactive: false,
              category: urlObj.searchParams.get('category') || '',
              query: urlObj.searchParams.get('q') || ''
            })
          });
          return;
        }

        if (pathname === '/api/notifications' && method === 'GET') {
          sendJson(res, 200, {
            notifications: dbRepo.listNotifications({
              sectionType: urlObj.searchParams.get('sectionType') || '',
              status: urlObj.searchParams.get('status') || '',
              approvalStatus: 'Published',
              query: urlObj.searchParams.get('q') || ''
            })
          });
          return;
        }

        if (pathname === '/api/inquiries' && method === 'POST') {
          const ip = getClientIp(req);
          const rl = inquiryLimiter.check(`inq:${ip}`, 10, 15 * 60 * 1000);
          if (!rl.allowed) {
            sendJson(res, 429, { error: `Too many requests. Try again in ${rl.retryAfterSec}s or WhatsApp 8178054916.` });
            return;
          }
          const body = await readJsonBody(req);
          const validation = validateInquiryPayload(body);
          if (!validation.valid) {
            sendJson(res, 400, { error: validation.errors[0], errors: validation.errors });
            return;
          }
          const created = dbRepo.createInquiry(validation.data);
          sendJson(res, 201, {
            ok: true,
            inquiry: {
              referenceCode: created.referenceCode,
              customerName: created.customerName,
              serviceRequired: created.serviceRequired,
              createdAt: created.createdAt
            }
          });
          return;
        }

        // ================== AUTH ROUTES ==================
        if (pathname === '/api/auth/login' && method === 'POST') {
          const ip = getClientIp(req);
          const rl = loginLimiter.check(`login:${ip}`, 5, 15 * 60 * 1000);
          if (!rl.allowed) {
            sendJson(res, 429, { error: `Too many failed attempts. Try again in ${rl.retryAfterSec} seconds.` });
            return;
          }
          const body = await readJsonBody(req);
          const username = cleanText(body?.username, 60);
          const password = typeof body?.password === 'string' ? body.password : '';
          if (!username || !password) {
            sendJson(res, 400, { error: 'Username and password are required.' });
            return;
          }
          const admin = dbRepo.findAdminByUsername(username);
          if (!admin || !verifyPassword(password, admin.password_hash)) {
            dbRepo.logAudit(null, 'LOGIN_FAILED', 'auth', username, 'Invalid password', ip);
            sendJson(res, 401, { error: 'Invalid username or password.' });
            return;
          }
          loginLimiter.reset(`login:${ip}`);
          const session = dbRepo.createSession(admin.id, ip, req.headers['user-agent']);
          dbRepo.logAudit(admin.id, 'LOGIN_SUCCESS', 'auth', admin.id, `Role: ${admin.role}`, ip);
          sendJson(
            res,
            200,
            {
              ok: true,
              csrfToken: session.csrfToken,
              admin: {
                id: admin.id,
                username: admin.username,
                displayName: admin.display_name,
                role: admin.role,
                mustChangePassword: Boolean(admin.must_change_password)
              }
            },
            { 'Set-Cookie': buildSessionCookie(session.rawToken, req, false) }
          );
          return;
        }

        if (pathname === '/api/auth/me' && method === 'GET') {
          const session = getAuthenticatedSession(req);
          if (!session) {
            sendJson(res, 401, { authenticated: false });
            return;
          }
          sendJson(res, 200, {
            authenticated: true,
            csrfToken: session.csrf_token,
            admin: {
              id: session.admin_id,
              username: session.username,
              displayName: session.display_name,
              role: session.role,
              mustChangePassword: Boolean(session.must_change_password)
            }
          });
          return;
        }

        if (pathname === '/api/auth/logout' && method === 'POST') {
          const session = requireAdminAuth(req, res);
          if (!session) return;
          dbRepo.deleteSessionByToken(session.rawToken);
          dbRepo.logAudit(session.admin_id, 'LOGOUT', 'auth', session.admin_id, '', getClientIp(req));
          sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildSessionCookie('', req, true) });
          return;
        }

        if (pathname === '/api/auth/change-password' && method === 'POST') {
          const session = requireAdminAuth(req, res);
          if (!session) return;
          const body = await readJsonBody(req);
          const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
          const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
          if (newPassword.length < 10) {
            sendJson(res, 400, { error: 'New password must be at least 10 characters long.' });
            return;
          }
          const admin = dbRepo.findAdminById(session.admin_id);
          if (!admin || !verifyPassword(currentPassword, admin.password_hash)) {
            sendJson(res, 400, { error: 'Current password is incorrect.' });
            return;
          }
          dbRepo.updateAdminPassword(admin.id, newPassword);
          dbRepo.deleteAllAdminSessions(admin.id);
          const fresh = dbRepo.createSession(admin.id, getClientIp(req), req.headers['user-agent']);
          dbRepo.logAudit(admin.id, 'PASSWORD_CHANGED', 'admin', admin.id, 'Rotated password', getClientIp(req));
          sendJson(res, 200, { ok: true, csrfToken: fresh.csrfToken }, { 'Set-Cookie': buildSessionCookie(fresh.rawToken, req, false) });
          return;
        }

        // ================== ADMIN ROUTES (RBAC PROTECTED) ==================
        if (pathname.startsWith('/api/admin/')) {
          const session = requireAdminAuth(req, res);
          if (!session) return;
          const ip = getClientIp(req);

          if (pathname === '/api/admin/overview' && method === 'GET') {
            sendJson(res, 200, {
              stats: dbRepo.getAdminStats(),
              services: dbRepo.listServices({ includeInactive: true }),
              notifications: dbRepo.listNotifications({ approvalStatus: 'ALL' }),
              announcements: dbRepo.listAnnouncements({ includeExpired: true }),
              inquiries: dbRepo.listInquiries({ status: 'All' }),
              gallery: dbRepo.listGallery({ includeInactive: true }),
              socialLinks: dbRepo.listSocialLinks({ includeInactive: true }),
              sources: dbRepo.listUpdateSources(),
              updateSources: dbRepo.listUpdateSources(),
              settings: dbRepo.getSettings(),
              admins: hasRole(session.role, [ROLES.SUPER_ADMIN]) ? dbRepo.listAdmins() : [],
              auditLogs: dbRepo.listAuditLogs(25)
            });
            return;
          }

          if (pathname === '/api/admin/upload-pdf' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Only Editors or Super Admins can upload PDFs.' });
              return;
            }
            const raw = await readRawBody(req, CONFIG.maxPdfBytes + 65536);
            const { originalName, data } = extractMultipartFile(raw, req.headers['content-type']);
            if (data.length > CONFIG.maxPdfBytes) {
              sendJson(res, 413, { error: 'PDF size exceeds 5 MB limit.' });
              return;
            }
            if (data.length < 5 || data.subarray(0, 5).toString('ascii') !== '%PDF-') {
              sendJson(res, 400, { error: 'File must be a valid %PDF document.' });
              return;
            }
            const safeBase = path.basename(originalName, path.extname(originalName)).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 50) || 'notice';
            const filename = `${safeBase}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.pdf`;
            fs.writeFileSync(path.join(CONFIG.uploadDir, filename), data);
            const url = `/uploads/pdfs/${filename}`;
            dbRepo.logAudit(session.admin_id, 'UPLOAD_PDF', 'pdf', filename, `${data.length} bytes`, ip);
            sendJson(res, 201, { ok: true, url, filename });
            return;
          }

          if (pathname === '/api/admin/upload-image' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Only Editors or Super Admins can upload gallery images.' });
              return;
            }
            const raw = await readRawBody(req, CONFIG.maxImageBytes + 65536);
            const { originalName, data } = extractMultipartFile(raw, req.headers['content-type']);
            if (data.length > CONFIG.maxImageBytes) {
              sendJson(res, 413, { error: 'Image size exceeds 5 MB limit.' });
              return;
            }
            const ext = detectImageExtension(data);
            if (!ext) {
              sendJson(res, 400, { error: 'File must be a valid JPG, PNG, or WebP image.' });
              return;
            }
            const safeBase = path.basename(originalName, path.extname(originalName)).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 50) || 'photo';
            const filename = `${safeBase}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`;
            fs.mkdirSync(CONFIG.imageUploadDir, { recursive: true });
            fs.writeFileSync(path.join(CONFIG.imageUploadDir, filename), data);
            const url = `/uploads/images/${filename}`;
            dbRepo.logAudit(session.admin_id, 'UPLOAD_IMAGE', 'gallery_image', filename, `${data.length} bytes`, ip);
            sendJson(res, 201, { ok: true, url, filename });
            return;
          }

          // Automatic Update Engine Endpoints
          if (pathname === '/api/admin/update-sources' && method === 'GET') {
            sendJson(res, 200, { sources: dbRepo.listUpdateSources() });
            return;
          }
          if (pathname === '/api/admin/update-sources' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const body = await readJsonBody(req);
            const name = cleanText(body?.name, 140);
            const portalUrl = sanitizeUrl(body?.portalUrl);
            const feedUrl = body?.feedUrl ? sanitizeUrl(body.feedUrl) : '';
            if (!name || !portalUrl) {
              sendJson(res, 400, { error: 'Source name and valid official portal URL are required.' });
              return;
            }
            const domain = new URL(portalUrl).hostname;
            const created = dbRepo.createUpdateSource({
              name,
              domain,
              portalUrl,
              feedUrl,
              feedType: feedUrl ? (body?.feedType === 'json_api' ? 'json_api' : 'rss') : 'manual_portal',
              targetSection: cleanText(body?.targetSection, 30) || 'job',
              supportsAuto: Boolean(feedUrl)
            });
            sendJson(res, 201, { ok: true, source: created });
            return;
          }
          if ((pathname === '/api/admin/updates/run' || pathname === '/api/admin/fetch-updates') && method === 'POST') {
            const body = await readJsonBody(req).catch(() => ({}));
            const summary = await runAutomaticUpdateCycle({
              triggeredBy: `admin:${session.username}`,
              adminId: session.admin_id,
              sourceId: body?.sourceId ?? null,
              allowLocalhostTest: Boolean(body?.allowLocalhostTest && process.env.ALLOW_LOCALHOST_TEST_FEEDS === 'true')
            });
            sendJson(res, 200, { ok: true, report: summary, summary });
            return;
          }

          const srcCheckMatch = /^\/api\/admin\/updates\/sources\/(\d+)\/mark-checked$/.exec(pathname);
          if (srcCheckMatch && method === 'POST') {
            const id = Number.parseInt(srcCheckMatch[1], 10);
            dbRepo.markSourceChecked(id, { status: 'Manually Verified by Admin', itemsFound: 0 });
            dbRepo.logAudit(session.admin_id, 'SOURCE_VERIFIED', 'update_source', id, 'Manual portal check', ip);
            sendJson(res, 200, { ok: true });
            return;
          }

          // Services CRUD
          if (pathname === '/api/admin/services' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const v = validateServicePayload(await readJsonBody(req));
            if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
            const created = dbRepo.createService(v.data);
            dbRepo.logAudit(session.admin_id, 'CREATE_SERVICE', 'service', created.id, created.title, ip);
            sendJson(res, 201, { ok: true, service: created });
            return;
          }

          const svcMatch = /^\/api\/admin\/services\/(\d+)$/.exec(pathname);
          if (svcMatch) {
            const id = Number.parseInt(svcMatch[1], 10);
            if (method === 'PUT') {
              if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
                sendJson(res, 403, { error: 'Editor role required.' });
                return;
              }
              const v = validateServicePayload(await readJsonBody(req));
              if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
              const updated = dbRepo.updateService(id, v.data);
              if (!updated) { sendJson(res, 404, { error: 'Service not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'UPDATE_SERVICE', 'service', id, updated.title, ip);
              sendJson(res, 200, { ok: true, service: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!hasRole(session.role, [ROLES.SUPER_ADMIN])) {
                sendJson(res, 403, { error: 'Super Admin role required to delete services.' });
                return;
              }
              if (!dbRepo.deleteService(id)) { sendJson(res, 404, { error: 'Service not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'DELETE_SERVICE', 'service', id, '', ip);
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Notifications CRUD & Approval Workflow
          if (pathname === '/api/admin/notifications' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const v = validateNotificationPayload(await readJsonBody(req));
            if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
            const created = dbRepo.createNotification(v.data);
            dbRepo.logAudit(session.admin_id, 'CREATE_NOTIFICATION', 'notification', created.id, created.title, ip);
            sendJson(res, 201, { ok: true, notification: created });
            return;
          }

          const notifApprMatch = /^\/api\/admin\/notifications\/(\d+)\/approval$/.exec(pathname);
          if (notifApprMatch && method === 'PATCH') {
            const id = Number.parseInt(notifApprMatch[1], 10);
            const body = await readJsonBody(req);
            const approvalStatus = ['Published', 'Pending Review', 'Archived'].includes(body?.approvalStatus) ? body.approvalStatus : undefined;
            const status = cleanText(body?.status, 40) || undefined;
            const updated = dbRepo.updateNotificationApproval(id, { approvalStatus, status });
            if (!updated) { sendJson(res, 404, { error: 'Notification not found' }); return; }
            dbRepo.logAudit(session.admin_id, 'APPROVAL_NOTIFICATION', 'notification', id, `${updated.approvalStatus}/${updated.status}`, ip);
            sendJson(res, 200, { ok: true, notification: updated });
            return;
          }

          const notifMatch = /^\/api\/admin\/notifications\/(\d+)$/.exec(pathname);
          if (notifMatch) {
            const id = Number.parseInt(notifMatch[1], 10);
            if (method === 'PUT') {
              if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
                sendJson(res, 403, { error: 'Editor role required.' });
                return;
              }
              const v = validateNotificationPayload(await readJsonBody(req));
              if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
              const updated = dbRepo.updateNotification(id, v.data);
              if (!updated) { sendJson(res, 404, { error: 'Notification not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'UPDATE_NOTIFICATION', 'notification', id, updated.title, ip);
              sendJson(res, 200, { ok: true, notification: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
                sendJson(res, 403, { error: 'Editor role required.' });
                return;
              }
              if (!dbRepo.deleteNotification(id)) { sendJson(res, 404, { error: 'Notification not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'DELETE_NOTIFICATION', 'notification', id, '', ip);
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Announcements CRUD
          if (pathname === '/api/admin/announcements' && method === 'POST') {
            const body = await readJsonBody(req);
            const title = cleanText(body?.title, 260);
            const titleHi = cleanText(body?.titleHi, 280);
            const badge = cleanText(body?.badge, 24) || 'UPDATE';
            const linkUrl = body?.linkUrl ? sanitizeUrl(body.linkUrl) : '';
            const status = body?.status === 'Expired' ? 'Expired' : 'Active';
            const priority = Number.parseInt(body?.priority, 10) || 10;
            const publishedDate = cleanText(body?.publishedDate, 30) || new Date().toISOString().slice(0, 10);
            if (title.length < 5) { sendJson(res, 400, { error: 'Announcement text too short.' }); return; }
            const created = dbRepo.createAnnouncement({ title, titleHi, badge, linkUrl, status, priority, publishedDate });
            dbRepo.logAudit(session.admin_id, 'CREATE_ANNOUNCEMENT', 'announcement', created.id, title, ip);
            sendJson(res, 201, { ok: true, announcement: created });
            return;
          }

          const annMatch = /^\/api\/admin\/announcements\/(\d+)$/.exec(pathname);
          if (annMatch) {
            const id = Number.parseInt(annMatch[1], 10);
            if (method === 'PUT') {
              const body = await readJsonBody(req);
              const title = cleanText(body?.title, 260);
              const titleHi = cleanText(body?.titleHi, 280);
              const badge = cleanText(body?.badge, 24) || 'UPDATE';
              const linkUrl = body?.linkUrl ? sanitizeUrl(body.linkUrl) : '';
              const status = body?.status === 'Expired' ? 'Expired' : 'Active';
              const priority = Number.parseInt(body?.priority, 10) || 10;
              const publishedDate = cleanText(body?.publishedDate, 30) || new Date().toISOString().slice(0, 10);
              const updated = dbRepo.updateAnnouncement(id, { title, titleHi, badge, linkUrl, status, priority, publishedDate });
              if (!updated) { sendJson(res, 404, { error: 'Not found' }); return; }
              sendJson(res, 200, { ok: true, announcement: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!dbRepo.deleteAnnouncement(id)) { sendJson(res, 404, { error: 'Not found' }); return; }
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Inquiries Management (New, Pending, In Progress, Completed, Rejected)
          const inqMatch = /^\/api\/admin\/inquiries\/(\d+)$/.exec(pathname);
          if (inqMatch) {
            const id = Number.parseInt(inqMatch[1], 10);
            if (method === 'PATCH') {
              const body = await readJsonBody(req);
              const status = cleanText(body?.status, 30);
              if (!['New', 'Pending', 'In Progress', 'Completed', 'Rejected'].includes(status)) {
                sendJson(res, 400, { error: 'Status must be New, Pending, In Progress, Completed, or Rejected.' });
                return;
              }
              const updated = dbRepo.updateInquiry(id, { status, adminNotes: cleanText(body?.adminNotes, 500) });
              if (!updated) { sendJson(res, 404, { error: 'Inquiry not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'UPDATE_INQUIRY', 'inquiry', id, status, ip);
              sendJson(res, 200, { ok: true, inquiry: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!hasRole(session.role, [ROLES.SUPER_ADMIN])) {
                sendJson(res, 403, { error: 'Super Admin role required to delete inquiries.' });
                return;
              }
              if (!dbRepo.deleteInquiry(id)) { sendJson(res, 404, { error: 'Inquiry not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'DELETE_INQUIRY', 'inquiry', id, '', ip);
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Gallery CRUD
          if (pathname === '/api/admin/gallery' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const v = validateGalleryPayload(await readJsonBody(req));
            if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
            const created = dbRepo.createGalleryItem(v.data);
            dbRepo.logAudit(session.admin_id, 'CREATE_GALLERY', 'gallery', created.id, created.title, ip);
            sendJson(res, 201, { ok: true, item: created });
            return;
          }

          const galleryMatch = /^\/api\/admin\/gallery\/(\d+)$/.exec(pathname);
          if (galleryMatch) {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const id = Number.parseInt(galleryMatch[1], 10);
            if (method === 'PUT') {
              const v = validateGalleryPayload(await readJsonBody(req));
              if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
              const updated = dbRepo.updateGalleryItem(id, v.data);
              if (!updated) { sendJson(res, 404, { error: 'Gallery item not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'UPDATE_GALLERY', 'gallery', id, updated.title, ip);
              sendJson(res, 200, { ok: true, item: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!dbRepo.deleteGalleryItem(id)) { sendJson(res, 404, { error: 'Gallery item not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'DELETE_GALLERY', 'gallery', id, '', ip);
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Social Media Links Plugin CRUD
          if (pathname === '/api/admin/social-links' && method === 'POST') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const v = validateSocialLinkPayload(await readJsonBody(req));
            if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
            const created = dbRepo.createSocialLink(v.data);
            dbRepo.logAudit(session.admin_id, 'CREATE_SOCIAL_LINK', 'social_link', created.id, created.platformName, ip);
            sendJson(res, 201, { ok: true, socialLink: created });
            return;
          }

          const socialMatch = /^\/api\/admin\/social-links\/(\d+)$/.exec(pathname);
          if (socialMatch) {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN, ROLES.EDITOR])) {
              sendJson(res, 403, { error: 'Editor role required.' });
              return;
            }
            const id = Number.parseInt(socialMatch[1], 10);
            if (method === 'PUT') {
              const v = validateSocialLinkPayload(await readJsonBody(req));
              if (!v.valid) { sendJson(res, 400, { error: v.errors[0] }); return; }
              const updated = dbRepo.updateSocialLink(id, v.data);
              if (!updated) { sendJson(res, 404, { error: 'Social link not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'UPDATE_SOCIAL_LINK', 'social_link', id, updated.platformName, ip);
              sendJson(res, 200, { ok: true, socialLink: updated });
              return;
            }
            if (method === 'DELETE') {
              if (!dbRepo.deleteSocialLink(id)) { sendJson(res, 404, { error: 'Social link not found' }); return; }
              dbRepo.logAudit(session.admin_id, 'DELETE_SOCIAL_LINK', 'social_link', id, '', ip);
              sendJson(res, 200, { ok: true });
              return;
            }
          }

          // Settings (Super Admin Only)
          if (pathname === '/api/admin/settings' && method === 'PUT') {
            if (!hasRole(session.role, [ROLES.SUPER_ADMIN])) {
              sendJson(res, 403, { error: 'Super Admin role required to modify Website Settings.' });
              return;
            }
            const body = await readJsonBody(req);
            const saved = dbRepo.updateSettings(body || {});
            dbRepo.logAudit(session.admin_id, 'UPDATE_SETTINGS', 'settings', 'site_settings', 'Settings saved', ip);
            sendJson(res, 200, { ok: true, settings: saved });
            return;
          }
        }

        sendJson(res, 404, { error: 'API route not found.' });
        return;
      }

      // ================== UPLOADED IMAGE STATIC ROUTE ==================
      if (pathname.startsWith('/uploads/images/') && (method === 'GET' || method === 'HEAD')) {
        const requested = pathname.slice('/uploads/images/'.length);
        if (!/^[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(requested)) {
          setSecurityHeaders(res);
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Invalid image filename');
          return;
        }
        const safePath = path.resolve(CONFIG.imageUploadDir, requested);
        const imageRoot = path.resolve(CONFIG.imageUploadDir);
        if (!safePath.startsWith(imageRoot + path.sep)) {
          setSecurityHeaders(res);
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }
        serveStaticFile(req, res, safePath, false);
        return;
      }

      // ================== UPLOADED PDF STATIC ROUTE ==================
      if (pathname.startsWith('/uploads/pdfs/') && method === 'GET') {
        const requested = pathname.slice('/uploads/pdfs/'.length);
        if (!/^[a-zA-Z0-9._-]+\.pdf$/.test(requested)) {
          setSecurityHeaders(res);
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Invalid PDF filename');
          return;
        }
        const safePath = path.resolve(CONFIG.uploadDir, requested);
        const uploadRoot = path.resolve(CONFIG.uploadDir);
        if (!safePath.startsWith(uploadRoot + path.sep)) {
          setSecurityHeaders(res);
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }
        serveStaticFile(req, res, safePath, true);
        return;
      }

      // ================== EXPLICIT PUBLIC STATIC FILE SERVING ==================
      if (method !== 'GET' && method !== 'HEAD') {
        setSecurityHeaders(res);
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const decoded = decodeURIComponent(pathname);
      const allowedRel = isAllowedPublicPath(decoded);
      if (!allowedRel) {
        setSecurityHeaders(res);
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const targetFile = path.resolve(CONFIG.rootDir, allowedRel);
      const rootResolved = path.resolve(CONFIG.rootDir);
      if (!targetFile.startsWith(rootResolved + path.sep)) {
        setSecurityHeaders(res);
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      serveStaticFile(req, res, targetFile, false);
    } catch (err) {
      const code = err?.statusCode || 500;
      const msg = code >= 500 ? 'Internal server error' : err.message;
      if (code >= 500) console.error('[SERVER ERROR]', err);
      sendJson(res, code, { error: msg });
    }
  });

  server.on('close', () => {
    if (updateIntervalHandle) clearInterval(updateIntervalHandle);
  });

  return server;
}

const currentFile = path.resolve(fileURLToPath(import.meta.url));
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isMain = Boolean(
  entryFile &&
    (process.platform === 'win32'
      ? entryFile.toLowerCase() === currentFile.toLowerCase()
      : entryFile === currentFile)
);
if (isMain) {
  const server = createAppServer({ enableScheduler: true });
  server.listen(CONFIG.port, CONFIG.host, () => {
    console.log(`\n==================================================================`);
    console.log(`  Kripyansh Cyber Hub & Stationary — Production Portal Running`);
    console.log(`  Public Portal  : http://${CONFIG.host}:${CONFIG.port}/index.html`);
    console.log(`  Admin Login    : http://${CONFIG.host}:${CONFIG.port}/admin/index.html`);
    console.log(`  WhatsApp Desk  : 8178054916 | Phone: 9643992254`);
    console.log(`==================================================================\n`);
  });
}
