/**
 * Kripyansh Cyber Hub & Stationary — Service Directory & Modal Renderer
 */
import { getLang, t } from './language.js?v=20261229b';
import { buildServiceWhatsappUrl } from './whatsapp.js?v=20261229b';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(raw, allowPdfRelative = true) {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (allowPdfRelative && /^\/uploads\/pdfs\/[a-zA-Z0-9._-]+\.pdf$/.test(val)) return val;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

export function getServiceIconSvg(iconName) {
  const paths = {
    'credit-card': '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    'qr-code': '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 19h2v2h-2zM19 14h2v3h-2z"/>',
    'fingerprint': '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/>',
    'badge-check': '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
    'graduation-cap': '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    'briefcase': '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    'car': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    'landmark': '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
    'printer': '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    'map': '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
    'video': '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'
  };
  const inner =
    paths[iconName] ||
    '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>';
  return `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function renderServiceCard(svc) {
  const lang = getLang();
  const title = lang === 'hi' && svc.titleHi ? svc.titleHi : svc.title;
  const subTitle = lang === 'hi' && svc.titleHi ? svc.title : (svc.titleHi || '');
  const docs = Array.isArray(svc.requiredDocs) ? svc.requiredDocs.slice(0, 3) : [];
  const officialHref = safeUrl(svc.officialUrl, false);
  const waHref = buildServiceWhatsappUrl(svc.title, lang);

  const portalAction = officialHref
    ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(officialHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('applyNow'))}</a>`
    : `<a class="btn btn-whatsapp btn-sm" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`;

  return `
    <article class="service-card" data-service-id="${svc.id}">
      <div class="card-top">
        <div class="card-icon-box">${getServiceIconSvg(svc.iconName)}</div>
        <span class="card-cat-badge">${escapeHtml(svc.categoryCode)}. ${escapeHtml(svc.categoryName)}</span>
      </div>
      <div>
        <h3 class="card-title ${lang === 'hi' ? 'hindi' : ''}">${escapeHtml(title)}</h3>
        ${subTitle ? `<div style="font-size:0.77rem; color:var(--blue-600); font-weight:700;">${escapeHtml(subTitle)}</div>` : ''}
        <p class="card-desc" style="margin-top:4px;">${escapeHtml(svc.shortDesc)}</p>
      </div>
      ${docs.length ? `<ul class="doc-preview-list">${docs.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>` : ''}
      <div class="fee-split">
        <div><strong style="display:block; color:var(--grey-500); font-size:0.68rem;">${escapeHtml(t('govtFeeLabel'))}</strong><span style="font-weight:700; color:var(--navy-900);">${escapeHtml(svc.govtFee || 'As per official portal')}</span></div>
        <div><strong style="display:block; color:var(--grey-500); font-size:0.68rem;">${escapeHtml(t('centerChargeLabel'))}</strong><span style="font-weight:700; color:var(--mint-700);">${escapeHtml(svc.centerCharge || 'Transparent charge')}</span></div>
      </div>
      <div class="card-actions">
        <button type="button" class="btn btn-outline btn-sm" data-view-service="${svc.id}">${escapeHtml(t('checklistBtn'))}</button>
        ${portalAction}
        <button type="button" class="btn btn-accent btn-sm" data-inquire-service="${svc.id}">${escapeHtml(t('assistanceBtn'))}</button>
      </div>
    </article>
  `;
}

export function openServiceModal(svc) {
  const modal = document.getElementById('detail-modal');
  if (!modal || !svc) return;
  const lang = getLang();
  const title = lang === 'hi' && svc.titleHi ? svc.titleHi : svc.title;

  document.getElementById('modal-badge').textContent = `${svc.categoryCode}. ${svc.categoryName}`;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-subtitle').textContent = svc.officialPortalName || 'Kripyansh Cyber Hub & Stationary';

  const docsHtml = (svc.requiredDocs || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('');
  const stepsHtml = (svc.processSteps || [])
    .map((step, idx) => `<li><span class="vstep-num">${idx + 1}</span><span>${escapeHtml(step)}</span></li>`)
    .join('');

  document.getElementById('modal-body').innerHTML = `
    <p style="margin:0; color:var(--grey-700);">${escapeHtml(svc.shortDesc)}</p>
    <div class="card-meta-grid">
      <div class="meta-item"><strong>Eligibility</strong><span>${escapeHtml(svc.eligibility || 'As per official norms')}</span></div>
      <div class="meta-item"><strong>Turnaround Time</strong><span>${escapeHtml(svc.turnaroundTime || 'Same day')}</span></div>
      <div class="meta-item"><strong>${escapeHtml(t('govtFeeLabel'))}</strong><span>${escapeHtml(svc.govtFee || 'Per Official Portal')}</span></div>
      <div class="meta-item"><strong>${escapeHtml(t('centerChargeLabel'))}</strong><span>${escapeHtml(svc.centerCharge || 'Transparent Center Charge')}</span></div>
    </div>
    <div class="modal-section-box">
      <h4>Required Documents Checklist</h4>
      <ul class="doc-preview-list" style="background:#fff;">${docsHtml || '<li>Bring valid identity &amp; supporting documents</li>'}</ul>
    </div>
    <div class="modal-section-box">
      <h4>Application Procedure (Step-by-Step)</h4>
      <ul class="vertical-timeline">${stepsHtml}</ul>
    </div>
  `;

  const officialHref = safeUrl(svc.officialUrl, false);
  const waHref = buildServiceWhatsappUrl(svc.title, lang);
  const inquiryHref = `inquiry.html?category=${encodeURIComponent(svc.categoryName)}&service=${encodeURIComponent(svc.title)}`;

  document.getElementById('modal-footer').innerHTML = `
    <a class="btn btn-whatsapp btn-sm" href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer">WhatsApp (8178054916)</a>
    <a class="btn btn-accent btn-sm" href="${escapeHtml(inquiryHref)}">${escapeHtml(t('assistanceBtn'))}</a>
    ${officialHref ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(officialHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('applyNow'))}</a>` : ''}
  `;

  modal.classList.add('open');
}
