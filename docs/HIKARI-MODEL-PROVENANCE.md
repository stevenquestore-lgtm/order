# Hikari default model provenance

## Candidate asset

- Character: **Vita (ヴィータ)**, VRoid Project / pixiv Inc.
- Format: VRM 0.x (GLB 2.0 container).
- Asset: `vroid/beta/Vita.vrm`
- Immutable source commit: `e16eb187100149a315ad92c3c9968f1d5baa6c7d`
- Upstream Git blob SHA-1: `1d0e68333e7cee8f3df13b036aa55dc00a63282a`
- Expected bytes: `14,359,044`
- Runtime destination: `app/src/main/assets/www/hikari/hikari-default.vrm` (generated during Android build).

## License

The upstream `vrm-samples` repository identifies VRoid sample models under the official VRoid sample-model usage terms and identifies the CC0 model group. The Vita model is listed as CC0 in the model catalogue. The Android build independently checks the embedded VRM 0.x metadata before packaging:

- `licenseName = CC0`
- `allowedUserName = Everyone`
- `commercialUssageName = Allow`

The build also verifies the exact Git blob identity, expected size and GLB 2.0 header. A mismatch fails the Android build; the model is never silently replaced.

References:
- Source file: https://github.com/madjin/vrm-samples/blob/e16eb187100149a315ad92c3c9968f1d5baa6c7d/vroid/beta/Vita.vrm
- Source repository license notes: https://github.com/madjin/vrm-samples/blob/master/README.md
- Official VRoid sample-model usage conditions: https://vroid.pixiv.help/hc/en-us/articles/4402614652569-Do-VRoid-Studio-s-sample-models-come-with-conditions-of-use
- Vita model catalogue and embedded-license description: https://handy.moe/3d/vita/

## Product adaptation

Vita is a silver-haired character in a teal/navy outfit. Hikari applies an arctic material palette and adds original Three.js crystal accessory meshes. This is a licensed base model, not a claim that the original source model was authored specifically for BLOODCHAOS. The visual appearance must be reviewed on real Android hardware before the asset is accepted as the final Ice Goddess design.

## Delivery safeguards

- The original snow-goddess WEBP remains the fallback if the model, WebGL or VRM runtime fails.
- The model is packaged locally in the APK; the installed app does not download the model at runtime.
- The source model is not written to Supabase, BCoin state, account progress or any gameplay inventory.
