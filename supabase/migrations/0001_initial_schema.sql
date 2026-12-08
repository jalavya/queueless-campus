-- QueueLess Campus: Initial Schema Migration
-- Creates enums, core tables, constraints, indexes, and triggers.

-- ============================================================================
-- ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('student', 'staff', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.token_mode AS ENUM ('remote', 'onsite');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.token_status AS ENUM (
    'waiting',
    'called',
    'serving',
    'completed',
    'skipped',
    'cancelled',
    'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.counter_status AS ENUM ('active', 'paused', 'offline');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.token_event_type AS ENUM (
    'created',
    'called',
    'checked_in',
    'serving_started',
    'completed',
    'skipped',
    'cancelled',
    'expired',
    'requeued',
    'priority_granted'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'token_created',
    'token_called',
    'check_in_reminder',
    'service_started',
    'token_completed',
    'token_skipped',
    'token_cancelled',
    'token_expired',
    'system'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- SYSTEM SETTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.system_settings (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  college_name text NOT NULL DEFAULT 'QueueLess Campus',
  college_timezone text NOT NULL DEFAULT 'UTC',
  allowed_email_domains text[] NOT NULL DEFAULT ARRAY[]::text[],
  default_grace_minutes integer NOT NULL DEFAULT 10 CHECK (default_grace_minutes BETWEEN 1 AND 60),
  default_max_daily_tokens integer NOT NULL DEFAULT 500 CHECK (default_max_daily_tokens BETWEEN 10 AND 10000),
  default_max_concurrent_queue integer NOT NULL DEFAULT 100 CHECK (default_max_concurrent_queue BETWEEN 5 AND 2000),
  enforce_opening_hours boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- DEPARTMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 2 AND 10 AND code = upper(code)),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  opening_time time NOT NULL DEFAULT '09:00:00',
  closing_time time NOT NULL DEFAULT '17:00:00',
  is_active boolean NOT NULL DEFAULT true,
  allow_remote_tokens boolean NOT NULL DEFAULT true,
  max_daily_tokens integer NOT NULL DEFAULT 500 CHECK (max_daily_tokens BETWEEN 1 AND 10000),
  max_concurrent_queue integer NOT NULL DEFAULT 100 CHECK (max_concurrent_queue BETWEEN 1 AND 2000),
  arrival_grace_minutes integer NOT NULL DEFAULT 10 CHECK (arrival_grace_minutes BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_department_hours CHECK (closing_time > opening_time)
);

-- ============================================================================
-- PROFILES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  role public.user_role NOT NULL DEFAULT 'student',
  student_roll_number text UNIQUE,
  phone text,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SERVICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 20),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  avg_service_minutes integer NOT NULL DEFAULT 8 CHECK (avg_service_minutes BETWEEN 1 AND 180),
  priority_allowed boolean NOT NULL DEFAULT true,
  requires_documents boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_services_dept_code UNIQUE (department_id, code)
);

-- ============================================================================
-- COUNTERS & COUNTER STAFF
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.counters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  counter_number integer NOT NULL CHECK (counter_number > 0),
  status public.counter_status NOT NULL DEFAULT 'offline',
  current_token_id uuid,
  is_priority_counter boolean NOT NULL DEFAULT false,
  last_status_change_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_counters_dept_number UNIQUE (department_id, counter_number)
);

CREATE TABLE IF NOT EXISTS public.counter_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  counter_id uuid NOT NULL REFERENCES public.counters(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_counter_staff UNIQUE (counter_id, staff_id)
);

-- ============================================================================
-- DEPARTMENT QR CODES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.department_qr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  qr_token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  label text NOT NULL DEFAULT 'Main Desk QR',
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- DAILY TOKEN SEQUENCES (ATOMIC PER-DEPARTMENT DAILY COUNTER)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_token_sequences (
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  token_date date NOT NULL,
  last_sequence integer NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (department_id, token_date)
);

