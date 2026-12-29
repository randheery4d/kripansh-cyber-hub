import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const CONFIG = {
  rootDir: ROOT_DIR,
  dataDir: path.join(ROOT_DIR, 'data'),
  dbPath: process.env.DB_PATH || path.join(ROOT_DIR, 'data', 'kripansh.db'),
  uploadDir: path.join(ROOT_DIR, 'data', 'uploads', 'pdfs'),
  imageUploadDir: path.join(ROOT_DIR, 'data', 'uploads', 'images'),
  bootstrapCredsPath: path.join(ROOT_DIR, 'data', '.admin-bootstrap.txt'),
  port: Number.parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1'),
  sessionCookieName: 'kripansh_sid',
  sessionTtlMs: 8 * 60 * 60 * 1000,
  autoUpdateMinutes: Number.parseInt(process.env.AUTO_UPDATE_INTERVAL_MINUTES || '360', 10),
  maxJsonBytes: 512 * 1024,
  maxPdfBytes: 5 * 1024 * 1024,
  maxImageBytes: 5 * 1024 * 1024,
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  business: {
    nameHindi: 'कृपयंश Cyber Hub & Stationary',
    nameEnglish: 'Kripyansh Cyber Hub & Stationary',
    director: 'Randheer Suman',
    address: 'Amapatti, Darbhanga, Bihar, India – 846009',
    phones: ['9643992254', '8178054916'],
    whatsapp: '8178054916',
    email: '1rksuman2@gmail.com',
    hours: 'Monday to Sunday: 9:00 AM – 9:00 PM'
  }
};
