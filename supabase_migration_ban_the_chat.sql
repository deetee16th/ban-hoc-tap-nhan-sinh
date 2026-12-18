-- ============================================================================
-- MIGRATION BỔ SUNG PHÂN HỆ RÈN LUYỆN THỂ CHẤT (BAN THỂ CHẤT) - LỚP NHÂN SINH
-- Tương thích 100% với schema thực tế của Supabase hiện có (Idempotent / An toàn)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. MỞ RỘNG BẢNG TÀI KHOẢN (app_accounts), CẤP POLICY RLS & THÊM BAN THỂ CHẤT
-- ============================================================================
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'app_accounts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.app_accounts DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.app_accounts
  ADD CONSTRAINT app_accounts_role_check
  CHECK (role IN ('admin', 'banhoctap', 'banthechat', 'physical_committee', 'group_officer', 'group'));

GRANT ALL ON TABLE public.app_accounts TO anon, authenticated, service_role;
ALTER TABLE public.app_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to app_accounts" ON public.app_accounts;
CREATE POLICY "Allow all access to app_accounts"
  ON public.app_accounts FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'app_accounts'
      AND column_name = 'id'
  ) THEN
    INSERT INTO public.app_accounts (id, username, password, name, role, group_id)
    VALUES ('acc-btc', 'banthechat', '123456', 'Ban Thể Chất', 'banthechat', NULL)
    ON CONFLICT (username) DO NOTHING;
  ELSE
    INSERT INTO public.app_accounts (username, password, name, role, group_id)
    VALUES ('banthechat', '123456', 'Ban Thể Chất', 'banthechat', NULL)
    ON CONFLICT (username) DO NOTHING;
  END IF;
END $$;

-- ============================================================================
-- 2. MỞ RỘNG BẢNG THÀNH VIÊN DÙNG CHUNG (members)
-- Giữ nguyên 100% dữ liệu & cột status/inactive_date của Ban Học Tập
-- ============================================================================
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS final_goal TEXT NOT NULL DEFAULT '';

DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  FOR v_constraint_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'members'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%final_goal%'
  LOOP
    EXECUTE format('ALTER TABLE public.members DROP CONSTRAINT IF EXISTS %I', v_constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.members
  ADD CONSTRAINT members_final_goal_check
  CHECK (final_goal IN ('', '5km', '10km', '15km', '21km'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'members'
      AND column_name = 'is_active'
  ) THEN
    ALTER TABLE public.members ADD COLUMN is_active BOOLEAN;
    UPDATE public.members SET is_active = (status = 'active') WHERE is_active IS NULL;
    ALTER TABLE public.members ALTER COLUMN is_active SET DEFAULT true;
    ALTER TABLE public.members ALTER COLUMN is_active SET NOT NULL;
  END IF;
END $$;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS group_number INTEGER GENERATED ALWAYS AS (
    CASE group_code
      WHEN 'G1' THEN 1
      WHEN 'G2' THEN 2
      WHEN 'G3' THEN 3
      WHEN 'G4' THEN 4
      ELSE 1
    END
  ) STORED;

-- ============================================================================
-- 3. MỞ RỘNG BẢNG CÀI ĐẶT HỆ THỐNG (app_settings)
-- ============================================================================
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS cohort_name TEXT NOT NULL DEFAULT 'Nhân Sinh';

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS gameshow_url TEXT NOT NULL DEFAULT '';

INSERT INTO public.app_settings (
  id, app_name, app_subtitle, group_names, show_group_summary, show_percentage, allow_group_officer_view_other_groups, cohort_name, gameshow_url
)
VALUES (
  'default',
  'Lớp Nhân Sinh',
  'Quản lý học tập & rèn luyện',
  '{"G1":"Nhóm 1","G2":"Nhóm 2","G3":"Nhóm 3","G4":"Nhóm 4"}'::JSONB,
  true,
  false,
  true,
  'Nhân Sinh',
  ''
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 4. BẢNG TUẦN RÈN LUYỆN THỂ CHẤT (pt_weeks)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.pt_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_number INTEGER NOT NULL UNIQUE CHECK (week_number > 0),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pt_weeks_date_range CHECK (end_date >= start_date)
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pt_weeks_updated_at ON public.pt_weeks;
CREATE TRIGGER trg_pt_weeks_updated_at
  BEFORE UPDATE ON public.pt_weeks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. BẢNG BẢN GHI RÈN LUYỆN TUẦN (pt_weekly_records)
-- Lưu ý: members.id đang là TEXT PRIMARY KEY nên member_id sử dụng TEXT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.pt_weekly_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id UUID NOT NULL REFERENCES public.pt_weeks (id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  daily_logs JSONB NOT NULL DEFAULT '{
    "d1":{"km":0,"sport":"run"},
    "d2":{"km":0,"sport":"run"},
    "d3":{"km":0,"sport":"run"},
    "d4":{"km":0,"sport":"run"},
    "d5":{"km":0,"sport":"run"},
    "d6":{"km":0,"sport":"run"},
    "d7":{"km":0,"sport":"run"}
  }'::JSONB,
  total_km NUMERIC(6,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Chưa đạt' CHECK (
    status IN ('Đạt', 'Chưa đạt', 'Xin phép', 'Bệnh', 'Chấn thương')
  ),
  note TEXT NOT NULL DEFAULT '',
  is_nominated BOOLEAN NOT NULL DEFAULT false,
  nomination_status TEXT NOT NULL DEFAULT 'none' CHECK (
    nomination_status IN ('none', 'pending', 'approved', 'rejected')
  ),
  updated_by_role TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_pt_weekly_records_week_member UNIQUE (week_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_pt_weekly_records_member
  ON public.pt_weekly_records (member_id);

CREATE INDEX IF NOT EXISTS idx_pt_weekly_records_week
  ON public.pt_weekly_records (week_id);

-- ============================================================================
-- 6. TRIGGER CHUẨN HÓA daily_logs, TÍNH total_km & BẢO VỆ QUYỀN VINH DANH
-- ============================================================================
CREATE OR REPLACE FUNCTION public.normalize_and_guard_pt_weekly_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_days TEXT[] := ARRAY['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];
  v_day TEXT;
  v_entry JSONB;
  v_raw_km NUMERIC;
  v_km NUMERIC(6,2);
  v_sport TEXT;
  v_normalized JSONB := '{}'::JSONB;
  v_total NUMERIC(8,2) := 0;
  v_headers JSONB := '{}'::JSONB;
  v_actor_role TEXT := '';
  v_jwt_role TEXT := '';
BEGIN
  IF NEW.daily_logs IS NULL OR jsonb_typeof(NEW.daily_logs) <> 'object' THEN
    NEW.daily_logs := '{}'::JSONB;
  END IF;

  FOREACH v_day IN ARRAY v_days LOOP
    v_entry := NEW.daily_logs -> v_day;
    v_km := 0;
    v_sport := 'run';

    IF v_entry IS NOT NULL THEN
      IF jsonb_typeof(v_entry) = 'number' THEN
        v_raw_km := (v_entry #>> '{}')::NUMERIC;
        v_km := GREATEST(0, ROUND(COALESCE(v_raw_km, 0), 2));
      ELSIF jsonb_typeof(v_entry) = 'string' THEN
        BEGIN
          v_raw_km := NULLIF(trim(v_entry #>> '{}'), '')::NUMERIC;
          v_km := GREATEST(0, ROUND(COALESCE(v_raw_km, 0), 2));
        EXCEPTION WHEN OTHERS THEN
          v_km := 0;
        END;
      ELSIF jsonb_typeof(v_entry) = 'object' THEN
        BEGIN
          v_raw_km := COALESCE(NULLIF(trim(v_entry ->> 'km'), '')::NUMERIC, 0);
          v_km := GREATEST(0, ROUND(COALESCE(v_raw_km, 0), 2));
        EXCEPTION WHEN OTHERS THEN
          v_km := 0;
        END;
        IF lower(COALESCE(v_entry ->> 'sport', 'run')) = 'bike' THEN
          v_sport := 'bike';
        ELSE
          v_sport := 'run';
        END IF;
      END IF;
    END IF;

    v_total := v_total + v_km;
    v_normalized := v_normalized || jsonb_build_object(
      v_day,
      jsonb_build_object('km', v_km, 'sport', v_sport)
    );
  END LOOP;

  NEW.daily_logs := v_normalized;
  NEW.total_km := ROUND(v_total, 2);
  NEW.note := COALESCE(NEW.note, '');
  NEW.updated_at := NOW();

  BEGIN
    v_headers := COALESCE(NULLIF(current_setting('request.headers', true), '')::JSONB, '{}'::JSONB);
  EXCEPTION WHEN OTHERS THEN
    v_headers := '{}'::JSONB;
  END;

  BEGIN
    v_jwt_role := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := '';
  END;

  v_actor_role := lower(trim(COALESCE(
    NULLIF(NEW.updated_by_role, ''),
    NULLIF(v_headers ->> 'x-nhansinh-role', ''),
    NULLIF(v_jwt_role, ''),
    ''
  )));

  IF v_actor_role IN ('group', 'group_officer', 'group_leader') THEN
    IF TG_OP = 'UPDATE' AND OLD.nomination_status IN ('approved', 'rejected') THEN
      IF NEW.nomination_status IS DISTINCT FROM OLD.nomination_status
         OR NEW.is_nominated IS DISTINCT FROM OLD.is_nominated THEN
        RAISE EXCEPTION 'Không thể ghi đè trạng thái vinh danh đã được Ban Thể Chất đánh giá.';
      END IF;
    ELSIF NEW.nomination_status NOT IN ('none', 'pending') THEN
      RAISE EXCEPTION 'Tài khoản nhóm chỉ được đề xuất vinh danh (pending) hoặc bỏ đề xuất (none).';
    END IF;
  END IF;

  NEW.is_nominated := (NEW.nomination_status <> 'none');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pt_weekly_records_guard ON public.pt_weekly_records;
CREATE TRIGGER trg_pt_weekly_records_guard
  BEFORE INSERT OR UPDATE ON public.pt_weekly_records
  FOR EACH ROW EXECUTE FUNCTION public.normalize_and_guard_pt_weekly_record();

-- ============================================================================
-- 7. HÀM RPC CÔNG KHAI & BẢO MẬT SETTINGS (cohort_name / gameshow_url)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_cohort_name()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT NULLIF(trim(cohort_name), '') FROM public.app_settings WHERE id = 'default' LIMIT 1),
    'Nhân Sinh'
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_public_cohort_name() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_pt_gameshow_url(p_username TEXT, p_password TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_url TEXT;
BEGIN
  SELECT lower(trim(role))
  INTO v_role
  FROM public.app_accounts
  WHERE lower(username) = lower(trim(COALESCE(p_username, '')))
    AND password = COALESCE(p_password, '')
  LIMIT 1;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'banthechat', 'physical_committee') THEN
    RETURN '';
  END IF;

  SELECT COALESCE(gameshow_url, '')
  INTO v_url
  FROM public.app_settings
  WHERE id = 'default'
  LIMIT 1;

  RETURN COALESCE(v_url, '');
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pt_gameshow_url(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_pt_settings(
  p_username TEXT,
  p_password TEXT,
  p_cohort_name TEXT,
  p_gameshow_url TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT lower(trim(role))
  INTO v_role
  FROM public.app_accounts
  WHERE lower(username) = lower(trim(COALESCE(p_username, '')))
    AND password = COALESCE(p_password, '')
  LIMIT 1;

  IF v_role IS NULL OR v_role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được phép cập nhật cài đặt Thể Chất.';
  END IF;

  UPDATE public.app_settings
  SET
    cohort_name = COALESCE(NULLIF(trim(p_cohort_name), ''), 'Nhân Sinh'),
    gameshow_url = COALESCE(trim(p_gameshow_url), '')
  WHERE id = 'default';

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_pt_settings(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- ============================================================================
-- 8. CẤP QUYỀN TRUY CẬP, RLS POLICY & KÍCH HOẠT REALTIME
-- ============================================================================
GRANT ALL ON TABLE public.pt_weeks TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.pt_weekly_records TO anon, authenticated, service_role;

ALTER TABLE public.pt_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pt_weekly_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to pt_weeks" ON public.pt_weeks;
CREATE POLICY "Allow all access to pt_weeks"
  ON public.pt_weeks FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all access to pt_weekly_records" ON public.pt_weekly_records;
CREATE POLICY "Allow all access to pt_weekly_records"
  ON public.pt_weekly_records FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.pt_weeks;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.pt_weekly_records;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.members;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.app_accounts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- ============================================================================
-- 9. KHỞI TẠO TUẦN THỂ CHẤT ĐẦU TIÊN (NẾU BẢNG pt_weeks ĐANG TRỐNG)
-- Giúp có sẵn danh sách học viên đang hoạt động để nhập KM ngay lập tức
-- ============================================================================
DO $$
DECLARE
  v_first_week_id UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pt_weeks) THEN
    INSERT INTO public.pt_weeks (week_number, title, start_date, end_date)
    VALUES (1, 'Tuần 1', '2026-12-11', '2026-12-17')
    RETURNING id INTO v_first_week_id;

    INSERT INTO public.pt_weekly_records (week_id, member_id)
    SELECT v_first_week_id, m.id
    FROM public.members m
    WHERE m.is_active = true
    ON CONFLICT (week_id, member_id) DO NOTHING;
  END IF;
END $$;


-- ============================================================================
-- 10. BẢNG ĐỀ XUẤT & DUYỆT VINH DANH BAN HỌC TẬP (learning_honors)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.learning_honors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_number INTEGER NOT NULL REFERENCES public.weeks (week_number) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  is_nominated BOOLEAN NOT NULL DEFAULT false,
  nomination_status TEXT NOT NULL DEFAULT 'none' CHECK (
    nomination_status IN ('none', 'pending', 'approved', 'rejected')
  ),
  reason TEXT NOT NULL DEFAULT '',
  updated_by_role TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_learning_honors_week_member UNIQUE (week_number, member_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_honors_week
  ON public.learning_honors (week_number);

CREATE INDEX IF NOT EXISTS idx_learning_honors_member
  ON public.learning_honors (member_id);

CREATE OR REPLACE FUNCTION public.guard_learning_honor_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_headers JSONB := '{}'::JSONB;
  v_actor_role TEXT := '';
  v_jwt_role TEXT := '';
BEGIN
  NEW.reason := COALESCE(NEW.reason, '');
  NEW.updated_at := NOW();

  BEGIN
    v_headers := COALESCE(NULLIF(current_setting('request.headers', true), '')::JSONB, '{}'::JSONB);
  EXCEPTION WHEN OTHERS THEN
    v_headers := '{}'::JSONB;
  END;

  BEGIN
    v_jwt_role := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := '';
  END;

  v_actor_role := lower(trim(COALESCE(
    NULLIF(NEW.updated_by_role, ''),
    NULLIF(v_headers ->> 'x-nhansinh-role', ''),
    NULLIF(v_jwt_role, ''),
    ''
  )));

  IF v_actor_role IN ('group', 'group_officer', 'group_leader') THEN
    IF TG_OP = 'UPDATE' AND OLD.nomination_status IN ('approved', 'rejected') THEN
      IF NEW.nomination_status IS DISTINCT FROM OLD.nomination_status
         OR NEW.is_nominated IS DISTINCT FROM OLD.is_nominated THEN
        RAISE EXCEPTION 'Không thể ghi đè trạng thái vinh danh đã được Ban Học Tập đánh giá.';
      END IF;
    ELSIF NEW.nomination_status NOT IN ('none', 'pending') THEN
      RAISE EXCEPTION 'Tài khoản nhóm chỉ được đề xuất vinh danh (pending) hoặc bỏ đề xuất (none).';
    END IF;
  END IF;

  NEW.is_nominated := (NEW.nomination_status <> 'none');

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_learning_honors_guard'
  ) THEN
    CREATE TRIGGER trg_learning_honors_guard
      BEFORE INSERT OR UPDATE ON public.learning_honors
      FOR EACH ROW EXECUTE FUNCTION public.guard_learning_honor_record();
  END IF;
END $$;

GRANT ALL ON TABLE public.learning_honors TO anon, authenticated, service_role;
ALTER TABLE public.learning_honors ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'learning_honors' AND policyname = 'Allow all access to learning_honors'
  ) THEN
    CREATE POLICY "Allow all access to learning_honors"
      ON public.learning_honors FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.learning_honors;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

-- ============================================================================
-- 8. BỔ SUNG ẢNH ĐẠI DIỆN VUI NHỘN CHO HỌC VIÊN (GƯƠNG MẶT THÂN QUEN)
-- ============================================================================
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';

-- ============================================================================
-- 9. BỔ SUNG CÔNG TẮC ẨN/HIỆN VINH DANH TUẦN TRƯỚC CHO CẢ 2 BAN
-- ============================================================================
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS show_learning_prev_honors BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS show_physical_prev_honors BOOLEAN NOT NULL DEFAULT TRUE;

-- ============================================================================
-- 10. MỞ QUYỀN CÀI ĐẶT THỂ CHẤT CHO BAN THỂ CHẤT (TƯƠNG ĐƯƠNG BAN HỌC TẬP)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.save_pt_settings(
  p_username TEXT,
  p_password TEXT,
  p_cohort_name TEXT,
  p_gameshow_url TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT lower(trim(role))
  INTO v_role
  FROM public.app_accounts
  WHERE lower(username) = lower(trim(COALESCE(p_username, '')))
    AND password = COALESCE(p_password, '')
  LIMIT 1;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'banthechat', 'physical_committee', 'committee') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được phép cập nhật cài đặt Thể Chất.';
  END IF;

  UPDATE public.app_settings
  SET
    cohort_name = COALESCE(NULLIF(trim(p_cohort_name), ''), 'Nhân Sinh'),
    gameshow_url = COALESCE(trim(p_gameshow_url), '')
  WHERE id = 'default';

  RETURN true;
END;
$$;
