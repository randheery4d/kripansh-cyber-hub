import { dbRepo } from '../db.js';
import { cleanText, sanitizeUrl } from '../validators.js';

const ALLOWLISTED_DOMAINS = [
  'gov.in',
  'nic.in',
  'ac.in',
  'edu.in',
  'bihar.gov.in',
  'lnmu.ac.in',
  'samarth.edu.in',
  'biharboardonline.com',
  'biharboardonline.org',
  'ibps.in',
  'npci.org.in',
  'proteantech.in',
  'utiitsl.com'
];

export function isAllowlistedDomain(urlString, { allowLocalhostTest = false } = {}) {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (allowLocalhostTest && (host === '127.0.0.1' || host === 'localhost')) {
      return true;
    }
    return ALLOWLISTED_DOMAINS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const m = re.exec(block);
  return m ? decodeXmlEntities(m[1]) : '';
}

function normalizeDateString(rawDate) {
  if (!rawDate) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return parsed.toISOString().slice(0, 10);
}

export function parseRssOrAtomFeed(xmlText, fallbackPortalUrl) {
  const items = [];
  const rssBlocks = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of rssBlocks) {
    const title = cleanText(extractTag(block, 'title'), 200);
    const link = sanitizeUrl(extractTag(block, 'link') || fallbackPortalUrl);
    const pubDate = normalizeDateString(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'));
    const description = cleanText(extractTag(block, 'description'), 600);
    if (title.length >= 6 && link) {
      items.push({ title, link, publishedDate: pubDate, summary: description });
    }
  }

  if (items.length === 0) {
    const atomBlocks = xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    for (const block of atomBlocks) {
      const title = cleanText(extractTag(block, 'title'), 200);
      const hrefMatch = /<link[^>]+href=["']([^"']+)["']/i.exec(block);
      const link = sanitizeUrl((hrefMatch ? hrefMatch[1] : '') || fallbackPortalUrl);
      const pubDate = normalizeDateString(extractTag(block, 'updated') || extractTag(block, 'published'));
      const summary = cleanText(extractTag(block, 'summary') || extractTag(block, 'content'), 600);
      if (title.length >= 6 && link) {
        items.push({ title, link, publishedDate: pubDate, summary });
      }
    }
  }

  return items.slice(0, 15);
}

/**
 * Executes an automatic update check across allowlisted official RSS / JSON API sources.
 * Never bypasses CAPTCHAs or anti-bot walls. New discoveries enter 'Pending Review'.
 */
export async function runAutomaticUpdateCycle({
  triggeredBy = 'scheduler',
  adminId = null,
  sourceId = null,
  allowLocalhostTest = false
} = {}) {
  const sources = dbRepo
    .listUpdateSources()
    .filter((s) => s.isEnabled && (sourceId === null || s.id === Number(sourceId)));

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const report = {
    startedAt: new Date().toISOString(),
    triggeredBy,
    sourcesChecked: 0,
    autoSourcesPolled: 0,
    pendingQueued: 0,
    duplicatesSkipped: 0,
    details: []
  };

  for (const src of sources) {
    report.sourcesChecked += 1;

    if (!src.supportsAuto || !src.feedUrl || src.feedType === 'manual_portal') {
      dbRepo.markSourceChecked(src.id, {
        status: 'Manual Check Portal (No open RSS/API)',
        itemsFound: 0
      });
      report.details.push({
        sourceId: src.id,
        name: src.name,
        mode: 'manual',
        status: 'Manual Check Portal (No open RSS/API)'
      });
      continue;
    }

    if (!isAllowlistedDomain(src.feedUrl, { allowLocalhostTest })) {
      dbRepo.markSourceChecked(src.id, {
        status: 'Blocked: Domain not in official allowlist',
        itemsFound: 0
      });
      report.details.push({
        sourceId: src.id,
        name: src.name,
        mode: 'blocked',
        status: 'Domain not in official allowlist'
      });
      continue;
    }

    report.autoSourcesPolled += 1;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const resp = await fetch(src.feedUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'KripyanshCyberHubBot/2.0 (+https://kripansh-cyber-hub.local; official-feed-reader)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml'
        },
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        const statusMsg = `HTTP ${resp.status} — Manual portal verification recommended`;
        dbRepo.markSourceChecked(src.id, { status: statusMsg, itemsFound: 0 });
        report.details.push({ sourceId: src.id, name: src.name, mode: 'auto', status: statusMsg });
        continue;
      }

      const rawText = await resp.text();
      if (/captcha|verify you are human|cloudflare|access denied/i.test(rawText.slice(0, 2000))) {
        const blockedMsg = 'Anti-bot/CAPTCHA gate detected — respected without bypass; verify manually';
        dbRepo.markSourceChecked(src.id, { status: blockedMsg, itemsFound: 0 });
        report.details.push({ sourceId: src.id, name: src.name, mode: 'manual_required', status: blockedMsg });
        continue;
      }

      let extracted = [];
      if (src.feedType === 'json_api') {
        const parsed = JSON.parse(rawText);
        const list = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
        extracted = list
          .map((item) => ({
            title: cleanText(String(item.title || ''), 200),
            link: sanitizeUrl(item.url || item.link || src.portalUrl),
            publishedDate: normalizeDateString(item.publishedDate || item.date),
            summary: cleanText(String(item.summary || item.description || ''), 600)
          }))
          .filter((i) => i.title.length >= 6 && i.link);
      } else {
        extracted = parseRssOrAtomFeed(rawText, src.portalUrl);
      }

      let queued = 0;
      for (const item of extracted) {
        if (!isAllowlistedDomain(item.link, { allowLocalhostTest })) continue;
        const dup = dbRepo.findDuplicateNotification(item.link, item.title);
        if (dup) {
          report.duplicatesSkipped += 1;
          continue;
        }

        dbRepo.createNotification({
          sectionType: src.targetSection || 'scheme',
          subCategory: 'Auto-Fetched Official Update',
          title: item.title,
          titleHi: '',
          department: src.name,
          advtNumber: 'Official Feed Notice',
          instructions: item.summary || 'Fetched from official feed. Admin: verify details & approve before publishing.',
          status: 'Active',
          approvalStatus: 'Pending Review',
          officialApplyUrl: item.link,
          sourceUrl: item.link,
          sourceName: src.name,
          publishedDate: item.publishedDate,
          lastVerifiedDate: today,
          isFeatured: 0
        });
        queued += 1;
        report.pendingQueued += 1;
      }

      const okStatus = `Checked OK (${extracted.length} parsed, ${queued} queued for Pending Review)`;
      dbRepo.markSourceChecked(src.id, { status: okStatus, itemsFound: queued });
      report.details.push({ sourceId: src.id, name: src.name, mode: 'auto', status: okStatus, queued });
    } catch (err) {
      const errMsg = err?.name === 'AbortError' ? 'Timeout (8s) — Retry or check manually' : `Fetch unavailable: ${err.message}`;
      dbRepo.markSourceChecked(src.id, { status: errMsg, itemsFound: 0 });
      report.details.push({ sourceId: src.id, name: src.name, mode: 'auto_error', status: errMsg });
    }
  }

  dbRepo.logAudit(
    adminId,
    'AUTO_UPDATE_RUN',
    'update_sources',
    triggeredBy,
    `Checked=${report.sourcesChecked}, Queued=${report.pendingQueued}, DupSkipped=${report.duplicatesSkipped}`,
    'system'
  );

  return report;
}
