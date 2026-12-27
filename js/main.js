/**
 * Kripansh Cyber Hub & Stationary — Shared Public Layout & Page Controllers
 */
import { getLang, setLang, t, applyTranslations } from './language.js';
import { mountFloatingWhatsapp, buildWhatsappUrl, DEFAULT_HINDI_WA_MSG } from './whatsapp.js';
import { escapeHtml, safeUrl, renderServiceCard, openServiceModal } from './services.js';
import { performGlobalSearch } from './search.js';

const PORTAL = {
  services: [],
  notifications: [],
  announcements: [],
  gallery: [],
  settings: {}
};

const NAV_ITEMS = [
  { href: 'index.html', key: 'navHome', page: 'home' },
  { href: 'about.html', key: 'navAbout', page: 'about' },
  { href: 'services.html', key: 'navServices', page: 'services' },
  { href: 'jobs.html', key: 'navJobs', page: 'jobs' },
  { href: 'upcoming-jobs.html', key: 'navUpcoming', page: 'upcoming-jobs' },
  { href: 'admission.html', key: 'navAdmissions', page: 'admission' },
  { href: 'results.html', key: 'navResults', page: 'results' },
  { href: 'admit-cards.html', key: 'navAdmitCards', page: 'admit-cards' },
  { href: 'answer-keys.html', key: 'navAnswerKeys', page: 'answer-keys' },
  { href: 'scholarships.html', key: 'navScholarships', page: 'scholarships' },
  { href: 'schemes.html', key: 'navSchemes', page: 'schemes' },
  { href: 'bihar-services.html', key: 'navBihar', page: 'bihar-services' },
  { href: 'university-updates.html', key: 'navUniversity', page: 'university-updates' },
  { href: 'lnmu-updates.html', key: 'navLnmu', page: 'lnmu-updates' },
  { href: 'certificates.html', key: 'navCertificates', page: 'certificates' },
  { href: 'online-assistance.html', key: 'navAssistance', page: 'online-assistance' },
  { href: 'printing-stationery.html', key: 'navPrinting', page: 'printing-stationery' },
  { href: 'graphic-designing.html', key: 'navGraphic', page: 'graphic-designing' },
  { href: 'video-editing.html', key: 'navVideo', page: 'video-editing' },
  { href: 'gallery.html', key: 'navGallery', page: 'gallery' },
  { href: 'contact.html', key: 'navContact', page: 'contact' },
  { href: 'inquiry.html', key: 'navInquiry', page: 'inquiry' }
];

const SERVICES_MENU_PAGES = [
  'services', 'certificates', 'bihar-services', 'online-assistance',
  'printing-stationery', 'graphic-designing', 'video-editing', 'inquiry'
];
const JOBS_MENU_PAGES = [
  'jobs', 'upcoming-jobs', 'admission', 'lnmu-updates', 'university-updates',
  'results', 'admit-cards', 'answer-keys', 'scholarships', 'schemes'
];

function statusClass(status) {
  if (status === 'Closing Soon') return 'status-closing';
  if (['Upcoming'].includes(status)) return 'status-upcoming';
  if (['Expired', 'Application Closed'].includes(status)) return 'status-expired';
  return 'status-active';
}

