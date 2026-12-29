/**
 * Kripyansh Cyber Hub & Stationary — Modular Secure Admin Dashboard Engine
 * Handles RBAC authentication, CSRF protection, full CRUD, PDF uploads,
 * Automatic Update Fetcher + Pending Review Queue, Inquiries & Settings.
 */

const ADMIN = {
  csrfToken: '',
  user: null,
  overview: null
};

const ADMIN_NAV = [
  { href: 'dashboard.html', page: 'dashboard', label: 'Dashboard Overview' },
  { href: 'jobs.html', page: 'jobs', label: 'Manage Jobs' },
  { href: 'admissions.html', page: 'admissions', label: 'Manage Admissions & LNMU' },
  { href: 'results.html', page: 'results', label: 'Manage Results & Admit Cards' },
  { href: 'scholarships.html', page: 'scholarships', label: 'Scholarships & Schemes' },
  { href: 'services.html', page: 'services', label: 'Manage Services (A–H)' },
  { href: 'gallery.html', page: 'gallery', label: 'Manage Gallery Photos' },
  { href: 'social.html', page: 'social', label: 'Founder Profile & Social Links' },
  { href: 'updates.html', page: 'updates', label: 'Auto Updates, Pending & Ticker' },
  { href: 'inquiries.html', page: 'inquiries', label: 'Customer Inquiries' },
  { href: 'settings.html', page: 'settings', label: 'Website Settings & Security' }
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(raw, allowPdfRelative = true) {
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

function safeGalleryImageUrl(raw) {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (/^\/uploads\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp)$/i.test(val)) return val;
  if (/^assets\/images\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(val)) return val;
  return safeUrl(val, false);
}

function showFeedback(el, ok, msg) {
  if (!el) return;
  el.className = ok ? 'success-box' : 'error-box';
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET' && ADMIN.csrfToken) {
    headers.set('X-CSRF-Token', ADMIN.csrfToken);
  }
  const res = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function mountAdminShell(activePage) {
  const shellHeader = document.getElementById('admin-header-mount');
  const shellSidebar = document.getElementById('admin-sidebar-mount');
  if (shellHeader) {
    shellHeader.innerHTML = `
      <header class="site-header">
        <div class="container header-main">
          <a class="brand" href="../index.html">
            <img class="brand-logo" src="../assets/logo/logo.svg" alt="Kripyansh Logo" width="42" height="42">
            <div class="brand-text">
              <span class="brand-hindi hindi">कृपयंश Cyber Hub — Admin</span>
              <span class="brand-title">Portal Management System</span>
            </div>
          </a>
          <div class="header-cta-group">
            <span class="card-cat-badge" id="admin-role-badge">${escapeHtml(ADMIN.user?.username || 'Admin')} (${escapeHtml(ADMIN.user?.role || '')})</span>
            <a class="btn btn-outline btn-sm" href="../index.html" target="_blank" rel="noopener noreferrer">Public Site ↗</a>
            <button type="button" class="btn btn-danger btn-sm" id="admin-logout-btn">Logout</button>
          </div>
        </div>
      </header>
    `;
  }

  if (shellSidebar) {
    const pendingCount = ADMIN.overview?.stats?.pendingApprovals ?? 0;
    const newInqCount = ADMIN.overview?.stats?.newInquiries ?? 0;
    shellSidebar.innerHTML = `
      <div class="admin-sidebar-title">Admin Navigation</div>
      ${ADMIN_NAV.map((item) => {
        let badge = '';
        if (item.page === 'updates' && pendingCount > 0) badge = `<span class="status-badge status-closing">${pendingCount}</span>`;
        if (item.page === 'inquiries' && newInqCount > 0) badge = `<span class="status-badge status-active">${newInqCount}</span>`;
        return `<a class="admin-nav-link ${item.page === activePage ? 'active' : ''}" href="${item.href}"><span>${escapeHtml(item.label)}</span>${badge}</a>`;
      }).join('')}
    `;
  }

  document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
    try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
    window.location.href = 'index.html';
  });
}

