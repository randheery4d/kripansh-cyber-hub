-- ============================================================================
-- Kripyansh Cyber Hub & Stationary — Supabase Row Level Security (RLS) Policies
-- Enforces least-privilege access across public visitors and RBAC admins.
-- ============================================================================

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.update_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_links ENABLE ROW LEVEL SECURITY;

-- Helper function: checks if logged-in user holds one of the allowed active roles
CREATE OR REPLACE FUNCTION public.has_admin_role(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles
    WHERE user_id = auth.uid()
      AND is_active = TRUE
      AND role = ANY(allowed_roles)
  );
$$;

-- -------------------- PUBLIC READ POLICIES --------------------
-- Public can read ONLY Active services
CREATE POLICY "public_read_active_services" ON public.services
  FOR SELECT TO anon, authenticated
  USING (status = 'Active');

-- Public can read ONLY Published notifications (never Pending Review or Archived)
CREATE POLICY "public_read_published_notifications" ON public.notifications
  FOR SELECT TO anon, authenticated
  USING (approval_status = 'Published');

-- Public can read ONLY Active announcements
CREATE POLICY "public_read_active_announcements" ON public.announcements
  FOR SELECT TO anon, authenticated
  USING (status = 'Active');

-- Public can read non-sensitive business settings
CREATE POLICY "public_read_settings" ON public.site_settings
  FOR SELECT TO anon, authenticated
  USING (TRUE);

-- -------------------- PUBLIC INQUIRY SUBMISSION --------------------
-- Public can ONLY INSERT inquiries (with initial status forced to 'New'); CANNOT SELECT/UPDATE/DELETE others' inquiries!
CREATE POLICY "public_submit_inquiry" ON public.inquiries
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'New'
    AND customer_name IS NOT NULL
    AND mobile ~ '^[6-9][0-9]{9}$'
    AND message !~* '([0-9]{4}[\s-]?[0-9]{4}[\s-]?[0-9]{4}|[A-Za-z]{5}[0-9]{4}[A-Za-z])'
  );

-- -------------------- RBAC ADMIN POLICIES --------------------
-- Admin Profiles: users read own profile; super_admin manages all
CREATE POLICY "admin_read_own_profile" ON public.admin_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_admin_role(ARRAY['super_admin']));

CREATE POLICY "super_admin_manage_profiles" ON public.admin_profiles
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

-- Services: editors & super_admins manage
CREATE POLICY "admin_manage_services" ON public.services
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));

-- Notifications: admins see all (including Pending Review); editors/super_admins publish/edit/delete; moderators approve
CREATE POLICY "admin_read_all_notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor', 'moderator']));

CREATE POLICY "editor_manage_notifications" ON public.notifications
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));

CREATE POLICY "moderator_approve_notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['moderator']))
  WITH CHECK (public.has_admin_role(ARRAY['moderator']));

-- Announcements
CREATE POLICY "admin_manage_announcements" ON public.announcements
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));

-- Inquiries: all admin roles read & update status; only super_admin deletes
CREATE POLICY "admin_read_inquiries" ON public.inquiries
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor', 'moderator']));

CREATE POLICY "admin_update_inquiries" ON public.inquiries
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor', 'moderator']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor', 'moderator']));

CREATE POLICY "super_admin_delete_inquiries" ON public.inquiries
  FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- Update Sources & Settings & Audit Logs
CREATE POLICY "admin_read_sources" ON public.update_sources
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor', 'moderator']));

CREATE POLICY "editor_manage_sources" ON public.update_sources
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));

CREATE POLICY "super_admin_manage_settings" ON public.site_settings
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin']));

CREATE POLICY "super_admin_read_audit_logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin']));

-- Gallery Items: public reads Active photos, super_admin & editor manage
CREATE POLICY "public_read_active_gallery" ON public.gallery_items
  FOR SELECT TO anon, authenticated
  USING (status = 'Active');

CREATE POLICY "editor_manage_gallery" ON public.gallery_items
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));

-- Social Media Links Plugin: public reads active links with URLs; super_admin & editor manage
CREATE POLICY "public_read_active_social_links" ON public.social_links
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE AND profile_url <> '');

CREATE POLICY "editor_manage_social_links" ON public.social_links
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['super_admin', 'editor']))
  WITH CHECK (public.has_admin_role(ARRAY['super_admin', 'editor']));
