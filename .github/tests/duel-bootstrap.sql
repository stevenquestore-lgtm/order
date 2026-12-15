-- Minimal isolated PostgreSQL fixture for BLOODCHAOS duel migrations.
-- Test-only scaffolding; never run against Supabase production.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;

CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;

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
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.bc_user_sanctions s
    WHERE s.user_id = (SELECT auth.uid())
      AND s.kind = p_kind AND s.revoked_at IS NULL
      AND (s.expires_at IS NULL OR s.expires_at > now())
  )
$$;
REVOKE ALL ON FUNCTION public.bc_user_is_restricted(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bc_user_is_restricted(text) TO authenticated;

CREATE TABLE public.duel_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE,
  host_id uuid NOT NULL REFERENCES auth.users(id),
  guest_id uuid REFERENCES auth.users(id),
  status text NOT NULL CHECK (status IN ('waiting','playing','finished','cancelled')),
  winner_id uuid REFERENCES auth.users(id),
  matchmaking boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.duel_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "test fixture duel room access" ON public.duel_rooms
  FOR SELECT TO authenticated USING (host_id = auth.uid() OR guest_id = auth.uid());
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.duel_rooms TO authenticated;

CREATE FUNCTION public.bc_add_xp(p_amount integer)
RETURNS integer LANGUAGE sql AS $$ SELECT p_amount $$;
GRANT EXECUTE ON FUNCTION public.bc_add_xp(integer) TO PUBLIC, anon, authenticated;

INSERT INTO auth.users(id) VALUES
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003');
INSERT INTO public.profiles(id, xp) VALUES
 ('00000000-0000-0000-0000-000000000001', 0),
 ('00000000-0000-0000-0000-000000000002', 0),
 ('00000000-0000-0000-0000-000000000003', 0);
INSERT INTO public.duel_rooms(id, code, host_id, guest_id, status) VALUES
 ('10000000-0000-0000-0000-000000000001', 'PLAY01',
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002', 'playing'),
 ('10000000-0000-0000-0000-000000000002', 'WAIT01',
  '00000000-0000-0000-0000-000000000001',
  NULL, 'waiting');