// =========================================================================
// REUSABLE NOTIFICATION MANAGER (used by Jobs, Admissions, Results, Scholarships)
// =========================================================================
function renderNotificationModule(container, { title, allowedTypes, defaultType, defaultSubCat }) {
  const allNotifs = (ADMIN.overview?.notifications || []).filter((n) => allowedTypes.includes(n.sectionType));
  const today = new Date().toISOString().slice(0, 10);

  container.innerHTML = `
    <div class="panel-card" style="margin-bottom:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <h2 id="nf-heading" style="margin:0; font-size:1.25rem; color:var(--navy-900);">${escapeHtml(title)} — Publish / Edit</h2>
        <button type="button" class="btn btn-outline btn-sm hidden" id="nf-cancel">Cancel Edit</button>
      </div>

      <form id="nf-form" class="form-grid" novalidate>
        <input type="hidden" id="nf-id">
        <div class="form-grid form-grid-2">
          <div class="form-field">
            <label for="nf-type">Section Type *</label>
            <select id="nf-type" required>
              ${allowedTypes.map((t) => `<option value="${t}" ${t === defaultType ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="nf-sub">Sub-Category Label *</label>
            <input id="nf-sub" type="text" required value="${escapeHtml(defaultSubCat)}">
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-title">Title (English) *</label><input id="nf-title" type="text" required></div>
          <div class="form-field"><label for="nf-title-hi">Title (Hindi - Optional)</label><input id="nf-title-hi" type="text"></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-dept">Department / Board / University *</label><input id="nf-dept" type="text" required></div>
          <div class="form-field"><label for="nf-advt">Advertisement / Ref No.</label><input id="nf-advt" type="text"></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-vac">Vacancies / Course / Scope</label><input id="nf-vac" type="text"></div>
          <div class="form-field"><label for="nf-qual">Qualification / Eligibility</label><input id="nf-qual" type="text"></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-age">Age Limit / Session</label><input id="nf-age" type="text"></div>
          <div class="form-field"><label for="nf-fee">Application Fee</label><input id="nf-fee" type="text"></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-start">Start Date</label><input id="nf-start" type="text" placeholder="YYYY-MM-DD"></div>
          <div class="form-field"><label for="nf-last">Last Date (YYYY-MM-DD auto-expires)</label><input id="nf-last" type="text" placeholder="YYYY-MM-DD"></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-exam">Exam / Result Date</label><input id="nf-exam" type="text"></div>
          <div class="form-field">
            <label for="nf-status">Status *</label>
            <select id="nf-status">
              <option value="Active">Active</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Closing Soon">Closing Soon</option>
              <option value="Application Open">Application Open</option>
              <option value="Application Closed">Application Closed</option>
              <option value="Admit Card Available">Admit Card Available</option>
              <option value="Answer Key Released">Answer Key Released</option>
              <option value="Result Declared">Result Declared</option>
              <option value="Expired">Expired</option>
            </select>
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-apply-url">Official Apply / Portal URL (https://...) *</label><input id="nf-apply-url" type="url" required></div>
          <div class="form-field"><label for="nf-source-url">Official Source URL (https://...) *</label><input id="nf-source-url" type="url" required></div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-source-name">Official Source Name</label><input id="nf-source-name" type="text"></div>
          <div class="form-field"><label for="nf-pdf-url">Notification PDF URL</label><input id="nf-pdf-url" type="text" placeholder="/uploads/pdfs/... or https://..."></div>
        </div>

        <div class="modal-section-box" style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between;">
          <div><strong>Upload Official Notification PDF (Max 5 MB)</strong></div>
          <div style="display:flex; gap:8px; align-items:center;">
            <input id="pdf-upload-input" type="file" accept="application/pdf,.pdf">
            <button type="button" class="btn btn-outline btn-sm" id="pdf-upload-btn">Upload PDF</button>
          </div>
        </div>

        <div class="form-grid form-grid-2">
          <div class="form-field"><label for="nf-pub">Published Date *</label><input id="nf-pub" type="date" value="${today}" required></div>
          <div class="form-field"><label for="nf-ver">Last Verified Date *</label><input id="nf-ver" type="date" value="${today}" required></div>
        </div>

        <div class="form-field"><label for="nf-docs">Required Documents (one per line)</label><textarea id="nf-docs" rows="2"></textarea></div>
        <div class="form-field"><label for="nf-inst">Instructions / Summary</label><textarea id="nf-inst" rows="2"></textarea></div>

        <div id="nf-fb" class="hidden"></div>
        <button type="submit" class="btn btn-primary" id="nf-submit">Publish Notification</button>
      </form>
    </div>

    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Title &amp; Type</th><th>Department</th><th>Dates &amp; Approval</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody id="nf-tbody">
          ${allNotifs.map((n) => `
            <tr>
              <td><span class="card-cat-badge">${escapeHtml(n.sectionType)} • ${escapeHtml(n.subCategory)}</span><br><strong>${escapeHtml(n.title)}</strong></td>
              <td>${escapeHtml(n.department)}</td>
              <td><small>Pub: ${escapeHtml(n.publishedDate)}<br>Last: ${escapeHtml(n.lastDate || '-')}<br><strong>${escapeHtml(n.approvalStatus)}</strong></small></td>
              <td><span class="status-badge ${n.status === 'Expired' || n.status === 'Application Closed' ? 'status-expired' : 'status-active'}">${escapeHtml(n.status)}</span></td>
              <td>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-nf="${n.id}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-nf="${n.id}">Delete</button>
                </div>
              </td>
            </tr>
          `).join('') || '<tr><td colspan="5" style="text-align:center; padding:20px;">No entries yet.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('pdf-upload-btn')?.addEventListener('click', async () => {
    const inp = document.getElementById('pdf-upload-input');
    const fb = document.getElementById('nf-fb');
    if (!inp?.files?.length) return showFeedback(fb, false, 'Select a PDF file first.');
    const fd = new FormData();
    fd.append('pdf', inp.files[0]);
    try {
      const res = await apiFetch('/api/admin/upload-pdf', { method: 'POST', body: fd });
      document.getElementById('nf-pdf-url').value = res.url;
      showFeedback(fb, true, `PDF uploaded: ${res.url}`);
      inp.value = '';
    } catch (err) {
      showFeedback(fb, false, err.message);
    }
  });

  document.getElementById('nf-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('nf-fb');
    const id = document.getElementById('nf-id').value;
    const payload = {
      sectionType: document.getElementById('nf-type').value,
      subCategory: document.getElementById('nf-sub').value.trim(),
      title: document.getElementById('nf-title').value.trim(),
      titleHi: document.getElementById('nf-title-hi').value.trim(),
      department: document.getElementById('nf-dept').value.trim(),
      advtNumber: document.getElementById('nf-advt').value.trim(),
      vacancies: document.getElementById('nf-vac').value.trim(),
      qualification: document.getElementById('nf-qual').value.trim(),
      ageLimit: document.getElementById('nf-age').value.trim(),
      applicationFee: document.getElementById('nf-fee').value.trim(),
      startDate: document.getElementById('nf-start').value.trim(),
      lastDate: document.getElementById('nf-last').value.trim(),
      examOrResultDate: document.getElementById('nf-exam').value.trim(),
      status: document.getElementById('nf-status').value,
      approvalStatus: 'Published',
      officialApplyUrl: document.getElementById('nf-apply-url').value.trim(),
      sourceUrl: document.getElementById('nf-source-url').value.trim(),
      sourceName: document.getElementById('nf-source-name').value.trim(),
      notificationPdfUrl: document.getElementById('nf-pdf-url').value.trim(),
      publishedDate: document.getElementById('nf-pub').value,
      lastVerifiedDate: document.getElementById('nf-ver').value,
      requiredDocs: document.getElementById('nf-docs').value,
      instructions: document.getElementById('nf-inst').value.trim()
    };
    try {
      if (id) {
        await apiFetch(`/api/admin/notifications/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        await apiFetch('/api/admin/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      await refreshAndRender();
    } catch (err) {
      showFeedback(fb, false, err.message);
    }
  });

  document.getElementById('nf-cancel')?.addEventListener('click', () => renderNotificationModule(container, { title, allowedTypes, defaultType, defaultSubCat }));

  container.querySelectorAll('[data-edit-nf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = allNotifs.find((x) => x.id === Number(btn.dataset.editNf));
      if (!n) return;
      document.getElementById('nf-id').value = n.id;
      document.getElementById('nf-type').value = n.sectionType;
      document.getElementById('nf-sub').value = n.subCategory;
      document.getElementById('nf-title').value = n.title;
      document.getElementById('nf-title-hi').value = n.titleHi || '';
      document.getElementById('nf-dept').value = n.department;
      document.getElementById('nf-advt').value = n.advtNumber || '';
      document.getElementById('nf-vac').value = n.vacancies || '';
      document.getElementById('nf-qual').value = n.qualification || '';
      document.getElementById('nf-age').value = n.ageLimit || '';
      document.getElementById('nf-fee').value = n.applicationFee || '';
      document.getElementById('nf-start').value = n.startDate || '';
      document.getElementById('nf-last').value = n.lastDate || '';
      document.getElementById('nf-exam').value = n.examOrResultDate || '';
      document.getElementById('nf-status').value = n.status;
      document.getElementById('nf-apply-url').value = n.officialApplyUrl || '';
      document.getElementById('nf-source-url').value = n.sourceUrl || '';
      document.getElementById('nf-source-name').value = n.sourceName || '';
      document.getElementById('nf-pdf-url').value = n.notificationPdfUrl || '';
      document.getElementById('nf-pub').value = n.publishedDate;
      document.getElementById('nf-ver').value = n.lastVerifiedDate;
      document.getElementById('nf-docs').value = (n.requiredDocs || []).join('\n');
      document.getElementById('nf-inst').value = n.instructions || '';
      document.getElementById('nf-submit').textContent = 'Save Changes';
      document.getElementById('nf-cancel').classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  container.querySelectorAll('[data-del-nf]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this notification?')) return;
      await apiFetch(`/api/admin/notifications/${btn.dataset.delNf}`, { method: 'DELETE' });
      await refreshAndRender();
    });
  });
}

// =========================================================================
// PAGE CONTROLLERS
// =========================================================================
function renderPage(page) {
  const root = document.getElementById('admin-module-root');
  if (!root) return;
  const stats = ADMIN.overview?.stats || {};

  if (page === 'dashboard') {
    const barMax = Math.max(1, stats.publishedNotifications || 1, stats.totalInquiries || 1);
    const barPct = (val) => Math.min(100, Math.round(((val || 0) / barMax) * 100));
    const pendingList = (ADMIN.overview?.notifications || []).filter((n) => n.approvalStatus === 'Pending Review');

    root.innerHTML = `
      <h1 class="section-title" style="margin-bottom:18px;">Dashboard Overview</h1>
      ${ADMIN.user?.mustChangePassword ? '<div class="privacy-alert" style="margin-bottom:16px;">⚠️ Security Alert: Rotate initial generated password in <a href="settings.html" style="text-decoration:underline;">Settings</a> and delete <code>data/.admin-bootstrap.txt</code>.</div>' : ''}
      <div class="admin-stats-grid">
        <div class="admin-stat-card"><div class="num">${stats.totalJobs ?? 0}</div><div class="lbl">Total Jobs</div></div>
        <div class="admin-stat-card"><div class="num">${stats.activeJobs ?? 0}</div><div class="lbl">Active Jobs</div></div>
        <div class="admin-stat-card"><div class="num">${stats.newAdmissions ?? 0}</div><div class="lbl">New Admissions</div></div>
        <div class="admin-stat-card"><div class="num">${stats.latestResults ?? 0}</div><div class="lbl">Latest Results &amp; Admit</div></div>
        <div class="admin-stat-card"><div class="num">${stats.scholarshipUpdates ?? 0}</div><div class="lbl">Scholarship &amp; Schemes</div></div>
        <div class="admin-stat-card"><div class="num" style="color:var(--amber-800);">${stats.pendingApprovals ?? 0}</div><div class="lbl">Pending Approvals</div></div>
        <div class="admin-stat-card"><div class="num">${stats.totalInquiries ?? 0}</div><div class="lbl">Total Inquiries</div></div>
        <div class="admin-stat-card"><div class="num">${stats.galleryCount ?? 0}</div><div class="lbl">Gallery Photos</div></div>
        <div class="admin-stat-card"><div class="num">${stats.publishedNotifications ?? 0}</div><div class="lbl">Published Notifications</div></div>
      </div>

      <div class="chart-grid">
        <div class="panel-card">
          <h2 style="margin:0 0 14px; font-size:1.1rem;">Portal Content &amp; Activity Analytics</h2>
          ${[
            ['Active Services', stats.activeServices ?? 0],
            ['Total Jobs', stats.totalJobs ?? 0],
            ['Admissions & LNMU', stats.newAdmissions ?? 0],
            ['Results & Admit Cards', stats.latestResults ?? 0],
            ['Scholarships & Schemes', stats.scholarshipUpdates ?? 0],
            ['Gallery Photos', stats.galleryCount ?? 0],
            ['Total Inquiries', stats.totalInquiries ?? 0]
          ].map(([label, val]) => `
            <div class="bar-chart-row">
              <strong>${label}</strong>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, barPct(val))}%"></div></div>
              <span>${val}</span>
            </div>
          `).join('')}
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 10px; font-size:1.1rem;">Pending Approvals (${pendingList.length})</h2>
          <p style="font-size:0.85rem; color:var(--grey-500); margin:0 0 12px;">Automatic updates &amp; drafts waiting for moderator/admin approval.</p>
          ${pendingList.length ? pendingList.slice(0, 4).map((p) => `<div style="padding:8px 0; border-bottom:1px solid var(--border-light);"><strong>${escapeHtml(p.title)}</strong><br><small>${escapeHtml(p.sourceName)}</small></div>`).join('') : '<p style="color:var(--mint-700); font-weight:700;">All caught up — zero items waiting for review.</p>'}
          <div style="margin-top:14px; display:flex; gap:8px;">
            <a class="btn btn-primary btn-sm" href="updates.html">Open Updates Engine</a>
            <a class="btn btn-outline btn-sm" href="inquiries.html">Manage Inquiries</a>
          </div>
        </div>
      </div>
    `;
  }

  else if (page === 'jobs') {
    renderNotificationModule(root, {
      title: 'Government Jobs Manager',
      allowedTypes: ['job'],
      defaultType: 'job',
      defaultSubCat: 'Latest Jobs'
    });
  }

  else if (page === 'admissions') {
    renderNotificationModule(root, {
      title: 'Admissions, University & LNMU Updates Manager',
      allowedTypes: ['admission', 'lnmu_update', 'university_update'],
      defaultType: 'lnmu_update',
      defaultSubCat: 'LNMU Admission & Spot Updates'
    });
  }

  else if (page === 'results') {
    renderNotificationModule(root, {
      title: 'Results, Admit Cards, Answer Keys & Cut-off Manager',
      allowedTypes: ['result', 'admit_card', 'answer_key', 'cutoff', 'exam_notice'],
      defaultType: 'result',
      defaultSubCat: 'Bihar Board Results'
    });
  }

  else if (page === 'scholarships') {
    renderNotificationModule(root, {
      title: 'Scholarships & Government Schemes Manager',
      allowedTypes: ['scholarship', 'scheme'],
      defaultType: 'scholarship',
      defaultSubCat: 'Bihar PMS Scholarship'
    });
  }

  else if (page === 'services') {
    const services = ADMIN.overview?.services || [];
    root.innerHTML = `
      <div class="panel-card" style="margin-bottom:24px;">
        <h2 style="margin:0 0 12px;">Add / Edit Service (Categories A–H)</h2>
        <form id="svc-form" class="form-grid" novalidate>
          <input type="hidden" id="sf-id">
          <div class="form-grid form-grid-2">
            <div class="form-field">
              <label for="sf-cat">Category *</label>
              <select id="sf-cat">
                <option value="A">A. Identity Services</option>
                <option value="B">B. Bihar RTPS &amp; Certificates</option>
                <option value="C">C. Education Services</option>
                <option value="D">D. Government Jobs</option>
                <option value="E">E. Transport</option>
                <option value="F">F. Financial &amp; Public Services</option>
                <option value="G">G. Bihar Services</option>
                <option value="H">H. Cyber Cafe Services</option>
              </select>
            </div>
            <div class="form-field"><label for="sf-title">Service Title *</label><input id="sf-title" type="text" required></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="sf-title-hi">Hindi Title</label><input id="sf-title-hi" type="text"></div>
            <div class="form-field"><label for="sf-url">Official URL (https://...)</label><input id="sf-url" type="url"></div>
          </div>
          <div class="form-field"><label for="sf-desc">Description *</label><textarea id="sf-desc" rows="2" required></textarea></div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="sf-govt-fee">Govt / Official Fee</label><input id="sf-govt-fee" type="text" placeholder="Free / Actual Govt Fee"></div>
            <div class="form-field"><label for="sf-center-fee">Hub Service Charge</label><input id="sf-center-fee" type="text" placeholder="Transparent charge"></div>
          </div>
          <div class="form-field"><label for="sf-docs">Required Documents (one per line)</label><textarea id="sf-docs" rows="2"></textarea></div>
          <div id="sf-fb" class="hidden"></div>
          <div style="display:flex; gap:8px;">
            <button type="submit" class="btn btn-primary">Save Service</button>
            <button type="button" class="btn btn-outline hidden" id="sf-cancel">Cancel Edit</button>
          </div>
        </form>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Category</th><th>Service</th><th>Fees (Govt / Hub)</th><th>Actions</th></tr></thead>
          <tbody>
            ${services.map((s) => `
              <tr>
                <td><span class="card-cat-badge">${escapeHtml(s.categoryCode)}. ${escapeHtml(s.categoryName)}</span></td>
                <td><strong>${escapeHtml(s.title)}</strong><br><small>${escapeHtml(s.titleHi || '')}</small></td>
                <td><small>Govt: ${escapeHtml(s.govtFee)}<br>Hub: ${escapeHtml(s.centerCharge)}</small></td>
                <td>
                  <button type="button" class="btn btn-outline btn-sm" data-edit-svc="${s.id}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-svc="${s.id}">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('svc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('sf-id').value;
      const fb = document.getElementById('sf-fb');
      const payload = {
        categoryCode: document.getElementById('sf-cat').value,
        title: document.getElementById('sf-title').value.trim(),
        titleHi: document.getElementById('sf-title-hi').value.trim(),
        officialUrl: document.getElementById('sf-url').value.trim(),
        shortDesc: document.getElementById('sf-desc').value.trim(),
        govtFee: document.getElementById('sf-govt-fee').value.trim(),
        centerCharge: document.getElementById('sf-center-fee').value.trim(),
        requiredDocs: document.getElementById('sf-docs').value
      };
      try {
        if (id) {
          await apiFetch(`/api/admin/services/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
          await apiFetch('/api/admin/services', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        }
        await refreshAndRender();
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    root.querySelectorAll('[data-edit-svc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = services.find((x) => x.id === Number(btn.dataset.editSvc));
        if (!s) return;
        document.getElementById('sf-id').value = s.id;
        document.getElementById('sf-cat').value = s.categoryCode;
        document.getElementById('sf-title').value = s.title;
        document.getElementById('sf-title-hi').value = s.titleHi || '';
        document.getElementById('sf-url').value = s.officialUrl || '';
        document.getElementById('sf-desc').value = s.shortDesc;
        document.getElementById('sf-govt-fee').value = s.govtFee || '';
        document.getElementById('sf-center-fee').value = s.centerCharge || '';
        document.getElementById('sf-docs').value = (s.requiredDocs || []).join('\n');
        document.getElementById('sf-cancel').classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    document.getElementById('sf-cancel')?.addEventListener('click', () => renderPage('services'));

    root.querySelectorAll('[data-del-svc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this service?')) return;
        await apiFetch(`/api/admin/services/${btn.dataset.delSvc}`, { method: 'DELETE' });
        await refreshAndRender();
      });
    });
  }

  else if (page === 'gallery') {
    const gallery = ADMIN.overview?.gallery || [];
    root.innerHTML = `
      <div class="panel-card" style="margin-bottom:24px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <h2 style="margin:0; font-size:1.25rem; color:var(--navy-900);">Center &amp; Stationery Gallery Manager</h2>
          <button type="button" class="btn btn-outline btn-sm hidden" id="gf-cancel">Cancel Edit</button>
        </div>

        <form id="gf-form" class="form-grid" novalidate>
          <input type="hidden" id="gf-id">
          <div class="modal-section-box" style="display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between;">
            <div>
              <strong>Upload Gallery Photo (JPG / PNG / WebP, Max 5 MB)</strong>
              <div style="font-size:0.8rem; color:var(--grey-500);">Or enter a path like <code>assets/images/gallery-center.jpg</code> below.</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <input id="gf-upload-input" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp">
              <button type="button" class="btn btn-outline btn-sm" id="gf-upload-btn">Upload Image</button>
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="gf-title">Photo Title (English) *</label><input id="gf-title" type="text" required></div>
            <div class="form-field"><label for="gf-title-hi">Photo Title (Hindi)</label><input id="gf-title-hi" type="text"></div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-field">
              <label for="gf-cat">Gallery Category *</label>
              <select id="gf-cat">
                <option value="Digital Center">Digital Center</option>
                <option value="Printing & Photo">Printing &amp; Photo</option>
                <option value="Creative & Design">Creative &amp; Design</option>
                <option value="Stationery & Supplies">Stationery &amp; Supplies</option>
                <option value="Certificates & Forms">Certificates &amp; Forms</option>
              </select>
            </div>
            <div class="form-field"><label for="gf-img-url">Image Path / URL *</label><input id="gf-img-url" type="text" placeholder="/uploads/images/... or assets/images/..." required></div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="gf-caption">Description (English)</label><textarea id="gf-caption" rows="2"></textarea></div>
            <div class="form-field"><label for="gf-caption-hi">Description (Hindi)</label><textarea id="gf-caption-hi" rows="2"></textarea></div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="gf-sort">Sort Order</label><input id="gf-sort" type="number" min="0" max="9999" value="10"></div>
            <div class="form-field">
              <label for="gf-status">Visibility Status</label>
              <select id="gf-status">
                <option value="Active">Active (Visible on Public Site)</option>
                <option value="Hidden">Hidden</option>
              </select>
            </div>
          </div>

          <div id="gf-preview-wrap" class="hidden" style="max-width:260px;">
            <img id="gf-preview" src="" alt="Preview" style="width:100%; border-radius:12px; border:1px solid var(--border-light);">
          </div>

          <div id="gf-fb" class="hidden"></div>
          <button type="submit" class="btn btn-primary" id="gf-submit">Save Gallery Photo</button>
        </form>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Photo</th><th>Title &amp; Caption</th><th>Category &amp; Order</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${gallery.map((g) => {
              const rawSrc = safeGalleryImageUrl(g.imageUrl);
              const thumbSrc = rawSrc && rawSrc.startsWith('assets/') ? `../${rawSrc}` : rawSrc;
              return `
                <tr>
                  <td>${thumbSrc ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(g.title)}" style="width:86px; height:64px; object-fit:cover; border-radius:8px; border:1px solid var(--border-light);">` : '—'}</td>
                  <td><strong>${escapeHtml(g.title)}</strong>${g.titleHi ? `<br><small class="hindi">${escapeHtml(g.titleHi)}</small>` : ''}<br><small>${escapeHtml(g.caption || '')}</small></td>
                  <td><span class="card-cat-badge">${escapeHtml(g.category)}</span><br><small>Order: ${g.sortOrder}</small></td>
                  <td><span class="status-badge ${g.status === 'Active' ? 'status-active' : 'status-expired'}">${escapeHtml(g.status)}</span></td>
                  <td>
                    <div style="display:flex; gap:6px;">
                      <button type="button" class="btn btn-outline btn-sm" data-edit-gal="${g.id}">Edit</button>
                      <button type="button" class="btn btn-danger btn-sm" data-del-gal="${g.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="5" style="text-align:center; padding:20px;">No gallery photos yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    const updatePreview = (rawUrl) => {
      const safe = safeGalleryImageUrl(rawUrl);
      const wrap = document.getElementById('gf-preview-wrap');
      const img = document.getElementById('gf-preview');
      if (safe && img && wrap) {
        img.src = safe.startsWith('assets/') ? `../${safe}` : safe;
        wrap.classList.remove('hidden');
      } else {
        wrap?.classList.add('hidden');
      }
    };

    document.getElementById('gf-img-url')?.addEventListener('input', (e) => updatePreview(e.target.value));

    document.getElementById('gf-upload-btn')?.addEventListener('click', async () => {
      const inp = document.getElementById('gf-upload-input');
      const fb = document.getElementById('gf-fb');
      if (!inp?.files?.length) return showFeedback(fb, false, 'Choose a JPG, PNG, or WebP image file first.');
      const fd = new FormData();
      fd.append('image', inp.files[0]);
      try {
        const res = await apiFetch('/api/admin/upload-image', { method: 'POST', body: fd });
        document.getElementById('gf-img-url').value = res.url;
        updatePreview(res.url);
        showFeedback(fb, true, `Image uploaded: ${res.url}`);
        inp.value = '';
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    document.getElementById('gf-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('gf-fb');
      const id = document.getElementById('gf-id').value;
      const payload = {
        title: document.getElementById('gf-title').value.trim(),
        titleHi: document.getElementById('gf-title-hi').value.trim(),
        category: document.getElementById('gf-cat').value,
        imageUrl: document.getElementById('gf-img-url').value.trim(),
        caption: document.getElementById('gf-caption').value.trim(),
        captionHi: document.getElementById('gf-caption-hi').value.trim(),
        sortOrder: Number.parseInt(document.getElementById('gf-sort').value, 10) || 10,
        status: document.getElementById('gf-status').value
      };
      try {
        if (id) {
          await apiFetch(`/api/admin/gallery/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
          await apiFetch('/api/admin/gallery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        }
        await refreshAndRender();
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    root.querySelectorAll('[data-edit-gal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = gallery.find((x) => x.id === Number(btn.dataset.editGal));
        if (!g) return;
        document.getElementById('gf-id').value = g.id;
        document.getElementById('gf-title').value = g.title;
        document.getElementById('gf-title-hi').value = g.titleHi || '';
        document.getElementById('gf-cat').value = g.category || 'Digital Center';
        document.getElementById('gf-img-url').value = g.imageUrl;
        document.getElementById('gf-caption').value = g.caption || '';
        document.getElementById('gf-caption-hi').value = g.captionHi || '';
        document.getElementById('gf-sort').value = g.sortOrder ?? 10;
        document.getElementById('gf-status').value = g.status || 'Active';
        document.getElementById('gf-submit').textContent = 'Save Changes';
        document.getElementById('gf-cancel').classList.remove('hidden');
        updatePreview(g.imageUrl);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    document.getElementById('gf-cancel')?.addEventListener('click', () => renderPage('gallery'));

    root.querySelectorAll('[data-del-gal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this gallery item?')) return;
        await apiFetch(`/api/admin/gallery/${btn.dataset.delGal}`, { method: 'DELETE' });
        await refreshAndRender();
      });
    });
  }

  else if (page === 'social') {
    const socialLinks = ADMIN.overview?.socialLinks || [];
    const st = ADMIN.overview?.settings || {};
    const presets = {
      youtube: { name: 'YouTube', color: '#FF0000' },
      instagram: { name: 'Instagram', color: '#E4405F' },
      facebook: { name: 'Facebook', color: '#1877F2' },
      linkedin: { name: 'LinkedIn', color: '#0A66C2' },
      telegram: { name: 'Telegram', color: '#26A5E4' },
      website: { name: 'Website', color: '#0D6EFD' },
      whatsapp: { name: 'WhatsApp', color: '#16A34A' },
      x: { name: 'X (Twitter)', color: '#0F172A' },
      github: { name: 'GitHub', color: '#1E293B' },
      custom: { name: '', color: '#0E4DA4' }
    };

    root.innerHTML = `
      <div class="panel-card" style="margin-bottom:24px;">
        <h2 style="margin:0 0 12px; font-size:1.25rem; color:var(--navy-900);">Randheer Suman — Personal Profile Content</h2>
        <form id="fp-form" class="form-grid" novalidate>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="fp-role">Role Title (English)</label><input id="fp-role" type="text" value="${escapeHtml(st.founderRole || 'Founder & Director · Kripyansh Cyber Hub')}"></div>
            <div class="form-field"><label for="fp-edu">Education</label><input id="fp-edu" type="text" value="${escapeHtml(st.founderEducation || 'B.Sc. Chemistry Student')}"></div>
          </div>
          <div class="form-field"><label for="fp-skills">Skills (separated by · or comma)</label><input id="fp-skills" type="text" value="${escapeHtml(st.founderSkills || 'Graphic Design · Web Development · Video Editing · Digital Services')}"></div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="fp-bio">Biography (English)</label><textarea id="fp-bio" rows="3">${escapeHtml(st.founderBio || '')}</textarea></div>
            <div class="form-field"><label for="fp-bio-hi">Biography (Hindi)</label><textarea id="fp-bio-hi" rows="3">${escapeHtml(st.founderBioHi || '')}</textarea></div>
          </div>
          <div id="fp-fb" class="hidden"></div>
          <div><button type="submit" class="btn btn-primary btn-sm">Save Profile Content</button></div>
        </form>
      </div>

      <div class="panel-card" style="margin-bottom:24px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <h2 style="margin:0; font-size:1.25rem; color:var(--navy-900);">Social Media Links Plugin — Add / Edit Platform</h2>
          <button type="button" class="btn btn-outline btn-sm hidden" id="sl-cancel">Cancel Edit</button>
        </div>
        <form id="sl-form" class="form-grid" novalidate>
          <input type="hidden" id="sl-id">
          <div class="form-grid form-grid-2">
            <div class="form-field">
              <label for="sl-preset">Platform Preset / New Platform *</label>
              <select id="sl-preset">
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="linkedin">LinkedIn</option>
                <option value="telegram">Telegram</option>
                <option value="website">Website</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="x">X (Twitter)</option>
                <option value="github">GitHub</option>
                <option value="custom">+ Add Custom Social Platform</option>
              </select>
            </div>
            <div class="form-field"><label for="sl-name">Platform Display Name *</label><input id="sl-name" type="text" required value="YouTube"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="sl-handle">Handle / Button Subtitle</label><input id="sl-handle" type="text" placeholder="@randheer_y4d"></div>
            <div class="form-field"><label for="sl-url">Profile URL (https://...) *</label><input id="sl-url" type="url" placeholder="https://..."></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="sl-color">Badge Color (Hex)</label><input id="sl-color" type="text" value="#FF0000" maxlength="7"></div>
            <div class="form-field">
              <label for="sl-active">Public Visibility</label>
              <select id="sl-active">
                <option value="1">Active (Show on Public Profile)</option>
                <option value="0">Hidden (Draft / Pending Link)</option>
              </select>
            </div>
          </div>
          <div class="form-field"><label for="sl-sort">Display Order</label><input id="sl-sort" type="number" min="0" max="9999" value="10"></div>
          <div id="sl-fb" class="hidden"></div>
          <button type="submit" class="btn btn-primary" id="sl-submit">Save Social Platform</button>
        </form>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Platform &amp; Color</th><th>Handle</th><th>Profile URL</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${socialLinks.map((l) => `
              <tr>
                <td><span class="card-cat-badge" style="border-left:5px solid ${escapeHtml(l.badgeColor)};">${escapeHtml(l.platformName)}</span><br><small>${escapeHtml(l.platformKey)} • #${l.sortOrder}</small></td>
                <td>${escapeHtml(l.handleText || '—')}</td>
                <td style="max-width:260px; word-break:break-all;">${l.profileUrl ? `<a href="${escapeHtml(safeUrl(l.profileUrl, false))}" target="_blank" rel="noopener noreferrer" style="color:var(--blue-600);">${escapeHtml(l.profileUrl)} ↗</a>` : '<span style="color:var(--grey-500);">No URL added yet</span>'}</td>
                <td><span class="status-badge ${l.isActive && l.profileUrl ? 'status-active' : 'status-expired'}">${l.isActive && l.profileUrl ? 'Active' : 'Hidden'}</span></td>
                <td>
                  <div style="display:flex; gap:6px;">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-sl="${l.id}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm" data-del-sl="${l.id}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5" style="text-align:center; padding:20px;">No social links configured yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('fp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('fp-fb');
      try {
        await apiFetch('/api/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            founderRole: document.getElementById('fp-role').value.trim(),
            founderEducation: document.getElementById('fp-edu').value.trim(),
            founderSkills: document.getElementById('fp-skills').value.trim(),
            founderBio: document.getElementById('fp-bio').value.trim(),
            founderBioHi: document.getElementById('fp-bio-hi').value.trim()
          })
        });
        showFeedback(fb, true, 'Founder profile updated!');
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    document.getElementById('sl-preset')?.addEventListener('change', (e) => {
      const p = presets[e.target.value];
      if (!p) return;
      if (p.name) document.getElementById('sl-name').value = p.name;
      else document.getElementById('sl-name').value = '';
      document.getElementById('sl-color').value = p.color;
    });

    document.getElementById('sl-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('sl-fb');
      const id = document.getElementById('sl-id').value;
      const payload = {
        platformKey: document.getElementById('sl-preset').value,
        platformName: document.getElementById('sl-name').value.trim(),
        handleText: document.getElementById('sl-handle').value.trim(),
        profileUrl: document.getElementById('sl-url').value.trim(),
        badgeColor: document.getElementById('sl-color').value.trim(),
        isActive: document.getElementById('sl-active').value === '1',
        sortOrder: Number.parseInt(document.getElementById('sl-sort').value, 10) || 10
      };
      try {
        if (id) {
          await apiFetch(`/api/admin/social-links/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        } else {
          await apiFetch('/api/admin/social-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        }
        await refreshAndRender();
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    root.querySelectorAll('[data-edit-sl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = socialLinks.find((x) => x.id === Number(btn.dataset.editSl));
        if (!l) return;
        document.getElementById('sl-id').value = l.id;
        document.getElementById('sl-preset').value = presets[l.platformKey] ? l.platformKey : 'custom';
        document.getElementById('sl-name').value = l.platformName;
        document.getElementById('sl-handle').value = l.handleText || '';
        document.getElementById('sl-url').value = l.profileUrl || '';
        document.getElementById('sl-color').value = l.badgeColor || '#0D6EFD';
        document.getElementById('sl-active').value = l.isActive ? '1' : '0';
        document.getElementById('sl-sort').value = l.sortOrder ?? 10;
        document.getElementById('sl-submit').textContent = 'Save Platform Changes';
        document.getElementById('sl-cancel').classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    document.getElementById('sl-cancel')?.addEventListener('click', () => renderPage('social'));

    root.querySelectorAll('[data-del-sl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Remove this social media platform?')) return;
        await apiFetch(`/api/admin/social-links/${btn.dataset.delSl}`, { method: 'DELETE' });
        await refreshAndRender();
      });
    });
  }

  else if (page === 'updates') {
    const sources = ADMIN.overview?.sources || [];
    const allNotifs = ADMIN.overview?.notifications || [];
    const pending = allNotifs.filter((n) => n.approvalStatus === 'Pending Review');
    const expired = allNotifs.filter((n) => ['Expired', 'Application Closed'].includes(n.status) || n.approvalStatus === 'Archived');
    const announcements = ADMIN.overview?.announcements || [];

    root.innerHTML = `
      <div class="panel-card" style="margin-bottom:22px;">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
          <div>
            <h2 style="margin:0;">Automatic Official Updates Engine (Allowlist)</h2>
            <p style="margin:4px 0 0; font-size:0.86rem; color:var(--grey-500);">Polls official RSS/API endpoints safely (respecting CAPTCHAs/anti-bot walls) and places new items into Pending Review.</p>
          </div>
          <button type="button" class="btn btn-primary" id="run-auto-fetch-btn">Run Automatic Fetch Cycle Now</button>
        </div>
        <div id="auto-fetch-fb" class="hidden" style="margin-top:12px;"></div>
        <div class="table-wrap" style="margin-top:16px;">
          <table class="data-table">
            <thead><tr><th>Official Source</th><th>Mode</th><th>Last Checked &amp; Status</th><th>Portal</th></tr></thead>
            <tbody>
              ${sources.map((s) => `
                <tr>
                  <td><strong>${escapeHtml(s.name)}</strong><br><small>${escapeHtml(s.domain)}</small></td>
                  <td><span class="card-cat-badge">${s.supportsAuto ? 'Auto RSS/API' : 'Manual Official Check'}</span></td>
                  <td><small>${escapeHtml(s.lastCheckedAt || 'Not yet checked')}<br>${escapeHtml(s.lastStatus)}</small></td>
                  <td><a class="btn btn-outline btn-sm" href="${escapeHtml(safeUrl(s.portalUrl, false))}" target="_blank" rel="noopener noreferrer">Open ↗</a></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:22px;">
        <h2 style="margin:0 0 12px;">Pending Review Queue (${pending.length})</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Source &amp; Date</th><th>Actions</th></tr></thead>
            <tbody>
              ${pending.map((p) => `
                <tr>
                  <td><strong>${escapeHtml(p.title)}</strong><br><small>${escapeHtml(p.instructions)}</small></td>
                  <td>${escapeHtml(p.sourceName)}<br><small>${escapeHtml(p.publishedDate)}</small></td>
                  <td>
                    <div style="display:flex; gap:6px;">
                      <button type="button" class="btn btn-primary btn-sm" data-approve-id="${p.id}">Approve &amp; Publish</button>
                      <button type="button" class="btn btn-danger btn-sm" data-archive-id="${p.id}">Reject / Archive</button>
                    </div>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="3" style="text-align:center; padding:18px;">No pending updates awaiting approval.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:22px;">
        <h2 style="margin:0 0 12px;">Website Announcements Ticker (${announcements.length})</h2>
        <form id="ann-form" class="form-grid" style="margin-bottom:16px;" novalidate>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="af-title">Announcement (English) *</label><input id="af-title" type="text" required></div>
            <div class="form-field"><label for="af-title-hi">Announcement (Hindi)</label><input id="af-title-hi" type="text"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="form-field"><label for="af-badge">Badge</label><input id="af-badge" type="text" value="UPDATE"></div>
            <div class="form-field"><label for="af-link">Official URL (optional)</label><input id="af-link" type="url"></div>
          </div>
          <div id="af-fb" class="hidden"></div>
          <div><button type="submit" class="btn btn-primary btn-sm">Add Announcement</button></div>
        </form>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Badge</th><th>Announcement</th><th>Action</th></tr></thead>
            <tbody>
              ${announcements.map((a) => `
                <tr>
                  <td><span class="card-cat-badge">${escapeHtml(a.badge)}</span></td>
                  <td>${escapeHtml(a.title)}</td>
                  <td><button type="button" class="btn btn-danger btn-sm" data-del-ann="${a.id}">Delete</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card">
        <h2 style="margin:0 0 10px;">Expired / Closed / Archived Content (${expired.length})</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Last Date</th><th>Status</th></tr></thead>
            <tbody>
              ${expired.map((ex) => `<tr><td>${escapeHtml(ex.title)}</td><td>${escapeHtml(ex.lastDate || '-')}</td><td><span class="status-badge status-expired">${escapeHtml(ex.status)}</span></td></tr>`).join('') || '<tr><td colspan="3">No expired notices.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('run-auto-fetch-btn')?.addEventListener('click', async () => {
      const fb = document.getElementById('auto-fetch-fb');
      try {
        const res = await apiFetch('/api/admin/fetch-updates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
        showFeedback(fb, true, `Auto-update check complete: ${res.report.sourcesChecked} sources checked, ${res.report.pendingQueued} new items queued for review.`);
        setTimeout(() => refreshAndRender(), 900);
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    root.querySelectorAll('[data-approve-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch(`/api/admin/notifications/${btn.dataset.approveId}/approval`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalStatus: 'Published', status: 'Active' })
        });
        await refreshAndRender();
      });
    });

    root.querySelectorAll('[data-archive-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch(`/api/admin/notifications/${btn.dataset.archiveId}/approval`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalStatus: 'Archived', status: 'Expired' })
        });
        await refreshAndRender();
      });
    });

    document.getElementById('ann-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('af-fb');
      try {
        await apiFetch('/api/admin/announcements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: document.getElementById('af-title').value.trim(),
            titleHi: document.getElementById('af-title-hi').value.trim(),
            badge: document.getElementById('af-badge').value.trim() || 'UPDATE',
            linkUrl: document.getElementById('af-link').value.trim(),
            status: 'Active'
          })
        });
        await refreshAndRender();
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    root.querySelectorAll('[data-del-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch(`/api/admin/announcements/${btn.dataset.delAnn}`, { method: 'DELETE' });
        await refreshAndRender();
      });
    });
  }

  else if (page === 'inquiries') {
    const inqs = ADMIN.overview?.inquiries || [];
    root.innerHTML = `
      <div class="section-header">
        <div><h1 class="section-title">Customer Inquiries Manager</h1><p class="section-desc">Track inquiries through New, Pending, In Progress, Completed, or Rejected and reply via WhatsApp.</p></div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Ref &amp; Date</th><th>Customer</th><th>Category &amp; Service</th><th>Message</th><th>Status &amp; Notes</th><th>Actions</th></tr></thead>
          <tbody>
            ${inqs.map((i) => `
              <tr>
                <td><strong>${escapeHtml(i.referenceCode)}</strong><br><small>${escapeHtml(i.createdAt.slice(0, 10))}</small></td>
                <td><strong>${escapeHtml(i.customerName)}</strong><br><a href="tel:+91${escapeHtml(i.mobile)}" style="color:var(--blue-600); font-weight:700;">${escapeHtml(i.mobile)}</a><br><small>Prefers: ${escapeHtml(i.preferredContactMethod)}</small></td>
                <td><span class="card-cat-badge">${escapeHtml(i.serviceCategory)}</span><br><strong>${escapeHtml(i.serviceRequired)}</strong></td>
                <td style="max-width:220px;">${escapeHtml(i.message || '—')}</td>
                <td>
                  <select class="filter-select" style="min-width:130px; padding:6px;" data-inq-st="${i.id}">
                    ${['New', 'Pending', 'In Progress', 'Completed', 'Rejected'].map((st) => `<option value="${st}" ${i.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                  <input type="text" data-inq-note="${i.id}" value="${escapeHtml(i.adminNotes || '')}" placeholder="Notes..." style="width:100%; margin-top:6px; padding:6px; border:1px solid var(--border-light); border-radius:8px;">
                </td>
                <td>
                  <div style="display:flex; flex-direction:column; gap:5px;">
                    <button type="button" class="btn btn-primary btn-sm" data-save-inq="${i.id}">Save</button>
                    <a class="btn btn-whatsapp btn-sm" href="https://wa.me/91${escapeHtml(i.mobile)}?text=${encodeURIComponent(`Hello ${i.customerName}, regarding your inquiry (${i.referenceCode}) at Kripyansh Cyber Hub:`)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
                    <button type="button" class="btn btn-danger btn-sm" data-del-inq="${i.id}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" style="text-align:center; padding:24px;">No inquiries received yet.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    root.querySelectorAll('[data-save-inq]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.saveInq;
        const status = root.querySelector(`[data-inq-st="${id}"]`)?.value;
        const adminNotes = root.querySelector(`[data-inq-note="${id}"]`)?.value || '';
        await apiFetch(`/api/admin/inquiries/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, adminNotes })
        });
        await refreshAndRender();
      });
    });

    root.querySelectorAll('[data-del-inq]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete inquiry permanently?')) return;
        try {
          await apiFetch(`/api/admin/inquiries/${btn.dataset.delInq}`, { method: 'DELETE' });
          await refreshAndRender();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  else if (page === 'settings') {
    const s = ADMIN.overview?.settings || {};
    const logs = ADMIN.overview?.auditLogs || [];
    root.innerHTML = `
      <div class="split-grid">
        <div class="panel-card">
          <h2 style="margin:0 0 12px;">Website Settings</h2>
          <form id="settings-form" class="form-grid">
            <div class="form-field"><label for="st-hours">Business Hours</label><input id="st-hours" type="text" value="${escapeHtml(s.businessHours || 'Monday to Sunday: 9:00 AM – 9:00 PM')}"></div>
            <div class="form-field"><label for="st-wa">Official WhatsApp Number</label><input id="st-wa" type="text" value="${escapeHtml(s.whatsappNumber || '8178054916')}"></div>
            <div class="form-field"><label for="st-email">Contact Email</label><input id="st-email" type="email" value="${escapeHtml(s.email || '1rksuman2@gmail.com')}"></div>
            <div id="st-fb" class="hidden"></div>
            <button type="submit" class="btn btn-primary btn-sm">Save Settings</button>
          </form>
        </div>

        <div class="panel-card">
          <h2 style="margin:0 0 12px;">Admin Profile &amp; Password Reset</h2>
          <p style="font-size:0.86rem; color:var(--grey-700);">Signed in as <strong>${escapeHtml(ADMIN.user?.displayName)}</strong> (Role: <strong>${escapeHtml(ADMIN.user?.role)}</strong>)</p>
          <form id="cp-form" class="form-grid">
            <div class="form-field"><label for="cp-cur">Current Password *</label><input id="cp-cur" type="password" required></div>
            <div class="form-field"><label for="cp-new">New Password (min 10 chars) *</label><input id="cp-new" type="password" required minlength="10"></div>
            <div id="cp-fb" class="hidden"></div>
            <button type="submit" class="btn btn-primary btn-sm">Change Password</button>
          </form>
        </div>
      </div>

      <div class="panel-card" style="margin-top:22px;">
        <h2 style="margin:0 0 10px;">Recent Security Audit Logs</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
            <tbody>
              ${logs.map((l) => `<tr><td><small>${escapeHtml(l.created_at)}</small></td><td><strong>${escapeHtml(l.action)}</strong></td><td>${escapeHtml(l.target_type)} #${escapeHtml(l.target_id)}</td><td>${escapeHtml(l.details)}</td></tr>`).join('') || '<tr><td colspan="4">Audit logs visible to super_admin.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('st-fb');
      try {
        await apiFetch('/api/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessHours: document.getElementById('st-hours').value.trim(),
            whatsappNumber: document.getElementById('st-wa').value.trim(),
            email: document.getElementById('st-email').value.trim()
          })
        });
        showFeedback(fb, true, 'Website settings saved.');
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });

    document.getElementById('cp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fb = document.getElementById('cp-fb');
      try {
        const res = await apiFetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword: document.getElementById('cp-cur').value,
            newPassword: document.getElementById('cp-new').value
          })
        });
        ADMIN.csrfToken = res.csrfToken;
        if (ADMIN.user) ADMIN.user.mustChangePassword = false;
        e.currentTarget.reset();
        showFeedback(fb, true, 'Password updated! Remember to delete data/.admin-bootstrap.txt.');
      } catch (err) {
        showFeedback(fb, false, err.message);
      }
    });
  }
}

