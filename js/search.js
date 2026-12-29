/**
 * Kripyansh Cyber Hub & Stationary — Cross-Portal Search Module
 */
import { escapeHtml, renderServiceCard } from './services.js?v=20261229b';

export function performGlobalSearch(query, { services, notifications }, renderNotificationCard) {
  const q = String(query || '').trim();
  const panel = document.getElementById('global-search-results');
  const grid = document.getElementById('global-search-grid');
  const termEl = document.getElementById('global-search-term');
  const countEl = document.getElementById('global-search-count');
  if (!panel || !grid) return;

  if (!q) {
    panel.classList.add('hidden');
    return;
  }

  const ql = q.toLowerCase();
  const matchedServices = services.filter(
    (s) =>
      s.title.toLowerCase().includes(ql) ||
      (s.titleHi || '').toLowerCase().includes(ql) ||
      s.shortDesc.toLowerCase().includes(ql) ||
      s.categoryName.toLowerCase().includes(ql)
  );
  const matchedNotifs = notifications.filter(
    (n) =>
      n.title.toLowerCase().includes(ql) ||
      (n.titleHi || '').toLowerCase().includes(ql) ||
      n.department.toLowerCase().includes(ql) ||
      (n.advtNumber || '').toLowerCase().includes(ql) ||
      n.subCategory.toLowerCase().includes(ql)
  );

  if (termEl) termEl.textContent = q;
  const total = matchedServices.length + matchedNotifs.length;
  if (countEl) {
    countEl.textContent = `${total} matching result(s) across Services, Jobs, Admissions, Results & Scholarships.`;
  }

  if (!total) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No results found for "${escapeHtml(q)}". Try <a href="inquiry.html" style="color:var(--blue-600); font-weight:700;">submitting an inquiry</a> or WhatsApp 8178054916.</div>`;
  } else {
    grid.innerHTML = [
      ...matchedServices.slice(0, 8).map(renderServiceCard),
      ...matchedNotifs.slice(0, 6).map((n) => renderNotificationCard(n, n.sectionType === 'job'))
    ].join('');
  }

  panel.classList.remove('hidden');
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
