# HIKARI 4.6 — Music-Reactive Dance

Candidate: BLOODCHAOS 1.7.322 / Android versionCode 438.

## Behavior
- The existing random offline dance track remains automatic; no picker, playlist, or visible track title is added.
- When Web Audio is available, a local analyser samples the low-frequency energy of the active dance track and detects short bass transients.
- HIKARI's existing four choreographies receive bounded energy and beat accents, adding small movement emphasis while preserving each dance's identity and its 18-second duration.
- The dance still plays normally if Web Audio is unavailable or cannot resume; the existing fixed choreography is the fallback.
- Stop, track replacement, and app backgrounding release the analyser, animation frame, source node, and AudioContext.

## Preservation
- Uses only the currently selected packaged offline track; no remote audio or new assets.
- No changes to Blood Music's main player, track library, BCoin, wallet, inventory, purchases, research, rooms, rewards, account progress, saved outfits, or Supabase.
- No new persistence or permissions.

## Validation
Adds regression checks for local audio analysis, bounded VRM response, fail-open playback, cleanup, and candidate version.
Device-level Android WebView audio routing still requires acceptance testing.
