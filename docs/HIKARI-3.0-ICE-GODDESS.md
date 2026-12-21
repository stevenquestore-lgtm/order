# HIKARI 3.0 — Ice Goddess
## Phase 1: repository and runtime audit

**Status:** audit completed; no production code or account data changed.  
**Base:** BLOODCHAOS 1.7.313 production foundation, current `main` snapshot at audit time.  
**Design direction:** Ice Goddess — silver/white hair, icy blue eyes, white/ice-blue couture, crystal details, restrained aurora and snow effects.

## Executive findings

The current Hikari is **not shipped as a full 3D character**. The default presentation is the static `hikari-snow-goddess.webp` portrait (9,194 bytes). A Three.js/VRM renderer exists, but it is an optional path activated only when a user has previously imported and saved a custom VRM file on that device.

This distinction matters: improving Three.js lighting alone will not improve the default Hikari seen by a fresh install. HIKARI 3.0 needs a properly licensed, packaged default VRM model before true 3D wardrobe and attachment work can be completed.

## Current implementation map

| Area | Current implementation | Consequence |
|---|---|---|
| Default character | `hikari-snow-goddess.webp` | Static portrait; no real garment or accessory geometry to swap |
| 3D runtime | `hikari-vrm.js` | Optional renderer for a user-imported VRM |
| 3D engine | `vendor/three.module.min.js` | Three.js is bundled locally and loaded dynamically |
| VRM persistence | IndexedDB database `bloodchaos-hikari-models`, key `active` | Imported model is local to the device; it is not account-cloud synced |
| Outfit API | `window.HikariVRM.setOutfit(name)` | Currently changes a skin/material tint, not a clothing mesh |
| Accessory API | `window.HikariVRM.setAccessory(name)` | Currently places a text/emoji overlay, not a 3D accessory |
| Appearance storage | `petStageCard` data attributes | Current skin/accessory selection is presentation state, not a complete inventory system |
| Voice/personality | `hikari-ai.js`, `hikari-voice.js`, `hikari-personality.js`, `hikari-guide.js`, `hikari-coach.js` | Separate functional systems; preserve their public hooks |
| UI | Hikari section in `index.html`, styles in `style.css` | Can be modernized independently of AI and voice logic |

## Confirmed technical issue to resolve before 3D wardrobe work

The current import map in `index.html` points to:

- `./vendor/three.module.min.js`
- `./vendor/three-addons/`
- `./vendor/three-vrm.bundle.js`

The source tree vendors Three.js r160 and the matching GLTF loader utilities. The Pixiv VRM module is fetched from the pinned official `@pixiv/three-vrm@2.1.2` package during the Android build, verified for minimum size, expected export and app-local Three.js import, then copied into the generated APK asset tree. The installed app resolves all three modules through the local import map; it does not fetch a runtime CDN. The portrait fallback remains active if WebGL or model loading fails.

The first validation build exposed a Gradle 8 duplicate-path error because the generated loader files and their source-tree copies were both included in the Sync task. The source asset copy now excludes the generated runtime paths so the pinned build outputs win. A green build is still required to close Phase 2. SHA-256 verification of the downloaded Pixiv artifact remains a release-hardening requirement.

## Existing safeguards worth keeping

- The default portrait remains available as a fallback if a custom model fails.
- The 3D frame loop starts only while Hikari's page is visible and stops when it is hidden.
- Resize and visibility observers already exist.
- Renderer pixel ratio is capped at 1.5 and uses `powerPreference: 'low-power'`.
- VRM loading has a timeout.
- The custom model is stored locally in IndexedDB; it is not mixed with BCoin, wallet, research, room or reward data.
- The VRM canvas and renderer are separate from the main app navigation.
- Reduced-motion preference is checked by the current renderer.

These safeguards are part of the acceptance criteria for every later phase.

## HIKARI 3.0 delivery sequence

### Phase 1 — Audit and architecture
**Complete.** Confirmed actual model path, current cosmetic limitations, storage boundary, rendering lifecycle and missing local VRM dependencies. No runtime code changed.

### Phase 2 — Asset pipeline and dependency repair
**Dependency pipeline implemented; awaiting a clean CI build and artifact-integrity hardening.**

Completed in this branch:
- Confirmed the Android app's vendored Three.js build is r160 / 0.160.0.
- Added the matching upstream r160 `GLTFLoader.js` and `BufferGeometryUtils.js` under `vendor/three-addons/`; their imports resolve through the existing local import map.
- Added the upstream Three.js r160 MIT license notice.
- Added `vendor/hikari-vrm-dependencies.json` to pin and track runtime versions and verification status.
- Added `.github/tests/hikari-vrm-assets.test.cjs` to verify local loader paths/version alignment and prevent accidentally enabling an incomplete VRM runtime.

Still blocked:
- The referenced `vendor/three-vrm.bundle.js` is absent. The upstream GitHub source repository does not publish that compiled artifact at the expected source path, and the available GitHub connection cannot retrieve npm registry/CDN package tarballs. I will not substitute an unverified third-party bundle or introduce a CDN dependency into an offline-capable Android app.
- Therefore the custom VRM import path is not yet fully repaired. The existing WEBP fallback remains the safe default.
- Before completing Phase 2, obtain and verify the official `@pixiv/three-vrm` 2.1.2 distribution (MIT), or build it reproducibly from its pinned source with the project's toolchain, then test it against Three.js r160.

