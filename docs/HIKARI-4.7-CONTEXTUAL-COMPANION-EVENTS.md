# HIKARI 4.7 — Contextual Companion Events

Candidate: BLOODCHAOS 1.7.323 / Android versionCode 439.

## Behavior
- HIKARI can now react to the existing account-scoped game-event context already produced by the companion personality module.
- Important events such as completed research, missions, contracts, base upgrades, secret rooms, and boss victories produce a short deterministic line and matching gesture.
- If HIKARI is open, the reaction appears promptly. If the commander is elsewhere, the latest event can be acknowledged the next time HIKARI opens.
- Event reactions take priority over a generic greeting, are deduplicated by event ID, and expire after 12 hours.
- Event acknowledgements use the existing HeyGen Alisa voice only when voice is enabled and do not interrupt active HIKARI speech or chat input.
- No AI request, microphone activation, background chatter, or automatic game action is added.

## Preservation
- Presented-event IDs remain local and account-scoped; guest and signed-in accounts stay separate.
- Reuses the existing HikariPersonality event snapshot; no new Supabase tables, columns, RPCs, or server writes.
- No BCoin, wallet, inventory, purchases, research, rooms, rewards, cosmetics, music, or chat-history changes.

## Validation
Adds VM runtime tests for event priority, live reactions, deferred acknowledgements, deduplication, account isolation, stale-event expiry, and voice-off behavior.
