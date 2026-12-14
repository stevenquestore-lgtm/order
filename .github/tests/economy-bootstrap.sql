-- Isolated PostgreSQL fixture for casino, pet and Steel Arena server-authority migrations.
-- This fixture is test-only and must never be run against Supabase production.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid()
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
CREATE FUNCTION public.bc_user_is_restricted(p_kind text)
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

INSERT INTO auth.users(id) VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003');
INSERT INTO public.profiles(id,xp) VALUES
 ('00000000-0000-0000-0000-000000000001',0),
 ('00000000-0000-0000-0000-000000000002',0),
 ('00000000-0000-0000-0000-000000000003',0);
