-- QueueLess Campus: RLS Policies, Security Helpers, Realtime & Transactional Queue RPCs

-- ============================================================================
-- ROLE & PERMISSION HELPERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_for_department(p_department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role = 'admin'
        OR (
          p.role = 'staff'
          AND (
            p.department_id = p_department_id
            OR EXISTS (
              SELECT 1
              FROM public.counter_staff cs
              JOIN public.counters c ON c.id = cs.counter_id
              WHERE cs.staff_id = auth.uid() AND c.department_id = p_department_id
            )
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_for_counter(p_counter_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role = 'admin'
        OR (
          p.role = 'staff'
          AND EXISTS (
            SELECT 1 FROM public.counter_staff cs
            WHERE cs.counter_id = p_counter_id AND cs.staff_id = auth.uid()
          )
        )
      )
  );
$$;

-- Guard against privilege escalation on profiles self-updates
CREATE OR REPLACE FUNCTION public.guard_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.department_id IS DISTINCT FROM OLD.department_id
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Unauthorized modification of protected profile fields'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_sensitive_columns ON public.profiles;
CREATE TRIGGER trg_guard_profile_sensitive_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_sensitive_columns();

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ============================================================================
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counter_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_qr ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_token_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.token_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS POLICIES
-- ============================================================================

-- system_settings
DROP POLICY IF EXISTS "Public read system settings" ON public.system_settings;
CREATE POLICY "Public read system settings" ON public.system_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin manage system settings" ON public.system_settings;
CREATE POLICY "Admin manage system settings" ON public.system_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- departments
DROP POLICY IF EXISTS "Read active departments or admin" ON public.departments;
CREATE POLICY "Read active departments or admin" ON public.departments
  FOR SELECT USING (is_active = true OR public.is_admin() OR public.is_staff_for_department(id));

DROP POLICY IF EXISTS "Admin manage departments" ON public.departments;
CREATE POLICY "Admin manage departments" ON public.departments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- services
DROP POLICY IF EXISTS "Read active services or admin/staff" ON public.services;
CREATE POLICY "Read active services or admin/staff" ON public.services
  FOR SELECT USING (is_active = true OR public.is_admin() OR public.is_staff_for_department(department_id));

DROP POLICY IF EXISTS "Admin manage services" ON public.services;
CREATE POLICY "Admin manage services" ON public.services
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profiles
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "Staff read student profiles for dept tokens" ON public.profiles;
CREATE POLICY "Staff read student profiles for dept tokens" ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.tokens t
      WHERE t.student_id = profiles.id
        AND public.is_staff_for_department(t.department_id)
    )
  );

