# HIKARI 4.0 — Living Companion

## Delivery scope

This branch is based on the HIKARI 3.0 Ice Goddess candidate. It adds a first, isolated Living Companion slice without merging the earlier HIKARI 3.0 or BCOIN CENTRAL pull requests.

## Implemented

### Dance studio
- Four selectable 3D dance routines: Aurora, Ice Ballet, Aurora Pop and Victory.
- Dance motion is applied to normalized VRM humanoid bones: hips, spine, chest, head, upper/lower arms and upper/lower legs.
- The dance API has a bounded duration (5–45 seconds); the wardrobe controls use an 18-second performance.
- Dance can be stopped manually.
- Dance rendering remains subject to the existing visible-stage render lifecycle and reduced-motion preference.
- Existing idle, expression, look-at, greeting and voice mouth-animation hooks remain.

### Hikari voice during outfit selection
- Outfit and accessory selection now call the existing `window.HikariVoice.speakDynamic` HeyGen Alisa voice path.
- This path is intentionally isolated from `say()`, Android native speech and browser SpeechSynthesis fallbacks.
- If the voice service is unavailable or offline, the outfit is still applied and the text appears in the Hikari speech area; no robotic Android voice is substituted.
- Loading a saved look applies both components silently and speaks one combined confirmation to avoid overlapping audio.

### Preserved behavior
- Existing cosmetic identifiers and server persistence remain unchanged.
- Existing device-local saved-look storage key remains `bc_hikari_saved_looks_v1`.
- No Supabase migration, BCoin changes, inventory changes, account progression changes or purchase changes.
- No changes to Tik Blood, Blood Music or BCOIN CENTRAL.

## Changed project structure

- `bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js` — full-body dance pose engine and public dance API.
- `bloodchaos-ban/app/src/main/assets/www/app.js` — voice-only wardrobe preview and dance controls.
- `bloodchaos-ban/app/src/main/assets/www/index.html` — dance studio controls.
- `bloodchaos-ban/app/src/main/assets/www/style.css` — responsive dance studio styling.
- `bloodchaos-ban/app/build.gradle` — candidate version 1.7.316 / versionCode 432.
- `.github/tests/hikari-4-living-companion.test.cjs` — dance, voice and non-regression tests.
- `.github/tests/stable-foundation-entry.test.cjs` — version assertion.
- `.github/workflows/bloodchaos-validation.yml` — CI test integration.

## Run locally

From the repository root:

```bash
node --check bloodchaos-ban/app/src/main/assets/www/app.js
node --check bloodchaos-ban/app/src/main/assets/www/hikari-vrm.js
node --test .github/tests/hikari-4-living-companion.test.cjs
node --test .github/tests/hikari-runtime.test.cjs
```

Android candidate build is run by the repository's `bloodchaos-validation.yml` workflow. The signed candidate artifact is published only as a workflow artifact, not as a production release.

## Device acceptance checklist

1. Install over the prior signed candidate without uninstalling.
2. Open Hikari and wait for the default 3D VRM model to finish loading.
3. Open wardrobe and select each of the five outfits; confirm Hikari's HeyGen voice speaks.
4. Select an accessory; confirm Hikari's HeyGen voice speaks.
5. Turn off network and select an outfit; confirm the outfit still applies and no Android robotic voice starts.
6. Apply a saved look; confirm one combined voice line rather than two overlapping lines.
7. Run all four dances and stop each manually.
8. Confirm the character returns to idle after each 18-second performance.
9. Confirm reduced-motion preference suppresses the dance and produces a clear status message.
10. Confirm the portrait fallback remains usable if WebGL/VRM loading fails.
11. Confirm Tik Blood, Blood Music, account cosmetics, BCoin and saved progress remain unchanged.

## Known limitations

- These are procedural VRM bone animations, not motion-capture clips. Their appearance depends on the target model's normalized humanoid rig and requires visual review on a physical Android device.
- Custom user-imported VRM models may have different proportions and bone behavior; dance quality on every custom model is not guaranteed.
- Hikari's selectable HeyGen voices require the configured Supabase Hikari TTS function and network access. Alisa remains the default. Offline outfit changes are silent by design, with on-screen text retained. Offline outfit changes are silent by design, with on-screen text retained.
- Music-beat synchronization, user-selectable dance tracks, full garment meshes, photo mode, room scene and richer autonomous behavior are later phases.
- No production release or auto-update manifest change is made by this branch.
