# HIKARI 4.2 — Voice Experience

## Scope

This isolated slice improves long-form Hikari speech while keeping the configured Speechify TTS service as the speech provider and introducing no Android/browser TTS fallbacks.

## Implemented

- Long Hikari answers are split into sentence-aware chunks capped at 260 characters.
- Chunks are synthesized and played sequentially, with a short transition pause.
- The full answer remains visible while its audio is played; intermediate chunks do not overwrite the answer bubble.
- Tik Blood audio is paused once for the complete speech sequence and resumed after the sequence ends or fails.
- The existing stop action cancels the active audio request, current playback, pending pause, and all remaining queued chunks.
- Explicit offline state is detected before issuing a TTS request.
- Client-side HTTP errors (including rate limiting and authorization failures) are not retried three times; transient/server errors and network failures retain bounded retries.
- The existing Speechify Supabase function endpoint and configured default voice remain compatible with older clients.

## Preserved

- No database migrations or Supabase schema changes.
- No changes to BCoin, wallet, inventory, purchases, rewards, account progress, research, rooms, or cosmetic storage.
- Hikari dance and reaction routines remain unchanged.
- Wardrobe previews continue to use Hikari's selected Speechify voice.
- No production release or updater-manifest change.

## Candidate

- BLOODCHAOS 1.7.318
- Android versionCode 434

## Validation

The CI workflow runs the dedicated voice sequencing tests and the existing Hikari regression suite. Device acceptance remains necessary for long-form speech quality, audio focus, pause/resume behavior, and explicit stop behavior on Android.


## HIKARI voice selection (added in BLOODCHAOS update PR #186)
- The commander can choose from the current Speechify catalogue of Russian female voices compatible with Simba 3.5.
- The selected voice is stored locally on the device and applies to all generated Hikari replies.
- The existing configured Speechify voice remains the default for older clients and devices without a saved selection.
- A short preview can be played from each voice's Speechify preview sample. Automatic greetings remain disabled.
- The server validates selected IDs against the current Russian female Speechify catalogue and retains the existing app-key check and rate limit.
