# BLOOD EMPIRE · Godot Christmas Sanctuary

## Run locally
1. Install Godot **4.3 or newer** with the Web export templates.
2. Open `project.godot` in Godot.
3. Press **F6** to run the sanctuary scene or **F5** to run the project main scene.

## Export the Android WebView build
From the repository root:

```bash
godot --headless --editor --path godot/christmas-sanctuary --import --quit
godot --headless --path godot/christmas-sanctuary --export-release "Web"
```

The Web preset writes to `bloodchaos-ban/app/src/main/assets/www/godot-sanctuary/`. GitHub Actions validates the project, exports the matching `.pck`/`.wasm` pair, and uploads a `BLOODCHAOS-GODOT-SANCTUARY-WEB` artifact. The export workflow also commits regenerated runtime binaries back to the same PR/source branch so Android packaging cannot silently use a stale scene. The Android app loads the local Godot Web runtime only after the user opens 3D mode; the SVG tree remains the instant fallback. No engine, model, texture, or sound is downloaded from a CDN.

## Profiling baseline and optimization
The original procedural scene had approximately 63 visible mesh instances/draw submissions in the fully populated view (tree, 224 individual garland beads across seven separately-instanced rings, ornaments, ground and three detailed tanks). It also had one directional light, two OmniLight3D lights, 96 GPU snow particles, and an always-running `_process` loop that animated all three tank turrets even when auto-rotation was off.

The optimized scene targets approximately 15 mesh draw submissions: one trunk, one tree-layer MultiMesh, one garland MultiMesh (224 beads), one ornament MultiMesh (95 ornaments), one star, one ground plane, three tank-geometry MultiMeshes (hulls/tracks/wheels), and six isolated turret/barrel meshes. Exact GPU draw calls depend on renderer/device and are not asserted as measured FPS. The changes reduce the scene's static mesh submission count by roughly 75% before driver/material batching.

- Tree layers, 224 garland beads and 95 ornaments use MultiMesh batches.
- Three tank hulls, six tracks and 30 wheels are batched into three MultiMeshes; only turret and barrel geometry remains separate for recoil.
- Seven duplicated tree materials and repeated bead resources are replaced by per-instance vertex colors and shared batch materials.
- One shadow-free DirectionalLight3D remains. Two OmniLight3D lights are removed; the star uses a low-cost emissive material.
- Glow, SSAO, SSIL, volumetric fog, MSAA and screen-space AA are disabled. The viewport is reduced from 720×1280 to 640×1136 (about 21% fewer base pixels).
- Snow is reduced from 96 to 48 particles and starts only after the first complete scene frame.
- The idle `_process` loop is disabled. It runs only during user-enabled auto-rotation; tank recoil uses a short Tween on demand.
- Raycasts happen only on tap. The three collision areas use a reusable tiny `tank_pick_area.tscn`, loaded once when the sanctuary opens.
- The iframe, WASM runtime and PCK remain lazy-loaded on first entry; the Godot scene itself is not loaded on app startup.
- The scene has no large external model, texture, audio or scene assets to stream. Threaded ResourceLoader requests would add complexity without improving this procedural scene; use `ResourceLoader.load_threaded_request` when large external resources are introduced.
- Visibility ranges are set on the large static batches. Occlusion culling is not enabled because this is an open scene with no baked occluders; enabling it without occluder geometry would not help.

## State and safety
The parent app remains the sole owner of saved tree view, equipped ornaments, account progress, BCoin, rewards, research and rooms. Godot only renders snapshots and sends camera/tank cosmetic events. The three tank pick colliders remain available for tap selection.

## Regression checks
```bash
node --test .github/tests/godot-christmas-sanctuary.test.cjs
godot --headless --editor --path godot/christmas-sanctuary --import --quit
godot --headless --path godot/christmas-sanctuary --export-release "Web"
```

A successful headless export does not replace a physical Android WebView test. Verify first load, touch drag, zoom, all tree themes, ornament display, tank selection/recoil, background pause/resume, SVG fallback and sustained performance on a lower-end Android device.