-- ============================================================================
-- TOKENS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_date date NOT NULL DEFAULT (timezone('utc', now()))::date,
  sequence_number integer NOT NULL CHECK (sequence_number > 0),
  token_number text NOT NULL,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  counter_id uuid REFERENCES public.counters(id) ON DELETE SET NULL,
  mode public.token_mode NOT NULL,
  status public.token_status NOT NULL DEFAULT 'waiting',
  priority_level integer NOT NULL DEFAULT 0 CHECK (priority_level BETWEEN 0 AND 10),
  priority_reason text,
  qr_id uuid REFERENCES public.department_qr(id) ON DELETE SET NULL,
  checked_in_at timestamptz,
  called_at timestamptz,
  grace_deadline_at timestamptz,
  serving_started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  skipped_at timestamptz,
  expired_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tokens_dept_date_seq UNIQUE (department_id, token_date, sequence_number),
  CONSTRAINT uq_tokens_dept_date_number UNIQUE (department_id, token_date, token_number)
);

-- Link counters.current_token_id -> tokens.id after tokens exists
DO $$ BEGIN
  ALTER TABLE public.counters
    ADD CONSTRAINT fk_counters_current_token
    FOREIGN KEY (current_token_id) REFERENCES public.tokens(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Prevent duplicate active tokens for the same student and service
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_student_service_token
  ON public.tokens (student_id, service_id)
  WHERE status IN ('waiting', 'called', 'serving');

-- ============================================================================
-- TOKEN EVENTS (IMMUTABLE AUDIT LOG)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.token_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id uuid NOT NULL REFERENCES public.tokens(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type public.token_event_type NOT NULL,
  from_status public.token_status,
  to_status public.token_status,
  counter_id uuid REFERENCES public.counters(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_id uuid REFERENCES public.tokens(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL DEFAULT 'system',
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_dept ON public.profiles(department_id);
CREATE INDEX IF NOT EXISTS idx_services_dept_active ON public.services(department_id, is_active);
CREATE INDEX IF NOT EXISTS idx_counters_dept_status ON public.counters(department_id, status);
CREATE INDEX IF NOT EXISTS idx_counter_staff_staff ON public.counter_staff(staff_id);
CREATE INDEX IF NOT EXISTS idx_department_qr_token ON public.department_qr(qr_token);
CREATE INDEX IF NOT EXISTS idx_department_qr_dept_active ON public.department_qr(department_id, is_active);
CREATE INDEX IF NOT EXISTS idx_tokens_dept_status_order
  ON public.tokens(department_id, status, priority_level DESC, created_at ASC, sequence_number ASC);
CREATE INDEX IF NOT EXISTS idx_tokens_student_created
  ON public.tokens(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tokens_date_dept_status
  ON public.tokens(token_date, department_id, status);
CREATE INDEX IF NOT EXISTS idx_tokens_counter_status
  ON public.tokens(counter_id, status);
CREATE INDEX IF NOT EXISTS idx_tokens_grace_deadline
  ON public.tokens(grace_deadline_at)
  WHERE status = 'called';
CREATE INDEX IF NOT EXISTS idx_token_events_token_created
  ON public.token_events(token_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created
  ON public.notifications(user_id, is_read, created_at DESC);

-- ============================================================================
-- UPDATED_AT & AUTH USER TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_system_settings_updated_at ON public.system_settings;
CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_departments_updated_at ON public.departments;
CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_counters_updated_at ON public.counters;
CREATE TRIGGER trg_counters_updated_at
  BEFORE UPDATE ON public.counters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tokens_updated_at ON public.tokens;
CREATE TRIGGER trg_tokens_updated_at
  BEFORE UPDATE ON public.tokens
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a student profile on self-signup.
-- Role escalation via user_metadata is ignored for self-signup; admins update roles via service-role APIs.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, student_roll_number, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    'student',
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'student_roll_number', '')), ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
