-- BLOODCHAOS FIRST OWNER BOOTSTRAP
-- First apply supabase/migrations/20261214200000_chat_moderation_authority.sql
-- (or use the consolidated SQL at the end of schema.sql / duel-rooms.sql).
-- Replace the placeholder with your own auth.users UUID, then run this once.
-- Never commit your real UUID into the public repository.

insert into public.bc_admin_roles (user_id, role)
values ('YOUR_AUTH_USER_UUID'::uuid, 'owner')
on conflict (user_id) do update set role = 'owner';

-- Verify the assignment:
select user_id, role
from public.bc_admin_roles
where user_id = 'YOUR_AUTH_USER_UUID'::uuid;
