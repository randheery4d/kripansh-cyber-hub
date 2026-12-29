# कृपयंश Cyber Hub & Stationary (Kripyansh Cyber Hub & Stationary)

**Professional Digital Service Center, Cyber Cafe, Government & Education Information Portal, Creative Studio & Stationery Store**

- **Director:** Randheer Suman
- **Address:** Amapatti, Darbhanga, Bihar, India – 846009
- **Mobile:** 9643992254 / 8178054916
- **Official WhatsApp Inquiry:** 8178054916
- **Email:** `1rksuman2@gmail.com`
- **Business Hours:** Monday to Sunday: 9:00 AM – 9:00 PM
- **Languages:** Bilingual (Hindi + English toggle persisted across navigation)

---

## 1. Key Capabilities

- **25 Dedicated Public Pages:** Home (`index.html`), About Us (`about.html`), All Services (`services.html`), Latest Jobs (`jobs.html`), Upcoming Jobs (`upcoming-jobs.html`), Admissions (`admission.html`), Results (`results.html`), Admit Cards (`admit-cards.html`), Answer Keys (`answer-keys.html`), Scholarships (`scholarships.html`), Govt Schemes (`schemes.html`), Bihar Services (`bihar-services.html`), University Updates (`university-updates.html`), LNMU Updates (`lnmu-updates.html`), Certificates (`certificates.html`), Online Assistance (`online-assistance.html`), Printing & Stationery (`printing-stationery.html`), Graphic Designing (`graphic-designing.html`), Video Editing (`video-editing.html`), Gallery (`gallery.html`), Contact Us (`contact.html`), Customer Inquiry (`inquiry.html`), Privacy Policy (`privacy.html`), Terms & Conditions (`terms.html`), and Disclaimer (`disclaimer.html`).
- **Complete Service Directory (Categories A–H, 90 Services):** Every service lists eligibility, required documents checklist, step-by-step application procedure, transparent separation of Government Fee vs Hub Service Charge, authentic official portal link, Apply Now, and Contact for Assistance / WhatsApp buttons.
- **Automatic + Manual Updates Engine:**
  - Allowlisted official feed reader (`backend/scheduled-updates/engine.js`) fetches supported official RSS/API endpoints (e.g., PIB English/Hindi official RSS) without bypassing CAPTCHAs or anti-bot walls.
  - Deduplicates and validates new items into **`Pending Review`** so an authorized admin approves before public publication.
  - Automatically expires past-deadline job/admission/scholarship postings.
  - Ready-to-deploy Supabase Edge Function template (`backend/scheduled-updates/supabase-edge-fetch.ts`).
- **Secure RBAC Admin Portal (`/admin/`):**
  - Separate admin routes (`index.html`, `dashboard.html`, `jobs.html`, `admissions.html`, `results.html`, `scholarships.html`, `services.html`, `updates.html`, `inquiries.html`, `settings.html`).
  - Salted `scrypt` password hashing, `HttpOnly` session cookies, CSRF header enforcement, brute-force rate limiting, role-based access (`super_admin`, `editor`, `moderator`), PDF magic-byte upload validation (`%PDF-`, max 5 MB), and security audit logs.
- **WhatsApp & Customer Inquiry System:**
  - Official click-to-chat integration (`8178054916`) with floating WhatsApp icon, Hindi pre-filled greeting, and service-specific inquiry messages.
  - Honeypot spam trap + client/server privacy guard that rejects accidental Aadhaar, PAN, password, or OTP inputs.

---

## 2. Project Structure

```text
├── index.html … disclaimer.html   # 24 SEO-ready bilingual public pages
├── admin/                         # Protected Admin Portal pages (login + 9 CRUD/review modules)
├── assets/                        # Logo SVG, Favicon & Hero illustration
├── css/                           # style.css, responsive.css, admin.css
├── js/                            # main.js, language.js, whatsapp.js, services.js, search.js, admin.js
├── backend/
│   ├── server.js                  # Node.js HTTP server, APIs, RBAC & allowlisted static server
│   ├── db.js                      # SQLite database layer & auto-expiry engine
│   ├── seedData.js                # Verified 90 services, jobs, LNMU/Bihar updates & official sources
│   ├── auth.js                    # scrypt hashing, timingSafeEqual, cookies & rate limiter
│   ├── validators.js              # Strict input validation, URL allowlist & privacy guard
│   ├── database-schema.sql        # Production PostgreSQL / Supabase schema
│   ├── security-policies.sql      # Complete Supabase Row Level Security (RLS) policies
│   └── scheduled-updates/         # Local Node.js auto-fetcher + Supabase Edge Function template
├── scripts/verify.js              # Comprehensive automated E2E verification suite
├── .env.example
├── manifest.json
├── sitemap.xml
├── robots.txt
└── package.json
```

---

## 3. Running Locally (Zero External Accounts Required)

Requires **Node.js 22+**.

1. Copy `.env.example` to `.env` or set environment variables (optional before first start):
   ```powershell
   $env:ADMIN_USERNAME = "admin"
   $env:ADMIN_PASSWORD = "YourStrongPassword123!"
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open in your browser:
   - Public Portal: `http://127.0.0.1:3000/index.html`
   - Admin Login: `http://127.0.0.1:3000/admin/index.html`
4. **Initial Admin Login:** If `ADMIN_PASSWORD` was not set beforehand, a one-time random `super_admin` password is generated locally in `data/.admin-bootstrap.txt`. Sign in, change your password in **Website Settings & Security**, and delete `data/.admin-bootstrap.txt`.
5. **Run Automated Tests:**
   ```bash
   npm test
   ```

---

## 4. Free Cloud Hosting (GitHub Pages + Render / Supabase)

This repository works **out of the box for FREE**:

### Option A: 24/7 Free Public Website via GitHub Pages (Zero Cost, Always On)
1. Push this repository to GitHub (`main` branch). The included GitHub Actions workflow (`.github/workflows/deploy-pages.yml`) automatically runs `npm run build:static` (creating `assets/data/portal-snapshot.json`) and excludes `backend/`, `data/`, and `.env*`.
2. In your GitHub Repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Your public site (`index.html`, all 25 pages, service directory, job listings, LNMU updates, Hindi/English toggle, gallery lightbox, and WhatsApp inquiry integration) goes live at `https://<your-username>.github.io/<repo-name>/` with free HTTPS and zero sleep timeouts.

### Option B: Free Full-Stack Backend (Admin Login + DB + Inquiry Manager) via Render
1. On [render.com](https://render.com), click **New + → Blueprint** (or **Web Service**) and connect the same GitHub repository.
2. Render automatically reads `render.yaml` (`plan: free`, `npm start`, `COOKIE_SECURE=true`, random `ADMIN_PASSWORD`).
3. To persist data permanently across restarts on Render's free tier, pair with a free **Supabase** PostgreSQL project (`backend/database-schema.sql`, `backend/security-policies.sql`) and Edge cron (`backend/scheduled-updates/supabase-edge-fetch.ts`).

### Option C: 1-Click Local Desktop Launcher (Windows)
Double-click `start-kripansh-hub.bat` inside the project folder anytime to start the local Node server and open `http://127.0.0.1:3000/index.html` immediately.
