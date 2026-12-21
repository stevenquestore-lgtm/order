# HIKARI 4.3 — Full Wardrobe

Candidate: BLOODCHAOS 1.7.319 / Android versionCode 435.

## Included
- Expanded the procedural 3D wardrobe with layered inner garments, metallic waist trim, shoulder pieces, front clasps, gems, and outfit-specific trim/accent palettes.
- Added a ready-made outfit gallery: Aurora, Polar Night, Crimson Dawn, Ice Queen, Classic, and Random.
- Presets are compositions of the existing five skin IDs and five accessory IDs. Applying a preset reuses the existing cosmetic update flow and the current three local saved-look slots.
- Outfit previews continue to use Hikari's HeyGen voice path only.

## Preservation
- No new cosmetic/account-state IDs.
- No Supabase schema, RPC, or migration changes.
- No changes to BCoin, wallet, inventory, purchases, research, rooms, rewards, account progress, or existing saved-look storage keys.
- User-imported VRM models remain untouched; procedural wardrobe is still attached only to the packaged default model.
- Draft PR only. No merge, production release, updater manifest change, or deployment.

## Validation
CI runs the dedicated hikari-4-3-wardrobe.test.cjs suite plus the existing Hikari, VRM dependency, syntax, Android build, signing, and upgrade-compatibility checks.
