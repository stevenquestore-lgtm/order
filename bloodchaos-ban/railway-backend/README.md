# BLOODCHAOS Railway API

Lightweight API service for Railway. `/health` checks process, `/health/db` checks PostgreSQL, and `/api/tik-blood/feed` serves cached Pixabay feed metadata. Video bytes are never proxied; clients receive direct Pixabay CDN URLs.

Required Railway variables: `DATABASE_URL` (reference `${{Postgres.DATABASE_URL}}`) and `PIXABAY_API_KEY` (set privately in Railway Variables).