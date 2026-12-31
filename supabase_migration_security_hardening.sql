-- ============================================================================
-- LỚP NHÂN SINH — SECURITY HARDENING MIGRATION (PHƯƠNG ÁN A)
-- Bcrypt Password Hashing + SHA-256 Session Tokens + Brute-force Rate Limit
-- Strict Read-Only RLS for anon + Server-verified RPC Mutations + Atomic Backup Restore
-- Idempotent: An toàn chạy nhiều lần trên Supabase PostgreSQL (qkqoiwobywztdgdhhros)
-- ============================================================================

-- 1. Đảm bảo extensions nằm ở schema `extensions`
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- 2. Xóa bảng thừa & hàm RPC cũ xác thực bằng plaintext password
DROP TABLE IF EXISTS public.accounts CASCADE;
DROP FUNCTION IF EXISTS public.get_pt_gameshow_url(text, text);
DROP FUNCTION IF EXISTS public.save_pt_settings(text, text, text, text);

-- 3. Nâng cấp bảng app_accounts: thêm session_version & mã hóa bcrypt toàn bộ mật khẩu thuần
ALTER TABLE public.app_accounts
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;

UPDATE public.app_accounts
SET password = extensions.crypt(password, extensions.gen_salt('bf', 10))
WHERE password IS NOT NULL
  AND password NOT LIKE '$2%';

-- 4. Tạo các bảng bảo mật nội bộ
CREATE TABLE IF NOT EXISTS public.app_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES public.app_accounts(username) ON DELETE CASCADE,
  session_version INTEGER NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_sessions_username ON public.app_sessions(username);
CREATE INDEX IF NOT EXISTS idx_app_sessions_expires ON public.app_sessions(expires_at);

CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
  username TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_private_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  gameshow_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Chép gameshow_url hiện có sang bảng kín và xóa khỏi bảng công khai app_settings
INSERT INTO public.app_private_settings (id, gameshow_url, updated_at)
SELECT
  'default',
  COALESCE((SELECT gameshow_url FROM public.app_settings WHERE id = 'default' LIMIT 1), ''),
  NOW()
ON CONFLICT (id) DO UPDATE
SET
  gameshow_url = CASE
    WHEN EXCLUDED.gameshow_url <> '' THEN EXCLUDED.gameshow_url
    ELSE public.app_private_settings.gameshow_url
  END,
  updated_at = NOW();

UPDATE public.app_settings
SET gameshow_url = ''
WHERE COALESCE(gameshow_url, '') <> '';

-- Bảng tín hiệu phiên công khai (CHỈ chứa username + session_version để phát Realtime logout, KHÔNG chứa mật khẩu/tên/vai trò)
CREATE TABLE IF NOT EXISTS public.account_session_versions (
  username TEXT PRIMARY KEY REFERENCES public.app_accounts(username) ON DELETE CASCADE,
  session_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.sync_account_session_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.account_session_versions WHERE username = OLD.username;
    RETURN OLD;
  END IF;

  INSERT INTO public.account_session_versions (username, session_version, updated_at)
  VALUES (NEW.username, NEW.session_version, NOW())
  ON CONFLICT (username) DO UPDATE
  SET
    session_version = EXCLUDED.session_version,
    updated_at = NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_account_session_version() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_account_session_version ON public.app_accounts;
CREATE TRIGGER trg_sync_account_session_version
  AFTER INSERT OR UPDATE OF session_version OR DELETE ON public.app_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_account_session_version();

-- Backfill dữ liệu hiện tại sang account_session_versions
INSERT INTO public.account_session_versions (username, session_version, updated_at)
SELECT username, session_version, NOW()
FROM public.app_accounts
ON CONFLICT (username) DO UPDATE
SET session_version = EXCLUDED.session_version,
    updated_at = NOW();

-- 5. Gỡ app_accounts khỏi Realtime & thêm account_session_versions vào Realtime
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'app_accounts'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.app_accounts;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'account_session_versions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.account_session_versions;
  END IF;
END;
$$;

-- 6. Khóa kín 4 bảng bảo mật nội bộ (KHÔNG cho PUBLIC, anon, authenticated đọc/ghi trực tiếp)
DO $$
DECLARE
  v_tbl TEXT;
  v_pol RECORD;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['app_accounts', 'app_sessions', 'auth_rate_limits', 'app_private_settings'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    FOR v_pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_tbl);
    END LOOP;
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tbl);
  END LOOP;
END;
$$;

-- 7. Chuyển 9 bảng dữ liệu lớp sang CHỈ ĐỌC (SELECT) công khai, chặn 100% INSERT/UPDATE/DELETE trực tiếp
DO $$
DECLARE
  v_tbl TEXT;
  v_pol RECORD;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'members',
    'weeks',
    'daily_logs',
    'group_notes',
    'learning_honors',
    'pt_weeks',
    'pt_weekly_records',
    'app_settings',
    'account_session_versions'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    FOR v_pol IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_tbl);
    END LOOP;
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM PUBLIC, anon, authenticated', v_tbl);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated', v_tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
      'Public read only on ' || v_tbl,
      v_tbl
    );
  END LOOP;
END;
$$;