### Phase 3 — Ice Goddess default character
**Implementation in progress.**
- Added a build task for the VRoid Project's Vita VRM sample, pinned to an immutable GitHub commit and Git blob SHA-1.
- The build checks the GLB 2.0 container, exact byte size, exact Git blob identity and embedded VRM metadata (`CC0`, `Everyone`, commercial use `Allow`) before packaging it as `www/hikari/hikari-default.vrm`.
- Hikari now attempts this packaged model by default. A user-imported model remains an override; Reset returns to the packaged default.
- Vita has silver hair and a teal/navy outfit. The icy material palette is applied at runtime; this is a licensed base character, not yet a bespoke final Ice Goddess sculpt/texture. Visual acceptance on Android is still pending.
- The original WEBP portrait remains the failure-safe fallback.

### Phase 4 — Character rendering and presence
**First visual pass implemented; device tuning pending.**
- Shifted scene lighting, floor and halo to an arctic cyan/ice palette.
- Added a low-density, visibility-bound 3D snow particle field.
- Preserved expression presets, idle/breath/blink, head tracking, voice mouth movement, low-power rendering and teardown safeguards.
- PBR/material and framing tuning still needs real Android/BlueStacks visual review.

### Phase 5 — Real 3D wardrobe and accessories
**First 3D garment and crystal accessory set implemented; full clothing collection remains.**
- Added actual Three.js crystal geometry for a tiara, earrings, necklace pendant and wings, attached to VRM head/neck/chest bones.
- Added five distinct mantle/collar garment geometry variants (standard, carbon, frost, inferno and royal) on the default model's chest rig; the selected outfit switches actual 3D geometry.
- Existing account cosmetic keys (`crown`, `glasses`, `armor`, `santa`) are preserved and mapped to the new 3D accessories; no schema or account migration is needed.
- Removed the accessory emoji overlay from the 3D character.
- Outfit palettes recolor the base materials and switch mantle geometry. Additional bespoke dress/armor meshes, per-item attachment compatibility and visual fit checks remain. This phase is not complete.

### Phase 6 — Wardrobe interface and saved looks
**Three local saved-look slots implemented; final preview polish pending.**
- Updated the existing wardrobe names and accessory descriptions to the Ice Goddess / crystal theme.
- New profiles default to the Ice Goddess frost palette; existing saved account appearance values are preserved.
- Added three save/apply slots stored under a separate device-local key. Applying a slot uses the existing appearance update path; saving a slot does not touch account data or BCoin.
- Existing appearance persistence remains separate from balances and purchases.
- Rich model preview before applying a saved look and dedicated reset polish still remain.

### Phase 7 — Animation, expression and voice synchronization
**Existing runtime retained; final polish pending.**
- Existing idle, greeting, listening, speaking, expression and gesture states remain wired to the VRM humanoid rig.
- Existing Hikari voice playback drives the mouth animation through the current speech lifecycle hook.
- Head/eye tracking and gesture choreography remain active.
- Text chat, voice input, TTS, AI guidance and account-scoped conversation behavior were not rewritten.

### Phase 8 — Integration, optimization and release validation
**Not complete.**
- GitHub Actions validation succeeded: Node regression suites, debug APK build, signed release candidate, signature/metadata verification and old-to-new package/signature compatibility all passed.
- Candidate: BLOODCHAOS 1.7.314, versionCode 430. The workflow uploaded a signed candidate artifact; it did not publish a GitHub Release or deploy production.
- Device tests remain: fresh install, upgrade from 1.7.313, offline default-model load, custom VRM import/reset, WebGL failure, low-memory Android and reduced motion.
- Measure APK growth (the source model is about 14.4 MB), GPU frame time and memory on real Android hardware.
- Keep the portrait fallback. No production merge or release until device acceptance passes.

## Non-regression contract

HIKARI 3.0 must not:
- modify account balances, BCoin, purchases, research, rooms, rewards or Supabase migrations;
- remove or rewrite current voice, chat, AI guide, personality or memory behavior;
- make Three.js a startup dependency for the whole application;
- require a network CDN for core character rendering;
- block app startup if the model fails;
- start rendering while the Hikari page is hidden;
- replace the fallback until the new model is validated.

## Current stopping point

Phase 1 is complete. Phase 2 has a pinned local runtime build pipeline, exact SHA-256 checks for all downloaded 3D runtime modules and the Gradle duplicate-path fix; CI confirmed the debug APK build. Phase 3 now has a pinned CC0 Vita VRM candidate and a build-time embedded-license gate, and Hikari attempts it as the default 3D character. Phase 4 has an arctic lighting/snow pass. Phase 5 has crystal accessory meshes and five real 3D mantle/collar outfit variants; additional dress/armor geometry remains. Phase 6 now has three device-local saved-look slots and an Ice Goddess wardrobe refresh. Phase 7 retains the existing animation/voice synchronization; Phase 8 CI build and signing checks pass, while real-device visual and offline acceptance remain. A signed 1.7.314 (versionCode 430) candidate APK was built and uploaded as a workflow artifact; no production release was published.
