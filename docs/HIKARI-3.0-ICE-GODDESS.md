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

The tracked `vendor/` directory currently contains only `three.module.min.js` and `THREE-LICENSE.txt`. The referenced `three-addons/` directory and `three-vrm.bundle.js` file are not present in the repository tree. The dynamic imports in `hikari-vrm.js` therefore cannot be assumed to work for an imported VRM model. This does **not** affect the ordinary static portrait path, because the 3D modules are loaded only when a saved custom VRM is enabled.

**Phase 2 must repair this dependency chain with pinned, locally bundled, license-checked files and an automated smoke test before enabling a packaged default VRM.** Do not silently switch to remote CDN dependencies.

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
**Partially complete; safe to continue, not release-ready.**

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
- Package the new VRM as the default model, not as a user-import requirement.
- Preserve the existing custom-model import/reset option as an advanced override.
- Add an asset manifest with model version, hashes, texture budget and supported VRM version.
- Build the icy palette: silver hair, blue/ice eyes, pearl-white and glacier-blue clothing, crystal accents.
- Keep the portrait fallback and recover cleanly from model or WebGL failure.

### Phase 4 — Character rendering and presence
- Improve PBR material response, skin/hair shading, eye highlights and lighting.
- Add a restrained aurora/crystal stage and optional snow particles.
- Add expression presets and stable idle/breath/blink/attention states.
- Keep rendering lazy, visibility-bound and low-power; dispose resources on teardown.

### Phase 5 — Real 3D wardrobe and accessories
- Replace tint-only outfit changes with real clothing meshes/material variants.
- Add attachment anchors for head, ears, neck, shoulders, back and hands.
- Support independent equip/unequip for hair, tiara, earrings, necklace, clothing, wings and visual effects.
- Validate attachment compatibility per model; never place an emoji over the face as a substitute for an asset.
- Keep a safe base outfit that can always be restored.

### Phase 6 — Wardrobe interface and saved looks
- Add a dedicated wardrobe panel with categories, item preview, equip/remove and reset.
- Add saved presets (e.g. Ice Goddess, Aurora, Winter Royal).
- Store presentation preferences separately from gameplay economy.
- Do not charge BCoin or alter inventory/economy until a separately approved scope defines it.
- Do not add a database migration for cosmetic UI unless cross-device account sync is explicitly approved.

### Phase 7 — Animation, expression and voice synchronization
- Add natural idle, greeting, listening, speaking, thinking, happy and reassuring states.
- Synchronize mouth movement with Hikari voice playback where technically supported.
- Add natural head/eye tracking and limited gesture choreography.
- Preserve current text chat, voice input, TTS, AI guidance and account-scoped conversation behavior.

### Phase 8 — Integration, optimization and release validation
- Test fresh install, upgrade from 1.7.313, custom VRM import/reset and model-load failure.
- Test low-memory Android, WebView/WebGL unavailable, offline launch and reduced-motion mode.
- Measure model download/package size, GPU frame time and memory; provide a static fallback.
- Run all existing Hikari, startup, navigation and Android build tests.
- Publish only after CI passes; do not merge this planning/audit branch directly into production.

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

Phase 1 is complete. Phase 2 has a verified local GLTF loader and geometry utilities, a matching license notice, a dependency manifest and a CI test. The Pixiv VRM plugin bundle remains the one unresolved dependency; do not enable default VRM or merge this as a production release until it is supplied and validated. No production APK has been built from this branch.
