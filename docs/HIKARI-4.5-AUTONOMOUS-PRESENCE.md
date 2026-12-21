# HIKARI 4.5 — Autonomous Presence

Candidate: BLOODCHAOS 1.7.321 / Android versionCode 437.

## Behavior
- When the commander opens the HIKARI page, she gives one short time-aware greeting and a greeting gesture.
- After six hours away, she uses a return greeting that acknowledges the break without inventing progress.
- Greetings have a 30-minute cooldown to prevent repeated speech while navigating.
- The greeting is shown in the existing reaction status line and uses the existing HeyGen Alisa voice only when the user's Hikari voice preference is enabled.
- Voice-off mode still shows the text and gesture but does not start audio.
- No background chatter, microphone activation, AI request, or automatic game action is introduced.

## Preservation
- Cooldown and last-visit timestamps are stored locally under a per-account key; guest and signed-in accounts remain separate.
- No Supabase schema, server RPC, BCoin, wallet, inventory, purchase, research, room, reward, cosmetic, or music changes.
- Existing HIKARI chat history and saved outfits are not modified.

## Validation
Adds a VM-based runtime test for page gating, cooldown, account isolation, voice preference, and version metadata.
