-- QueueLess Campus: Minimal Permissions & RLS Hardening Migration
-- Fixes table/schema/function privileges for Supabase roles while strictly enforcing RLS.
-- Safe to run multiple times (idempotent). Does NOT modify or delete any existing data.

-- ============================================================================
-- 1. SCHEMA & SERVICE ROLE PRIVILEGES
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- ============================================================================
-- 2. ANONYMOUS (UNAUTHENTICATED) PRIVILEGES — STRICTLY PUBLIC READ ONLY
-- ============================================================================
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.departments, public.services, public.system_settings TO anon;
GRANT EXECUTE ON FUNCTION
  public.validate_qr_token(text),
  public.get_department_queue_metrics(uuid, uuid),
  public.get_token_position_and_eta(uuid)
TO anon;

-- ============================================================================
-- 3. AUTHENTICATED USER PRIVILEGES (GATED BY ROW LEVEL SECURITY)
-- ============================================================================
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Read-only table grants for direct queries (mutations on tokens/events/sequences go via RPCs)
GRANT SELECT ON
  public.system_settings,
  public.daily_token_sequences,
  public.tokens,
  public.token_events
TO authenticated;

-- Self-service updates (strictly scoped to auth.uid() via RLS + column guard trigger)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;

-- Admin-managed configuration tables:
-- Table-level DML is granted to the shared Postgres `authenticated` role so PostgREST can
-- reach RLS evaluation, while RLS policies below restrict ALL writes strictly to `public.is_admin()`.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.departments,
  public.services,
  public.counters,
  public.counter_staff,
  public.department_qr,
  public.system_settings
TO authenticated;

-- Sequence & RPC execution grants
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- ============================================================================
-- 4. EXPLICIT ADMIN-ONLY RLS POLICIES FOR DEPARTMENTS & SERVICES
-- ============================================================================
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- Departments: explicit per-command policies
DROP POLICY IF EXISTS "Read active departments or admin" ON public.departments;
DROP POLICY IF EXISTS "Admin manage departments" ON public.departments;
DROP POLICY IF EXISTS "Admin insert departments" ON public.departments;
DROP POLICY IF EXISTS "Admin update departments" ON public.departments;
DROP POLICY IF EXISTS "Admin delete departments" ON public.departments;

CREATE POLICY "Read active departments or admin" ON public.departments
  FOR SELECT
  USING (is_active = true OR public.is_admin() OR public.is_staff_for_department(id));

CREATE POLICY "Admin insert departments" ON public.departments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin update departments" ON public.departments
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin delete departments" ON public.departments
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Services: explicit per-command policies
DROP POLICY IF EXISTS "Read active services or admin/staff" ON public.services;
DROP POLICY IF EXISTS "Admin manage services" ON public.services;
DROP POLICY IF EXISTS "Admin insert services" ON public.services;
DROP POLICY IF EXISTS "Admin update services" ON public.services;
DROP POLICY IF EXISTS "Admin delete services" ON public.services;

CREATE POLICY "Read active services or admin/staff" ON public.services
  FOR SELECT
  USING (is_active = true OR public.is_admin() OR public.is_staff_for_department(department_id));

CREATE POLICY "Admin insert services" ON public.services
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin update services" ON public.services
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admin delete services" ON public.services
  FOR DELETE
  TO authenticated
  USING (public.is_admin());