DROP POLICY IF EXISTS "Admin read all profiles" ON public.profiles;
CREATE POLICY "Admin read all profiles" ON public.profiles
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "Admin manage profiles" ON public.profiles;
CREATE POLICY "Admin manage profiles" ON public.profiles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- counters
DROP POLICY IF EXISTS "Authenticated read counters" ON public.counters;
CREATE POLICY "Authenticated read counters" ON public.counters
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admin manage counters" ON public.counters;
CREATE POLICY "Admin manage counters" ON public.counters
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- counter_staff
DROP POLICY IF EXISTS "Staff read own counter assignments" ON public.counter_staff;
CREATE POLICY "Staff read own counter assignments" ON public.counter_staff
  FOR SELECT USING (staff_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage counter_staff" ON public.counter_staff;
CREATE POLICY "Admin manage counter_staff" ON public.counter_staff
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- department_qr (Admin ONLY for direct table read; students validate via RPC so qr_token list cannot be scraped)
DROP POLICY IF EXISTS "Admin manage department_qr" ON public.department_qr;
CREATE POLICY "Admin manage department_qr" ON public.department_qr
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- daily_token_sequences (Read-only for staff/admin; mutated strictly by SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "Staff and admin read daily sequences" ON public.daily_token_sequences;
CREATE POLICY "Staff and admin read daily sequences" ON public.daily_token_sequences
  FOR SELECT USING (public.is_admin() OR public.is_staff_for_department(department_id));

-- tokens (Read strictly scoped; writes strictly via SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "Students read own tokens" ON public.tokens;
CREATE POLICY "Students read own tokens" ON public.tokens
  FOR SELECT USING (student_id = auth.uid());

DROP POLICY IF EXISTS "Staff read assigned department tokens" ON public.tokens;
CREATE POLICY "Staff read assigned department tokens" ON public.tokens
  FOR SELECT USING (public.is_staff_for_department(department_id));

DROP POLICY IF EXISTS "Admin read all tokens" ON public.tokens;
CREATE POLICY "Admin read all tokens" ON public.tokens
  FOR SELECT USING (public.is_admin());

-- token_events (Immutable audit log; read scoped like tokens)
DROP POLICY IF EXISTS "Students read own token events" ON public.token_events;
CREATE POLICY "Students read own token events" ON public.token_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.tokens t
      WHERE t.id = token_events.token_id AND t.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Staff read assigned dept token events" ON public.token_events;
CREATE POLICY "Staff read assigned dept token events" ON public.token_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.tokens t
      WHERE t.id = token_events.token_id AND public.is_staff_for_department(t.department_id)
    )
  );

DROP POLICY IF EXISTS "Admin read all token events" ON public.token_events;
CREATE POLICY "Admin read all token events" ON public.token_events
  FOR SELECT USING (public.is_admin());

-- notifications
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admin read all notifications" ON public.notifications;
CREATE POLICY "Admin read all notifications" ON public.notifications
  FOR SELECT USING (public.is_admin());

-- ============================================================================
-- REALTIME PUBLICATION
-- ============================================================================
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.counters;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- QUEUE ANALYTICS & ETA HELPERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_department_queue_metrics(
  p_department_id uuid,
  p_service_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_waiting_count integer;
  v_called_count integer;
  v_serving_count integer;
  v_active_counters integer;
  v_avg_service_minutes numeric;
  v_fallback_minutes numeric;
  v_remaining_serving_minutes numeric;
  v_estimated_wait_minutes integer;
BEGIN
  SELECT count(*) INTO v_waiting_count
  FROM public.tokens
  WHERE department_id = p_department_id AND status = 'waiting';

  SELECT count(*) INTO v_called_count
  FROM public.tokens
  WHERE department_id = p_department_id AND status = 'called';

  SELECT count(*) INTO v_serving_count
  FROM public.tokens
  WHERE department_id = p_department_id AND status = 'serving';

  SELECT GREATEST(count(*), 1) INTO v_active_counters
  FROM public.counters
  WHERE department_id = p_department_id AND status = 'active';

  IF p_service_id IS NOT NULL THEN
    SELECT COALESCE(avg_service_minutes, 8) INTO v_fallback_minutes
    FROM public.services WHERE id = p_service_id;
  ELSE
    SELECT COALESCE(AVG(avg_service_minutes), 8) INTO v_fallback_minutes
    FROM public.services WHERE department_id = p_department_id AND is_active = true;
  END IF;

  -- Historical actual service duration from last 30 completed tokens
  SELECT AVG(EXTRACT(EPOCH FROM (completed_at - serving_started_at)) / 60.0)
  INTO v_avg_service_minutes
  FROM (
    SELECT serving_started_at, completed_at
    FROM public.tokens
    WHERE department_id = p_department_id
      AND (p_service_id IS NULL OR service_id = p_service_id)
      AND status = 'completed'
      AND serving_started_at IS NOT NULL
      AND completed_at IS NOT NULL
      AND completed_at > serving_started_at
    ORDER BY completed_at DESC
    LIMIT 30
  ) recent;

  v_avg_service_minutes := COALESCE(GREATEST(v_avg_service_minutes, 1), COALESCE(v_fallback_minutes, 8));

  -- Estimate remaining workload on currently serving tokens
  SELECT COALESCE(SUM(
    GREATEST(
      v_avg_service_minutes - EXTRACT(EPOCH FROM (now() - COALESCE(serving_started_at, called_at, now()))) / 60.0,
      1
    )
  ), 0)
  INTO v_remaining_serving_minutes
  FROM public.tokens
  WHERE department_id = p_department_id AND status IN ('serving', 'called');

  v_estimated_wait_minutes := CEIL(
    (v_waiting_count * v_avg_service_minutes + v_remaining_serving_minutes) / v_active_counters
  );

  RETURN jsonb_build_object(
    'waiting_count', v_waiting_count,
    'called_count', v_called_count,
    'serving_count', v_serving_count,
    'active_counters', (SELECT count(*) FROM public.counters WHERE department_id = p_department_id AND status = 'active'),
    'avg_service_minutes', ROUND(v_avg_service_minutes, 1),
    'estimated_wait_minutes', GREATEST(v_estimated_wait_minutes, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_token_position_and_eta(p_token_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token public.tokens%ROWTYPE;
  v_ahead integer;
  v_metrics jsonb;
  v_avg_min numeric;
  v_active_counters integer;
  v_eta integer;
BEGIN
  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('position', null, 'estimated_wait_minutes', null);
  END IF;

  IF v_token.status <> 'waiting' THEN
    RETURN jsonb_build_object(
      'position', CASE WHEN v_token.status IN ('called', 'serving') THEN 0 ELSE null END,
      'estimated_wait_minutes', 0
    );
  END IF;

  SELECT count(*) INTO v_ahead
  FROM public.tokens t
  WHERE t.department_id = v_token.department_id
    AND t.status = 'waiting'
    AND (
      t.priority_level > v_token.priority_level
      OR (
        t.priority_level = v_token.priority_level
        AND (
          t.created_at < v_token.created_at
          OR (t.created_at = v_token.created_at AND t.sequence_number < v_token.sequence_number)
        )
      )
    );

  v_metrics := public.get_department_queue_metrics(v_token.department_id, v_token.service_id);
  v_avg_min := COALESCE((v_metrics->>'avg_service_minutes')::numeric, 8);
  v_active_counters := GREATEST(COALESCE((v_metrics->>'active_counters')::integer, 1), 1);
  v_eta := CEIL(((v_ahead + 1) * v_avg_min) / v_active_counters);

  RETURN jsonb_build_object(
    'position', v_ahead + 1,
    'ahead_count', v_ahead,
    'estimated_wait_minutes', GREATEST(v_eta, 1),
    'active_counters', COALESCE((v_metrics->>'active_counters')::integer, 0)
  );
END;
$$;

-- ============================================================================
-- QR VALIDATION RPC (SAFE SERVER-SIDE VERIFICATION)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.validate_qr_token(p_qr_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.department_qr%ROWTYPE;
  v_dept public.departments%ROWTYPE;
  v_svc public.services%ROWTYPE;
BEGIN
  IF p_qr_token IS NULL OR length(trim(p_qr_token)) < 16 THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Invalid QR identifier format');
  END IF;

  SELECT * INTO v_qr
  FROM public.department_qr
  WHERE qr_token = trim(p_qr_token);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'QR code not recognized');
  END IF;

  IF NOT v_qr.is_active OR v_qr.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'This QR code has been revoked');
  END IF;

  IF v_qr.expires_at IS NOT NULL AND v_qr.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'This QR code has expired');
  END IF;

  SELECT * INTO v_dept FROM public.departments WHERE id = v_qr.department_id;
  IF NOT FOUND OR NOT v_dept.is_active THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'Department is currently inactive');
  END IF;

  IF v_qr.service_id IS NOT NULL THEN
    SELECT * INTO v_svc FROM public.services WHERE id = v_qr.service_id AND is_active = true;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'qr_id', v_qr.id,
    'label', v_qr.label,
    'department_id', v_dept.id,
    'department_name', v_dept.name,
    'department_code', v_dept.code,
    'service_id', v_qr.service_id,
    'service_name', v_svc.name
  );
END;
$$;

-- ============================================================================
-- SWEEP EXPIRED TOKENS (CALLED REMOTE TOKENS PAST GRACE DEADLINE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sweep_expired_tokens(p_department_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.tokens%ROWTYPE;
  v_count integer := 0;
BEGIN
  FOR v_row IN
    SELECT *
    FROM public.tokens
    WHERE status = 'called'
      AND grace_deadline_at IS NOT NULL
      AND grace_deadline_at < now()
      AND (p_department_id IS NULL OR department_id = p_department_id)
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.tokens
    SET status = 'expired',
        expired_at = now()
    WHERE id = v_row.id;

    UPDATE public.counters
    SET current_token_id = NULL
    WHERE current_token_id = v_row.id;

    INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id, metadata)
    VALUES (
      v_row.id,
      NULL,
      'expired',
      'called',
      'expired',
      v_row.counter_id,
      jsonb_build_object('reason', 'Arrival grace period elapsed', 'grace_deadline_at', v_row.grace_deadline_at)
    );

    INSERT INTO public.notifications (user_id, token_id, type, title, message)
    VALUES (
      v_row.student_id,
      v_row.id,
      'token_expired',
      'Token Expired: ' || v_row.token_number,
      'Your token expired because check-in was not completed within the arrival grace period.'
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- ============================================================================
-- CREATE QUEUE TOKEN (ATOMIC TRANSACTIONAL RPC)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_queue_token(
  p_student_id uuid,
  p_department_id uuid,
  p_service_id uuid,
  p_mode public.token_mode,
  p_qr_token text DEFAULT NULL,
  p_priority_level integer DEFAULT 0,
  p_priority_reason text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_student public.profiles%ROWTYPE;
  v_dept public.departments%ROWTYPE;
  v_svc public.services%ROWTYPE;
  v_settings public.system_settings%ROWTYPE;
  v_qr public.department_qr%ROWTYPE;
  v_qr_id uuid := NULL;
  v_today date;
  v_local_time time;
  v_seq integer;
  v_token_number text;
  v_daily_count integer;
  v_concurrent_count integer;
  v_token public.tokens%ROWTYPE;
  v_pos_eta jsonb;
  v_effective_priority integer := 0;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_caller_id <> p_student_id AND NOT public.is_admin() AND NOT public.is_staff_for_department(p_department_id) THEN
    RAISE EXCEPTION 'Cannot generate a token for another student' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_student FROM public.profiles WHERE id = p_student_id;
  IF NOT FOUND OR NOT v_student.is_active THEN
    RAISE EXCEPTION 'Student account is inactive or missing' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_settings FROM public.system_settings WHERE id = 'global';
  v_today := (now() AT TIME ZONE COALESCE(v_settings.college_timezone, 'UTC'))::date;
  v_local_time := (now() AT TIME ZONE COALESCE(v_settings.college_timezone, 'UTC'))::time;

  SELECT * INTO v_dept FROM public.departments WHERE id = p_department_id FOR SHARE;
  IF NOT FOUND OR NOT v_dept.is_active THEN
    RAISE EXCEPTION 'Department is unavailable' USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(v_settings.enforce_opening_hours, true) THEN
    IF v_local_time < v_dept.opening_time OR v_local_time > v_dept.closing_time THEN
      RAISE EXCEPTION 'Department is currently closed (open % - %)', v_dept.opening_time, v_dept.closing_time
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT * INTO v_svc
  FROM public.services
  WHERE id = p_service_id AND department_id = p_department_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected service is unavailable for this department' USING ERRCODE = 'P0002';
  END IF;

  -- Priority tokens are strictly authorized by staff/admin
  IF COALESCE(p_priority_level, 0) > 0 THEN
    IF NOT (public.is_admin() OR public.is_staff_for_department(p_department_id)) THEN
      RAISE EXCEPTION 'Priority tokens require staff or admin authorization' USING ERRCODE = '42501';
    END IF;
    IF NOT v_svc.priority_allowed THEN
      RAISE EXCEPTION 'Priority queue is not enabled for this service' USING ERRCODE = 'P0001';
    END IF;
    v_effective_priority := LEAST(GREATEST(p_priority_level, 1), 10);
  END IF;

  -- Validate mode
  IF p_mode = 'remote' AND NOT v_dept.allow_remote_tokens THEN
    RAISE EXCEPTION 'Remote tokens are disabled for this department. Please scan the on-site QR code.'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_mode = 'onsite' THEN
    IF p_qr_token IS NULL OR length(trim(p_qr_token)) < 16 THEN
      RAISE EXCEPTION 'A valid department QR code is required for on-site tokens' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_qr
    FROM public.department_qr
    WHERE qr_token = trim(p_qr_token)
      AND department_id = p_department_id
      AND is_active = true
      AND revoked_at IS NULL
      AND (expires_at IS NULL OR expires_at >= now());

    IF NOT FOUND THEN
      RAISE EXCEPTION 'QR code is invalid, revoked, or expired for this department' USING ERRCODE = 'P0001';
    END IF;

    IF v_qr.service_id IS NOT NULL AND v_qr.service_id <> p_service_id THEN
      RAISE EXCEPTION 'This QR code is restricted to a different service' USING ERRCODE = 'P0001';
    END IF;

    v_qr_id := v_qr.id;
  END IF;

  -- Sweep expired called tokens first so capacity is accurate
  PERFORM public.sweep_expired_tokens(p_department_id);

  -- Check duplicate active token for same student & service (reinforced by partial unique index)
  IF EXISTS (
    SELECT 1 FROM public.tokens
    WHERE student_id = p_student_id
      AND service_id = p_service_id
      AND status IN ('waiting', 'called', 'serving')
  ) THEN
    RAISE EXCEPTION 'You already have an active token for this service' USING ERRCODE = '23505';
  END IF;

  -- Check queue capacity limits
  SELECT count(*) INTO v_daily_count
  FROM public.tokens
  WHERE department_id = p_department_id AND token_date = v_today;

  IF v_daily_count >= v_dept.max_daily_tokens THEN
    RAISE EXCEPTION 'Daily token limit reached for %', v_dept.name USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_concurrent_count
  FROM public.tokens
  WHERE department_id = p_department_id AND status IN ('waiting', 'called', 'serving');

  IF v_concurrent_count >= v_dept.max_concurrent_queue THEN
    RAISE EXCEPTION 'Queue is currently at maximum capacity for %', v_dept.name USING ERRCODE = 'P0001';
  END IF;

  -- Atomic daily sequence increment (NEVER COUNT(*) + 1)
  INSERT INTO public.daily_token_sequences (department_id, token_date, last_sequence)
  VALUES (p_department_id, v_today, 1)
  ON CONFLICT (department_id, token_date)
  DO UPDATE SET
    last_sequence = public.daily_token_sequences.last_sequence + 1,
    updated_at = now()
  RETURNING last_sequence INTO v_seq;

  v_token_number := v_dept.code || '-' || lpad(v_seq::text, 3, '0');

  INSERT INTO public.tokens (
    token_date,
    sequence_number,
    token_number,
    student_id,
    department_id,
    service_id,
    mode,
    status,
    priority_level,
    priority_reason,
    qr_id,
    checked_in_at,
    notes
  ) VALUES (
    v_today,
    v_seq,
    v_token_number,
    p_student_id,
    p_department_id,
    p_service_id,
    p_mode,
    'waiting',
    v_effective_priority,
    NULLIF(trim(COALESCE(p_priority_reason, '')), ''),
    v_qr_id,
    CASE WHEN p_mode = 'onsite' THEN now() ELSE NULL END,
    NULLIF(trim(COALESCE(p_notes, '')), '')
  )
  RETURNING * INTO v_token;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, metadata)
  VALUES (
    v_token.id,
    v_caller_id,
    'created',
    NULL,
    'waiting',
    jsonb_build_object(
      'mode', p_mode,
      'priority_level', v_effective_priority,
      'qr_id', v_qr_id
    )
  );

  IF v_effective_priority > 0 THEN
    INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, metadata)
    VALUES (
      v_token.id,
      v_caller_id,
      'priority_granted',
      'waiting',
      'waiting',
      jsonb_build_object('priority_level', v_effective_priority, 'reason', p_priority_reason)
    );
  END IF;

  v_pos_eta := public.get_token_position_and_eta(v_token.id);

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    p_student_id,
    v_token.id,
    'token_created',
    'Token Issued: ' || v_token_number,
    format('You are #%s in queue for %s (%s). Estimated wait: ~%s min.',
      v_pos_eta->>'position', v_svc.name, v_dept.name, v_pos_eta->>'estimated_wait_minutes')
  );

  RETURN jsonb_build_object(
    'token', to_jsonb(v_token),
    'position', v_pos_eta->'position',
    'estimated_wait_minutes', v_pos_eta->'estimated_wait_minutes'
  );
END;
$$;

-- ============================================================================
-- CALL NEXT TOKEN (CONCURRENCY-SAFE WITH FOR UPDATE SKIP LOCKED)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.call_next_token(
  p_actor_id uuid,
  p_counter_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_counter public.counters%ROWTYPE;
  v_dept public.departments%ROWTYPE;
  v_token public.tokens%ROWTYPE;
  v_grace_deadline timestamptz;
BEGIN
  IF v_caller_id IS NULL OR NOT public.is_staff_for_counter(p_counter_id) THEN
    RAISE EXCEPTION 'Not authorized to operate this counter' USING ERRCODE = '42501';
  END IF;

  -- Lock counter row to prevent concurrent double-calls on same counter
  SELECT * INTO v_counter FROM public.counters WHERE id = p_counter_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Counter not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_counter.status <> 'active' THEN
    RAISE EXCEPTION 'Counter must be active before calling a token (current: %)', v_counter.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_counter.current_token_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.tokens
      WHERE id = v_counter.current_token_id AND status IN ('called', 'serving')
    ) THEN
      RAISE EXCEPTION 'Counter already has an active token in progress' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT * INTO v_dept FROM public.departments WHERE id = v_counter.department_id;

  -- Sweep any expired remote tokens before picking next
  PERFORM public.sweep_expired_tokens(v_counter.department_id);

  -- Pick next waiting token: priority DESC, then FIFO (created_at ASC, sequence_number ASC)
  -- Priority counters prefer priority tokens; normal counters also honor authorized priority
  SELECT * INTO v_token
  FROM public.tokens
  WHERE department_id = v_counter.department_id
    AND status = 'waiting'
  ORDER BY
    CASE WHEN v_counter.is_priority_counter THEN (priority_level > 0) ELSE false END DESC,
    priority_level DESC,
    created_at ASC,
    sequence_number ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('token', NULL, 'message', 'No waiting tokens in queue');
  END IF;

  v_grace_deadline := now() + make_interval(mins => COALESCE(v_dept.arrival_grace_minutes, 10));

  UPDATE public.tokens
  SET status = 'called',
      counter_id = v_counter.id,
      called_at = now(),
      grace_deadline_at = CASE WHEN v_token.mode = 'remote' THEN v_grace_deadline ELSE NULL END
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  UPDATE public.counters
  SET current_token_id = v_token.id
  WHERE id = v_counter.id;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id, metadata)
  VALUES (
    v_token.id,
    v_caller_id,
    'called',
    'waiting',
    'called',
    v_counter.id,
    jsonb_build_object('counter_name', v_counter.name, 'grace_deadline_at', v_token.grace_deadline_at)
  );

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    v_token.student_id,
    v_token.id,
    'token_called',
    'Your Token is Called: ' || v_token.token_number,
    CASE
      WHEN v_token.mode = 'remote' THEN
        format('Please proceed to %s (%s) and check in within %s minutes.',
          v_counter.name, v_dept.name, v_dept.arrival_grace_minutes)
      ELSE
        format('Please proceed to %s (%s) now.', v_counter.name, v_dept.name)
    END
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token), 'counter', to_jsonb(v_counter));
END;
$$;

