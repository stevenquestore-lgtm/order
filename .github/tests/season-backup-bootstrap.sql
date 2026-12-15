-- Isolated fixture for LAST BLOOD season-pass and cloud-backup migration tests.
-- These are test-only stand-ins for the existing Supabase auth/profile/casino tables.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  xp integer NOT NULL DEFAULT 0
);
CREATE TABLE public.bc_user_sanctions (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  revoked_at timestamptz,
  expires_at timestamptz
);
CREATE OR REPLACE FUNCTION public.bc_user_is_restricted(p_kind text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.bc_user_sanctions s
    WHERE s.user_id=(SELECT auth.uid()) AND s.kind=p_kind
      AND s.revoked_at IS NULL AND (s.expires_at IS NULL OR s.expires_at>now())
  )
$$;
REVOKE ALL ON FUNCTION public.bc_user_is_restricted(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bc_user_is_restricted(text) TO authenticated;

CREATE TABLE public.bc_casino_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance bigint NOT NULL DEFAULT 100 CHECK (balance BETWEEN 0 AND 9000000000000000),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.bc_casino_requests (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  action text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(user_id,request_id)
);

CREATE TABLE public.user_backups (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload)='object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_backups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_backups FROM PUBLIC,anon,authenticated;

-- Mirrors the moderation migration's write guard so the merge RPC is tested
-- together with the trigger that runs on INSERT/UPDATE.
CREATE OR REPLACE FUNCTION public.bc_guard_user_backup_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $$
DECLARE v_key text;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Invalid backup owner' USING errcode='42501';
  END IF;
  PERFORM 1 FROM public.profiles p WHERE p.id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Профиль командира не найден.'; END IF;
  IF public.bc_user_is_restricted('account_lock') THEN
    RAISE EXCEPTION 'Аккаунт ограничен.' USING errcode='42501';
  END IF;
  IF NEW.payload IS NULL OR jsonb_typeof(NEW.payload)<>'object' THEN
    RAISE EXCEPTION 'Backup payload is invalid or too large.';
  END IF;
  FOR v_key IN SELECT k FROM jsonb_object_keys(NEW.payload) AS keys(k) LOOP
    IF v_key='bc_supabase_config'
       OR v_key IN ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       OR v_key LIKE 'bc_backup_pending_local_v1:%'
       OR v_key ~* '^sb-' THEN
      NEW.payload:=NEW.payload-v_key;
    END IF;
  END LOOP;
  IF pg_column_size(NEW.payload)>1000000 THEN
    RAISE EXCEPTION 'Backup payload is invalid or too large.';
  END IF;
  NEW.updated_at:=clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bc_guard_user_backup_write() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER bc_backup_guard_before_write
BEFORE INSERT OR UPDATE ON public.user_backups
FOR EACH ROW EXECUTE FUNCTION public.bc_guard_user_backup_write();

INSERT INTO auth.users(id) VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003');
INSERT INTO public.profiles(id,xp) VALUES
 ('00000000-0000-0000-0000-000000000001',0),
 ('00000000-0000-0000-0000-000000000002',0),
 ('00000000-0000-0000-0000-000000000003',0);
INSERT INTO public.bc_casino_accounts(user_id,balance) VALUES
 ('00000000-0000-0000-0000-000000000001',100),
 ('00000000-0000-0000-0000-000000000002',100);
