# BLOOD EMPIRE · Godot Christmas Sanctuary

## Run locally
1. Install Godot **4.3 or newer** with the Web export templates.
2. Open `project.godot` in Godot.
3. Press **F6** to run the sanctuary scene or **F5** to run the project main scene.

## Export the Android WebView build
- The export preset is named **Web** in `export_presets.cfg`.
- From the repository root, install Godot 4.3 with Web export templates, then run:

```bash
godot --headless --editor --path godot/christmas-sanctuary --import --quit
godot --headless --path godot/christmas-sanctuary --export-release "Web"
```

- The preset writes the Web runtime into `bloodchaos-ban/app/src/main/assets/www/godot-sanctuary/`.
- The Android candidate bundles this generated runtime locally; the scene does not download an engine or game assets from a CDN.
- GitHub Actions performs this export and uploads a `BLOODCHAOS-GODOT-SANCTUARY-WEB` artifact.
- The exported package is regenerated after Godot script changes so the Android APK always receives the matching `.pck` and `.wasm` pair.

## In BLOODCHAOS
- The home-page **ПОКАЗАТЬ 3D ЁЛКУ** control loads the local Godot Web scene inside an iframe on demand.
- The original SVG tree remains the instant fallback. If Godot does not signal ready within 20 seconds, the app restores the SVG tree.
- Theme, zoom, rotation, auto-rotation, and equipped ornament display snapshots are sent from the parent app to Godot.
- Tapping one of the three tanks opens the existing tank inspector in the parent app; its **ОГОНЬ** control sends a local fire/recoil effect to the selected Godot tank. This is a cosmetic scene effect only; it does not consume ammunition, BCoin, or gameplay resources.
- Godot does not read or write account data, BCoin, rewards, research, rooms, or save files. The parent app remains the owner of all saved state.

## Mobile performance choices
- GL Compatibility renderer and portrait 720×1280 viewport.
- Repeated ornaments and garlands use MultiMesh batches.
- Snow particle count is 96 (previous prototype: 420).
- Dynamic directional shadows are disabled.
- Tank turret nodes are cached; the frame loop no longer scans all scene children.
- The scene is loaded only when 3D mode is opened and its process/particles pause when the home view is hidden.

## Regression test
From the repository root:

```bash
node --test .github/tests/godot-christmas-sanctuary.test.cjs
```

A successful Godot export and static CI checks do not replace a real Android WebView test. Verify first load, touch drag, theme buttons, zoom, return to the SVG fallback, and behavior on a lower-end Android device before production rollout.