-- ============================================================================
-- STUDENT CHECK-IN (FOR CALLED REMOTE TOKENS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.student_check_in_token(
  p_student_id uuid,
  p_token_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_token public.tokens%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL OR (v_caller_id <> p_student_id AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'Unauthorized check-in attempt' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_token.student_id <> p_student_id THEN
    RAISE EXCEPTION 'You can only check in your own token' USING ERRCODE = '42501';
  END IF;

  IF v_token.mode <> 'remote' THEN
    RAISE EXCEPTION 'On-site tokens are already checked in upon QR scan' USING ERRCODE = 'P0001';
  END IF;

  IF v_token.status <> 'called' THEN
    RAISE EXCEPTION 'Check-in is only available when your token status is called (current: %)', v_token.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_token.grace_deadline_at IS NOT NULL AND v_token.grace_deadline_at < now() THEN
    UPDATE public.tokens SET status = 'expired', expired_at = now() WHERE id = v_token.id;
    UPDATE public.counters SET current_token_id = NULL WHERE current_token_id = v_token.id;
    INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id)
    VALUES (v_token.id, v_caller_id, 'expired', 'called', 'expired', v_token.counter_id);
    RAISE EXCEPTION 'Arrival grace period expired' USING ERRCODE = 'P0001';
  END IF;

  IF v_token.checked_in_at IS NOT NULL THEN
    RETURN jsonb_build_object('token', to_jsonb(v_token), 'already_checked_in', true);
  END IF;

  UPDATE public.tokens
  SET checked_in_at = now()
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id)
  VALUES (v_token.id, v_caller_id, 'checked_in', 'called', 'called', v_token.counter_id);

  RETURN jsonb_build_object('token', to_jsonb(v_token), 'already_checked_in', false);
END;
$$;

-- ============================================================================
-- START SERVING TOKEN
-- ============================================================================
CREATE OR REPLACE FUNCTION public.start_serving_token(
  p_actor_id uuid,
  p_token_id uuid,
  p_counter_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_counter public.counters%ROWTYPE;
  v_token public.tokens%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL OR NOT public.is_staff_for_counter(p_counter_id) THEN
    RAISE EXCEPTION 'Not authorized to serve at this counter' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_counter FROM public.counters WHERE id = p_counter_id FOR UPDATE;
  IF NOT FOUND OR v_counter.status <> 'active' THEN
    RAISE EXCEPTION 'Counter must be active to start service' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_token.counter_id <> p_counter_id THEN
    RAISE EXCEPTION 'Token is not assigned to this counter' USING ERRCODE = 'P0001';
  END IF;

  IF v_token.status <> 'called' THEN
    RAISE EXCEPTION 'Only called tokens can transition to serving (current: %)', v_token.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_token.mode = 'remote' AND v_token.checked_in_at IS NULL THEN
    RAISE EXCEPTION 'Student must check in before service can begin for a remote token'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.tokens
  SET status = 'serving',
      serving_started_at = now()
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id)
  VALUES (v_token.id, v_caller_id, 'serving_started', 'called', 'serving', p_counter_id);

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    v_token.student_id,
    v_token.id,
    'service_started',
    'Service Started: ' || v_token.token_number,
    format('You are now being served at %s.', v_counter.name)
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token));
END;
$$;

