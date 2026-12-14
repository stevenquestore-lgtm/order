# BLOODCHAOS admin bootstrap

The moderation migration creates the server-side role table but deliberately does not grant the first owner automatically. This prevents a client from claiming administrative access.

1. Apply the Supabase SQL migrations in timestamp order, including `20261214200000_account_chat_moderation_authority.sql`, or run the updated full setup SQL script.
2. In Supabase Dashboard → Authentication → Users, find the account that should own the project and copy its user UUID.
3. In SQL Editor, run the following after replacing the UUID with that exact account ID:

```sql
insert into public.bc_admin_roles (user_id, role)
values ('REPLACE_WITH_AUTH_USER_UUID', 'owner')
on conflict (user_id) do update
set role = 'owner', updated_at = now();
```

Only this trusted database-side bootstrap can create the first owner. The in-app role editor can assign `admin`, `moderator`, or `player`, but cannot create or demote an `owner`.

Do not put a Supabase service-role key in the Android app or share it with players.
