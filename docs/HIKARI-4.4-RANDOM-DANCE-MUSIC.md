# HIKARI 4.4 — Random Dance Music

Candidate: BLOODCHAOS 1.7.320 / Android versionCode 436.

## Behavior
- Starting any of Hikari's four dance styles automatically selects a random track from the existing packaged BLOODCHAOS offline music library.
- There is no track picker, playlist selector, or visible track title in the dance studio.
- A shuffled bag avoids repeating a track until the current library cycle is exhausted and avoids an immediate repeat at a cycle boundary.
- The selected track plays for the 18-second dance. Pressing Stop ends both the dance and music.
- If Blood Music was already playing, it is paused during the dance and resumes at its previous position afterward. If it was paused, it stays paused.
- Changing dance style selects another random track without losing the original Blood Music playback state.
- Dance audio stops if the app is backgrounded.

## Preservation
- Uses the same generated `music/tracks/manifest.json` and packaged MP3/M4A library as BLOOD MUSIC.
- Does not change the source library, its manifest, track names, or music player UI.
- No Supabase, BCoin, wallet, inventory, purchases, research, rooms, rewards, account progress, or cosmetic storage changes.
- No new network music source.

## Validation
Adds a dedicated HIKARI 4.4 regression suite to the existing GitHub Actions validation workflow. Device-level Android audio-focus and autoplay behavior still require a real-device acceptance test.