-- ============================================================================
-- COMPLETE TOKEN
-- ============================================================================
CREATE OR REPLACE FUNCTION public.complete_token(
  p_actor_id uuid,
  p_token_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_token public.tokens%ROWTYPE;
BEGIN
  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_id IS NULL OR NOT (
    public.is_admin()
    OR (v_token.counter_id IS NOT NULL AND public.is_staff_for_counter(v_token.counter_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized to complete this token' USING ERRCODE = '42501';
  END IF;

  IF v_token.status <> 'serving' THEN
    RAISE EXCEPTION 'Only serving tokens can be completed (current: %)', v_token.status
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.tokens
  SET status = 'completed',
      completed_at = now()
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  IF v_token.counter_id IS NOT NULL THEN
    UPDATE public.counters
    SET current_token_id = NULL
    WHERE id = v_token.counter_id AND current_token_id = v_token.id;
  END IF;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id)
  VALUES (v_token.id, v_caller_id, 'completed', 'serving', 'completed', v_token.counter_id);

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    v_token.student_id,
    v_token.id,
    'token_completed',
    'Service Completed: ' || v_token.token_number,
    'Your visit has been marked as completed. Thank you for using QueueLess Campus.'
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token));
END;
$$;

-- ============================================================================
-- SKIP TOKEN
-- ============================================================================
CREATE OR REPLACE FUNCTION public.skip_token(
  p_actor_id uuid,
  p_token_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_token public.tokens%ROWTYPE;
  v_prev_status public.token_status;
BEGIN
  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_id IS NULL OR NOT (
    public.is_admin()
    OR (v_token.counter_id IS NOT NULL AND public.is_staff_for_counter(v_token.counter_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized to skip this token' USING ERRCODE = '42501';
  END IF;

  IF v_token.status NOT IN ('called', 'serving') THEN
    RAISE EXCEPTION 'Only called or serving tokens can be skipped (current: %)', v_token.status
      USING ERRCODE = 'P0001';
  END IF;

  v_prev_status := v_token.status;

  UPDATE public.tokens
  SET status = 'skipped',
      skipped_at = now()
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  IF v_token.counter_id IS NOT NULL THEN
    UPDATE public.counters
    SET current_token_id = NULL
    WHERE id = v_token.counter_id AND current_token_id = v_token.id;
  END IF;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id, metadata)
  VALUES (
    v_token.id,
    v_caller_id,
    'skipped',
    v_prev_status,
    'skipped',
    v_token.counter_id,
    jsonb_build_object('reason', COALESCE(NULLIF(trim(p_reason), ''), 'Absent at counter'))
  );

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    v_token.student_id,
    v_token.id,
    'token_skipped',
    'Token Skipped: ' || v_token.token_number,
    'Your token was skipped because you were not present when called.'
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token));
END;
$$;

-- ============================================================================
-- CANCEL TOKEN (STUDENT OR ADMIN/STAFF)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancel_token(
  p_actor_id uuid,
  p_token_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_token public.tokens%ROWTYPE;
  v_prev_status public.token_status;
BEGIN
  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_token.student_id <> v_caller_id
     AND NOT public.is_admin()
     AND NOT public.is_staff_for_department(v_token.department_id) THEN
    RAISE EXCEPTION 'Not authorized to cancel this token' USING ERRCODE = '42501';
  END IF;

  IF v_token.status NOT IN ('waiting', 'called') THEN
    RAISE EXCEPTION 'Only waiting or called tokens can be cancelled (current: %)', v_token.status
      USING ERRCODE = 'P0001';
  END IF;

  v_prev_status := v_token.status;

  UPDATE public.tokens
  SET status = 'cancelled',
      cancelled_at = now()
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  IF v_token.counter_id IS NOT NULL THEN
    UPDATE public.counters
    SET current_token_id = NULL
    WHERE id = v_token.counter_id AND current_token_id = v_token.id;
  END IF;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, counter_id, metadata)
  VALUES (
    v_token.id,
    v_caller_id,
    'cancelled',
    v_prev_status,
    'cancelled',
    v_token.counter_id,
    jsonb_build_object('reason', COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled by user'))
  );

  INSERT INTO public.notifications (user_id, token_id, type, title, message)
  VALUES (
    v_token.student_id,
    v_token.id,
    'token_cancelled',
    'Token Cancelled: ' || v_token.token_number,
    'Your queue token has been cancelled.'
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token));
END;
$$;

-- ============================================================================
-- TOGGLE COUNTER STATUS (ACTIVE / PAUSED / OFFLINE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.toggle_counter_status(
  p_actor_id uuid,
  p_counter_id uuid,
  p_status public.counter_status
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_counter public.counters%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL OR NOT public.is_staff_for_counter(p_counter_id) THEN
    RAISE EXCEPTION 'Not authorized to manage this counter' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_counter FROM public.counters WHERE id = p_counter_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Counter not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_status IN ('paused', 'offline') AND v_counter.current_token_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.tokens
      WHERE id = v_counter.current_token_id AND status IN ('called', 'serving')
    ) THEN
      RAISE EXCEPTION 'Complete or skip the current token before pausing or taking the counter offline'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE public.counters
  SET status = p_status,
      last_status_change_at = now()
  WHERE id = p_counter_id
  RETURNING * INTO v_counter;

  RETURN jsonb_build_object('counter', to_jsonb(v_counter));
END;
$$;

-- ============================================================================
-- GRANT PRIORITY TO EXISTING WAITING TOKEN (ADMIN / STAFF)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.grant_token_priority(
  p_actor_id uuid,
  p_token_id uuid,
  p_priority_level integer,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_token public.tokens%ROWTYPE;
  v_svc public.services%ROWTYPE;
BEGIN
  SELECT * INTO v_token FROM public.tokens WHERE id = p_token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_id IS NULL OR NOT (public.is_admin() OR public.is_staff_for_department(v_token.department_id)) THEN
    RAISE EXCEPTION 'Not authorized to grant priority' USING ERRCODE = '42501';
  END IF;

  IF v_token.status <> 'waiting' THEN
    RAISE EXCEPTION 'Priority can only be adjusted while token is waiting' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_svc FROM public.services WHERE id = v_token.service_id;
  IF NOT v_svc.priority_allowed THEN
    RAISE EXCEPTION 'Priority is disabled for this service' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.tokens
  SET priority_level = LEAST(GREATEST(p_priority_level, 0), 10),
      priority_reason = NULLIF(trim(COALESCE(p_reason, '')), '')
  WHERE id = v_token.id
  RETURNING * INTO v_token;

  INSERT INTO public.token_events (token_id, actor_id, event_type, from_status, to_status, metadata)
  VALUES (
    v_token.id,
    v_caller_id,
    'priority_granted',
    'waiting',
    'waiting',
    jsonb_build_object('priority_level', v_token.priority_level, 'reason', v_token.priority_reason)
  );

  RETURN jsonb_build_object('token', to_jsonb(v_token));
END;
$$;