-- 8. Hàm nội bộ chuẩn hóa role/group & xác thực Session Token
CREATE OR REPLACE FUNCTION public._sec_normalize_role(p_raw_role TEXT, p_username TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_r TEXT := lower(trim(COALESCE(p_raw_role, '')));
  v_u TEXT := lower(trim(COALESCE(p_username, '')));
BEGIN
  IF v_r = 'admin' THEN RETURN 'admin'; END IF;
  IF v_r IN ('banhoctap', 'bht') THEN RETURN 'banhoctap'; END IF;
  IF v_r IN ('banthechat', 'btc', 'physical_committee', 'physical_officer', 'committee') THEN RETURN 'banthechat'; END IF;
  IF v_r IN ('group', 'group_officer', 'group_leader') THEN RETURN 'group'; END IF;

  IF v_u = 'admin' THEN RETURN 'admin'; END IF;
  IF v_u = 'banhoctap' THEN RETURN 'banhoctap'; END IF;
  IF v_u = 'banthechat' THEN RETURN 'banthechat'; END IF;
  RETURN 'group';
END;
$$;

REVOKE ALL ON FUNCTION public._sec_normalize_role(text, text) FROM PUBLIC, anon, authenticated;

-- Nới lỏng ràng buộc mã nhóm sang nhóm động (G1, G2, G3, ..., G99...)
ALTER TABLE public.members DROP CONSTRAINT IF EXISTS members_group_code_check;
ALTER TABLE public.members
  ADD CONSTRAINT members_group_code_check CHECK (group_code ~ '^G[1-9][0-9]*$');

ALTER TABLE public.members DROP COLUMN IF EXISTS group_number;
ALTER TABLE public.members
  ADD COLUMN group_number INTEGER GENERATED ALWAYS AS (
    CASE WHEN group_code ~ '^G[0-9]+$' THEN substring(group_code FROM 2)::INTEGER ELSE 1 END
  ) STORED;

ALTER TABLE public.group_notes DROP CONSTRAINT IF EXISTS group_notes_group_code_check;
ALTER TABLE public.group_notes
  ADD CONSTRAINT group_notes_group_code_check CHECK (group_code ~ '^G[1-9][0-9]*$');

-- Mở rộng trạng thái đánh giá Thể Chất: bổ sung 'Chưa chấm' làm mặc định & cho phép gỡ đánh giá khi bấm nhầm
ALTER TABLE public.pt_weekly_records DROP CONSTRAINT IF EXISTS pt_weekly_records_status_check;
ALTER TABLE public.pt_weekly_records
  ADD CONSTRAINT pt_weekly_records_status_check
  CHECK (status IN ('Chưa chấm', 'Đạt', 'Chưa đạt', 'Xin phép', 'Bệnh', 'Chấn thương'));
ALTER TABLE public.pt_weekly_records
  ALTER COLUMN status SET DEFAULT 'Chưa chấm';

CREATE OR REPLACE FUNCTION public._sec_normalize_group_code(p_group_id INTEGER, p_username TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_m TEXT[];
BEGIN
  IF p_group_id IS NOT NULL AND p_group_id >= 1 THEN
    RETURN 'G' || p_group_id::TEXT;
  END IF;
  v_m := regexp_match(lower(trim(COALESCE(p_username, ''))), '(?:^|g|nhom|group)\s*([1-9][0-9]*)$');
  IF v_m IS NOT NULL AND array_length(v_m, 1) >= 1 THEN
    RETURN 'G' || v_m[1];
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public._sec_normalize_group_code(integer, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._sec_require_session(p_token TEXT)
RETURNS TABLE(username TEXT, role TEXT, group_code TEXT, session_version INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_hash TEXT;
  v_rec RECORD;
  v_norm_role TEXT;
BEGIN
  IF COALESCE(trim(p_token), '') = '' THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
  END IF;

  v_hash := encode(extensions.digest(convert_to(trim(p_token), 'UTF8'), 'sha256'), 'hex');

  SELECT
    a.username,
    a.role,
    a.group_id,
    a.session_version,
    s.expires_at
  INTO v_rec
  FROM public.app_sessions s
  JOIN public.app_accounts a ON a.username = s.username
  WHERE s.token_hash = v_hash
    AND s.expires_at > NOW()
    AND s.session_version = a.session_version
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
  END IF;

  -- Tự động gia hạn trượt phiên làm việc nếu còn dưới 20 ngày
  IF v_rec.expires_at < NOW() + INTERVAL '20 days' THEN
    UPDATE public.app_sessions
    SET expires_at = NOW() + INTERVAL '30 days'
    WHERE token_hash = v_hash;
  END IF;

  v_norm_role := public._sec_normalize_role(v_rec.role, v_rec.username);

  username := v_rec.username;
  role := v_norm_role;
  group_code := CASE
    WHEN v_norm_role = 'group' THEN public._sec_normalize_group_code(v_rec.group_id, v_rec.username)
    ELSE NULL
  END;
  session_version := v_rec.session_version;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public._sec_require_session(text) FROM PUBLIC, anon, authenticated;

-- Hàm helper kiểm tra & quy đổi UUID tất định cho bản sao lưu JSON (hỗ trợ cả ID seed cũ như 'ptw-1')
CREATE OR REPLACE FUNCTION public._sec_safe_uuid(p_raw TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_raw, ''));
BEGIN
  IF v_clean = '' THEN
    RETURN gen_random_uuid();
  END IF;
  IF v_clean ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN v_clean::UUID;
  END IF;
  RETURN extensions.uuid_generate_v5('6ba7b810-9dad-11d1-80b4-00c04fd430c8'::UUID, v_clean);
END;
$$;

REVOKE ALL ON FUNCTION public._sec_safe_uuid(text) FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 9. CÁC HÀM RPC XÁC THỰC & QUẢN LÝ TÀI KHOẢN (KHÔNG RAISE LỖI KHI RATE LIMIT)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sec_login(p_username TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_username TEXT := lower(trim(COALESCE(p_username, '')));
  v_pwd TEXT := COALESCE(p_password, '');
  v_limit RECORD;
  v_acc RECORD;
  v_token TEXT;
  v_token_hash TEXT;
  v_new_failed INTEGER;
BEGIN
  IF v_username = '' OR v_pwd = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'locked', false,
      'error', 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.'
    );
  END IF;

  SELECT username, failed_count, locked_until
  INTO v_limit
  FROM public.auth_rate_limits
  WHERE username = v_username;

  IF FOUND AND v_limit.locked_until IS NOT NULL AND v_limit.locked_until > NOW() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'locked', true,
      'error', 'Tài khoản tạm khóa 5 phút do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau.'
    );
  END IF;

  SELECT username, password, role, name, group_id, session_version
  INTO v_acc
  FROM public.app_accounts
  WHERE lower(username) = v_username
  LIMIT 1;

  IF NOT FOUND
     OR v_acc.password IS NULL
     OR (
       extensions.crypt(v_pwd, v_acc.password) <> v_acc.password
       AND (
         trim(v_pwd) = ''
         OR extensions.crypt(trim(v_pwd), v_acc.password) <> v_acc.password
       )
     )
  THEN
    v_new_failed := CASE
      WHEN v_limit.username IS NOT NULL AND (v_limit.locked_until IS NULL OR v_limit.locked_until <= NOW())
        THEN COALESCE(v_limit.failed_count, 0) + 1
      ELSE 1
    END;

    IF v_new_failed >= 5 THEN
      INSERT INTO public.auth_rate_limits (username, failed_count, locked_until, updated_at)
      VALUES (v_username, 0, NOW() + INTERVAL '5 minutes', NOW())
      ON CONFLICT (username) DO UPDATE
      SET failed_count = 0, locked_until = NOW() + INTERVAL '5 minutes', updated_at = NOW();

      RETURN jsonb_build_object(
        'ok', false,
        'locked', true,
        'error', 'Tài khoản tạm khóa 5 phút do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau.'
      );
    ELSE
      INSERT INTO public.auth_rate_limits (username, failed_count, locked_until, updated_at)
      VALUES (v_username, v_new_failed, NULL, NOW())
      ON CONFLICT (username) DO UPDATE
      SET failed_count = v_new_failed, locked_until = NULL, updated_at = NOW();

      RETURN jsonb_build_object(
        'ok', false,
        'locked', false,
        'error', 'Tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.'
      );
    END IF;
  END IF;

  -- Đăng nhập thành công: xóa bộ đếm lỗi & dọn token hết hạn
  DELETE FROM public.auth_rate_limits WHERE username = v_username;
  DELETE FROM public.app_sessions WHERE expires_at <= NOW();

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');

  INSERT INTO public.app_sessions (token_hash, username, session_version, expires_at)
  VALUES (v_token_hash, v_acc.username, v_acc.session_version, NOW() + INTERVAL '30 days');

  RETURN jsonb_build_object(
    'ok', true,
    'token', v_token,
    'session_version', v_acc.session_version,
    'account', jsonb_build_object(
      'username', v_acc.username,
      'name', v_acc.name,
      'role', v_acc.role,
      'group_id', v_acc.group_id
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_verify_session(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_hash TEXT;
  v_acc RECORD;
BEGIN
  IF COALESCE(trim(p_token), '') = '' THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  v_hash := encode(extensions.digest(convert_to(trim(p_token), 'UTF8'), 'sha256'), 'hex');

  SELECT a.username, a.name, a.role, a.group_id, a.session_version, s.expires_at
  INTO v_acc
  FROM public.app_sessions s
  JOIN public.app_accounts a ON a.username = s.username
  WHERE s.token_hash = v_hash
    AND s.expires_at > NOW()
    AND s.session_version = a.session_version
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  IF v_acc.expires_at < NOW() + INTERVAL '20 days' THEN
    UPDATE public.app_sessions
    SET expires_at = NOW() + INTERVAL '30 days'
    WHERE token_hash = v_hash;
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'session_version', v_acc.session_version,
    'account', jsonb_build_object(
      'username', v_acc.username,
      'name', v_acc.name,
      'role', v_acc.role,
      'group_id', v_acc.group_id
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_logout(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF COALESCE(trim(p_token), '') = '' THEN
    RETURN false;
  END IF;
  v_hash := encode(extensions.digest(convert_to(trim(p_token), 'UTF8'), 'sha256'), 'hex');
  DELETE FROM public.app_sessions WHERE token_hash = v_hash;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_admin_list_accounts(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được xem danh sách tài khoản cán sự.';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'username', a.username,
          'name', a.name,
          'role', a.role,
          'group_id', a.group_id,
          'session_version', a.session_version
        )
        ORDER BY
          CASE public._sec_normalize_role(a.role, a.username)
            WHEN 'admin' THEN 1
            WHEN 'banhoctap' THEN 2
            WHEN 'banthechat' THEN 3
            ELSE 4
          END,
          a.username
      )
      FROM public.app_accounts a
    ),
    '[]'::JSONB
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_admin_create_account(
  p_token TEXT,
  p_username TEXT,
  p_password TEXT,
  p_name TEXT,
  p_role TEXT,
  p_group_id INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_u TEXT := lower(trim(COALESCE(p_username, '')));
  v_p TEXT := trim(COALESCE(p_password, ''));
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_role TEXT;
  v_gid INTEGER;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được tạo tài khoản cán sự.';
  END IF;

  IF v_u = '' OR v_u !~ '^[a-z0-9._-]+$' THEN
    RAISE EXCEPTION 'Tên đăng nhập không hợp lệ.';
  END IF;
  IF char_length(v_p) < 4 THEN
    RAISE EXCEPTION 'Mật khẩu cần ít nhất 4 ký tự.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.app_accounts WHERE lower(username) = v_u) THEN
    RAISE EXCEPTION 'Tên đăng nhập "%" đã tồn tại.', v_u;
  END IF;

  v_role := public._sec_normalize_role(p_role, v_u);
  v_gid := CASE
    WHEN v_role = 'group' THEN COALESCE(NULLIF(p_group_id, 0), 1)
    ELSE NULL
  END;
  IF v_role = 'group' AND (v_gid IS NULL OR v_gid < 1) THEN
    v_gid := 1;
  END IF;

  INSERT INTO public.app_accounts (username, password, role, name, group_id, session_version)
  VALUES (
    v_u,
    extensions.crypt(v_p, extensions.gen_salt('bf', 10)),
    v_role,
    COALESCE(NULLIF(v_name, ''), v_u),
    v_gid,
    1
  );

  RETURN public.sec_admin_list_accounts(p_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_admin_update_account(
  p_token TEXT,
  p_username TEXT,
  p_name TEXT,
  p_new_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_actor_token_hash TEXT;
  v_target TEXT := lower(trim(COALESCE(p_username, '')));
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_new_pwd TEXT := trim(COALESCE(p_new_password, ''));
  v_new_version INTEGER;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được chỉnh sửa tài khoản cán sự.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.app_accounts WHERE lower(username) = v_target) THEN
    RAISE EXCEPTION 'Không tìm thấy tài khoản "%".', v_target;
  END IF;

  IF v_new_pwd <> '' THEN
    IF char_length(v_new_pwd) < 4 THEN
      RAISE EXCEPTION 'Mật khẩu mới cần ít nhất 4 ký tự.';
    END IF;

    v_actor_token_hash := encode(
      extensions.digest(convert_to(trim(p_token), 'UTF8'), 'sha256'),
      'hex'
    );

    UPDATE public.app_accounts
    SET
      name = COALESCE(NULLIF(v_name, ''), name),
      password = extensions.crypt(v_new_pwd, extensions.gen_salt('bf', 10)),
      session_version = session_version + 1
    WHERE lower(username) = v_target
    RETURNING session_version INTO v_new_version;

    IF v_target = lower(v_actor.username) THEN
      UPDATE public.app_sessions
      SET
        session_version = v_new_version,
        expires_at = NOW() + INTERVAL '30 days'
      WHERE lower(username) = v_target
        AND token_hash = v_actor_token_hash;

      UPDATE public.app_sessions
      SET expires_at = NOW() - INTERVAL '1 second'
      WHERE lower(username) = v_target
        AND token_hash <> v_actor_token_hash;
    ELSE
      UPDATE public.app_sessions
      SET expires_at = NOW() - INTERVAL '1 second'
      WHERE lower(username) = v_target;
    END IF;

    UPDATE public.auth_rate_limits
    SET failed_count = 0, locked_until = NULL, updated_at = NOW()
    WHERE username = v_target;
  ELSE
    UPDATE public.app_accounts
    SET name = COALESCE(NULLIF(v_name, ''), name)
    WHERE lower(username) = v_target;
  END IF;

  RETURN public.sec_admin_list_accounts(p_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_admin_delete_account(p_token TEXT, p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_target TEXT := lower(trim(COALESCE(p_username, '')));
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được xóa tài khoản cán sự.';
  END IF;
  IF v_target = 'admin' OR v_target = lower(v_actor.username) THEN
    RAISE EXCEPTION 'Không thể xóa tài khoản Quản trị viên gốc hoặc tài khoản đang đăng nhập.';
  END IF;

  DELETE FROM public.app_accounts WHERE lower(username) = v_target;
  DELETE FROM public.auth_rate_limits WHERE username = v_target;

  RETURN public.sec_admin_list_accounts(p_token);
END;
$$;

-- ============================================================================
-- 10. CÁC HÀM RPC GHI DỮ LIỆU NGHIỆP VỤ (KIỂM TRA QUYỀN CỨNG TẠI POSTGRES)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sec_save_member(p_token TEXT, p_member JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_id TEXT;
  v_full_name TEXT;
  v_group TEXT;
  v_role TEXT;
  v_status TEXT;
  v_final_goal TEXT;
  v_is_active BOOLEAN;
  v_prev_active BOOLEAN;
  v_existed BOOLEAN := false;
  v_latest_pt_week_id UUID;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap', 'banthechat') THEN
    RAISE EXCEPTION 'Bạn không có quyền thêm hoặc sửa thành viên.';
  END IF;

  v_id := COALESCE(
    NULLIF(trim(p_member ->> 'id'), ''),
    'm-' || (extract(epoch from clock_timestamp()) * 1000)::bigint::text
  );
  v_full_name := trim(COALESCE(p_member ->> 'full_name', ''));
  IF v_full_name = '' THEN
    RAISE EXCEPTION 'Họ và tên thành viên không được để trống.';
  END IF;

  v_group := upper(trim(COALESCE(p_member ->> 'group_code', 'G1')));
  IF v_group !~ '^G[1-9][0-9]*$' THEN
    v_group := 'G1';
  END IF;

  v_role := trim(COALESCE(p_member ->> 'role', 'Thành viên'));
  IF v_role NOT IN ('Trưởng ban học tập', 'Ban học tập', 'Trưởng nhóm', 'Phó nhóm', 'Thành viên') THEN
    v_role := 'Thành viên';
  END IF;

  v_status := CASE WHEN lower(trim(COALESCE(p_member ->> 'status', 'active'))) = 'inactive' THEN 'inactive' ELSE 'active' END;
  v_final_goal := trim(COALESCE(p_member ->> 'final_goal', ''));
  IF v_final_goal NOT IN ('', '5km', '10km', '15km', '21km') THEN
    v_final_goal := '';
  END IF;
  v_is_active := COALESCE((p_member ->> 'is_active')::BOOLEAN, v_status = 'active');

  SELECT is_active INTO v_prev_active
  FROM public.members
  WHERE id = v_id;
  v_existed := FOUND;

  INSERT INTO public.members (
    id, stt, full_name, group_code, role, status,
    joined_date, inactive_date, final_goal, is_active, avatar_url
  )
  VALUES (
    v_id,
    GREATEST(1, COALESCE((p_member ->> 'stt')::INTEGER, 1)),
    v_full_name,
    v_group,
    v_role,
    v_status,
    COALESCE(NULLIF(p_member ->> 'joined_date', '')::DATE, CURRENT_DATE),
    CASE WHEN v_status = 'inactive' AND COALESCE(p_member ->> 'inactive_date', '') <> ''
      THEN (p_member ->> 'inactive_date')::DATE ELSE NULL END,
    v_final_goal,
    v_is_active,
    COALESCE(trim(p_member ->> 'avatar_url'), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET
    stt = EXCLUDED.stt,
    full_name = EXCLUDED.full_name,
    group_code = EXCLUDED.group_code,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    joined_date = EXCLUDED.joined_date,
    inactive_date = EXCLUDED.inactive_date,
    final_goal = EXCLUDED.final_goal,
    is_active = EXCLUDED.is_active,
    avatar_url = EXCLUDED.avatar_url;

  IF v_is_active AND (NOT v_existed OR COALESCE(v_prev_active, false) = false) THEN
    SELECT id INTO v_latest_pt_week_id
    FROM public.pt_weeks
    ORDER BY week_number DESC
    LIMIT 1;

    IF v_latest_pt_week_id IS NOT NULL THEN
      INSERT INTO public.pt_weekly_records (
        id, week_id, member_id, status, note, is_nominated, nomination_status, updated_by_role
      )
      VALUES (
        CASE
          WHEN COALESCE(trim(p_member ->> 'initial_pt_record_id'), '') <> ''
            THEN public._sec_safe_uuid(p_member ->> 'initial_pt_record_id')
          ELSE gen_random_uuid()
        END,
        v_latest_pt_week_id,
        v_id,
        'Chưa chấm',
        '',
        false,
        'none',
        v_actor.role
      )
      ON CONFLICT (week_id, member_id) DO NOTHING;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_delete_member(p_token TEXT, p_member_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap', 'banthechat') THEN
    RAISE EXCEPTION 'Bạn không có quyền xóa thành viên.';
  END IF;

  DELETE FROM public.members WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_save_week(p_token TEXT, p_week JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_wn INTEGER;
  v_dates DATE[];
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Học Tập mới được quản lý tuần học.';
  END IF;

  v_wn := GREATEST(1, (p_week ->> 'week_number')::INTEGER);
  v_dates := COALESCE(
    ARRAY(
      SELECT elem::DATE
      FROM jsonb_array_elements_text(COALESCE(p_week -> 'study_dates', '[]'::JSONB)) AS elem
      WHERE elem ~ '^\d{4}-\d{2}-\d{2}$'
      ORDER BY elem
    ),
    '{}'::DATE[]
  );

  INSERT INTO public.weeks (week_number, label, topic, start_date, end_date, study_dates)
  VALUES (
    v_wn,
    COALESCE(NULLIF(trim(p_week ->> 'label'), ''), 'Tuần ' || v_wn::TEXT),
    COALESCE(trim(p_week ->> 'topic'), ''),
    (p_week ->> 'start_date')::DATE,
    (p_week ->> 'end_date')::DATE,
    v_dates
  )
  ON CONFLICT (week_number) DO UPDATE
  SET
    label = EXCLUDED.label,
    topic = EXCLUDED.topic,
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    study_dates = EXCLUDED.study_dates;

  IF array_length(v_dates, 1) > 0 THEN
    UPDATE public.daily_logs
    SET week_number = v_wn
    WHERE log_date = ANY(v_dates)
      AND week_number <> v_wn;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_delete_week(p_token TEXT, p_week_number INTEGER)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_target_dates DATE[];
  v_other RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Học Tập mới được xóa tuần học.';
  END IF;

  SELECT COALESCE(study_dates, '{}'::DATE[])
  INTO v_target_dates
  FROM public.weeks
  WHERE week_number = p_week_number;

  -- Giải cứu các bản ghi daily_logs đang mang week_number cũ nhưng ngày học thuộc tuần khác còn lại
  FOR v_other IN
    SELECT week_number, study_dates
    FROM public.weeks
    WHERE week_number <> p_week_number
    ORDER BY week_number
  LOOP
    IF array_length(v_other.study_dates, 1) > 0 THEN
      UPDATE public.daily_logs
      SET week_number = v_other.week_number
      WHERE week_number = p_week_number
        AND log_date = ANY(v_other.study_dates);
    END IF;
  END LOOP;

  -- Xóa log thuộc ngày độc quyền của tuần bị xóa
  IF v_target_dates IS NOT NULL AND array_length(v_target_dates, 1) > 0 THEN
    DELETE FROM public.daily_logs
    WHERE log_date = ANY(v_target_dates)
      AND NOT EXISTS (
        SELECT 1 FROM public.weeks w
        WHERE w.week_number <> p_week_number
          AND log_date = ANY(w.study_dates)
      );
  END IF;

  DELETE FROM public.weeks WHERE week_number = p_week_number;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_upsert_daily_logs(p_token TEXT, p_logs JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_item JSONB;
  v_member_id TEXT;
  v_member_group TEXT;
  v_scope TEXT;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap', 'group') THEN
    RAISE EXCEPTION 'Bạn không có quyền chấm điểm học tập.';
  END IF;

  IF p_logs IS NULL OR jsonb_typeof(p_logs) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_logs) LOOP
    v_member_id := v_item ->> 'member_id';
    IF v_actor.role = 'group' THEN
      SELECT group_code INTO v_member_group FROM public.members WHERE id = v_member_id;
      IF v_member_group IS NULL OR v_member_group <> v_actor.group_code THEN
        RAISE EXCEPTION 'Tài khoản nhóm chỉ được chấm điểm cho thành viên thuộc nhóm phụ trách.';
      END IF;
    END IF;

    v_scope := lower(trim(COALESCE(v_item ->> 'scope', 'full')));
    IF v_scope NOT IN ('morning', 'evening', 'full') THEN
      v_scope := 'full';
    END IF;

    INSERT INTO public.daily_logs (
      id, log_date, week_number, member_id, attendance, homework, camera,
      morning_note, homework_feedback, general_note
    )
    VALUES (
      COALESCE(NULLIF(v_item ->> 'id', ''), 'log-' || (v_item ->> 'log_date') || '-' || v_member_id),
      (v_item ->> 'log_date')::DATE,
      (v_item ->> 'week_number')::INTEGER,
      v_member_id,
      COALESCE(NULLIF(v_item ->> 'attendance', ''), 'Chưa chấm'),
      COALESCE(NULLIF(v_item ->> 'homework', ''), 'Chưa chấm'),
      COALESCE(NULLIF(v_item ->> 'camera', ''), 'Chưa chấm'),
      COALESCE(v_item ->> 'morning_note', ''),
      COALESCE(v_item ->> 'homework_feedback', ''),
      COALESCE(v_item ->> 'general_note', '')
    )
    ON CONFLICT (log_date, member_id) DO UPDATE
    SET
      week_number = EXCLUDED.week_number,
      attendance = CASE
        WHEN v_scope IN ('morning', 'full') THEN EXCLUDED.attendance
        ELSE public.daily_logs.attendance
      END,
      camera = CASE
        WHEN v_scope IN ('morning', 'full') THEN EXCLUDED.camera
        ELSE public.daily_logs.camera
      END,
      morning_note = CASE
        WHEN v_scope IN ('morning', 'full') THEN EXCLUDED.morning_note
        ELSE public.daily_logs.morning_note
      END,
      homework = CASE
        WHEN v_scope IN ('evening', 'full') THEN EXCLUDED.homework
        ELSE public.daily_logs.homework
      END,
      homework_feedback = CASE
        WHEN v_scope IN ('evening', 'full') THEN EXCLUDED.homework_feedback
        ELSE public.daily_logs.homework_feedback
      END,
      general_note = CASE
        WHEN v_scope IN ('evening', 'full') THEN EXCLUDED.general_note
        ELSE public.daily_logs.general_note
      END;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_save_group_note(
  p_token TEXT,
  p_week_number INTEGER,
  p_group_code TEXT,
  p_content TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_group TEXT;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Học Tập mới được sửa ghi chú trình bày nhóm.';
  END IF;

  v_group := upper(trim(COALESCE(p_group_code, '')));
  IF v_group !~ '^G[1-9][0-9]*$' THEN
    RAISE EXCEPTION 'Mã nhóm không hợp lệ.';
  END IF;

  INSERT INTO public.group_notes (week_number, group_code, content)
  VALUES (p_week_number, v_group, COALESCE(p_content, ''))
  ON CONFLICT (week_number, group_code) DO UPDATE
  SET content = EXCLUDED.content;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_upsert_learning_honor(p_token TEXT, p_record JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_wn INTEGER;
  v_member_id TEXT;
  v_member_group TEXT;
  v_status TEXT;
  v_existing RECORD;
  v_saved public.learning_honors;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap', 'group') THEN
    RAISE EXCEPTION 'Bạn không có quyền đề xuất hoặc duyệt vinh danh học tập.';
  END IF;

  v_wn := (p_record ->> 'week_number')::INTEGER;
  v_member_id := p_record ->> 'member_id';
  v_status := lower(trim(COALESCE(p_record ->> 'nomination_status', 'none')));
  IF v_status NOT IN ('none', 'pending', 'approved', 'rejected') THEN
    v_status := 'none';
  END IF;

  IF v_actor.role = 'group' THEN
    SELECT group_code INTO v_member_group FROM public.members WHERE id = v_member_id;
    IF v_member_group IS NULL OR v_member_group <> v_actor.group_code THEN
      RAISE EXCEPTION 'Tài khoản nhóm chỉ được đề xuất thành viên thuộc nhóm phụ trách.';
    END IF;

    SELECT * INTO v_existing
    FROM public.learning_honors
    WHERE week_number = v_wn AND member_id = v_member_id;

    IF FOUND AND v_existing.nomination_status IN ('approved', 'rejected') THEN
      IF v_status <> v_existing.nomination_status THEN
        RAISE EXCEPTION 'Không thể ghi đè trạng thái vinh danh đã được Ban Học Tập đánh giá.';
      END IF;
    ELSIF v_status NOT IN ('none', 'pending') THEN
      RAISE EXCEPTION 'Tài khoản nhóm chỉ được đề xuất (pending) hoặc bỏ đề xuất (none).';
    END IF;
  END IF;

  INSERT INTO public.learning_honors (
    id, week_number, member_id, is_nominated, nomination_status, reason, updated_by_role, updated_at
  )
  VALUES (
    public._sec_safe_uuid(p_record ->> 'id'),
    v_wn,
    v_member_id,
    (v_status <> 'none'),
    v_status,
    COALESCE(p_record ->> 'reason', ''),
    v_actor.role,
    NOW()
  )
  ON CONFLICT (week_number, member_id) DO UPDATE
  SET
    is_nominated = EXCLUDED.is_nominated,
    nomination_status = EXCLUDED.nomination_status,
    reason = EXCLUDED.reason,
    updated_by_role = v_actor.role,
    updated_at = NOW()
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_create_pt_week(
  p_token TEXT,
  p_id UUID,
  p_week_number INTEGER,
  p_title TEXT,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_week public.pt_weeks;
  v_records JSONB;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được tạo tuần thể chất.';
  END IF;

  INSERT INTO public.pt_weeks (id, week_number, title, start_date, end_date)
  VALUES (
    COALESCE(p_id, gen_random_uuid()),
    p_week_number,
    COALESCE(NULLIF(trim(p_title), ''), 'Tuần ' || p_week_number::TEXT),
    p_start_date,
    p_end_date
  )
  RETURNING * INTO v_week;

  INSERT INTO public.pt_weekly_records (id, week_id, member_id, status, note, is_nominated, nomination_status, updated_by_role)
  SELECT gen_random_uuid(), v_week.id, m.id, 'Chưa chấm', '', false, 'none', v_actor.role
  FROM public.members m
  WHERE COALESCE(m.is_active, true) = true
  ON CONFLICT (week_id, member_id) DO NOTHING;

  SELECT COALESCE(jsonb_agg(to_jsonb(r)), '[]'::JSONB)
  INTO v_records
  FROM public.pt_weekly_records r
  WHERE r.week_id = v_week.id;

  RETURN jsonb_build_object(
    'week', to_jsonb(v_week),
    'records', v_records
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_update_pt_week(
  p_token TEXT,
  p_id UUID,
  p_week_number INTEGER,
  p_title TEXT,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được sửa tuần thể chất.';
  END IF;

  UPDATE public.pt_weeks
  SET
    week_number = p_week_number,
    title = COALESCE(NULLIF(trim(p_title), ''), 'Tuần ' || p_week_number::TEXT),
    start_date = p_start_date,
    end_date = p_end_date
  WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_delete_pt_week(p_token TEXT, p_week_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được xóa tuần thể chất.';
  END IF;

  DELETE FROM public.pt_weeks WHERE id = p_week_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_sync_pt_week_members(p_token TEXT, p_week_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_inserted JSONB;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được đồng bộ thành viên thể chất.';
  END IF;

  WITH ins AS (
    INSERT INTO public.pt_weekly_records (id, week_id, member_id, status, note, is_nominated, nomination_status, updated_by_role)
    SELECT gen_random_uuid(), p_week_id, m.id, 'Chưa chấm', '', false, 'none', v_actor.role
    FROM public.members m
    WHERE COALESCE(m.is_active, true) = true
      AND NOT EXISTS (
        SELECT 1 FROM public.pt_weekly_records r
        WHERE r.week_id = p_week_id AND r.member_id = m.id
      )
    ON CONFLICT (week_id, member_id) DO NOTHING
    RETURNING *
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(ins)), '[]'::JSONB) INTO v_inserted FROM ins;

  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_upsert_pt_weekly_record(p_token TEXT, p_record JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_week_id UUID;
  v_member_id TEXT;
  v_member_group TEXT;
  v_nom_status TEXT;
  v_eval_status TEXT;
  v_is_partial BOOLEAN;
  v_has_days BOOLEAN;
  v_has_status BOOLEAN;
  v_has_note BOOLEAN;
  v_has_nomination BOOLEAN;
  v_existing public.pt_weekly_records;
  v_has_existing BOOLEAN := false;
  v_initial_days JSONB;
  v_saved public.pt_weekly_records;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat', 'group') THEN
    RAISE EXCEPTION 'Bạn không có quyền nhập số liệu thể chất.';
  END IF;

  v_week_id := public._sec_safe_uuid(p_record ->> 'week_id');
  v_member_id := p_record ->> 'member_id';

  IF v_actor.role = 'group' THEN
    SELECT group_code INTO v_member_group FROM public.members WHERE id = v_member_id;
    IF v_member_group IS NULL OR v_member_group <> v_actor.group_code THEN
      RAISE EXCEPTION 'Tài khoản nhóm chỉ được sửa số liệu thể chất cho thành viên thuộc nhóm phụ trách.';
    END IF;
  END IF;

  SELECT * INTO v_existing
  FROM public.pt_weekly_records
  WHERE week_id = v_week_id AND member_id = v_member_id
  FOR UPDATE;
  v_has_existing := FOUND;

  v_is_partial := (lower(trim(COALESCE(p_record ->> 'patch_mode', 'full'))) = 'partial');
  v_has_days := (NOT v_is_partial) OR (p_record ? 'patch_days' AND jsonb_typeof(p_record -> 'patch_days') = 'object');
  v_has_status := (NOT v_is_partial) OR COALESCE((p_record ->> 'has_status')::BOOLEAN, false);
  v_has_note := (NOT v_is_partial) OR COALESCE((p_record ->> 'has_note')::BOOLEAN, false);
  v_has_nomination := (NOT v_is_partial) OR COALESCE((p_record ->> 'has_nomination')::BOOLEAN, false);

  IF v_has_nomination THEN
    v_nom_status := lower(trim(COALESCE(p_record ->> 'nomination_status', 'none')));
    IF v_nom_status NOT IN ('none', 'pending', 'approved', 'rejected') THEN
      v_nom_status := 'none';
    END IF;

    IF v_actor.role = 'group' THEN
      IF v_has_existing AND v_existing.nomination_status IN ('approved', 'rejected') THEN
        IF v_nom_status <> v_existing.nomination_status THEN
          RAISE EXCEPTION 'Không thể ghi đè trạng thái vinh danh đã được Ban Thể Chất đánh giá.';
        END IF;
      ELSIF v_nom_status NOT IN ('none', 'pending') THEN
        RAISE EXCEPTION 'Tài khoản nhóm chỉ được đề xuất (pending) hoặc bỏ đề xuất (none).';
      END IF;
    END IF;
  ELSE
    v_nom_status := CASE WHEN v_has_existing THEN COALESCE(v_existing.nomination_status, 'none') ELSE 'none' END;
  END IF;

  IF v_has_status THEN
    v_eval_status := trim(COALESCE(p_record ->> 'status', 'Chưa chấm'));
    IF v_eval_status NOT IN ('Chưa chấm', 'Đạt', 'Chưa đạt', 'Xin phép', 'Bệnh', 'Chấn thương') THEN
      v_eval_status := 'Chưa chấm';
    END IF;
  ELSE
    v_eval_status := CASE WHEN v_has_existing THEN COALESCE(v_existing.status, 'Chưa chấm') ELSE 'Chưa chấm' END;
  END IF;

  IF v_has_existing THEN
    UPDATE public.pt_weekly_records
    SET
      daily_logs = CASE
        WHEN NOT v_is_partial THEN COALESCE(p_record -> 'daily_logs', '{}'::JSONB)
        WHEN v_has_days THEN COALESCE(public.pt_weekly_records.daily_logs, '{}'::JSONB) || COALESCE(p_record -> 'patch_days', '{}'::JSONB)
        ELSE public.pt_weekly_records.daily_logs
      END,
      status = CASE
        WHEN v_has_status THEN v_eval_status
        ELSE public.pt_weekly_records.status
      END,
      note = CASE
        WHEN v_has_note THEN COALESCE(p_record ->> 'note', '')
        ELSE public.pt_weekly_records.note
      END,
      is_nominated = CASE
        WHEN v_has_nomination THEN (v_nom_status <> 'none')
        ELSE public.pt_weekly_records.is_nominated
      END,
      nomination_status = CASE
        WHEN v_has_nomination THEN v_nom_status
        ELSE public.pt_weekly_records.nomination_status
      END,
      updated_by_role = v_actor.role,
      updated_at = NOW()
    WHERE week_id = v_week_id AND member_id = v_member_id
    RETURNING * INTO v_saved;

    RETURN to_jsonb(v_saved);
  END IF;

  v_initial_days := CASE
    WHEN NOT v_is_partial THEN COALESCE(p_record -> 'daily_logs', '{}'::JSONB)
    WHEN v_has_days THEN COALESCE(p_record -> 'patch_days', '{}'::JSONB)
    ELSE '{}'::JSONB
  END;

  INSERT INTO public.pt_weekly_records (
    id, week_id, member_id, daily_logs, status, note, is_nominated, nomination_status, updated_by_role, updated_at
  )
  VALUES (
    public._sec_safe_uuid(p_record ->> 'id'),
    v_week_id,
    v_member_id,
    v_initial_days,
    v_eval_status,
    CASE WHEN v_has_note THEN COALESCE(p_record ->> 'note', '') ELSE '' END,
    (v_nom_status <> 'none'),
    v_nom_status,
    v_actor.role,
    NOW()
  )
  RETURNING * INTO v_saved;

  RETURN to_jsonb(v_saved);
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_delete_pt_weekly_record(
  p_token TEXT,
  p_week_id UUID,
  p_member_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được xóa bản ghi tuần thể chất.';
  END IF;

  DELETE FROM public.pt_weekly_records
  WHERE week_id = p_week_id AND member_id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_save_ui_settings(p_token TEXT, p_settings JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_raw_groups JSONB;
  v_clean_groups JSONB := '{}'::JSONB;
  v_k TEXT;
  v_v TEXT;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banhoctap', 'banthechat') THEN
    RAISE EXCEPTION 'Bạn không có quyền thay đổi cấu hình hiển thị.';
  END IF;

  v_raw_groups := p_settings -> 'group_names';
  IF v_raw_groups IS NOT NULL AND jsonb_typeof(v_raw_groups) = 'object' THEN
    FOR v_k, v_v IN SELECT key, value FROM jsonb_each_text(v_raw_groups) LOOP
      v_k := upper(trim(v_k));
      IF v_k ~ '^G[1-9][0-9]*$' THEN
        v_clean_groups := v_clean_groups || jsonb_build_object(
          v_k,
          COALESCE(NULLIF(trim(v_v), ''), 'Nhóm ' || substring(v_k FROM 2))
        );
      END IF;
    END LOOP;
  END IF;

  IF v_actor.role = 'banthechat' THEN
    UPDATE public.app_settings
    SET
      show_physical_prev_honors = COALESCE((p_settings ->> 'show_physical_prev_honors')::BOOLEAN, show_physical_prev_honors),
      group_names = CASE
        WHEN v_clean_groups <> '{}'::JSONB THEN v_clean_groups
        ELSE group_names
      END
    WHERE id = 'default';
    RETURN;
  END IF;

  IF v_clean_groups = '{}'::JSONB THEN
    SELECT COALESCE(group_names, '{"G1":"Nhóm 1","G2":"Nhóm 2","G3":"Nhóm 3"}'::JSONB)
    INTO v_clean_groups
    FROM public.app_settings
    WHERE id = 'default';
    IF v_clean_groups IS NULL OR v_clean_groups = '{}'::JSONB THEN
      v_clean_groups := '{"G1":"Nhóm 1","G2":"Nhóm 2","G3":"Nhóm 3"}'::JSONB;
    END IF;
  END IF;

  INSERT INTO public.app_settings (
    id, app_name, app_subtitle, group_names, show_group_summary,
    show_percentage, allow_group_officer_view_other_groups,
    show_learning_prev_honors, show_physical_prev_honors
  )
  VALUES (
    'default',
    COALESCE(NULLIF(trim(p_settings ->> 'app_name'), ''), 'Lớp Nhân Sinh'),
    COALESCE(trim(p_settings ->> 'app_subtitle'), ''),
    v_clean_groups,
    COALESCE((p_settings ->> 'show_group_summary')::BOOLEAN, true),
    COALESCE((p_settings ->> 'show_percentage')::BOOLEAN, false),
    COALESCE((p_settings ->> 'allow_group_officer_view_other_groups')::BOOLEAN, true),
    COALESCE((p_settings ->> 'show_learning_prev_honors')::BOOLEAN, true),
    COALESCE((p_settings ->> 'show_physical_prev_honors')::BOOLEAN, true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    app_name = EXCLUDED.app_name,
    app_subtitle = EXCLUDED.app_subtitle,
    group_names = EXCLUDED.group_names,
    show_group_summary = EXCLUDED.show_group_summary,
    show_percentage = EXCLUDED.show_percentage,
    allow_group_officer_view_other_groups = EXCLUDED.allow_group_officer_view_other_groups,
    show_learning_prev_honors = EXCLUDED.show_learning_prev_honors,
    show_physical_prev_honors = CASE
      WHEN v_actor.role = 'admin' THEN EXCLUDED.show_physical_prev_honors
      ELSE public.app_settings.show_physical_prev_honors
    END;
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_get_pt_gameshow_url(p_token TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_url TEXT;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RETURN '';
  END IF;

  SELECT gameshow_url INTO v_url
  FROM public.app_private_settings
  WHERE id = 'default'
  LIMIT 1;

  RETURN COALESCE(v_url, '');
END;
$$;

CREATE OR REPLACE FUNCTION public.sec_save_pt_settings(
  p_token TEXT,
  p_cohort_name TEXT,
  p_gameshow_url TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_url TEXT := trim(COALESCE(p_gameshow_url, ''));
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role NOT IN ('admin', 'banthechat') THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên hoặc Ban Thể Chất mới được cập nhật cài đặt Thể Chất.';
  END IF;

  IF v_url <> '' AND v_url !~* '^https?://' THEN
    RAISE EXCEPTION 'Link Gameshow chỉ chấp nhận đường dẫn bắt đầu bằng https:// hoặc http://';
  END IF;

  UPDATE public.app_settings
  SET cohort_name = COALESCE(NULLIF(trim(p_cohort_name), ''), 'Nhân Sinh')
  WHERE id = 'default';

  INSERT INTO public.app_private_settings (id, gameshow_url, updated_at)
  VALUES ('default', v_url, NOW())
  ON CONFLICT (id) DO UPDATE
  SET gameshow_url = EXCLUDED.gameshow_url,
      updated_at = NOW();
END;
$$;

-- ============================================================================
-- 11. KHÔI PHỤC NGUYÊN TỬ TOÀN BỘ LỚP TỪ FILE SAO LƯU .JSON (ĐỘC QUYỀN ADMIN)
--     Tuyệt đối không đụng tới app_accounts hay app_sessions!
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sec_admin_restore_backup(p_token TEXT, p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_actor RECORD;
  v_item JSONB;
  v_settings JSONB;
  v_group TEXT;
  v_role TEXT;
  v_status TEXT;
  v_goal TEXT;
  v_gameshow_url TEXT;
  v_raw_groups JSONB;
  v_clean_groups JSONB := '{}'::JSONB;
  v_k TEXT;
  v_v TEXT;
  v_cnt_members INTEGER := 0;
  v_cnt_weeks INTEGER := 0;
  v_cnt_logs INTEGER := 0;
  v_cnt_pt_weeks INTEGER := 0;
  v_cnt_pt_records INTEGER := 0;
  v_cnt_honors INTEGER := 0;
BEGIN
  SELECT * INTO v_actor FROM public._sec_require_session(p_token);
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Chỉ Quản trị viên mới được phép khôi phục dữ liệu từ bản sao lưu.';
  END IF;

  IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
    RAISE EXCEPTION 'Dữ liệu bản sao lưu không hợp lệ.';
  END IF;
  IF jsonb_typeof(COALESCE(p_data -> 'members', 'null'::JSONB)) <> 'array'
     OR jsonb_typeof(COALESCE(p_data -> 'weeks', 'null'::JSONB)) <> 'array'
     OR jsonb_typeof(COALESCE(p_data -> 'daily_logs', 'null'::JSONB)) <> 'array' THEN
    RAISE EXCEPTION 'File sao lưu thiếu các mục bắt buộc (members, weeks, daily_logs).';
  END IF;

  -- Toàn bộ lệnh DELETE + INSERT chạy trong 1 transaction nguyên tử duy nhất.
  -- Nếu bất kỳ dòng nào lỗi -> Postgres tự động ROLLBACK 100% về trạng thái trước đó!
  DELETE FROM public.daily_logs;
  DELETE FROM public.group_notes;
  DELETE FROM public.learning_honors;
  DELETE FROM public.pt_weekly_records;
  DELETE FROM public.weeks;
  DELETE FROM public.pt_weeks;
  DELETE FROM public.members;

  -- 1. Members
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'members', '[]'::JSONB)) LOOP
    v_group := upper(trim(COALESCE(v_item ->> 'group_code', 'G1')));
    IF v_group !~ '^G[1-9][0-9]*$' THEN v_group := 'G1'; END IF;
    v_role := trim(COALESCE(v_item ->> 'role', 'Thành viên'));
    IF v_role NOT IN ('Trưởng ban học tập', 'Ban học tập', 'Trưởng nhóm', 'Phó nhóm', 'Thành viên') THEN
      v_role := 'Thành viên';
    END IF;
    v_status := CASE WHEN lower(trim(COALESCE(v_item ->> 'status', 'active'))) = 'inactive' THEN 'inactive' ELSE 'active' END;
    v_goal := COALESCE(trim(v_item ->> 'final_goal'), '');
    IF v_goal NOT IN ('', '5km', '10km', '15km', '21km') THEN v_goal := ''; END IF;

    INSERT INTO public.members (
      id, stt, full_name, group_code, role, status,
      joined_date, inactive_date, final_goal, is_active, avatar_url
    )
    VALUES (
      v_item ->> 'id',
      GREATEST(1, COALESCE((v_item ->> 'stt')::INTEGER, 1)),
      trim(v_item ->> 'full_name'),
      v_group,
      v_role,
      v_status,
      COALESCE(NULLIF(v_item ->> 'joined_date', '')::DATE, CURRENT_DATE),
      CASE WHEN v_status = 'inactive' AND COALESCE(v_item ->> 'inactive_date', '') <> ''
        THEN (v_item ->> 'inactive_date')::DATE ELSE NULL END,
      v_goal,
      COALESCE((v_item ->> 'is_active')::BOOLEAN, v_status = 'active'),
      COALESCE(trim(v_item ->> 'avatar_url'), '')
    )
    ON CONFLICT (id) DO NOTHING;
    v_cnt_members := v_cnt_members + 1;
  END LOOP;

  -- 2. Weeks (chuyển study_dates JSONB array -> DATE[])
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'weeks', '[]'::JSONB)) LOOP
    INSERT INTO public.weeks (week_number, label, topic, start_date, end_date, study_dates)
    VALUES (
      GREATEST(1, (v_item ->> 'week_number')::INTEGER),
      COALESCE(NULLIF(trim(v_item ->> 'label'), ''), 'Tuần ' || (v_item ->> 'week_number')),
      COALESCE(trim(v_item ->> 'topic'), ''),
      (v_item ->> 'start_date')::DATE,
      (v_item ->> 'end_date')::DATE,
      COALESCE(
        ARRAY(
          SELECT elem::DATE
          FROM jsonb_array_elements_text(COALESCE(v_item -> 'study_dates', '[]'::JSONB)) AS elem
          WHERE elem ~ '^\d{4}-\d{2}-\d{2}$'
          ORDER BY elem
        ),
        '{}'::DATE[]
      )
    )
    ON CONFLICT (week_number) DO NOTHING;
    v_cnt_weeks := v_cnt_weeks + 1;
  END LOOP;

  -- 3. Daily Logs
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'daily_logs', '[]'::JSONB)) LOOP
    IF EXISTS (SELECT 1 FROM public.members WHERE id = v_item ->> 'member_id')
       AND EXISTS (SELECT 1 FROM public.weeks WHERE week_number = (v_item ->> 'week_number')::INTEGER) THEN
      INSERT INTO public.daily_logs (
        id, log_date, week_number, member_id, attendance, homework, camera,
        morning_note, homework_feedback, general_note
      )
      VALUES (
        COALESCE(NULLIF(v_item ->> 'id', ''), 'log-' || (v_item ->> 'log_date') || '-' || (v_item ->> 'member_id')),
        (v_item ->> 'log_date')::DATE,
        (v_item ->> 'week_number')::INTEGER,
        v_item ->> 'member_id',
        COALESCE(NULLIF(v_item ->> 'attendance', ''), 'Chưa chấm'),
        COALESCE(NULLIF(v_item ->> 'homework', ''), 'Chưa chấm'),
        COALESCE(NULLIF(v_item ->> 'camera', ''), 'Chưa chấm'),
        COALESCE(v_item ->> 'morning_note', ''),
        COALESCE(v_item ->> 'homework_feedback', ''),
        COALESCE(v_item ->> 'general_note', '')
      )
      ON CONFLICT (log_date, member_id) DO NOTHING;
      v_cnt_logs := v_cnt_logs + 1;
    END IF;
  END LOOP;

  -- 4. Group Notes
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'group_notes', '[]'::JSONB)) LOOP
    v_group := upper(trim(COALESCE(v_item ->> 'group_code', '')));
    IF v_group ~ '^G[1-9][0-9]*$'
       AND EXISTS (SELECT 1 FROM public.weeks WHERE week_number = (v_item ->> 'week_number')::INTEGER) THEN
      INSERT INTO public.group_notes (week_number, group_code, content)
      VALUES (
        (v_item ->> 'week_number')::INTEGER,
        v_group,
        COALESCE(v_item ->> 'content', '')
      )
      ON CONFLICT (week_number, group_code) DO UPDATE SET content = EXCLUDED.content;
    END IF;
  END LOOP;

  -- 5. Learning Honors
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'learning_honors', '[]'::JSONB)) LOOP
    IF EXISTS (SELECT 1 FROM public.members WHERE id = v_item ->> 'member_id')
       AND EXISTS (SELECT 1 FROM public.weeks WHERE week_number = (v_item ->> 'week_number')::INTEGER) THEN
      INSERT INTO public.learning_honors (
        id, week_number, member_id, is_nominated, nomination_status, reason, updated_by_role, updated_at
      )
      VALUES (
        public._sec_safe_uuid(v_item ->> 'id'),
        (v_item ->> 'week_number')::INTEGER,
        v_item ->> 'member_id',
        COALESCE((v_item ->> 'is_nominated')::BOOLEAN, (COALESCE(v_item ->> 'nomination_status', 'none') <> 'none')),
        CASE WHEN lower(COALESCE(v_item ->> 'nomination_status', 'none')) IN ('none', 'pending', 'approved', 'rejected')
          THEN lower(COALESCE(v_item ->> 'nomination_status', 'none')) ELSE 'none' END,
        COALESCE(v_item ->> 'reason', ''),
        'admin',
        NOW()
      )
      ON CONFLICT (week_number, member_id) DO NOTHING;
      v_cnt_honors := v_cnt_honors + 1;
    END IF;
  END LOOP;

  -- 6. PT Weeks (dùng _sec_safe_uuid để luôn khớp khóa ngoại)
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'pt_weeks', '[]'::JSONB)) LOOP
    INSERT INTO public.pt_weeks (id, week_number, title, start_date, end_date)
    VALUES (
      public._sec_safe_uuid(v_item ->> 'id'),
      GREATEST(1, (v_item ->> 'week_number')::INTEGER),
      COALESCE(NULLIF(trim(v_item ->> 'title'), ''), 'Tuần ' || (v_item ->> 'week_number')),
      (v_item ->> 'start_date')::DATE,
      (v_item ->> 'end_date')::DATE
    )
    ON CONFLICT (week_number) DO NOTHING;
    v_cnt_pt_weeks := v_cnt_pt_weeks + 1;
  END LOOP;

  -- 7. PT Weekly Records
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data -> 'pt_weekly_records', '[]'::JSONB)) LOOP
    IF EXISTS (SELECT 1 FROM public.members WHERE id = v_item ->> 'member_id')
       AND EXISTS (SELECT 1 FROM public.pt_weeks WHERE id = public._sec_safe_uuid(v_item ->> 'week_id')) THEN
      INSERT INTO public.pt_weekly_records (
        id, week_id, member_id, daily_logs, status, note,
        is_nominated, nomination_status, updated_by_role, updated_at
      )
      VALUES (
        public._sec_safe_uuid(v_item ->> 'id'),
        public._sec_safe_uuid(v_item ->> 'week_id'),
        v_item ->> 'member_id',
        COALESCE(v_item -> 'daily_logs', '{}'::JSONB),
        COALESCE(NULLIF(v_item ->> 'status', ''), 'Chưa đạt'),
        COALESCE(v_item ->> 'note', ''),
        COALESCE((v_item ->> 'is_nominated')::BOOLEAN, (COALESCE(v_item ->> 'nomination_status', 'none') <> 'none')),
        CASE WHEN lower(COALESCE(v_item ->> 'nomination_status', 'none')) IN ('none', 'pending', 'approved', 'rejected')
          THEN lower(COALESCE(v_item ->> 'nomination_status', 'none')) ELSE 'none' END,
        'admin',
        NOW()
      )
      ON CONFLICT (week_id, member_id) DO NOTHING;
      v_cnt_pt_records := v_cnt_pt_records + 1;
    END IF;
  END LOOP;

  -- 8. App Settings & Private Gameshow URL
  v_settings := p_data -> 'app_settings';
  IF v_settings IS NOT NULL AND jsonb_typeof(v_settings) = 'object' THEN
    v_raw_groups := v_settings -> 'group_names';
    IF v_raw_groups IS NOT NULL AND jsonb_typeof(v_raw_groups) = 'object' THEN
      FOR v_k, v_v IN SELECT key, value FROM jsonb_each_text(v_raw_groups) LOOP
        v_k := upper(trim(v_k));
        IF v_k ~ '^G[1-9][0-9]*$' THEN
          v_clean_groups := v_clean_groups || jsonb_build_object(
            v_k,
            COALESCE(NULLIF(trim(v_v), ''), 'Nhóm ' || substring(v_k FROM 2))
          );
        END IF;
      END LOOP;
    END IF;
    IF v_clean_groups = '{}'::JSONB THEN
      v_clean_groups := '{"G1":"Nhóm 1","G2":"Nhóm 2","G3":"Nhóm 3"}'::JSONB;
    END IF;

    INSERT INTO public.app_settings (
      id, app_name, app_subtitle, group_names, show_group_summary,
      show_percentage, allow_group_officer_view_other_groups,
      show_learning_prev_honors, show_physical_prev_honors, cohort_name, gameshow_url
    )
    VALUES (
      'default',
      COALESCE(NULLIF(trim(v_settings ->> 'app_name'), ''), 'Lớp Nhân Sinh'),
      COALESCE(trim(v_settings ->> 'app_subtitle'), ''),
      v_clean_groups,
      COALESCE((v_settings ->> 'show_group_summary')::BOOLEAN, true),
      COALESCE((v_settings ->> 'show_percentage')::BOOLEAN, false),
      COALESCE((v_settings ->> 'allow_group_officer_view_other_groups')::BOOLEAN, true),
      COALESCE((v_settings ->> 'show_learning_prev_honors')::BOOLEAN, true),
      COALESCE((v_settings ->> 'show_physical_prev_honors')::BOOLEAN, true),
      COALESCE(NULLIF(trim(v_settings ->> 'cohort_name'), ''), 'Nhân Sinh'),
      ''
    )
    ON CONFLICT (id) DO UPDATE
    SET
      app_name = EXCLUDED.app_name,
      app_subtitle = EXCLUDED.app_subtitle,
      group_names = EXCLUDED.group_names,
      show_group_summary = EXCLUDED.show_group_summary,
      show_percentage = EXCLUDED.show_percentage,
      allow_group_officer_view_other_groups = EXCLUDED.allow_group_officer_view_other_groups,
      show_learning_prev_honors = EXCLUDED.show_learning_prev_honors,
      show_physical_prev_honors = EXCLUDED.show_physical_prev_honors,
      cohort_name = EXCLUDED.cohort_name;

    v_gameshow_url := trim(COALESCE(v_settings ->> 'gameshow_url', ''));
    IF v_gameshow_url = '' OR v_gameshow_url ~* '^https?://' THEN
      INSERT INTO public.app_private_settings (id, gameshow_url, updated_at)
      VALUES ('default', v_gameshow_url, NOW())
      ON CONFLICT (id) DO UPDATE SET gameshow_url = EXCLUDED.gameshow_url, updated_at = NOW();
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'members', v_cnt_members,
    'weeks', v_cnt_weeks,
    'daily_logs', v_cnt_logs,
    'learning_honors', v_cnt_honors,
    'pt_weeks', v_cnt_pt_weeks,
    'pt_weekly_records', v_cnt_pt_records
  );
END;
$$;

-- 12. Phân quyền thực thi rõ ràng cho các hàm RPC công khai
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
    'public.sec_login(text, text)',
    'public.sec_verify_session(text)',
    'public.sec_logout(text)',
    'public.sec_admin_list_accounts(text)',
    'public.sec_admin_create_account(text, text, text, text, text, integer)',
    'public.sec_admin_update_account(text, text, text, text)',
    'public.sec_admin_delete_account(text, text)',
    'public.sec_save_member(text, jsonb)',
    'public.sec_delete_member(text, text)',
    'public.sec_save_week(text, jsonb)',
    'public.sec_delete_week(text, integer)',
    'public.sec_upsert_daily_logs(text, jsonb)',
    'public.sec_save_group_note(text, integer, text, text)',
    'public.sec_upsert_learning_honor(text, jsonb)',
    'public.sec_create_pt_week(text, uuid, integer, text, date, date)',
    'public.sec_update_pt_week(text, uuid, integer, text, date, date)',
    'public.sec_delete_pt_week(text, uuid)',
    'public.sec_sync_pt_week_members(text, uuid)',
    'public.sec_upsert_pt_weekly_record(text, jsonb)',
    'public.sec_delete_pt_weekly_record(text, uuid, text)',
    'public.sec_save_ui_settings(text, jsonb)',
    'public.sec_get_pt_gameshow_url(text)',
    'public.sec_save_pt_settings(text, text, text)',
    'public.sec_admin_restore_backup(text, jsonb)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_sig);
  END LOOP;
END;
$$;
