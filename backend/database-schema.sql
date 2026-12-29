-- ============================================================================
-- Kripyansh Cyber Hub & Stationary — PostgreSQL / Supabase Production Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Administrator Profiles (Linked to Supabase Auth Users with RBAC)
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'editor', 'moderator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- 2. Complete Service Directory (Categories A through H)
CREATE TABLE IF NOT EXISTS public.services (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_code CHAR(1) NOT NULL CHECK (category_code IN ('A','B','C','D','E','F','G','H')),
  category_name TEXT NOT NULL,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'file-text',
  short_desc TEXT NOT NULL,
  required_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligibility TEXT NOT NULL DEFAULT '',
  process_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  official_url TEXT NOT NULL DEFAULT '',
  official_portal_name TEXT NOT NULL DEFAULT '',
  govt_fee TEXT NOT NULL DEFAULT '',
  center_charge TEXT NOT NULL DEFAULT '',
  turnaround_time TEXT NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_services_cat_status ON public.services(category_code, status);

-- 3. Unified Notifications (Jobs, Admissions, LNMU, Results, Admit Cards, Keys, Scholarships, Schemes)
CREATE TABLE IF NOT EXISTS public.notifications (
  id BIGSERIAL PRIMARY KEY,
  section_type TEXT NOT NULL CHECK (section_type IN (
    'job', 'admission', 'lnmu_update', 'university_update',
    'result', 'admit_card', 'answer_key', 'cutoff', 'exam_notice',
    'scholarship', 'scheme'
  )),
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
  required_docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  instructions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN (
    'Active', 'Upcoming', 'Closing Soon', 'Expired',
    'Application Open', 'Application Closed',
    'Admit Card Available', 'Answer Key Released', 'Result Declared'
  )),
  approval_status TEXT NOT NULL DEFAULT 'Published' CHECK (approval_status IN ('Published', 'Pending Review', 'Archived')),
  official_apply_url TEXT NOT NULL DEFAULT '',
  notification_pdf_url TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '',
  published_date DATE NOT NULL DEFAULT CURRENT_DATE,
  last_verified_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_pub ON public.notifications(approval_status, section_type, status);

-- 4. Website Announcements Ticker
CREATE TABLE IF NOT EXISTS public.announcements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT 'UPDATE',
  link_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expired')),
  priority INT NOT NULL DEFAULT 10,
  published_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Customer Inquiries (Strictly NO Aadhaar/PAN/OTP columns)
CREATE TABLE IF NOT EXISTS public.inquiries (
  id BIGSERIAL PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  mobile TEXT NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'),
  email TEXT NOT NULL DEFAULT '',
  service_category TEXT NOT NULL,
  service_required TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  preferred_contact_method TEXT NOT NULL DEFAULT 'WhatsApp' CHECK (preferred_contact_method IN ('WhatsApp', 'Phone Call', 'Email', 'Walk-In Center Visit')),
  inquiry_type TEXT NOT NULL DEFAULT 'service_inquiry' CHECK (inquiry_type IN ('service_inquiry', 'contact_message')),
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Pending', 'In Progress', 'Completed', 'Rejected')),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Allowlisted Official Update Sources
CREATE TABLE IF NOT EXISTS public.update_sources (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  portal_url TEXT NOT NULL,
  feed_url TEXT NOT NULL DEFAULT '',
  feed_type TEXT NOT NULL DEFAULT 'manual_portal' CHECK (feed_type IN ('rss', 'json_api', 'manual_portal')),
  target_section TEXT NOT NULL DEFAULT 'job',
  supports_auto BOOLEAN NOT NULL DEFAULT FALSE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ,
  last_status TEXT NOT NULL DEFAULT 'Ready',
  last_items_found INT NOT NULL DEFAULT 0
);

-- 7. Website Settings & Audit Logs
CREATE TABLE IF NOT EXISTS public.site_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  admin_id UUID REFERENCES public.admin_profiles(user_id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Photo & Center Gallery Showcase
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Digital Center',
  caption TEXT NOT NULL DEFAULT '',
  caption_hi TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_gallery_status ON public.gallery_items(status, sort_order);

-- 9. Founder Profile & Social Media Links Plugin
CREATE TABLE IF NOT EXISTS public.social_links (
  id BIGSERIAL PRIMARY KEY,
  platform_name TEXT NOT NULL,
  platform_key TEXT NOT NULL DEFAULT 'website',
  handle_text TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  badge_color TEXT NOT NULL DEFAULT '#0D6EFD',
  sort_order INT NOT NULL DEFAULT 10,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_active ON public.social_links(is_active, sort_order);
