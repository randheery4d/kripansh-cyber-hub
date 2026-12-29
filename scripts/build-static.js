/**
 * Generates a static public JSON snapshot (assets/data/portal-snapshot.json)
 * from the verified database/seed dataset so public HTML pages work cleanly on
 * zero-backend static hosts like GitHub Pages and Netlify.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from '../backend/config.js';
import { initDatabase, dbRepo, getDb } from '../backend/db.js';

const OUT_PATH = path.join(CONFIG.rootDir, 'assets', 'data', 'portal-snapshot.json');
fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });

const tempSnapshotDb = path.join(CONFIG.dataDir, `snapshot-${Date.now()}.db`);
const prevEnvPass = process.env.ADMIN_PASSWORD;
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'SnapshotTempPass#2026!';

try {
  initDatabase(tempSnapshotDb);
  const payload = {
    generatedAt: new Date().toISOString(),
    business: CONFIG.business,
    settings: dbRepo.getSettings(),
    services: dbRepo.listServices({ includeInactive: false }),
    notifications: dbRepo.listNotifications({ approvalStatus: 'Published' }),
    announcements: dbRepo.listAnnouncements({ includeExpired: false }),
    gallery: dbRepo.listGallery({ includeInactive: false }),
    socialLinks: dbRepo.listSocialLinks({ includeInactive: false })
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `[STATIC BUILD] Wrote ${OUT_PATH} (${payload.services.length} services, ${payload.notifications.length} notifications, ${payload.gallery.length} gallery photos, ${payload.socialLinks.length} active social links).`
  );
} finally {
  if (prevEnvPass === undefined) delete process.env.ADMIN_PASSWORD;
  else process.env.ADMIN_PASSWORD = prevEnvPass;
  try {
    getDb().close();
  } catch {
    // ignore
  }
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${tempSnapshotDb}${suffix}`, { force: true });
    } catch {
      // ignore Windows lock delay
    }
  }
}