export function renderNotificationCard(n, showJobMeta = false) {
  const lang = getLang();
  const title = lang === 'hi' && n.titleHi ? n.titleHi : n.title;
  const applyHref = safeUrl(n.officialApplyUrl, false);
  const pdfHref = safeUrl(n.notificationPdfUrl, true);
  const sourceHref = safeUrl(n.sourceUrl, false);

  const metaHtml = showJobMeta
    ? `
      <div class="card-meta-grid">
        <div class="meta-item"><strong>Advt. No.</strong><span>${escapeHtml(n.advtNumber || 'Official Notice')}</span></div>
        <div class="meta-item"><strong>Vacancies</strong><span>${escapeHtml(n.vacancies || 'Refer Official Notice')}</span></div>
        <div class="meta-item"><strong>Qualification</strong><span>${escapeHtml(n.qualification || 'Per Notice')}</span></div>
        <div class="meta-item"><strong>Age Limit</strong><span>${escapeHtml(n.ageLimit || 'Per Rules')}</span></div>
        <div class="meta-item"><strong>Start Date</strong><span>${escapeHtml(n.startDate || 'Per Notice')}</span></div>
        <div class="meta-item"><strong>Last Date / Exam</strong><span>${escapeHtml(n.lastDate || n.examOrResultDate || 'Check Portal')}</span></div>
      </div>
    `
    : `
      <div class="card-meta-grid">
        <div class="meta-item"><strong>Board / Authority</strong><span>${escapeHtml(n.department)}</span></div>
        <div class="meta-item"><strong>Schedule / Date</strong><span>${escapeHtml(n.examOrResultDate || n.lastDate || 'Check Official Link')}</span></div>
      </div>
    `;

  return `
    <article class="info-card">
      <div class="card-top">
        <span class="card-cat-badge">${escapeHtml(n.subCategory)}</span>
        <span class="status-badge ${statusClass(n.status)}">${escapeHtml(n.status)}</span>
      </div>
      <div>
        <h3 class="card-title ${lang === 'hi' ? 'hindi' : ''}">${escapeHtml(title)}</h3>
        <p class="card-desc">${escapeHtml(n.department)}</p>
      </div>
      ${metaHtml}
      ${n.instructions ? `<p class="card-desc" style="font-size:0.82rem;">${escapeHtml(n.instructions)}</p>` : ''}
      <div class="card-source-bar">
        <span><strong>${escapeHtml(t('publishedLabel'))}:</strong> ${escapeHtml(n.publishedDate)}</span>
        <span><strong>${escapeHtml(t('verifiedLabel'))}:</strong> ${escapeHtml(n.lastVerifiedDate)}</span>
        ${sourceHref ? `<a href="${escapeHtml(sourceHref)}" target="_blank" rel="noopener noreferrer" style="color:var(--blue-600); font-weight:700;">${escapeHtml(t('sourceLabel'))}: ${escapeHtml(n.sourceName || 'Official')} ↗</a>` : ''}
      </div>
      <div class="card-actions">
        <button type="button" class="btn btn-outline btn-sm" data-view-notif="${n.id}">Details</button>
        ${pdfHref ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(pdfHref)}" target="_blank" rel="noopener noreferrer">Official PDF ↗</a>` : ''}
        ${applyHref ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(applyHref)}" target="_blank" rel="noopener noreferrer">Official Link ↗</a>` : ''}
        <a class="btn btn-accent btn-sm" href="inquiry.html?service=${encodeURIComponent(n.title)}">${escapeHtml(t('assistanceBtn'))}</a>
      </div>
    </article>
  `;
}

function mountHeaderAndFooter(activePage) {
  const headerMount = document.getElementById('site-header-mount');
  const footerMount = document.getElementById('site-footer-mount');
  const lang = getLang();

  if (headerMount) {
    const findNav = (p) => NAV_ITEMS.find((item) => item.page === p);
    const buildDropLinks = (pages) =>
      pages
        .map((p) => findNav(p))
        .filter(Boolean)
        .map(
          (item) =>
            `<a class="${item.page === activePage ? 'active' : ''}" href="${item.href}" data-i18n="${item.key}">${escapeHtml(t(item.key))}</a>`
        )
        .join('');

    const servicesActive = SERVICES_MENU_PAGES.includes(activePage);
    const jobsActive = JOBS_MENU_PAGES.includes(activePage);

    const mobileLinksHtml = NAV_ITEMS.map(
      (item) =>
        `<a class="${item.page === activePage ? 'active' : ''}" href="${item.href}" data-i18n="${item.key}">${escapeHtml(t(item.key))}</a>`
    ).join('');

    headerMount.innerHTML = `
      <a class="skip-link" href="#main-content">Skip to main content</a>
      <div class="utility-bar">
        <div class="container utility-inner">
          <div class="utility-badge">
            <span class="utility-dot" aria-hidden="true"></span>
            <span data-i18n="utilityNotice">${escapeHtml(t('utilityNotice'))}</span>
          </div>
          <div class="utility-actions">
            <form class="header-search" id="global-search-form" role="search">
              <label class="sr-only" for="global-search-input">Search portal</label>
              <input id="global-search-input" type="search" data-i18n-placeholder="searchPlaceholder" placeholder="${escapeHtml(t('searchPlaceholder'))}" autocomplete="off">
              <button type="submit" aria-label="Search">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>
              </button>
            </form>
            <div class="lang-toggle" role="group" aria-label="Language toggle">
              <button type="button" class="lang-btn ${lang === 'en' ? 'active' : ''}" data-lang-switch="en">EN</button>
              <button type="button" class="lang-btn ${lang === 'hi' ? 'active' : ''}" data-lang-switch="hi">हिन्दी</button>
            </div>
            <a class="utility-link" href="inquiry.html" data-i18n="inquireOnline">${escapeHtml(t('inquireOnline'))}</a>
            <a class="utility-link" href="admin/index.html" data-i18n="adminLogin">${escapeHtml(t('adminLogin'))}</a>
          </div>
        </div>
      </div>

      <header class="site-header">
        <div class="container header-main">
          <a class="brand" href="index.html">
            <img class="brand-logo" src="assets/logo/logo.svg" alt="Kripansh Cyber Hub & Stationary Logo" width="48" height="48">
            <div class="brand-text">
              <span class="brand-hindi hindi">कृपांष CYBER HUB</span>
              <span class="brand-title">DIGITAL SERVICE CENTER &amp; STATIONARY</span>
              <span class="brand-sub">Online Services | Fast | Reliable | Your Digital Partner</span>
            </div>
          </a>

          <nav class="header-nav-wrap" aria-label="Primary Navigation">
            <ul class="header-nav-list">
              <li class="nav-item">
                <a class="nav-link ${activePage === 'home' ? 'active' : ''}" href="index.html">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 2 12h3v8h6v-5h2v5h6v-8h3L12 3z"/></svg>
                  <span data-i18n="navHome">${escapeHtml(t('navHome'))}</span>
                </a>
              </li>
              <li class="nav-item">
                <button type="button" class="nav-link ${servicesActive ? 'active' : ''}" data-dropdown-toggle aria-expanded="false">
                  <span data-i18n="navServices">${escapeHtml(t('navServices'))}</span>
                  <span aria-hidden="true">▾</span>
                </button>
                <div class="nav-dropdown-menu">${buildDropLinks(SERVICES_MENU_PAGES)}</div>
              </li>
              <li class="nav-item">
                <button type="button" class="nav-link ${jobsActive ? 'active' : ''}" data-dropdown-toggle aria-expanded="false">
                  <span data-i18n="navJobsExams">${escapeHtml(t('navJobsExams'))}</span>
                  <span aria-hidden="true">▾</span>
                </button>
                <div class="nav-dropdown-menu">${buildDropLinks(JOBS_MENU_PAGES)}</div>
              </li>
              <li class="nav-item">
                <a class="nav-link ${activePage === 'gallery' ? 'active' : ''}" href="gallery.html" data-i18n="navGallery">${escapeHtml(t('navGallery'))}</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${activePage === 'about' ? 'active' : ''}" href="about.html" data-i18n="navAbout">${escapeHtml(t('navAbout'))}</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${activePage === 'contact' ? 'active' : ''}" href="contact.html" data-i18n="navContact">${escapeHtml(t('navContact'))}</a>
              </li>
            </ul>
          </nav>

          <div class="header-cta-group">
            <a class="header-phone-pill" href="tel:+919643992254" aria-label="Call +91 9643992254">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z"/></svg>
              <span>+91 9643992254</span>
            </a>
            <button type="button" class="hamburger-btn" id="mobile-menu-open" aria-label="Open menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
          </div>
        </div>
      </header>

      <div class="mobile-drawer" id="mobile-drawer" role="dialog" aria-modal="true" aria-label="Mobile Navigation">
        <div class="mobile-drawer-panel">
          <div class="mobile-drawer-header">
            <div>
              <strong class="hindi" style="color:var(--blue-600); display:block;">कृपांष Cyber Hub</strong>
              <small style="color:var(--grey-500);">Amapatti, Darbhanga – 846009</small>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="mobile-menu-close">✕</button>
          </div>
          <div class="mobile-nav-links">${mobileLinksHtml}</div>
          <div style="display:grid; gap:8px; border-top:1px solid var(--border-light); padding-top:10px;">
            <a class="btn btn-primary btn-sm" href="tel:+919643992254">Call 9643992254</a>
            <a class="btn btn-whatsapp btn-sm" href="${escapeHtml(buildWhatsappUrl(DEFAULT_HINDI_WA_MSG))}" target="_blank" rel="noopener noreferrer">WhatsApp: 8178054916</a>
            <a class="btn btn-outline btn-sm" href="admin/index.html" data-i18n="adminLogin">${escapeHtml(t('adminLogin'))}</a>
          </div>
        </div>
      </div>

      ${activePage === 'home' ? '' : `
      <div class="ticker-bar" aria-label="Live Announcements">
        <div class="container ticker-inner">
          <span class="ticker-label" data-i18n="liveUpdates">${escapeHtml(t('liveUpdates'))}</span>
          <div class="ticker-viewport">
            <div class="ticker-track" id="announcements-ticker">
              <span class="ticker-item">Bihar RTPS Certificates • PAN Card 2.0 • LNMU Darbhanga Updates • Verified Govt Jobs (Open Mon–Sun: 9 AM–9 PM)</span>
            </div>
          </div>
        </div>
      </div>`}

      <div class="container">
        <section id="global-search-results" class="global-search-panel hidden" aria-live="polite">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
            <div>
              <h2 style="margin:0; font-size:1.2rem; color:var(--navy-900);">Search Results for "<span id="global-search-term"></span>"</h2>
              <p id="global-search-count" style="margin:3px 0 0; font-size:0.84rem; color:var(--grey-500);"></p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="clear-global-search">Clear ✕</button>
          </div>
          <div id="global-search-grid" class="cards-grid"></div>
        </section>
      </div>
    `;
  }

  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
                <img src="assets/logo/logo.svg" alt="Kripansh Cyber Hub Logo" width="40" height="40">
                <div>
                  <strong style="color:#fff; display:block;">Kripansh Cyber Hub &amp; Stationary</strong>
                  <span class="hindi" style="font-size:0.82rem; color:#93c5fd;">कृपांष Cyber Hub &amp; Stationary</span>
                </div>
              </div>
              <p style="font-size:0.84rem; margin:0;">
                Director: <strong>Randheer Suman</strong><br>
                Amapatti, Darbhanga, Bihar, India – 846009<br>
                Mobile: 9643992254, 8178054916<br>
                WhatsApp: 8178054916<br>
                Email: 1rksuman2@gmail.com<br>
                Hours: Monday to Sunday: 9:00 AM – 9:00 PM
              </p>
            </div>

            <div>
              <h3 class="footer-title">Dedicated Pages</h3>
              <ul class="footer-links">
                <li><a href="services.html">All Government Services (A–H)</a></li>
                <li><a href="jobs.html">Latest Govt Jobs</a> &amp; <a href="upcoming-jobs.html">Upcoming</a></li>
                <li><a href="lnmu-updates.html">LNMU Updates</a> &amp; <a href="admission.html">Admissions</a></li>
                <li><a href="results.html">Results</a>, <a href="admit-cards.html">Admit Cards</a> &amp; <a href="answer-keys.html">Answer Keys</a></li>
                <li><a href="scholarships.html">Scholarships</a> &amp; <a href="schemes.html">Govt Schemes</a></li>
                <li><a href="gallery.html">Center Gallery</a> • <a href="printing-stationery.html">Printing &amp; Stationery</a> • <a href="video-editing.html">Video</a></li>
              </ul>
            </div>

            <div>
              <h3 class="footer-title">Official Govt Portals</h3>
              <ul class="footer-links">
                <li><a href="https://serviceonline.bihar.gov.in" target="_blank" rel="noopener noreferrer">Bihar RTPS (ServicePlus) ↗</a></li>
                <li><a href="https://biharbhumi.bihar.gov.in" target="_blank" rel="noopener noreferrer">Bihar Bhumi Portal ↗</a></li>
                <li><a href="https://pmsonline.bihar.gov.in" target="_blank" rel="noopener noreferrer">Bihar PMS Scholarship ↗</a></li>
                <li><a href="https://scholarships.gov.in" target="_blank" rel="noopener noreferrer">National Scholarship Portal ↗</a></li>
                <li><a href="https://lnmu.ac.in" target="_blank" rel="noopener noreferrer">LNMU Darbhanga Official ↗</a></li>
                <li><a href="https://bpsc.bihar.gov.in" target="_blank" rel="noopener noreferrer">BPSC Official Website ↗</a></li>
              </ul>
            </div>

            <div>
              <h3 class="footer-title">Legal &amp; Admin</h3>
              <ul class="footer-links">
                <li><a href="privacy.html" data-i18n="privacyPolicy">${escapeHtml(t('privacyPolicy'))}</a></li>
                <li><a href="terms.html" data-i18n="termsConditions">${escapeHtml(t('termsConditions'))}</a></li>
                <li><a href="disclaimer.html" data-i18n="disclaimerPage">${escapeHtml(t('disclaimerPage'))}</a></li>
                <li><a href="contact.html">Contact Us</a> &amp; <a href="inquiry.html">Customer Inquiry</a></li>
                <li><a href="sitemap.xml">XML Sitemap</a></li>
                <li><a href="admin/index.html" data-i18n="adminLogin">${escapeHtml(t('adminLogin'))}</a></li>
              </ul>
            </div>
          </div>

          <div class="footer-disclaimer">
            <strong data-i18n="footerDisclaimerTitle">${escapeHtml(t('footerDisclaimerTitle'))}</strong>
            <span data-i18n="footerDisclaimerBody">${escapeHtml(t('footerDisclaimerBody'))}</span>
          </div>

          <div class="footer-bottom">
            <span>© ${new Date().getFullYear()} Kripansh Cyber Hub &amp; Stationary (Randheer Suman). All rights reserved.</span>
            <span>Cyber Cafe &amp; Digital Service Center in Amapatti, Darbhanga, Bihar – 846009</span>
          </div>
        </div>
      </footer>

      <div class="mobile-floating-bar" aria-label="Quick Mobile Actions">
        <a style="background:var(--navy-900); color:#fff;" href="tel:+919643992254">Call 9643992254</a>
        <a style="background:var(--whatsapp); color:#fff;" href="${escapeHtml(buildWhatsappUrl(DEFAULT_HINDI_WA_MSG))}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a style="background:var(--blue-50); color:var(--navy-900); border:1px solid var(--border-strong);" href="inquiry.html">Inquiry</a>
      </div>

      <div class="modal-backdrop" id="detail-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-dialog">
          <div class="modal-header">
            <div>
              <span id="modal-badge" class="card-cat-badge" style="background:rgba(255,255,255,0.18); color:#fff; margin-bottom:6px;">Details</span>
              <h2 id="modal-title" style="margin:0; font-size:1.22rem;">Title</h2>
              <p id="modal-subtitle" style="margin:3px 0 0; font-size:0.84rem; color:#dbeafe;"></p>
            </div>
            <button type="button" class="modal-close" id="modal-close-btn" aria-label="Close">✕</button>
          </div>
          <div class="modal-body" id="modal-body"></div>
          <div class="modal-footer" id="modal-footer"></div>
        </div>
      </div>

      <div class="lightbox-backdrop" id="gallery-lightbox" role="dialog" aria-modal="true" aria-labelledby="lb-title">
        <div class="lightbox-panel">
          <div class="lightbox-media-wrap">
            <img class="lightbox-img" id="lb-img" src="" alt="">
            <button type="button" class="lightbox-close" id="lb-close-btn" aria-label="Close photo">✕</button>
          </div>
          <div class="lightbox-meta">
            <div>
              <span class="card-cat-badge" id="lb-cat" style="margin-bottom:4px;">Gallery</span>
              <h3 id="lb-title" style="margin:0; font-size:1.08rem; color:var(--navy-900);">Photo Title</h3>
              <p id="lb-caption" style="margin:3px 0 0; font-size:0.86rem; color:var(--grey-700);"></p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="lb-prev-btn">← Prev</button>
              <button type="button" class="btn btn-outline btn-sm" id="lb-next-btn">Next →</button>
              <a class="btn btn-primary btn-sm" href="inquiry.html">Inquire</a>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}

function safeGalleryImageUrl(raw) {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (/^\/uploads\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(val)) return val;
  if (/^assets\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(val)) return val;
  return safeUrl(val, false);
}

let LIGHTBOX_ITEMS = [];
let LIGHTBOX_INDEX = 0;

function showLightboxAt(idx) {
  const box = document.getElementById('gallery-lightbox');
  if (!box || !LIGHTBOX_ITEMS.length) return;
  LIGHTBOX_INDEX = ((idx % LIGHTBOX_ITEMS.length) + LIGHTBOX_ITEMS.length) % LIGHTBOX_ITEMS.length;
  const item = LIGHTBOX_ITEMS[LIGHTBOX_INDEX];
  const lang = getLang();
  const title = lang === 'hi' && item.titleHi ? item.titleHi : item.title;
  const caption = lang === 'hi' && item.captionHi ? item.captionHi : item.caption;
  const imgSrc = safeGalleryImageUrl(item.imageUrl);

  const imgEl = document.getElementById('lb-img');
  if (imgEl && imgSrc) {
    imgEl.src = imgSrc;
    imgEl.alt = title;
  }
  document.getElementById('lb-cat').textContent = item.category || 'Gallery';
  document.getElementById('lb-title').textContent = title;
  document.getElementById('lb-caption').textContent = caption || '';
  box.classList.add('open');
}

function renderGalleryCard(item, idx) {
  const lang = getLang();
  const title = lang === 'hi' && item.titleHi ? item.titleHi : item.title;
  const caption = lang === 'hi' && item.captionHi ? item.captionHi : item.caption;
  const src = safeGalleryImageUrl(item.imageUrl);
  if (!src) return '';
  return `
    <article class="gallery-card">
      <button type="button" class="gallery-thumb-btn" data-open-gallery="${idx}" aria-label="View ${escapeHtml(title)}">
        <img class="gallery-thumb" src="${escapeHtml(src)}" alt="${escapeHtml(title)}" decoding="async">
        <span class="gallery-zoom-tag">🔍 View</span>
      </button>
      <div class="gallery-body">
        <div><span class="card-cat-badge">${escapeHtml(item.category)}</span></div>
        <h3 class="gallery-title ${lang === 'hi' ? 'hindi' : ''}">${escapeHtml(title)}</h3>
        ${caption ? `<p class="gallery-caption ${lang === 'hi' ? 'hindi' : ''}">${escapeHtml(caption)}</p>` : ''}
      </div>
    </article>
  `;
}

function renderTicker() {
  const el = document.getElementById('announcements-ticker');
  if (!el) return;
  const lang = getLang();
  if (!PORTAL.announcements.length) {
    el.innerHTML = '<span class="ticker-item">Kripansh Cyber Hub &amp; Stationary — Amapatti, Darbhanga (846009)</span>';
    return;
  }
  const itemsHtml = PORTAL.announcements
    .map((a) => {
      const txt = escapeHtml(lang === 'hi' && a.titleHi ? a.titleHi : a.title);
      const badge = escapeHtml(a.badge || 'UPDATE');
      const href = safeUrl(a.linkUrl, false);
      return href
        ? `<a class="ticker-item" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"><span class="ticker-item-badge">${badge}</span><span>${txt} ↗</span></a>`
        : `<span class="ticker-item"><span class="ticker-item-badge">${badge}</span><span>${txt}</span></span>`;
    })
    .join('');
  el.innerHTML = itemsHtml + itemsHtml;
}

