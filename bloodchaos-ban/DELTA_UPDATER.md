# BLOODCHAOS Delta Updater

The Android APK remains the installer for native changes (Java, Android manifest, permissions, SDK/dependencies, signing, or application identity). The first APK that contains DeltaAssetUpdater must therefore be installed as a full APK.

After that APK is installed, web resources under app/src/main/assets/www can be updated independently. The native WebView serves a verified override from the app's private storage before falling back to the packaged asset. Music files and the offline music pack are deliberately excluded.

## Publishing a resource-only update

1. Edit the required web assets on main.
2. Update bloodchaos-ban/delta-manifest.json:
   - increment assetVersion;
   - keep schemaVersion at 1;
   - keep minAppVersionCode at the minimum APK code that includes the delta updater;
   - list the complete set of currently managed override files in files;
   - for each file, use a path relative to assets/www, the exact byte size, and a SHA-256 hash of the UTF-8 file bytes.
3. Commit the manifest and assets together. The Android app downloads only resources whose packaged/installed SHA-256 differs from the manifest.
4. The updater verifies size and SHA-256, stages all files, then swaps the resource directory. A failed download leaves the previous resources active.
5. The update is staged and activated on disk immediately, but the running WebView is not forcibly reloaded. New resources are used on the next app launch so an update cannot interrupt a game or the startup sequence.

The manifest is a complete list of managed overrides, not a list of changes from only the immediately previous commit. Include every file that must remain overridden. If a resource returns to the APK's packaged version, include its path and the packaged file hash; the updater then removes its old override.

## Safety boundaries

- Only files below the bundled web root and approved web-resource extensions are accepted.
- The download host is fixed to this repository's raw.githubusercontent.com path.
- Each file is limited to 20 MiB and the full manifest to 60 MiB.
- Every file is checked against SHA-256 and exact size before activation.
- No APK, Java, native library, signing, or permission update is performed by the delta updater.
- The offline music library and music-pack directory are not modified by delta updates.

## Automated publishing on main

Web-only commits under `app/src/main/assets/www` are published by `.github/workflows/delta-assets.yml`. The workflow automatically updates the complete managed-file list, SHA-256 hashes, exact byte sizes, and `assetVersion`, then commits the manifest. The offline music directory is excluded. It enforces the updater's 20 MiB per-file, 60 MiB total, and 200-file limits; if a change exceeds those limits, the workflow fails rather than publishing an unsafe delta.

The full Android APK workflow is now manual-only. Run it for native Android changes or when intentionally publishing a new full baseline APK. Ordinary web-resource changes no longer trigger a 447+ MiB APK build.

<!-- Keep the resource manifest verification exercised on main. -->
