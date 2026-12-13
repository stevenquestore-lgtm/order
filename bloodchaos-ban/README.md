# BLOODCHAOS BAN

Отдельное Android-приложение для локальной фильтрации адресов игровых кластеров через Android VpnService.

## Режимы
- Только RU C2: маршруты остальных четырёх кластеров направляются в локальный VPN и отбрасываются.
- Только RU C3: аналогично, RU C3 остаётся вне блок-листа.
- Бан всех: блокируются маршруты всех пяти перечисленных хостов.
- Остановить VPN-фильтр: завершает локальный VPN.

Фильтр работает по IP-адресам, полученным при DNS-разрешении хостов при запуске. Если IP кластера изменится, DNS-ответ не обновится до перезапуска фильтра. Фильтрация действует на уровне устройства и может затронуть другие приложения, обращающиеся к тем же IP. Это не снимает игровые санкции и не гарантирует доступ к серверу.

## Сборка
GitHub Actions workflow **BLOODCHAOS BAN Android APK** собирает debug APK и публикует его в Artifacts.


## BLOODCHAOS ONLINE (chat, profiles, DMs, leaderboard)

The online module needs a Supabase project. The Android app does not contain a service-role key.

1. Create a free project at https://supabase.com/dashboard.
2. Open SQL Editor > New query, paste the contents of `supabase/schema.sql`, and run it.
3. Open Project Settings > API (or Connect). Copy the Project URL and the public anon/publishable key. Never use or share the service_role / secret key.
4. Build and install the latest APK. Open ONLINE, paste the URL and public key, and press Connect.
5. Register with email, password (8+ characters), and nickname. If email confirmation is enabled, confirm the email first, then sign in.

The online module includes four chat rooms (general, platoons, trade, recruiting), private messages, player directory, XP leaderboard, reporting, blocking, and live presence. Tournament events and moderation tooling can be expanded in later releases. XP leaderboard sync is capped at 100 server-accepted XP per account per day to reduce trivial score abuse. It is not cheat-proof.

For production, configure Supabase Auth email settings and moderation procedures. Never put a Supabase service-role/secret key in the APK, repository, or chat.