function openNotificationModal(n) {
  const modal = document.getElementById('detail-modal');
  if (!modal || !n) return;
  const lang = getLang();
  const title = lang === 'hi' && n.titleHi ? n.titleHi : n.title;

  document.getElementById('modal-badge').textContent = `${n.subCategory} • ${n.status}`;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-subtitle').textContent = n.department;

  const docsHtml = (n.requiredDocs || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('');
  const applyHref = safeUrl(n.officialApplyUrl, false);
  const pdfHref = safeUrl(n.notificationPdfUrl, true);
  const sourceHref = safeUrl(n.sourceUrl, false);

  document.getElementById('modal-body').innerHTML = `
    <div class="card-meta-grid">
      <div class="meta-item"><strong>Advt. / Reference</strong><span>${escapeHtml(n.advtNumber || 'Official Update')}</span></div>
      <div class="meta-item"><strong>Vacancies / Scope</strong><span>${escapeHtml(n.vacancies || n.courseOrLevel || 'See Notice')}</span></div>
      <div class="meta-item"><strong>Qualification</strong><span>${escapeHtml(n.qualification || 'Per Official Notice')}</span></div>
      <div class="meta-item"><strong>Age Limit</strong><span>${escapeHtml(n.ageLimit || 'Per Rules')}</span></div>
      <div class="meta-item"><strong>Start Date</strong><span>${escapeHtml(n.startDate || 'Per Notice')}</span></div>
      <div class="meta-item"><strong>Last Date / Schedule</strong><span>${escapeHtml(n.lastDate || n.examOrResultDate || 'Check Portal')}</span></div>
      <div class="meta-item"><strong>Application Fee</strong><span>${escapeHtml(n.applicationFee || 'Per Portal')}</span></div>
      <div class="meta-item"><strong>Selection Process</strong><span>${escapeHtml(n.selectionProcess || 'Per Official Notification')}</span></div>
    </div>
    ${n.eligibility ? `<div class="modal-section-box"><h4>Eligibility</h4><p style="margin:0; font-size:0.9rem;">${escapeHtml(n.eligibility)}</p></div>` : ''}
    ${docsHtml ? `<div class="modal-section-box"><h4>Required Documents</h4><ul class="doc-preview-list" style="background:#fff;">${docsHtml}</ul></div>` : ''}
    ${n.instructions ? `<div class="modal-section-box"><h4>Instructions &amp; Verification Note</h4><p style="margin:0; font-size:0.9rem;">${escapeHtml(n.instructions)}</p></div>` : ''}
    <div class="card-source-bar">
      <span><strong>Published:</strong> ${escapeHtml(n.publishedDate)}</span>
      <span><strong>Last Verified:</strong> ${escapeHtml(n.lastVerifiedDate)}</span>
      ${sourceHref ? `<a href="${escapeHtml(sourceHref)}" target="_blank" rel="noopener noreferrer" style="color:var(--blue-600); font-weight:700;">Source (${escapeHtml(n.sourceName)}) ↗</a>` : ''}
    </div>
  `;

  document.getElementById('modal-footer').innerHTML = `
    <a class="btn btn-whatsapp btn-sm" href="${escapeHtml(buildWhatsappUrl(`Hello Kripansh Cyber Hub, I need help with: ${n.title}`))}" target="_blank" rel="noopener noreferrer">WhatsApp (8178054916)</a>
    <a class="btn btn-accent btn-sm" href="inquiry.html?service=${encodeURIComponent(n.title)}">Get Form Assistance</a>
    ${pdfHref ? `<a class="btn btn-outline btn-sm" href="${escapeHtml(pdfHref)}" target="_blank" rel="noopener noreferrer">Official PDF ↗</a>` : ''}
    ${applyHref ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(applyHref)}" target="_blank" rel="noopener noreferrer">Official Portal ↗</a>` : ''}
  `;
  modal.classList.add('open');
}

function buildPagination(kind, current, totalPages, totalItems) {
  const btns = [];
  btns.push(`<button type="button" class="tab-btn" data-page-kind="${kind}" data-page="${Math.max(1, current - 1)}" ${current <= 1 ? 'disabled' : ''}>← Prev</button>`);
  for (let p = 1; p <= totalPages; p += 1) {
    btns.push(`<button type="button" class="tab-btn ${p === current ? 'active' : ''}" data-page-kind="${kind}" data-page="${p}">${p}</button>`);
  }
  btns.push(`<button type="button" class="tab-btn" data-page-kind="${kind}" data-page="${Math.min(totalPages, current + 1)}" ${current >= totalPages ? 'disabled' : ''}>Next →</button>`);
  return `<span style="font-size:0.84rem; color:var(--grey-500); font-weight:600;">Page ${current} of ${totalPages} (${totalItems} items)</span><div class="pagination-buttons">${btns.join('')}</div>`;
}

function detectSensitiveInput(text) {
  const c = String(text || '');
  if (/(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/.test(c)) return 'Privacy Guard: Do not enter a 12-digit Aadhaar number in online forms.';
  if (/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/.test(c)) return 'Privacy Guard: Do not enter a PAN number in online forms.';
  if (/\b(otp|one time password|mpin|password)\s*(is|:|=)?\s*\d{4,8}\b/i.test(c)) return 'Security Guard: Never share OTPs or passwords online.';
  return '';
}

function bindInquiryForm(formId, feedbackId, isQuickContact = false) {
  const form = document.getElementById(formId);
  const fb = document.getElementById(feedbackId);
  if (!form || !fb) return;

  // Populate category & service query params if present
  const params = new URLSearchParams(window.location.search);
  const catInput = document.getElementById('inq-category');
  const svcInput = document.getElementById('inq-service');
  if (catInput && params.get('category')) {
    for (const opt of catInput.options) {
      if (opt.value.toLowerCase() === params.get('category').toLowerCase()) {
        catInput.value = opt.value;
        break;
      }
    }
  }
  if (svcInput && params.get('service')) {
    svcInput.value = params.get('service');
  }

  function refreshDatalist() {
    const dl = document.getElementById('inq-service-suggestions');
    if (!dl || !catInput) return;
    const cat = catInput.value;
    const list = cat ? PORTAL.services.filter((s) => s.categoryName === cat) : PORTAL.services;
    dl.innerHTML = list.map((s) => `<option value="${escapeHtml(s.title)}"></option>`).join('');
  }
  refreshDatalist();
  catInput?.addEventListener('change', refreshDatalist);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    fb.className = '';
    fb.classList.remove('hidden');

    const payload = isQuickContact
      ? {
          customerName: document.getElementById('qc-name')?.value.trim() || '',
          mobile: document.getElementById('qc-mobile')?.value.trim() || '',
          email: '',
          serviceCategory: 'General Contact',
          serviceRequired: 'Contact Us Message',
          message: document.getElementById('qc-message')?.value.trim() || '',
          preferredContactMethod: 'WhatsApp',
          inquiryType: 'contact_message'
        }
      : {
          customerName: document.getElementById('inq-name')?.value.trim() || '',
          mobile: document.getElementById('inq-mobile')?.value.trim() || '',
          email: document.getElementById('inq-email')?.value.trim() || '',
          serviceCategory: catInput?.value || '',
          serviceRequired: svcInput?.value.trim() || '',
          message: document.getElementById('inq-message')?.value.trim() || '',
          preferredContactMethod: document.getElementById('inq-method')?.value || 'WhatsApp',
          websiteHoneypot: document.getElementById('inq-hp')?.value || '',
          inquiryType: 'service_inquiry'
        };

    if (payload.customerName.length < 2) {
      fb.className = 'error-box';
      fb.textContent = 'Please enter your full name (at least 2 characters).';
      return;
    }
    const digitsOnly = payload.mobile.replace(/\D/g, '');
    const normalizedMobile = digitsOnly.length === 12 && digitsOnly.startsWith('91') ? digitsOnly.slice(2) : digitsOnly;
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      fb.className = 'error-box';
      fb.textContent = 'Please enter a valid 10-digit Indian mobile number starting with 6–9.';
      return;
    }
    if (!payload.serviceRequired) {
      fb.className = 'error-box';
      fb.textContent = 'Please enter the service name you need help with.';
      return;
    }

    const sensitiveErr = detectSensitiveInput(`${payload.customerName} ${payload.serviceRequired} ${payload.message}`);
    if (sensitiveErr) {
      fb.className = 'error-box';
      fb.textContent = sensitiveErr;
      return;
    }

    const renderSuccess = (ref, viaBackend) => {
      const waText = `नमस्ते, मैंने Kripansh Cyber Hub पर Inquiry भेजी है।\nRef: ${ref}\nName: ${payload.customerName}\nMobile: ${normalizedMobile}\nService: ${payload.serviceRequired}\nMessage: ${payload.message || '-'}`;
      const mailSubject = encodeURIComponent(`Inquiry ${ref}: ${payload.serviceRequired}`);
      const mailBody = encodeURIComponent(`Name: ${payload.customerName}\nMobile: ${normalizedMobile}\nService: ${payload.serviceRequired}\nMessage: ${payload.message || '-'}`);
      fb.className = 'success-box';
      fb.innerHTML = `
        <div>${viaBackend ? 'Inquiry saved securely!' : 'Ready to send directly to Kripansh Cyber Hub!'} Reference ID: <strong>${escapeHtml(ref)}</strong></div>
        <div style="font-size:0.85rem;">Our desk will assist you via ${escapeHtml(payload.preferredContactMethod)}. Send on WhatsApp or Email now:</div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <a class="btn btn-whatsapp btn-sm" href="${escapeHtml(buildWhatsappUrl(waText))}" target="_blank" rel="noopener noreferrer">Send on WhatsApp (8178054916) ↗</a>
          <a class="btn btn-outline btn-sm" href="mailto:1rksuman2@gmail.com?subject=${mailSubject}&body=${mailBody}">Email Us ↗</a>
        </div>
      `;
      form.reset();
    };

    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json') || [404, 405, 501].includes(res.status)) {
        const ref = `KCH-WA-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        renderSuccess(ref, false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        fb.className = 'error-box';
        fb.textContent = data.error || 'Please check your input and try again.';
        return;
      }
      renderSuccess(data.inquiry?.referenceCode || 'KCH-SAVED', true);
    } catch {
      const ref = `KCH-WA-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      renderSuccess(ref, false);
    }
  });
}

function initGalleryBrowser(gridId, tabsId, searchInputId = '') {
  const grid = document.getElementById(gridId);
  if (!grid) return;

  let activeCat = 'ALL';
  let q = '';

  const render = () => {
    const ql = q.trim().toLowerCase();
    const filtered = PORTAL.gallery.filter((item) => {
      if (activeCat !== 'ALL' && item.category !== activeCat) return false;
      if (!ql) return true;
      return (
        item.title.toLowerCase().includes(ql) ||
        (item.titleHi || '').toLowerCase().includes(ql) ||
        (item.caption || '').toLowerCase().includes(ql) ||
        (item.category || '').toLowerCase().includes(ql)
      );
    });
    LIGHTBOX_ITEMS = filtered;
    grid.innerHTML = filtered.length
      ? filtered.map((item, idx) => renderGalleryCard(item, idx)).join('')
      : '<div class="empty-state" style="grid-column:1/-1;">No gallery photos matching this filter.</div>';
  };

  const tabs = document.getElementById(tabsId);
  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-gallery-cat]');
    if (!btn) return;
    tabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeCat = btn.dataset.galleryCat;
    render();
  });

  if (searchInputId) {
    document.getElementById(searchInputId)?.addEventListener('input', (e) => {
      q = e.target.value;
      render();
    });
  }
  render();
}

function initPageController(page) {
  if (page === 'home') {
    const svcCount = document.getElementById('stat-services-count');
    const updCount = document.getElementById('stat-updates-count');
    if (svcCount) svcCount.textContent = String(PORTAL.services.length);
    if (updCount) updCount.textContent = String(PORTAL.notifications.length);

    const featuredSvcGrid = document.getElementById('home-featured-services');
    if (featuredSvcGrid) {
      const featured = PORTAL.services.filter((s) => s.isFeatured).slice(0, 6);
      featuredSvcGrid.innerHTML = featured.map(renderServiceCard).join('');
    }
    const jobsGrid = document.getElementById('home-latest-jobs');
    if (jobsGrid) {
      const jobs = PORTAL.notifications.filter((n) => n.sectionType === 'job').slice(0, 4);
      jobsGrid.innerHTML = jobs.map((j) => renderNotificationCard(j, true)).join('');
    }
    const eduGrid = document.getElementById('home-edu-updates');
    if (eduGrid) {
      const edu = PORTAL.notifications.filter((n) => ['admission', 'lnmu_update', 'university_update', 'result', 'admit_card'].includes(n.sectionType)).slice(0, 4);
      eduGrid.innerHTML = edu.map((e) => renderNotificationCard(e, false)).join('');
    }
    initGalleryBrowser('home-gallery-grid', 'home-gallery-tabs');
    bindInquiryForm('customer-inquiry-form', 'inquiry-feedback', false);
  }

  if (page === 'gallery') {
    initGalleryBrowser('gallery-grid', 'gallery-tabs', 'gallery-search-input');
  }

  if (page === 'services') {
    let cat = new URLSearchParams(window.location.search).get('category') || 'ALL';
    let q = '';
    let pg = 1;
    const perPage = 12;

    const render = () => {
      const grid = document.getElementById('services-grid');
      const pag = document.getElementById('services-pagination');
      const label = document.getElementById('services-showing-label');
      if (!grid) return;

      const ql = q.trim().toLowerCase();
      const filtered = PORTAL.services.filter((s) => {
        if (cat !== 'ALL' && s.categoryCode !== cat) return false;
        if (!ql) return true;
        return s.title.toLowerCase().includes(ql) || (s.titleHi || '').toLowerCase().includes(ql) || s.shortDesc.toLowerCase().includes(ql);
      });
      const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
      if (pg > totalPages) pg = totalPages;
      const slice = filtered.slice((pg - 1) * perPage, pg * perPage);
      if (label) label.textContent = `Showing ${slice.length} of ${filtered.length} services`;
      grid.innerHTML = slice.length ? slice.map(renderServiceCard).join('') : '<div class="empty-state" style="grid-column:1/-1;">No matching services found.</div>';
      if (pag) pag.innerHTML = buildPagination('svc', pg, totalPages, filtered.length);
    };

    document.querySelectorAll('#service-category-tabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.category === cat);
    });
    document.getElementById('service-category-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-category]');
      if (!btn) return;
      document.querySelectorAll('#service-category-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      cat = btn.dataset.category;
      pg = 1;
      render();
    });
    document.getElementById('service-search-input')?.addEventListener('input', (e) => {
      q = e.target.value;
      pg = 1;
      render();
    });
    document.addEventListener('click', (e) => {
      const pBtn = e.target.closest('button[data-page-kind="svc"]');
      if (pBtn && !pBtn.disabled) {
        pg = Number(pBtn.dataset.page);
        render();
      }
    });
    render();
  }

  if (page === 'jobs' || page === 'upcoming-jobs') {
    let statusFilter = page === 'upcoming-jobs' ? 'Upcoming' : 'All';
    let qualFilter = 'All';
    let deptFilter = 'All';
    let stateFilter = 'All';
    let sortMode = 'newest';
    let q = '';
    let pg = 1;
    const perPage = 6;

    const statusSel = document.getElementById('jobs-status-select');
    if (statusSel && page === 'upcoming-jobs') statusSel.value = 'Upcoming';

    const render = () => {
      const grid = document.getElementById('jobs-grid');
      const pag = document.getElementById('jobs-pagination');
      if (!grid) return;

      const ql = q.trim().toLowerCase();
      let list = PORTAL.notifications.filter((n) => {
        if (n.sectionType !== 'job') return false;
        if (statusFilter !== 'All' && n.status !== statusFilter && n.subCategory !== statusFilter) return false;
        if (qualFilter !== 'All' && !(n.qualification || '').toLowerCase().includes(qualFilter.toLowerCase())) return false;
        if (deptFilter !== 'All' && !(n.department || '').toLowerCase().includes(deptFilter.toLowerCase())) return false;
        if (stateFilter !== 'All' && !(n.stateName || '').toLowerCase().includes(stateFilter.toLowerCase())) return false;
        if (!ql) return true;
        return n.title.toLowerCase().includes(ql) || n.department.toLowerCase().includes(ql) || (n.advtNumber || '').toLowerCase().includes(ql);
      });

      if (sortMode === 'oldest') {
        list = [...list].sort((a, b) => a.publishedDate.localeCompare(b.publishedDate));
      } else {
        list = [...list].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
      }

      const totalPages = Math.max(1, Math.ceil(list.length / perPage));
      if (pg > totalPages) pg = totalPages;
      const slice = list.slice((pg - 1) * perPage, pg * perPage);
      grid.innerHTML = slice.length ? slice.map((j) => renderNotificationCard(j, true)).join('') : '<div class="empty-state" style="grid-column:1/-1;">No matching job notifications.</div>';
      if (pag) pag.innerHTML = buildPagination('jobs', pg, totalPages, list.length);
    };

    document.getElementById('jobs-subcat-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-subcat]');
      if (!btn) return;
      document.querySelectorAll('#jobs-subcat-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      statusFilter = btn.dataset.subcat;
      pg = 1;
      render();
    });
    statusSel?.addEventListener('change', (e) => { statusFilter = e.target.value; pg = 1; render(); });
    document.getElementById('jobs-qual-select')?.addEventListener('change', (e) => { qualFilter = e.target.value; pg = 1; render(); });
    document.getElementById('jobs-dept-select')?.addEventListener('change', (e) => { deptFilter = e.target.value; pg = 1; render(); });
    document.getElementById('jobs-state-select')?.addEventListener('change', (e) => { stateFilter = e.target.value; pg = 1; render(); });
    document.getElementById('jobs-sort-select')?.addEventListener('change', (e) => { sortMode = e.target.value; render(); });
    document.getElementById('jobs-search-input')?.addEventListener('input', (e) => { q = e.target.value; pg = 1; render(); });
    document.addEventListener('click', (e) => {
      const pBtn = e.target.closest('button[data-page-kind="jobs"]');
      if (pBtn && !pBtn.disabled) { pg = Number(pBtn.dataset.page); render(); }
    });
    render();
  }

  if (['admission', 'university-updates', 'lnmu-updates'].includes(page)) {
    let subFilter = 'All';
    let q = '';
    const render = () => {
      const grid = document.getElementById('edu-grid');
      if (!grid) return;
      const ql = q.trim().toLowerCase();
      const targetTypes =
        page === 'lnmu-updates'
          ? new Set(['lnmu_update'])
          : new Set(['admission', 'lnmu_update', 'university_update']);
      const list = PORTAL.notifications.filter((n) => {
        if (!targetTypes.has(n.sectionType)) return false;
        if (subFilter !== 'All' && !`${n.subCategory} ${n.title} ${n.instructions}`.toLowerCase().includes(subFilter.toLowerCase())) return false;
        if (!ql) return true;
        return n.title.toLowerCase().includes(ql) || n.department.toLowerCase().includes(ql);
      });
      grid.innerHTML = list.length ? list.map((n) => renderNotificationCard(n, false)).join('') : '<div class="empty-state" style="grid-column:1/-1;">No matching admission or university updates.</div>';
    };
    document.getElementById('edu-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      document.querySelectorAll('#edu-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      subFilter = btn.dataset.filter;
      render();
    });
    document.getElementById('edu-search-input')?.addEventListener('input', (e) => { q = e.target.value; render(); });
    render();
  }

  if (['results', 'admit-cards', 'answer-keys'].includes(page)) {
    let catFilter = page === 'admit-cards' ? 'Admit Cards' : page === 'answer-keys' ? 'Answer Keys' : 'ALL';
    let q = '';
    const render = () => {
      const grid = document.getElementById('results-hub-grid');
      if (!grid) return;
      const ql = q.trim().toLowerCase();
      const allowed = new Set(['result', 'admit_card', 'answer_key', 'cutoff', 'exam_notice']);
      const list = PORTAL.notifications.filter((n) => {
        if (!allowed.has(n.sectionType)) return false;
        if (catFilter !== 'ALL' && n.subCategory !== catFilter) return false;
        if (!ql) return true;
        return n.title.toLowerCase().includes(ql) || n.department.toLowerCase().includes(ql) || n.subCategory.toLowerCase().includes(ql);
      });
      grid.innerHTML = list.length ? list.map((n) => renderNotificationCard(n, false)).join('') : '<div class="empty-state" style="grid-column:1/-1;">No matching results or notifications found.</div>';
    };
    document.getElementById('results-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-section]');
      if (!btn) return;
      document.querySelectorAll('#results-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      catFilter = btn.dataset.section;
      render();
    });
    document.getElementById('results-search-input')?.addEventListener('input', (e) => { q = e.target.value; render(); });
    render();
  }

  if (page === 'scholarships' || page === 'schemes') {
    const grid = document.getElementById('welfare-grid');
    if (grid) {
      const list = PORTAL.notifications.filter((n) =>
        page === 'scholarships' ? n.sectionType === 'scholarship' : ['scheme', 'scholarship'].includes(n.sectionType)
      );
      grid.innerHTML = list.length ? list.map((n) => renderNotificationCard(n, false)).join('') : '<div class="empty-state">No updates available.</div>';
    }
  }

  if (['certificates', 'bihar-services', 'online-assistance', 'printing-stationery', 'graphic-designing', 'video-editing'].includes(page)) {
    const grid = document.getElementById('page-services-grid');
    if (grid) {
      let filtered = [];
      if (page === 'certificates') filtered = PORTAL.services.filter((s) => s.categoryCode === 'B');
      else if (page === 'bihar-services') filtered = PORTAL.services.filter((s) => s.categoryCode === 'G' || s.categoryCode === 'B');
      else if (page === 'online-assistance') filtered = PORTAL.services.filter((s) => ['Online Form Filling', 'Online Registration', 'Document Upload Assistance'].includes(s.title) || s.categoryCode === 'A');
      else if (page === 'printing-stationery') filtered = PORTAL.services.filter((s) => ['Scanning', 'Photocopy', 'Colour Printing', 'Black & White Printing', 'Lamination', 'Passport Size Photo', 'Stationery Products'].includes(s.title));
      else if (page === 'graphic-designing') filtered = PORTAL.services.filter((s) => ['Resume', 'Biodata', 'Marriage Card', 'Banner', 'Poster', 'Election Poster', 'Social Media Graphics', 'Photo Editing'].includes(s.title));
      else if (page === 'video-editing') filtered = PORTAL.services.filter((s) => ['Wedding Video Editing', 'Cinematic Video Editing', 'Video Production'].includes(s.title));
      grid.innerHTML = filtered.map(renderServiceCard).join('');
    }
  }

  if (page === 'inquiry') {
    bindInquiryForm('customer-inquiry-form', 'inquiry-feedback', false);
  }
  if (page === 'contact') {
    bindInquiryForm('quick-contact-form', 'qc-feedback', true);
  }
}

async function bootstrap() {
  const activePage = document.body.dataset.page || 'home';
  mountHeaderAndFooter(activePage);
  applyTranslations(getLang());
  mountFloatingWhatsapp(getLang());

  // Wire header controls
  document.addEventListener('click', (e) => {
    const langBtn = e.target.closest('[data-lang-switch]');
    if (langBtn) {
      setLang(langBtn.getAttribute('data-lang-switch'));
      return;
    }
    const viewSvc = e.target.closest('[data-view-service]');
    if (viewSvc) {
      const svc = PORTAL.services.find((s) => s.id === Number(viewSvc.dataset.viewService));
      openServiceModal(svc);
      return;
    }
    const inqSvc = e.target.closest('[data-inquire-service]');
    if (inqSvc) {
      const svc = PORTAL.services.find((s) => s.id === Number(inqSvc.dataset.inquireService));
      if (svc) {
        window.location.href = `inquiry.html?category=${encodeURIComponent(svc.categoryName)}&service=${encodeURIComponent(svc.title)}`;
      }
      return;
    }
    const viewNotif = e.target.closest('[data-view-notif]');
    if (viewNotif) {
      const n = PORTAL.notifications.find((item) => item.id === Number(viewNotif.dataset.viewNotif));
      openNotificationModal(n);
      return;
    }
    const openGal = e.target.closest('[data-open-gallery]');
    if (openGal) {
      showLightboxAt(Number(openGal.dataset.openGallery));
      return;
    }
    const dropBtn = e.target.closest('[data-dropdown-toggle]');
    if (dropBtn) {
      const parent = dropBtn.closest('.nav-item');
      const isOpen = parent?.classList.contains('open');
      document.querySelectorAll('.nav-item.open').forEach((n) => n.classList.remove('open'));
      if (!isOpen && parent) {
        parent.classList.add('open');
        dropBtn.setAttribute('aria-expanded', 'true');
      } else {
        dropBtn.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    if (!e.target.closest('.nav-item')) {
      document.querySelectorAll('.nav-item.open').forEach((n) => n.classList.remove('open'));
    }
  });

  // Mobile Drawer, Modal & Gallery Lightbox Events
  const drawer = document.getElementById('mobile-drawer');
  document.getElementById('mobile-menu-open')?.addEventListener('click', () => drawer?.classList.add('open'));
  document.getElementById('mobile-menu-close')?.addEventListener('click', () => drawer?.classList.remove('open'));
  drawer?.addEventListener('click', (e) => { if (e.target === drawer) drawer.classList.remove('open'); });
  document.getElementById('modal-close-btn')?.addEventListener('click', () => document.getElementById('detail-modal')?.classList.remove('open'));
  document.getElementById('detail-modal')?.addEventListener('click', (e) => { if (e.target.id === 'detail-modal') e.target.classList.remove('open'); });

  const lightbox = document.getElementById('gallery-lightbox');
  document.getElementById('lb-close-btn')?.addEventListener('click', () => lightbox?.classList.remove('open'));
  document.getElementById('lb-prev-btn')?.addEventListener('click', () => showLightboxAt(LIGHTBOX_INDEX - 1));
  document.getElementById('lb-next-btn')?.addEventListener('click', () => showLightboxAt(LIGHTBOX_INDEX + 1));
  lightbox?.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.classList.remove('open'); });
  document.addEventListener('keydown', (e) => {
    if (!lightbox?.classList.contains('open')) return;
    if (e.key === 'Escape') lightbox.classList.remove('open');
    if (e.key === 'ArrowLeft') showLightboxAt(LIGHTBOX_INDEX - 1);
    if (e.key === 'ArrowRight') showLightboxAt(LIGHTBOX_INDEX + 1);
  });

  // Global search
  document.getElementById('global-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    performGlobalSearch(document.getElementById('global-search-input')?.value, PORTAL, renderNotificationCard);
  });
  document.getElementById('mobile-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    performGlobalSearch(document.getElementById('mobile-search-input')?.value, PORTAL, renderNotificationCard);
  });
  document.getElementById('clear-global-search')?.addEventListener('click', () => {
    const i = document.getElementById('global-search-input');
    const m = document.getElementById('mobile-search-input');
    if (i) i.value = '';
    if (m) m.value = '';
    document.getElementById('global-search-results')?.classList.add('hidden');
  });

  // Load API data (or fall back seamlessly to static snapshot on GitHub Pages / Netlify)
  const applyPortalData = (data) => {
    PORTAL.services = data.services || [];
    PORTAL.notifications = data.notifications || [];
    PORTAL.announcements = data.announcements || [];
    PORTAL.gallery = data.gallery || [];
    PORTAL.settings = data.settings || {};
  };

  let loaded = false;
  try {
    const res = await fetch('/api/portal-data', { headers: { Accept: 'application/json' } });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      applyPortalData(await res.json());
      loaded = true;
    }
  } catch {
    // Fallback to bundled static snapshot below
  }

  if (!loaded) {
    try {
      const snapRes = await fetch('assets/data/portal-snapshot.json', { headers: { Accept: 'application/json' } });
      if (snapRes.ok) {
        applyPortalData(await snapRes.json());
      }
    } catch (err) {
      console.error('Portal static snapshot load error:', err);
    }
  }

  renderTicker();
  initPageController(activePage);

  window.addEventListener('kch:langchange', (ev) => {
    mountFloatingWhatsapp(ev.detail.lang);
    renderTicker();
    initPageController(activePage);
  });
}

document.addEventListener('DOMContentLoaded', bootstrap);