async function refreshAndRender() {
  const page = document.body.dataset.adminPage || 'dashboard';
  ADMIN.overview = await apiFetch('/api/admin/overview');
  mountAdminShell(page);
  renderPage(page);
}

async function bootAdmin() {
  const page = document.body.dataset.adminPage || 'login';
  if (page === 'login') {
    const errBox = document.getElementById('login-error');
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        showFeedback(
          errBox,
          false,
          'Static Hosting Notice: Live Admin Login works when running Node.js (start-kripansh-hub.bat locally or Render.com free Node service via render.yaml).'
        );
      } else if (res.ok) {
        const me = await res.json();
        if (me.authenticated) {
          window.location.href = 'dashboard.html';
          return;
        }
      }
    } catch {
      // ignore offline check
    }

    document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      try {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: document.getElementById('login-username').value.trim(),
            password: document.getElementById('login-password').value
          })
        });
        window.location.href = 'dashboard.html';
      } catch (err) {
        showFeedback(errBox, false, err.message);
      }
    });
    return;
  }

  try {
    const me = await apiFetch('/api/auth/me');
    if (!me.authenticated) throw new Error('Not signed in');
    ADMIN.csrfToken = me.csrfToken;
    ADMIN.user = me.admin;
    await refreshAndRender();
  } catch {
    window.location.href = 'index.html';
  }
}

document.addEventListener('DOMContentLoaded', bootAdmin);
