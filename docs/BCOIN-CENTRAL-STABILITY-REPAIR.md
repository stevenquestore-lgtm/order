# BCOIN CENTRAL — stability repair

## Scope and safety boundary

This work is isolated on `fix/bcoin-central-freeze-hardening`. It targets the Central entry/loading lifecycle only. It does not change Supabase schema or migrations, wallet arithmetic, BCoin ledger operations, claim identifiers, account progression, research, rooms, inventory, rewards, login, Tik Blood, music, or HIKARI.

The production release and updater manifest are not changed by this branch. The isolated Android candidate is version **1.7.315 / versionCode 431**, sequenced after the separate HIKARI 3.0 candidate 1.7.314 / code 430. No merge or production publication is performed.

## Stage 1 — audit

Reviewed the current `main` implementation and the recent Central reliability history:

- PR #62 corrected lazy initialization ordering and isolated individual panels.
- PR #105 made the wallet the critical path and moved optional Contracts, Commander and Season 2.0 panels to background loading.
- PR #118 added hard 12-second deadlines for interactive Central actions and deferred UNDERGROUND/task requests.
- PR #116 records the startup-preload removal; the current main loader is already lazy and contains no eager Central preload.
- Current `bcoin-central.js` tracks active panel AbortControllers, invalidates stale requests by sequence number, and applies a 12-second watchdog.

### Confirmed lifecycle gap

The wallet/panel `withTimeout` helper only observed the request Promise and its timeout. When Central was hidden or the authenticated account changed, `cancelPanelRequests()` aborted the controller, but a Supabase implementation that ignored AbortSignal left the wrapper Promise pending until the full 12-second deadline. That delayed cleanup and retained pending work even though the view had already been left.

## Stage 2 — bounded cancellation

Updated `bloodchaos-ban/app/src/main/assets/www/bcoin-central.js`:

- The panel watchdog now listens to the controller's AbortSignal.
- Leaving Central or switching accounts rejects the wrapper immediately, even when the underlying request does not cooperate with cancellation.
- The hard 12-second deadline remains enforced.
- Timeout and user/navigation cancellation keep distinct error messages.
- The timer and abort listener are cleaned up on every settle path.
- Existing sequence-number and account-ID checks remain in place, so stale results cannot repaint a later account or visit.

## Stage 3 — navigation and state lifecycle

Preserved and regression-checked the existing lifecycle:

- Central remains lazy-loaded from the navigation event, not at app startup.
- Hiding Central invalidates the active sequence and aborts active panel controllers.
- A later visit can start a fresh wallet request without waiting for an abandoned non-cooperative request.
- Existing single-flight loading of the Central script files remains in place.
- Failed module downloads retain their bounded timeout and retry UI.

## Stage 4 — independent panels

No panel contracts were rewritten. Existing behavior remains:

- BCoin wallet is the critical path.
- Contracts, Commander and Season 2.0 are background panels.
- UNDERGROUND and task panels remain deferred until requested.
- Existing per-action deadlines, concurrency cap, account scoping and server-confirmed result handling remain intact.

## Stage 5 — data preservation

No SQL file, Supabase migration, RPC definition, wallet data field, ledger entry, purchase, reward, room, research record, inventory item or save format was modified.

The repair only changes how the client Promise settles after cancellation. It does not retry or replay reward mutations and does not change idempotency keys.

## Stage 6 — validation

Added `.github/tests/bcoin-central-cancel-recovery.test.cjs` to cover:

1. Immediate cancellation of a non-cooperative panel request.
2. Hard timeout and AbortController behavior when a request never settles.
3. Successful request result preservation.
4. Sequence invalidation and abort on Central exit.
5. Lazy Central loading with no startup preload.
6. BCoin wallet fields and server-authoritative claim invariants.

The full repository validation workflow and Android packaging are the final CI gate for this branch. A successful CI run does not replace physical-device testing.

## Remaining device acceptance

After CI passes, verify on Android:

- Open Central from the home screen and confirm the wallet appears.
- Enter and leave Central repeatedly while the network is slow.
- Disable network during wallet loading; confirm a bounded error and working retry rather than an infinite spinner.
- Restore network and retry.
- Switch account or sign out while Central is loading; confirm old data is not displayed for the next account.
- Confirm optional panel failure does not hide the wallet or block navigation.
- Verify balance, ledger, research, rooms and rewards are unchanged.

## Project structure touched

- `bloodchaos-ban/app/src/main/assets/www/bcoin-central.js` — abort-aware request deadline.
- `bloodchaos-ban/app/build.gradle` — isolated candidate version 1.7.315 / code 431.
- `.github/tests/bcoin-central-cancel-recovery.test.cjs` — cancellation, timeout, lazy-loading and data-safety regression tests.
- `.github/tests/stable-foundation-entry.test.cjs` — confirms the Central candidate version can update over HIKARI 3.0 candidate code 430.
- `.github/workflows/bloodchaos-validation.yml` — runs the new test and enables full validation for isolated `fix/**` branches.
- `docs/BCOIN-CENTRAL-STABILITY-REPAIR.md` — audit and acceptance record.

## Run locally

From the repository root:

```bash
node --test .github/tests/bcoin-central-cancel-recovery.test.cjs
node --test .github/tests/bcoin-central-timeouts.test.cjs
node --test .github/tests/app-resource-lifecycle.test.cjs
```

The Android app is built by the repository's existing BLOODCHAOS validation workflow; use its established Gradle task rather than creating a separate release pipeline.

## Known limits

- No physical Android device is available to this CI change, so actual WebView freeze/ANR behavior, frame timing and live Supabase latency must still be checked on the user's device.
- A hard client deadline cannot make an unavailable Supabase service succeed; it guarantees the interface can recover and report the failure.
- No production release is created by this branch. It must remain isolated until the candidate is validated and the release sequence is coordinated with the separate HIKARI 3.0 candidate.
