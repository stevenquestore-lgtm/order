# BLOODCHAOS API

Lightweight API for app-owned data and external feed metadata. Video bytes are never proxied through this service.

## Required Railway variables

- `DATABASE_URL` — reference to the Railway Postgres service.
- `PIXABAY_API_KEY` — used only to fetch Tik Blood metadata.
- `AUTH_JWT_SECRET` — random secret, at least 32 characters; keep private.
- `PUBLIC_API_URL` — public base URL of this API.

## Email verification

To enable Railway account registration and verification email delivery, configure:

- `RESEND_API_KEY` — Resend API key.
- `EMAIL_FROM` — sender address verified in Resend, e.g. `BLOODCHAOS <no-reply@your-domain>`.

Without both email variables, signup intentionally returns HTTP 503 before creating an account. Do not disable email verification to work around missing mail delivery.

## Database

At startup the API applies `schema.sql` idempotently. It creates a clean account/profile/wallet foundation; it does not import Supabase user data.

Tables: `bc_users`, `bc_profiles`, `bc_wallets`, `bc_coin_ledger`, `bc_sessions`, `bc_email_tokens`.

## Auth endpoints

- `POST /api/auth/signup` — create an unverified account and send verification email.
- `GET /api/auth/verify?token=...` — verify email.
- `POST /api/auth/resend-verification` — resend verification email.
- `POST /api/auth/login` — email/password login; returns short-lived access and rotating refresh tokens.
- `POST /api/auth/refresh` — rotate refresh token.
- `POST /api/auth/logout` — revoke refresh token.
- `GET /api/auth/me` — current account, profile and BCoin balance; requires Bearer access token.

Passwords are hashed with Node.js scrypt. Access tokens are HS256 signed server-side and expire after 15 minutes; refresh tokens are random, stored as SHA-256 hashes, rotated on use and expire after 30 days. Login/signup email attempts are rate-limited in-process.

## Tik Blood

- `GET /api/tik-blood/feed` — returns metadata with direct Pixabay CDN URLs.
- Provider results are cached by category for 24 hours, including requests carrying `refresh=1`.
- MP4 bytes must be requested directly from `cdn.pixabay.com`, never streamed through this API.
