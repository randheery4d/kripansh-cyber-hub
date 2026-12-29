import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG } from './config.js';
import { hashPassword, hashToken, generateToken, ROLES } from './auth.js';
import {
  SEED_SERVICES,
  SEED_NOTIFICATIONS,
  SEED_ANNOUNCEMENTS,
  SEED_UPDATE_SOURCES,
  SEED_SETTINGS,
  SEED_GALLERY,
  SEED_SOCIAL_LINKS
} from './seedData.js';

let dbInstance = null;

function nowIso() {
  return new Date().toISOString();
}

function todayIstDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function parseJsonSafe(str, fallback = []) {
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function getDb() {
  if (!dbInstance) {
    initDatabase();
  }
  return dbInstance;
}

export function initDatabase(customDbPath) {
  const targetDbPath = customDbPath || CONFIG.dbPath;
  fs.mkdirSync(path.dirname(targetDbPath), { recursive: true });
  fs.mkdirSync(CONFIG.uploadDir, { recursive: true });
  fs.mkdirSync(CONFIG.imageUploadDir, { recursive: true });

  const db = new DatabaseSync(targetDbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      admin_id INTEGER NOT NULL,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      category_code TEXT NOT NULL,
      category_name TEXT NOT NULL,
      title TEXT NOT NULL,
      title_hi TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'file-text',
      short_desc TEXT NOT NULL,
      required_docs_json TEXT NOT NULL DEFAULT '[]',
      eligibility TEXT NOT NULL DEFAULT '',
      process_steps_json TEXT NOT NULL DEFAULT '[]',
      official_url TEXT NOT NULL DEFAULT '',
      official_portal_name TEXT NOT NULL DEFAULT '',
      govt_fee TEXT NOT NULL DEFAULT '',
      center_charge TEXT NOT NULL DEFAULT '',
      turnaround_time TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_services_cat ON services(category_code, status);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section_type TEXT NOT NULL,
      sub_category TEXT NOT NULL,
      title TEXT NOT NULL,
      title_hi TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL,
      advt_number TEXT NOT NULL DEFAULT '',
      recruitment_type TEXT NOT NULL DEFAULT '',
      state_name TEXT NOT NULL DEFAULT 'Bihar / All India',
      course_or_level TEXT NOT NULL DEFAULT '',
      session_year TEXT NOT NULL DEFAULT '',
      vacancies TEXT NOT NULL DEFAULT '',
      qualification TEXT NOT NULL DEFAULT '',
      age_limit TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL DEFAULT '',
      last_date TEXT NOT NULL DEFAULT '',
      exam_or_result_date TEXT NOT NULL DEFAULT '',
      application_fee TEXT NOT NULL DEFAULT '',
      selection_process TEXT NOT NULL DEFAULT '',
      eligibility TEXT NOT NULL DEFAULT '',
      required_docs_json TEXT NOT NULL DEFAULT '[]',
      instructions TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      approval_status TEXT NOT NULL DEFAULT 'Published',
      official_apply_url TEXT NOT NULL DEFAULT '',
      notification_pdf_url TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL DEFAULT '',
      published_date TEXT NOT NULL,
      last_verified_date TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_pub ON notifications(approval_status, section_type, status);

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_hi TEXT NOT NULL DEFAULT '',
      badge TEXT NOT NULL DEFAULT 'UPDATE',
      link_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      priority INTEGER NOT NULL DEFAULT 10,
      published_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      service_category TEXT NOT NULL,
      service_required TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '',
      preferred_contact_method TEXT NOT NULL DEFAULT 'WhatsApp',
      inquiry_type TEXT NOT NULL DEFAULT 'service_inquiry',
      status TEXT NOT NULL DEFAULT 'New',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status, created_at);

    CREATE TABLE IF NOT EXISTS update_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      portal_url TEXT NOT NULL,
      feed_url TEXT NOT NULL DEFAULT '',
      feed_type TEXT NOT NULL DEFAULT 'manual_portal',
      target_section TEXT NOT NULL DEFAULT 'job',
      supports_auto INTEGER NOT NULL DEFAULT 0,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      last_checked_at TEXT,
      last_status TEXT NOT NULL DEFAULT 'Ready',
      last_items_found INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_hi TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Digital Center',
      caption TEXT NOT NULL DEFAULT '',
      caption_hi TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gallery_status ON gallery_items(status, sort_order);

    CREATE TABLE IF NOT EXISTS social_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform_name TEXT NOT NULL,
      platform_key TEXT NOT NULL DEFAULT 'website',
      handle_text TEXT NOT NULL DEFAULT '',
      profile_url TEXT NOT NULL DEFAULT '',
      badge_color TEXT NOT NULL DEFAULT '#0D6EFD',
      sort_order INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_social_active ON social_links(is_active, sort_order);
  `);

  dbInstance = db;
  seedInitialAdmin(db, customDbPath);
  seedInitialContent(db);
  return db;
}

function seedInitialAdmin(db, customDbPath) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get();
  if (existing.cnt > 0) return;

  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  const envPassword = process.env.ADMIN_PASSWORD;
  const generatedPassword = !envPassword
    ? `Kch@${crypto.randomBytes(8).toString('hex')}`
    : envPassword;

  const mustChange = envPassword ? 0 : 1;
  const passwordHash = hashPassword(generatedPassword);

  db.prepare(
    `INSERT INTO admins (username, display_name, password_hash, role, is_active, must_change_password, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(username, 'Randheer Suman (Director)', passwordHash, ROLES.SUPER_ADMIN, mustChange, nowIso());

  if (!customDbPath && !envPassword) {
    const note = [
      'Kripyansh Cyber Hub & Stationary — One-Time Initial Admin Credentials',
      '=====================================================================',
      `Username: ${username}`,
      `Role: ${ROLES.SUPER_ADMIN}`,
      `Initial Password: ${generatedPassword}`,
      '',
      'IMPORTANT SECURITY INSTRUCTIONS:',
      '1. Sign in at /admin/index.html and immediately change your password in Settings.',
      '2. Delete data/.admin-bootstrap.txt after rotating your password.',
      '3. Never commit .admin-bootstrap.txt or data/*.db to version control.',
      ''
    ].join('\n');
    fs.writeFileSync(CONFIG.bootstrapCredsPath, note, { encoding: 'utf8', mode: 0o600 });
    console.log(
      `[AUTH] Initial super_admin "${username}" created. One-time credentials saved locally in ${CONFIG.bootstrapCredsPath}.`
    );
  }
}

function seedInitialContent(db) {
  const ts = nowIso();

  if (db.prepare('SELECT COUNT(*) AS c FROM services').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO services (
        slug, category_code, category_name, title, title_hi, icon_name, short_desc,
        required_docs_json, eligibility, process_steps_json,
        official_url, official_portal_name, govt_fee, center_charge, turnaround_time,
        is_featured, status, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?)
    `);

    SEED_SERVICES.forEach((svc, idx) => {
      const slug = `${slugify(`${svc.categoryCode}-${svc.title}`) || 'svc'}-${idx + 1}`;
      stmt.run(
        slug,
        svc.categoryCode,
        svc.categoryName,
        svc.title,
        svc.titleHi || '',
        svc.iconName || 'file-text',
        svc.shortDesc,
        JSON.stringify(svc.requiredDocs || []),
        svc.eligibility || '',
        JSON.stringify(svc.processSteps || []),
        svc.officialUrl || '',
        svc.officialPortalName || '',
        svc.govtFee || '',
        svc.centerCharge || '',
        svc.turnaroundTime || '',
        svc.isFeatured ? 1 : 0,
        idx + 1,
        ts
      );
    });
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM notifications').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO notifications (
        section_type, sub_category, title, title_hi, department, advt_number,
        recruitment_type, state_name, course_or_level, session_year, vacancies,
        qualification, age_limit, start_date, last_date, exam_or_result_date,
        application_fee, selection_process, eligibility, required_docs_json,
        instructions, status, approval_status, official_apply_url, notification_pdf_url,
        source_url, source_name, published_date, last_verified_date, is_featured,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of SEED_NOTIFICATIONS) {
      stmt.run(
        item.sectionType,
        item.subCategory,
        item.title,
        item.titleHi || '',
        item.department,
        item.advtNumber || '',
        item.recruitmentType || '',
        item.state_name || item.stateName || 'Bihar / All India',
        item.courseOrLevel || '',
        item.sessionYear || '',
        item.vacancies || '',
        item.qualification || '',
        item.ageLimit || '',
        item.startDate || '',
        item.lastDate || '',
        item.examOrResultDate || '',
        item.applicationFee || '',
        item.selectionProcess || '',
        item.eligibility || '',
        JSON.stringify(item.requiredDocs || []),
        item.instructions || '',
        item.status || 'Active',
        item.approvalStatus || 'Published',
        item.officialApplyUrl || '',
        item.notificationPdfUrl || '',
        item.sourceUrl || '',
        item.sourceName || '',
        item.publishedDate,
        item.lastVerifiedDate,
        item.isFeatured ? 1 : 0,
        ts,
        ts
      );
    }
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM announcements').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO announcements (title, title_hi, badge, link_url, status, priority, published_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ann of SEED_ANNOUNCEMENTS) {
      stmt.run(
        ann.title,
        ann.titleHi || '',
        ann.badge || 'UPDATE',
        ann.linkUrl || '',
        ann.status || 'Active',
        ann.priority || 10,
        ann.publishedDate,
        ts
      );
    }
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM update_sources').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO update_sources (name, domain, portal_url, feed_url, feed_type, target_section, supports_auto, is_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const src of SEED_UPDATE_SOURCES) {
      stmt.run(
        src.name,
        src.domain,
        src.portalUrl,
        src.feedUrl || '',
        src.feedType,
        src.targetSection,
        src.supportsAuto ? 1 : 0
      );
    }
  }

  const upsertSetting = db.prepare(`
    INSERT INTO site_settings (setting_key, setting_value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(setting_key) DO NOTHING
  `);
  for (const [key, val] of Object.entries(SEED_SETTINGS)) {
    upsertSetting.run(key, String(val), ts);
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM gallery_items').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO gallery_items (
        title, title_hi, category, caption, caption_hi, image_url, sort_order, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?)
    `);
    for (const item of SEED_GALLERY) {
      stmt.run(
        item.title,
        item.titleHi || '',
        item.category || 'Digital Center',
        item.caption || '',
        item.captionHi || '',
        item.imageUrl,
        item.sortOrder || 10,
        ts,
        ts
      );
    }
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM social_links').get().c === 0) {
    const stmt = db.prepare(`
      INSERT INTO social_links (
        platform_name, platform_key, handle_text, profile_url, badge_color, sort_order, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of SEED_SOCIAL_LINKS) {
      stmt.run(
        item.platformName,
        item.platformKey || 'custom',
        item.handleText || '',
        item.profileUrl || '',
        item.badgeColor || '#0D6EFD',
        item.sortOrder || 10,
        item.isActive ? 1 : 0,
        ts,
        ts
      );
    }
  }
}

function mapService(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    categoryCode: row.category_code,
    categoryName: row.category_name,
    title: row.title,
    titleHi: row.title_hi,
    iconName: row.icon_name,
    shortDesc: row.short_desc,
    requiredDocs: parseJsonSafe(row.required_docs_json, []),
    eligibility: row.eligibility,
    processSteps: parseJsonSafe(row.process_steps_json, []),
    officialUrl: row.official_url,
    officialPortalName: row.official_portal_name,
    govtFee: row.govt_fee,
    centerCharge: row.center_charge,
    turnaroundTime: row.turnaround_time,
    isFeatured: Boolean(row.is_featured),
    status: row.status,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at
  };
}

function mapNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    sectionType: row.section_type,
    subCategory: row.sub_category,
    title: row.title,
    titleHi: row.title_hi,
    department: row.department,
    advtNumber: row.advt_number,
    recruitmentType: row.recruitment_type,
    stateName: row.state_name,
    courseOrLevel: row.course_or_level,
    sessionYear: row.session_year,
    vacancies: row.vacancies,
    qualification: row.qualification,
    ageLimit: row.age_limit,
    startDate: row.start_date,
    lastDate: row.last_date,
    examOrResultDate: row.exam_or_result_date,
    applicationFee: row.application_fee,
    selectionProcess: row.selection_process,
    eligibility: row.eligibility,
    requiredDocs: parseJsonSafe(row.required_docs_json, []),
    instructions: row.instructions,
    status: row.status,
    approvalStatus: row.approval_status,
    officialApplyUrl: row.official_apply_url,
    notificationPdfUrl: row.notification_pdf_url,
    sourceUrl: row.source_url,
    sourceName: row.source_name,
    publishedDate: row.published_date,
    lastVerifiedDate: row.last_verified_date,
    isFeatured: Boolean(row.is_featured),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapAnnouncement(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    titleHi: row.title_hi,
    badge: row.badge,
    linkUrl: row.link_url,
    status: row.status,
    priority: row.priority,
    publishedDate: row.published_date,
    createdAt: row.created_at
  };
}

function mapInquiry(row) {
  if (!row) return null;
  return {
    id: row.id,
    referenceCode: row.reference_code,
    customerName: row.customer_name,
    mobile: row.mobile,
    email: row.email,
    serviceCategory: row.service_category,
    serviceRequired: row.service_required,
    message: row.message,
    preferredContactMethod: row.preferred_contact_method,
    inquiryType: row.inquiry_type,
    status: row.status,
    adminNotes: row.admin_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSource(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    portalUrl: row.portal_url,
    feedUrl: row.feed_url,
    feedType: row.feed_type,
    targetSection: row.target_section,
    supportsAuto: Boolean(row.supports_auto),
    isEnabled: Boolean(row.is_enabled),
    lastCheckedAt: row.last_checked_at,
    lastStatus: row.last_status,
    lastItemsFound: row.last_items_found
  };
}

function mapGalleryItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    titleHi: row.title_hi,
    category: row.category,
    caption: row.caption,
    captionHi: row.caption_hi,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSocialLink(row) {
  if (!row) return null;
  return {
    id: row.id,
    platformName: row.platform_name,
    platformKey: row.platform_key,
    handleText: row.handle_text,
    profileUrl: row.profile_url,
    badgeColor: row.badge_color,
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const dbRepo = {
  // ---------- Auth & RBAC ----------
  findAdminByUsername(username) {
    return getDb().prepare('SELECT * FROM admins WHERE username = ? AND is_active = 1').get(username);
  },

  findAdminById(id) {
    return getDb().prepare('SELECT * FROM admins WHERE id = ? AND is_active = 1').get(id);
  },

  listAdmins() {
    return getDb()
      .prepare('SELECT id, username, display_name, role, is_active, must_change_password, created_at, last_login_at FROM admins ORDER BY id ASC')
      .all();
  },

  createSession(adminId, ipAddress, userAgent) {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    const rawToken = generateToken(32);
    const tokenHash = hashToken(rawToken);
    const csrfToken = generateToken(24);
    const expiresAt = Date.now() + CONFIG.sessionTtlMs;
    const ts = nowIso();

    db.prepare(
      `INSERT INTO sessions (token_hash, admin_id, csrf_token, expires_at, created_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(tokenHash, adminId, csrfToken, expiresAt, ts, String(ipAddress || ''), String(userAgent || '').slice(0, 200));

    db.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').run(ts, adminId);
    return { rawToken, csrfToken, expiresAt };
  },

  findValidSession(rawToken) {
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const row = getDb()
      .prepare(
        `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
                a.id AS admin_id, a.username, a.display_name, a.role, a.must_change_password
         FROM sessions s
         JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND a.is_active = 1`
      )
      .get(tokenHash);
    if (!row) return null;
    if (row.expires_at < Date.now()) {
      getDb().prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
      return null;
    }
    return row;
  },

  deleteSessionByToken(rawToken) {
    if (!rawToken) return;
    getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
  },

  deleteAllAdminSessions(adminId) {
    getDb().prepare('DELETE FROM sessions WHERE admin_id = ?').run(adminId);
  },

  updateAdminPassword(adminId, newPassword) {
    getDb()
      .prepare('UPDATE admins SET password_hash = ?, must_change_password = 0 WHERE id = ?')
      .run(hashPassword(newPassword), adminId);
  },

  logAudit(adminId, action, targetType, targetId, details, ipAddress) {
    getDb()
      .prepare(
        `INSERT INTO audit_logs (admin_id, action, target_type, target_id, details, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(adminId ?? null, action, targetType, String(targetId ?? ''), String(details ?? '').slice(0, 500), String(ipAddress || ''), nowIso());
  },

  // ---------- Auto-Expiry Sweep ----------
  expirePastDeadlines() {
    const today = todayIstDate();
    const db = getDb();
    const candidates = db
      .prepare(
        `SELECT id, last_date, status FROM notifications
         WHERE section_type IN ('job', 'admission', 'scholarship')
           AND approval_status = 'Published'
           AND status IN ('Active', 'Application Open', 'Closing Soon')
           AND length(last_date) = 10`
      )
      .all();

    let updated = 0;
    const updStmt = db.prepare('UPDATE notifications SET status = ?, updated_at = ? WHERE id = ?');
    for (const row of candidates) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(row.last_date) && row.last_date < today) {
        updStmt.run('Expired', nowIso(), row.id);
        updated += 1;
      }
    }
    return updated;
  },

  // ---------- Services ----------
  listServices({ includeInactive = false, category = '', query = '' } = {}) {
    const clauses = [];
    const params = [];
    if (!includeInactive) clauses.push(`status = 'Active'`);
    if (category && category !== 'ALL') {
      clauses.push('category_code = ?');
      params.push(category.toUpperCase());
    }
    if (query) {
      const q = `%${query.toLowerCase()}%`;
      clauses.push('(LOWER(title) LIKE ? OR LOWER(title_hi) LIKE ? OR LOWER(short_desc) LIKE ? OR LOWER(category_name) LIKE ?)');
      params.push(q, q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return getDb()
      .prepare(`SELECT * FROM services ${where} ORDER BY category_code ASC, sort_order ASC, id ASC`)
      .all(...params)
      .map(mapService);
  },

  createService(data) {
    const db = getDb();
    const ts = nowIso();
    const slug = `${slugify(`${data.categoryCode}-${data.title}`) || 'svc'}-${Date.now().toString(36)}`;
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').get().m;
    const res = db
      .prepare(
        `INSERT INTO services (
          slug, category_code, category_name, title, title_hi, icon_name, short_desc,
          required_docs_json, eligibility, process_steps_json,
          official_url, official_portal_name, govt_fee, center_charge, turnaround_time,
          is_featured, status, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        data.categoryCode,
        data.categoryName,
        data.title,
        data.titleHi,
        data.iconName,
        data.shortDesc,
        JSON.stringify(data.requiredDocs),
        data.eligibility,
        JSON.stringify(data.processSteps),
        data.officialUrl,
        data.officialPortalName,
        data.govtFee,
        data.centerCharge,
        data.turnaroundTime,
        data.isFeatured,
        data.status,
        maxOrder + 1,
        ts
      );
    return mapService(db.prepare('SELECT * FROM services WHERE id = ?').get(res.lastInsertRowid));
  },

  updateService(id, data) {
    const db = getDb();
    const res = db
      .prepare(
        `UPDATE services SET
          category_code = ?, category_name = ?, title = ?, title_hi = ?, icon_name = ?, short_desc = ?,
          required_docs_json = ?, eligibility = ?, process_steps_json = ?,
          official_url = ?, official_portal_name = ?, govt_fee = ?, center_charge = ?, turnaround_time = ?,
          is_featured = ?, status = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        data.categoryCode,
        data.categoryName,
        data.title,
        data.titleHi,
        data.iconName,
        data.shortDesc,
        JSON.stringify(data.requiredDocs),
        data.eligibility,
        JSON.stringify(data.processSteps),
        data.officialUrl,
        data.officialPortalName,
        data.govtFee,
        data.centerCharge,
        data.turnaroundTime,
        data.isFeatured,
        data.status,
        nowIso(),
        id
      );
    if (res.changes === 0) return null;
    return mapService(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
  },

  deleteService(id) {
    return getDb().prepare('DELETE FROM services WHERE id = ?').run(id).changes > 0;
  },

  // ---------- Notifications ----------
  listNotifications({ sectionType = '', approvalStatus = 'Published', status = '', query = '' } = {}) {
    this.expirePastDeadlines();
    const clauses = [];
    const params = [];
    if (approvalStatus && approvalStatus !== 'ALL') {
      clauses.push('approval_status = ?');
      params.push(approvalStatus);
    }
    if (sectionType && sectionType !== 'ALL') {
      if (sectionType === 'results_hub') {
        clauses.push(`section_type IN ('result', 'admit_card', 'answer_key', 'cutoff', 'exam_notice')`);
      } else if (sectionType === 'education_hub') {
        clauses.push(`section_type IN ('admission', 'lnmu_update', 'university_update')`);
      } else {
        clauses.push('section_type = ?');
        params.push(sectionType);
      }
    }
    if (status && status !== 'All') {
      clauses.push('status = ?');
      params.push(status);
    }
    if (query) {
      const q = `%${query.toLowerCase()}%`;
      clauses.push('(LOWER(title) LIKE ? OR LOWER(title_hi) LIKE ? OR LOWER(department) LIKE ? OR LOWER(advt_number) LIKE ? OR LOWER(qualification) LIKE ?)');
      params.push(q, q, q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return getDb()
      .prepare(`SELECT * FROM notifications ${where} ORDER BY is_featured DESC, published_date DESC, id DESC`)
      .all(...params)
      .map(mapNotification);
  },

  findDuplicateNotification(sourceUrl, title) {
    return getDb()
      .prepare("SELECT id FROM notifications WHERE LOWER(title) = LOWER(?) OR (source_url != '' AND source_url = ?)")
      .get(String(title || '').trim(), String(sourceUrl || '').trim());
  },

  createNotification(data) {
    const db = getDb();
    const ts = nowIso();
    const res = db
      .prepare(
        `INSERT INTO notifications (
          section_type, sub_category, title, title_hi, department, advt_number,
          recruitment_type, state_name, course_or_level, session_year, vacancies,
          qualification, age_limit, start_date, last_date, exam_or_result_date,
          application_fee, selection_process, eligibility, required_docs_json,
          instructions, status, approval_status, official_apply_url, notification_pdf_url,
          source_url, source_name, published_date, last_verified_date, is_featured,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.sectionType,
        data.subCategory,
        data.title,
        data.titleHi || '',
        data.department,
        data.advtNumber || '',
        data.recruitmentType || '',
        data.stateName || 'Bihar / All India',
        data.courseOrLevel || '',
        data.sessionYear || '',
        data.vacancies || '',
        data.qualification || '',
        data.ageLimit || '',
        data.startDate || '',
        data.lastDate || '',
        data.examOrResultDate || '',
        data.applicationFee || '',
        data.selectionProcess || '',
        data.eligibility || '',
        JSON.stringify(data.requiredDocs || []),
        data.instructions || '',
        data.status || 'Active',
        data.approvalStatus || 'Published',
        data.officialApplyUrl || '',
        data.notificationPdfUrl || '',
        data.sourceUrl || '',
        data.sourceName || '',
        data.publishedDate,
        data.lastVerifiedDate,
        data.isFeatured ? 1 : 0,
        ts,
        ts
      );
    return mapNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(res.lastInsertRowid));
  },

  updateNotification(id, data) {
    const db = getDb();
    const res = db
      .prepare(
        `UPDATE notifications SET
          section_type = ?, sub_category = ?, title = ?, title_hi = ?, department = ?, advt_number = ?,
          recruitment_type = ?, state_name = ?, course_or_level = ?, session_year = ?, vacancies = ?,
          qualification = ?, age_limit = ?, start_date = ?, last_date = ?, exam_or_result_date = ?,
          application_fee = ?, selection_process = ?, eligibility = ?, required_docs_json = ?,
          instructions = ?, status = ?, approval_status = ?, official_apply_url = ?, notification_pdf_url = ?,
          source_url = ?, source_name = ?, published_date = ?, last_verified_date = ?,
          is_featured = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        data.sectionType,
        data.subCategory,
        data.title,
        data.titleHi || '',
        data.department,
        data.advtNumber || '',
        data.recruitmentType || '',
        data.stateName || 'Bihar / All India',
        data.courseOrLevel || '',
        data.sessionYear || '',
        data.vacancies || '',
        data.qualification || '',
        data.ageLimit || '',
        data.startDate || '',
        data.lastDate || '',
        data.examOrResultDate || '',
        data.applicationFee || '',
        data.selectionProcess || '',
        data.eligibility || '',
        JSON.stringify(data.requiredDocs || []),
        data.instructions || '',
        data.status || 'Active',
        data.approvalStatus || 'Published',
        data.officialApplyUrl || '',
        data.notificationPdfUrl || '',
        data.sourceUrl || '',
        data.sourceName || '',
        data.publishedDate,
        data.lastVerifiedDate,
        data.isFeatured ? 1 : 0,
        nowIso(),
        id
      );
    if (res.changes === 0) return null;
    return mapNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(id));
  },

  updateNotificationApproval(id, { approvalStatus, status }) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
    if (!existing) return null;
    const nextApproval = approvalStatus || existing.approval_status;
    const nextStatus = status || existing.status;
    db.prepare('UPDATE notifications SET approval_status = ?, status = ?, updated_at = ?, last_verified_date = ? WHERE id = ?').run(
      nextApproval,
      nextStatus,
      nowIso(),
      todayIstDate(),
      id
    );
    return mapNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(id));
  },

  deleteNotification(id) {
    return getDb().prepare('DELETE FROM notifications WHERE id = ?').run(id).changes > 0;
  },

  // ---------- Announcements ----------
  listAnnouncements({ includeExpired = false } = {}) {
    const where = includeExpired ? '' : `WHERE status = 'Active'`;
    return getDb()
      .prepare(`SELECT * FROM announcements ${where} ORDER BY priority ASC, id DESC`)
      .all()
      .map(mapAnnouncement);
  },

  createAnnouncement(data) {
    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO announcements (title, title_hi, badge, link_url, status, priority, published_date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(data.title, data.titleHi || '', data.badge, data.linkUrl, data.status, data.priority, data.publishedDate, nowIso());
    return mapAnnouncement(db.prepare('SELECT * FROM announcements WHERE id = ?').get(res.lastInsertRowid));
  },

  updateAnnouncement(id, data) {
    const db = getDb();
    const res = db
      .prepare(
        `UPDATE announcements SET title = ?, title_hi = ?, badge = ?, link_url = ?, status = ?, priority = ?, published_date = ?
         WHERE id = ?`
      )
      .run(data.title, data.titleHi || '', data.badge, data.linkUrl, data.status, data.priority, data.publishedDate, id);
    if (res.changes === 0) return null;
    return mapAnnouncement(db.prepare('SELECT * FROM announcements WHERE id = ?').get(id));
  },

  deleteAnnouncement(id) {
    return getDb().prepare('DELETE FROM announcements WHERE id = ?').run(id).changes > 0;
  },

  // ---------- Inquiries ----------
  createInquiry(data) {
    const db = getDb();
    const ts = nowIso();
    const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
    const stamp = ts.slice(2, 10).replace(/-/g, '');
    const referenceCode = `KCH-${stamp}-${rand}`;
    const res = db
      .prepare(
        `INSERT INTO inquiries (
          reference_code, customer_name, mobile, email, service_category,
          service_required, message, preferred_contact_method, inquiry_type, status, admin_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', '', ?, ?)`
      )
      .run(
        referenceCode,
        data.customerName,
        data.mobile,
        data.email,
        data.serviceCategory,
        data.serviceRequired,
        data.message,
        data.preferredContactMethod || 'WhatsApp',
        data.inquiryType,
        ts,
        ts
      );
    return mapInquiry(db.prepare('SELECT * FROM inquiries WHERE id = ?').get(res.lastInsertRowid));
  },

  listInquiries({ status = 'All' } = {}) {
    const where = status && status !== 'All' ? 'WHERE status = ?' : '';
    const params = status && status !== 'All' ? [status] : [];
    return getDb()
      .prepare(`SELECT * FROM inquiries ${where} ORDER BY id DESC`)
      .all(...params)
      .map(mapInquiry);
  },

  updateInquiry(id, { status, adminNotes }) {
    const db = getDb();
    const res = db
      .prepare('UPDATE inquiries SET status = ?, admin_notes = ?, updated_at = ? WHERE id = ?')
      .run(status, adminNotes ?? '', nowIso(), id);
    if (res.changes === 0) return null;
    return mapInquiry(db.prepare('SELECT * FROM inquiries WHERE id = ?').get(id));
  },

  deleteInquiry(id) {
    return getDb().prepare('DELETE FROM inquiries WHERE id = ?').run(id).changes > 0;
  },

  // ---------- Update Sources ----------
  listUpdateSources() {
    return getDb().prepare('SELECT * FROM update_sources ORDER BY supports_auto DESC, id ASC').all().map(mapSource);
  },

  markSourceChecked(id, { status, itemsFound }) {
    getDb()
      .prepare('UPDATE update_sources SET last_checked_at = ?, last_status = ?, last_items_found = ? WHERE id = ?')
      .run(nowIso(), status, itemsFound ?? 0, id);
  },

  createUpdateSource(data) {
    const db = getDb();
    const res = db
      .prepare(
        `INSERT INTO update_sources (name, domain, portal_url, feed_url, feed_type, target_section, supports_auto, is_enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        data.name,
        data.domain,
        data.portalUrl,
        data.feedUrl || '',
        data.feedType || 'manual_portal',
        data.targetSection || 'job',
        data.supportsAuto ? 1 : 0
      );
    return mapSource(db.prepare('SELECT * FROM update_sources WHERE id = ?').get(res.lastInsertRowid));
  },

  // ---------- Site Settings ----------
  getSettings() {
    const rows = getDb().prepare('SELECT setting_key, setting_value FROM site_settings').all();
    const map = {};
    for (const r of rows) map[r.setting_key] = r.setting_value;
    return map;
  },

  updateSettings(entries) {
    const db = getDb();
    const ts = nowIso();
    const stmt = db.prepare(`
      INSERT INTO site_settings (setting_key, setting_value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at
    `);
    for (const [k, v] of Object.entries(entries)) {
      stmt.run(String(k).slice(0, 60), String(v ?? '').slice(0, 500), ts);
    }
    return this.getSettings();
  },

  // ---------- Dashboard Stats ----------
  getAdminStats() {
    this.expirePastDeadlines();
    const db = getDb();
    return {
      totalJobs: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE section_type = 'job'`).get().c,
      activeJobs: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE section_type = 'job' AND approval_status = 'Published' AND status NOT IN ('Expired','Application Closed')`).get().c,
      newAdmissions: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE section_type IN ('admission','lnmu_update','university_update') AND approval_status = 'Published'`).get().c,
      latestResults: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE section_type IN ('result','admit_card','answer_key','cutoff') AND approval_status = 'Published'`).get().c,
      scholarshipUpdates: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE section_type IN ('scholarship','scheme') AND approval_status = 'Published'`).get().c,
      pendingApprovals: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE approval_status = 'Pending Review'`).get().c,
      expiredCount: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE status IN ('Expired','Application Closed')`).get().c,
      totalInquiries: db.prepare(`SELECT COUNT(*) AS c FROM inquiries`).get().c,
      newInquiries: db.prepare(`SELECT COUNT(*) AS c FROM inquiries WHERE status IN ('New','Pending')`).get().c,
      publishedNotifications: db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE approval_status = 'Published'`).get().c,
      activeServices: db.prepare(`SELECT COUNT(*) AS c FROM services WHERE status = 'Active'`).get().c,
      activeAnnouncements: db.prepare(`SELECT COUNT(*) AS c FROM announcements WHERE status = 'Active'`).get().c,
      galleryCount: db.prepare(`SELECT COUNT(*) AS c FROM gallery_items WHERE status = 'Active'`).get().c,
      socialCount: db.prepare(`SELECT COUNT(*) AS c FROM social_links WHERE is_active = 1`).get().c
    };
  },

  // ---------- Gallery ----------
  listGallery({ includeInactive = false, category = '' } = {}) {
    const db = getDb();
    const clauses = [];
    const params = [];
    if (!includeInactive) {
      clauses.push(`status = 'Active'`);
    }
    if (category) {
      clauses.push('category = ?');
      params.push(category);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return db
      .prepare(`SELECT * FROM gallery_items ${where} ORDER BY sort_order ASC, id DESC`)
      .all(...params)
      .map(mapGalleryItem);
  },

  createGalleryItem(data) {
    const db = getDb();
    const ts = nowIso();
    const res = db
      .prepare(`
        INSERT INTO gallery_items (
          title, title_hi, category, caption, caption_hi, image_url, sort_order, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        data.title,
        data.titleHi || '',
        data.category || 'Digital Center',
        data.caption || '',
        data.captionHi || '',
        data.imageUrl,
        Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 10,
        data.status || 'Active',
        ts,
        ts
      );
    return mapGalleryItem(db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(res.lastInsertRowid));
  },

  updateGalleryItem(id, data) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(id);
    if (!existing) return null;
    const ts = nowIso();
    db.prepare(`
      UPDATE gallery_items SET
        title = ?, title_hi = ?, category = ?, caption = ?, caption_hi = ?,
        image_url = ?, sort_order = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      data.title ?? existing.title,
      data.titleHi ?? existing.title_hi,
      data.category ?? existing.category,
      data.caption ?? existing.caption,
      data.captionHi ?? existing.caption_hi,
      data.imageUrl ?? existing.image_url,
      Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : existing.sort_order,
      data.status ?? existing.status,
      ts,
      id
    );
    return mapGalleryItem(db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(id));
  },

  deleteGalleryItem(id) {
    return getDb().prepare('DELETE FROM gallery_items WHERE id = ?').run(id).changes > 0;
  },

  // ---------- Social Media Links Plugin ----------
  listSocialLinks({ includeInactive = false } = {}) {
    const where = includeInactive ? '' : `WHERE is_active = 1 AND profile_url <> ''`;
    return getDb()
      .prepare(`SELECT * FROM social_links ${where} ORDER BY sort_order ASC, id ASC`)
      .all()
      .map(mapSocialLink);
  },

  createSocialLink(data) {
    const db = getDb();
    const ts = nowIso();
    const res = db
      .prepare(`
        INSERT INTO social_links (
          platform_name, platform_key, handle_text, profile_url, badge_color, sort_order, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        data.platformName,
        data.platformKey || 'custom',
        data.handleText || '',
        data.profileUrl || '',
        data.badgeColor || '#0D6EFD',
        Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 10,
        data.isActive ? 1 : 0,
        ts,
        ts
      );
    return mapSocialLink(db.prepare('SELECT * FROM social_links WHERE id = ?').get(res.lastInsertRowid));
  },

  updateSocialLink(id, data) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM social_links WHERE id = ?').get(id);
    if (!existing) return null;
    const ts = nowIso();
    db.prepare(`
      UPDATE social_links SET
        platform_name = ?, platform_key = ?, handle_text = ?, profile_url = ?,
        badge_color = ?, sort_order = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      data.platformName ?? existing.platform_name,
      data.platformKey ?? existing.platform_key,
      data.handleText ?? existing.handle_text,
      data.profileUrl ?? existing.profile_url,
      data.badgeColor ?? existing.badge_color,
      Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : existing.sort_order,
      data.isActive !== undefined ? (data.isActive ? 1 : 0) : existing.is_active,
      ts,
      id
    );
    return mapSocialLink(db.prepare('SELECT * FROM social_links WHERE id = ?').get(id));
  },

  deleteSocialLink(id) {
    return getDb().prepare('DELETE FROM social_links WHERE id = ?').run(id).changes > 0;
  },

  listAuditLogs(limit = 40) {
    return getDb()
      .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?')
      .all(limit);
  }
};
