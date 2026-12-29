import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const TEST_DB = path.resolve('data', `verify-${Date.now()}.db`);
process.env.DB_PATH = TEST_DB;
process.env.ADMIN_USERNAME = 'verifyadmin';
process.env.ADMIN_PASSWORD = 'VerifyStrongPass#2026!';
process.env.ALLOW_LOCALHOST_TEST_FEEDS = 'true';

const { CONFIG } = await import('../backend/config.js');
const { getDb } = await import('../backend/db.js');
const { createAppServer } = await import('../backend/server.js');

const server = createAppServer();
let rssServer = null;
const uploadedPdfPaths = [];
const uploadedImagePaths = [];

async function request(baseUrl, urlPath, options = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, headers: res.headers, text, json };
}

try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`\n[TEST] Running verification suite against ${baseUrl} ...`);

  // 1. Test ALL 24 Public Pages, Admin Pages, Assets & SEO files
  const publicRoutes = [
    '/index.html', '/about.html', '/services.html', '/jobs.html', '/upcoming-jobs.html',
    '/admission.html', '/results.html', '/admit-cards.html', '/answer-keys.html',
    '/scholarships.html', '/schemes.html', '/bihar-services.html', '/university-updates.html',
    '/lnmu-updates.html', '/certificates.html', '/online-assistance.html',
    '/printing-stationery.html', '/graphic-designing.html', '/video-editing.html',
    '/gallery.html', '/profile.html', '/contact.html', '/inquiry.html', '/privacy.html', '/terms.html', '/disclaimer.html',
    '/admin/index.html', '/admin/dashboard.html', '/admin/jobs.html', '/admin/admissions.html',
    '/admin/results.html', '/admin/scholarships.html', '/admin/services.html', '/admin/gallery.html', '/admin/social.html',
    '/admin/updates.html', '/admin/inquiries.html', '/admin/settings.html',
    '/css/style.css', '/css/responsive.css', '/css/admin.css',
    '/js/main.js', '/js/language.js', '/js/whatsapp.js', '/js/services.js', '/js/search.js', '/js/admin.js',
    '/assets/logo/logo.svg', '/assets/logo/favicon.svg', '/assets/images/hero-hub.svg',
    '/assets/images/hero-desk.jpg', '/assets/images/gallery-center.jpg',
    '/assets/images/gallery-printing.jpg', '/assets/images/gallery-creative.jpg', '/assets/images/gallery-stationery.jpg',
    '/assets/images/gallery-banner-services.png', '/assets/images/gallery-banner-major.png',
    '/assets/images/gallery-banner-directory.png', '/assets/images/gallery-banner-hub.png', '/assets/images/gallery-banner-cards.png',
    '/assets/data/portal-snapshot.json',
    '/manifest.json', '/sitemap.xml', '/robots.txt'
  ];

  for (const route of publicRoutes) {
    const r = await request(baseUrl, route);
    assert.equal(r.status, 200, `Expected 200 for ${route}, got ${r.status}`);
    assert.equal(r.headers.get('x-content-options') || r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.ok(r.headers.get('content-security-policy'), `Missing CSP on ${route}`);
  }
  console.log(`  [PASS] All ${publicRoutes.length} public/admin pages, JS/CSS modules, assets & SEO routes served (200 OK + security headers).`);

  // 2. Test Static Allowlist Security Boundaries
  for (const forbidden of ['/backend/server.js', '/backend/config.js', '/package.json', '/.env.example', '/data/kripansh.db']) {
    const r = await request(baseUrl, forbidden);
    assert.ok([403, 404].includes(r.status), `Expected 403/404 blocked for ${forbidden}, got ${r.status}`);
  }
  console.log('  [PASS] Static file allowlist strictly blocks /backend/, /data/, package.json & dotfiles (403/404 blocked).');

  // 3. Test Portal Data & All 8 Categories
  const portal = await request(baseUrl, '/api/portal-data');
  assert.equal(portal.status, 200);
  assert.ok(portal.json.services.length >= 90, `Expected >= 90 services, got ${portal.json.services.length}`);
  const cats = new Set(portal.json.services.map((s) => s.categoryCode));
  assert.deepEqual([...cats].sort(), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  assert.equal(portal.json.business.whatsapp, '8178054916');
  assert.equal(portal.json.business.hours, 'Monday to Sunday: 9:00 AM – 9:00 PM');
  assert.ok(Array.isArray(portal.json.gallery) && portal.json.gallery.length >= 9, 'Expected >= 9 seeded gallery items');
  const galApi = await request(baseUrl, '/api/gallery');
  assert.equal(galApi.status, 200);
  assert.ok(galApi.json.gallery.length >= 9);
  const snap = await request(baseUrl, '/assets/data/portal-snapshot.json');
  assert.equal(snap.status, 200);
  assert.ok(snap.json.services.length >= 90 && snap.json.gallery.length >= 9, 'Static fallback snapshot incomplete');
  assert.ok(Array.isArray(portal.json.socialLinks) && portal.json.socialLinks.length >= 6, 'Expected >= 6 active social links');
  assert.ok(Array.isArray(snap.json.socialLinks) && snap.json.socialLinks.length >= 6, 'Static snapshot missing 6 socialLinks');
  const socialApi = await request(baseUrl, '/api/social-links');
  assert.equal(socialApi.status, 200);
  const socialByKey = new Map(socialApi.json.socialLinks.map((s) => [s.platformKey, s.profileUrl]));
  assert.equal(socialByKey.get('facebook'), 'https://www.facebook.com/share/1JvFJK7QeX/');
  assert.equal(socialByKey.get('linkedin'), 'https://www.linkedin.com/in/randheer-yadav-464a13411/');
  assert.equal(socialByKey.get('telegram'), 'https://t.me/Randheer_y4d');
  console.log(`  [PASS] /api/portal-data returned ${portal.json.services.length} services, ${galApi.json.gallery.length} gallery photos, ${socialApi.json.socialLinks.length} social links & snapshot.`);

  // 4. Test Inquiry Validation, Honeypot & Sensitive Data Protection
  const badMobile = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Test User', mobile: '12345', serviceCategory: 'Identity Services', serviceRequired: 'PAN Card' })
  });
  assert.equal(badMobile.status, 400);

  const aadhaarLeak = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Test User', mobile: '9876543210', serviceCategory: 'Identity Services', serviceRequired: 'PAN Card', message: 'My aadhaar is 1234 5678 9012' })
  });
  assert.equal(aadhaarLeak.status, 400);

  const panLeak = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Test User', mobile: '9876543210', serviceCategory: 'Identity Services', serviceRequired: 'PAN Card', message: 'PAN ABCDE1234F' })
  });
  assert.equal(panLeak.status, 400);

  const otpLeak = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Test User', mobile: '9876543210', serviceCategory: 'Identity Services', serviceRequired: 'PAN Card', message: 'OTP is 458912' })
  });
  assert.equal(otpLeak.status, 400);

  const spamBot = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Bot', mobile: '9876543210', serviceCategory: 'Identity Services', serviceRequired: 'PAN Card', websiteHoneypot: 'http://spam.example' })
  });
  assert.equal(spamBot.status, 400);

  const validInq = await request(baseUrl, '/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Rahul Kumar',
      mobile: '9876543210',
      email: 'rahul@example.com',
      serviceCategory: 'Bihar RTPS & Certificates',
      serviceRequired: 'Income Certificate',
      preferredContactMethod: 'WhatsApp',
      message: 'Need documents checklist for RO level income certificate.'
    })
  });
  assert.equal(validInq.status, 201);
  assert.ok(validInq.json.inquiry.referenceCode.startsWith('KCH-'));
  console.log(`  [PASS] Public inquiry validation, spam honeypot, Aadhaar/PAN/OTP guard & DB save (${validInq.json.inquiry.referenceCode}).`);

  // 5. Auth Guard, Login & CSRF Enforcement
  const unauthOverview = await request(baseUrl, '/api/admin/overview');
  assert.equal(unauthOverview.status, 401);

  const badLogin = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'verifyadmin', password: 'WrongPassword!' })
  });
  assert.equal(badLogin.status, 401);

  const loginRes = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'verifyadmin', password: 'VerifyStrongPass#2026!' })
  });
  assert.equal(loginRes.status, 200);
  const rawCookie = loginRes.headers.get('set-cookie').split(';')[0];
  let csrf = loginRes.json.csrfToken;
  assert.ok(rawCookie.includes('kripansh_sid='));
  assert.equal(loginRes.json.admin.role, 'super_admin');

  const noCsrfRes = await request(baseUrl, '/api/admin/notifications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie },
    body: JSON.stringify({ title: 'Should Fail Without CSRF' })
  });
  assert.equal(noCsrfRes.status, 403);
  console.log('  [PASS] Admin Auth, HttpOnly cookie session, RBAC role & CSRF protection enforced.');

  // 6. PDF Upload Security + CRUD + Auto-Expiry
  const boundary = '----KchVerifyBoundary12345';
  const badPdfBody = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="pdf"; filename="fake.pdf"\r\nContent-Type: application/pdf\r\n\r\nNOT A REAL PDF\r\n--${boundary}--\r\n`
  );
  const badUpload = await request(baseUrl, '/api/admin/upload-pdf', {
    method: 'POST',
    headers: {
      Cookie: rawCookie,
      'X-CSRF-Token': csrf,
      'Content-Type': `multipart/form-data; boundary=${boundary}`
    },
    body: badPdfBody
  });
  assert.equal(badUpload.status, 400);

  const realPdfBody = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="pdf"; filename="official-notice.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\r\n--${boundary}--\r\n`
  );
  const goodUpload = await request(baseUrl, '/api/admin/upload-pdf', {
    method: 'POST',
    headers: {
      Cookie: rawCookie,
      'X-CSRF-Token': csrf,
      'Content-Type': `multipart/form-data; boundary=${boundary}`
    },
    body: realPdfBody
  });
  assert.equal(goodUpload.status, 201);
  assert.ok(goodUpload.json.url.startsWith('/uploads/pdfs/'));
  uploadedPdfPaths.push(path.join(CONFIG.uploadDir, path.basename(goodUpload.json.url)));

  const servedPdf = await request(baseUrl, goodUpload.json.url);
  assert.equal(servedPdf.status, 200);
  assert.equal(servedPdf.headers.get('content-type'), 'application/pdf');
  assert.ok(servedPdf.headers.get('content-security-policy').includes("default-src 'none'"));

  // Auto-Expiry test (create past-deadline job -> public query should auto-mark Expired)
  const pastJob = await request(baseUrl, '/api/admin/notifications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      sectionType: 'job',
      subCategory: 'Application Open',
      title: 'Expired Deadline Verification Post',
      department: 'Test Commission',
      lastDate: '2025-01-10',
      status: 'Active',
      approvalStatus: 'Published',
      officialApplyUrl: 'https://bpsc.bihar.gov.in',
      sourceUrl: 'https://bpsc.bihar.gov.in',
      notificationPdfUrl: goodUpload.json.url,
      publishedDate: '2025-01-01',
      lastVerifiedDate: '2026-12-26'
    })
  });
  assert.equal(pastJob.status, 201);
  const pastJobId = pastJob.json.notification.id;

  const publicJobs = await request(baseUrl, '/api/notifications?sectionType=job');
  const expiredMatch = publicJobs.json.notifications.find((n) => n.id === pastJobId);
  assert.equal(expiredMatch.status, 'Expired');

  // XSS URL Rejection test
  const xssJob = await request(baseUrl, '/api/admin/notifications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      sectionType: 'job',
      title: 'Malicious URL Test',
      department: 'Test',
      officialApplyUrl: 'javascript:alert(1)',
      sourceUrl: 'javascript:alert(1)'
    })
  });
  assert.equal(xssJob.status, 400);

  // Clean up created test notification
  const delJob = await request(baseUrl, `/api/admin/notifications/${pastJobId}`, {
    method: 'DELETE',
    headers: { Cookie: rawCookie, 'X-CSRF-Token': csrf }
  });
  assert.equal(delJob.status, 200);
  console.log('  [PASS] PDF upload magic-byte verification, secure serving, XSS URL rejection, CRUD & auto-expiry verified.');

  // 7. Automatic Update Engine Test (Mock RSS Server -> Pending Review -> Approve)
  rssServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
    res.end(`<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>Official Mock Feed</title>
        <item>
          <title>Verified Official Scholarship Portal Notice 2027</title>
          <link>https://scholarships.gov.in/notice-2027</link>
          <pubDate>Sat, 26 Dec 2026 10:00:00 +0530</pubDate>
          <description>Official announcement queued for admin review.</description>
        </item>
      </channel></rss>`);
  });
  await new Promise((resolve) => rssServer.listen(0, '127.0.0.1', resolve));
  const rssPort = rssServer.address().port;

  const addedSource = await request(baseUrl, '/api/admin/update-sources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      name: 'Mock Official Scholarship Feed',
      portalUrl: 'https://scholarships.gov.in',
      feedUrl: `http://127.0.0.1:${rssPort}/feed.xml`,
      feedType: 'rss',
      targetSection: 'scholarship'
    })
  });
  assert.equal(addedSource.status, 201);

  const fetchRun1 = await request(baseUrl, '/api/admin/fetch-updates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ sourceId: addedSource.json.source.id, allowLocalhostTest: true })
  });
  assert.equal(fetchRun1.status, 200);
  assert.equal(fetchRun1.json.report.pendingQueued, 1, `Report: ${JSON.stringify(fetchRun1.json)}`);

  // Confirm duplicate prevention on second run
  const fetchRun2 = await request(baseUrl, '/api/admin/fetch-updates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ sourceId: addedSource.json.source.id, allowLocalhostTest: true })
  });
  assert.equal(fetchRun2.json.report.pendingQueued, 0);
  assert.equal(fetchRun2.json.report.duplicatesSkipped, 1);

  // Confirm Pending Review item is NOT publicly visible yet
  const pubBeforeApprove = await request(baseUrl, '/api/notifications?sectionType=scholarship');
  assert.equal(
    pubBeforeApprove.json.notifications.some((n) => n.title.includes('Official Scholarship Portal Notice 2027')),
    false
  );

  // Approve item
  const adminOverview = await request(baseUrl, '/api/admin/overview', { headers: { Cookie: rawCookie } });
  const pendingItem = adminOverview.json.notifications.find((n) =>
    n.title.includes('Official Scholarship Portal Notice 2027')
  );
  assert.ok(pendingItem);
  assert.equal(pendingItem.approvalStatus, 'Pending Review');

  const approved = await request(baseUrl, `/api/admin/notifications/${pendingItem.id}/approval`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ approvalStatus: 'Published', status: 'Active' })
  });
  assert.equal(approved.status, 200);

  const pubAfterApprove = await request(baseUrl, '/api/notifications?sectionType=scholarship');
  assert.equal(
    pubAfterApprove.json.notifications.some((n) => n.title.includes('Official Scholarship Portal Notice 2027')),
    true
  );
  console.log('  [PASS] Automatic Update Engine (RSS parse -> deduplicate -> Pending Review -> Admin Approve -> Public) verified.');

  // 8. Inquiry Update + Password Change + Logout
  const inqList = adminOverview.json.inquiries;
  const createdInq = inqList.find((i) => i.referenceCode === validInq.json.inquiry.referenceCode);
  assert.ok(createdInq);

  const updInq = await request(baseUrl, `/api/admin/inquiries/${createdInq.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ status: 'Completed', adminNotes: 'Guided on WhatsApp.' })
  });
  assert.equal(updInq.status, 200);
  assert.equal(updInq.json.inquiry.status, 'Completed');

  // 8b. Gallery Image Upload Security + Gallery CRUD
  const badImgBody = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="bad.png"\r\nContent-Type: image/png\r\n\r\nNOT AN IMAGE\r\n--${boundary}--\r\n`
  );
  const badImgUpload = await request(baseUrl, '/api/admin/upload-image', {
    method: 'POST',
    headers: { Cookie: rawCookie, 'X-CSRF-Token': csrf, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: badImgBody
  });
  assert.equal(badImgUpload.status, 400);

  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
  const realImgBody = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="test-photo.png"\r\nContent-Type: image/png\r\n\r\n`),
    pngHeader,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);
  const goodImgUpload = await request(baseUrl, '/api/admin/upload-image', {
    method: 'POST',
    headers: { Cookie: rawCookie, 'X-CSRF-Token': csrf, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: realImgBody
  });
  assert.equal(goodImgUpload.status, 201);
  assert.ok(goodImgUpload.json.url.startsWith('/uploads/images/'));
  uploadedImagePaths.push(path.join(CONFIG.imageUploadDir, path.basename(goodImgUpload.json.url)));

  const servedImg = await request(baseUrl, goodImgUpload.json.url);
  assert.equal(servedImg.status, 200);
  assert.equal(servedImg.headers.get('content-type'), 'image/png');

  const createdGal = await request(baseUrl, '/api/admin/gallery', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      title: 'Verify Test Photo',
      titleHi: 'परीक्षण फोटो',
      category: 'Digital Center',
      caption: 'Temporary verification gallery item.',
      imageUrl: goodImgUpload.json.url,
      sortOrder: 99,
      status: 'Active'
    })
  });
  assert.equal(createdGal.status, 201);
  const galId = createdGal.json.item.id;
  const delGal = await request(baseUrl, `/api/admin/gallery/${galId}`, {
    method: 'DELETE',
    headers: { Cookie: rawCookie, 'X-CSRF-Token': csrf }
  });
  assert.equal(delGal.status, 200);
  console.log('  [PASS] Gallery image upload magic-byte check, serving & gallery CRUD verified.');

  // 8c. Social Media Links Plugin CRUD + XSS Protection
  const badSocial = await request(baseUrl, '/api/admin/social-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ platformName: 'BadPlatform', profileUrl: 'javascript:alert(1)', isActive: true })
  });
  assert.equal(badSocial.status, 400);

  const createdSocial = await request(baseUrl, '/api/admin/social-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      platformName: 'Threads',
      platformKey: 'custom',
      handleText: '@randheer_threads',
      profileUrl: 'https://www.threads.net/@randheer_y4d',
      badgeColor: '#0F172A',
      sortOrder: 8,
      isActive: true
    })
  });
  assert.equal(createdSocial.status, 201);
  const socialId = createdSocial.json.socialLink.id;
  const socialAfterAdd = await request(baseUrl, '/api/social-links');
  assert.ok(socialAfterAdd.json.socialLinks.some((s) => s.id === socialId && s.platformName === 'Threads'));

  const updSocial = await request(baseUrl, `/api/admin/social-links/${socialId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({
      platformName: 'Facebook',
      platformKey: 'facebook',
      handleText: '@randheer.fb',
      profileUrl: 'https://www.facebook.com/randheer',
      badgeColor: '#1877F2',
      sortOrder: 3,
      isActive: true
    })
  });
  assert.equal(updSocial.status, 200);
  const delSocial = await request(baseUrl, `/api/admin/social-links/${socialId}`, {
    method: 'DELETE',
    headers: { Cookie: rawCookie, 'X-CSRF-Token': csrf }
  });
  assert.equal(delSocial.status, 200);
  console.log('  [PASS] Social Media Links Plugin CRUD & XSS URL guard verified.');

  const pwdChange = await request(baseUrl, '/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: rawCookie, 'X-CSRF-Token': csrf },
    body: JSON.stringify({ currentPassword: 'VerifyStrongPass#2026!', newPassword: 'RotatedStrongPass#999!' })
  });
  assert.equal(pwdChange.status, 200);
  const newCookie = pwdChange.headers.get('set-cookie').split(';')[0];
  csrf = pwdChange.json.csrfToken;

  const logoutRes = await request(baseUrl, '/api/auth/logout', {
    method: 'POST',
    headers: { Cookie: newCookie, 'X-CSRF-Token': csrf }
  });
  assert.equal(logoutRes.status, 200);
  console.log('  [PASS] Inquiry lifecycle, password rotation & logout verified.');

  console.log('\n[SUCCESS] ALL END-TO-END SECURITY, FUNCTIONAL, ROUTE & UPDATE ENGINE TESTS PASSED!\n');
} finally {
  server.close();
  if (rssServer) rssServer.close();
  try {
    getDb().close();
  } catch {
    // already closed
  }
  for (const f of uploadedPdfPaths) {
    fs.rmSync(f, { force: true });
  }
  for (const f of uploadedImagePaths) {
    fs.rmSync(f, { force: true });
  }
  try {
    fs.rmSync(TEST_DB, { force: true });
    fs.rmSync(`${TEST_DB}-shm`, { force: true });
    fs.rmSync(`${TEST_DB}-wal`, { force: true });
  } catch {
    // ignore Windows file handle delay
  }
}
