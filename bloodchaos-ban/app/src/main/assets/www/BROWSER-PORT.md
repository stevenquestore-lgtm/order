# BLOODCHAOS browser port

The browser build now uses the same web runtime as the Android WebView app.

## Included in this foundation
- Vite builds directly from `bloodchaos-ban/app/src/main/assets/www`.
- Browser compatibility shim provides safe fallbacks for Android JavaScript bridge methods.
- PWA manifest and service worker provide installability and a conservative static-shell cache.
- Supabase/auth and API requests are intentionally excluded from service-worker caching.

## Known platform boundaries
- Android VPN service, cluster filtering, APK installation/update and native background download are unavailable in a normal browser.
- Browser speech synthesis is used as a fallback; native speech recognition is not promised.
- Browser autoplay/background audio policies still apply.

This is the foundation, not a claim that every feature has passed browser end-to-end testing yet.
