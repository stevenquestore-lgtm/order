# STEEL ARENA 2.0 — audit and implementation roadmap

Audit baseline: `main` at BLOODCHAOS Android 1.7.325 / versionCode 441.
Scope: `bloodchaos-ban/app/src/main/assets/www/steel-arena.*`, the online Steel Arena bridge, and the server-owned Steel Arena migrations.

## 1. Existing implementation inventory

### Client
- `steel-arena.html`: full-screen 3D game shell, HUD, operation selector, vehicle class selection, paint selector, result screen, wave-upgrade modal, boss warning, radar, and mobile input container.
- `steel-arena.js`: Three.js scene and tank models; three maps (Depot, Canyon, Arctic); three operation modes (Survival, Capture, Defense); four weather choices; enemies, allies, boss encounters, combat simulation, radar, wave timer, temporary upgrade selection, garage preview, class/paint selection, pending-result recovery, and online/offline state handling.
- `steel-arena.css`: cinematic dark military interface, responsive menu, HUD, mobile joystick, fire/dodge controls, result/upgrade overlays, and short-landscape handling.
- `online.js`: authenticated `BloodChaosSteelAPI` bridge to `bc_steel_action`; legacy garage import bridge.
- `app.js`: parent application and wallet event handling; no direct Steel Arena RPC implementation was found there.

### Server
- `20261214210210_steel_arena_server_authority.sql`: server-owned garage, runs, request idempotency, reward records, rate limiting, RLS lockdown, and legacy garage import.
- `20261220130000_bc_steel_arena_bcoin_only.sql`: conversion of historical Steel Arena credits into BCoin and the BCoin-only `bc_steel_action` RPC. The RPC validates elapsed time and bounds reported kills/waves/bosses; client values are not accepted as arbitrary wallet amounts.
- Current Steel Arena reward completion writes through the BCoin ledger. Client UI only displays the server-confirmed `reward_bc`.
- Account restriction checks, profile row lock, coin-account lock, request IDs, pending finish receipts, and retry flow are present.

## 2. Existing functionality that must not be rebuilt or removed

- The game already starts in a 3D garage preview; this is not a blank starting screen.
- The garage already supports 3 vehicle classes, 8 paints, server-owned BCoin purchases, selection, and legacy import.
- Temporary in-run upgrades already appear between Survival waves. Current pool: armor, reload, caliber, engine, and field repair.
- BCoin rewards already exist and are server-calculated from run duration / validated progress. Do not add a second client-side reward path.
- Existing maps, modes, weather, tank classes, allies, enemy roles, boss logic, and run recovery must remain intact.

## 3. Audit findings / gaps

1. **Garage structure:** current menu is a combined garage + operation configuration screen. It has a 3D vehicle preview, but lacks dedicated, clearly separated tabs/panels for Workshop, Arsenal, Collection, and Operations.
2. **Permanent progression:** no separate server-owned permanent tank-stat upgrade tree was found in the current Steel Arena account schema. Temporary wave buffs must remain separate from permanent upgrades.
3. **Mobile combat:** the mobile layout had only one joystick. It drove/turned the hull, while firing and dodge were buttons. There was no independent touch control for turret aiming. This has now been addressed in this branch with a second aim stick and mouse/touch aim-angle integration.
4. **Wave rewards:** the wave upgrade draft already exists, but it is a temporary combat build, not a persistent purchase. The distinction must be explicit in UI and save logic.
5. **Reward integrity:** keep the existing server-authoritative BCoin flow. Do not grant per-wave BCoin from the browser, because the current server finish RPC validates time and prevents client-invented wallet credits.
6. **Testing gap:** no dedicated Steel Arena browser/runtime test was present in the validation workflow at audit time. This branch adds a focused static regression test for dual-stick controls and preserves the existing reward contract.

## 4. Implemented in this branch

- Added independent movement and turret-aim sticks; the player can steer, aim the turret and fire concurrently.
- Added persistent turret aim angle while moving/firing; mouse look also adjusts turret aim and retains desktop pointer-lock/drag behavior.
- Added mobile dual-stick sizing, safe-area spacing and compact landscape rules.
- Added a dedicated regression test for mobile controls.
- Added the server-owned permanent Workshop: armor, engine, cannon, reload and support, 10 levels per branch.
- Added a dedicated security-definer purchase RPC with RLS-denied state/request tables, profile/wallet locking, BCoin ledger debit, rate limiting and idempotent retry receipts.
- Permanent upgrades are loaded from the server and applied to player/ally combat stats; temporary between-wave buffs remain separate.
- Added isolated PostgreSQL runtime assertions for purchase price, wallet/lifetime-spent updates, one ledger row, retry idempotency and persisted level reads.

## 5. Global update plan — ordered delivery stages

### Stage 1 — baseline and compatibility (this audit)
Freeze the current game contract, identify the existing RPC and migration dependencies, and add tests before changing progression. No account data, balances, or save keys are reset.

### Stage 2 — hangar navigation
Refactor the current combined menu into a dedicated Hangar shell with tabs:
- Overview / selected tank;
- Workshop / permanent upgrades;
- Arsenal / weapon configuration;
- Collection / owned tanks and cosmetics;
- Operations / map, mode, weather, difficulty, and deployment.
Keep the existing 3D preview and reuse existing garage purchase/select APIs. Add keyboard/gamepad-friendly focus and mobile-safe scrolling.

### Stage 3 — permanent tank progression (implemented in this branch)
The new migration adds server-owned armor, engine, cannon, reload and support branches, each capped at 10 levels. Purchases debit BCoin through a security-definer RPC, use idempotency request IDs, lock profile and wallet rows, write a unique BCoin ledger entry, and return canonical state. Local storage holds only pending request IDs for safe retry; it is not authoritative. Production migration remains unapplied.

### Stage 4 — wave build system (implemented in this branch)
The existing upgrade modal is now invoked after the wave timer ends and the remaining enemies are cleared; the previous silent random auto-upgrade was removed. Standard choices now include shield, repair drone, critical hit and armor-piercing rounds in addition to the existing five buffs. Every fifth wave uses a dedicated elite reward pool. Shield absorbs incoming damage, repair drone heals over time, critical upgrades affect shot damage, and all temporary buffs reset at the next run.

### Stage 5 — BCoin reward integration and economy balance (implemented in this branch)
Added server-validated per-wave BCoin milestones. A dedicated RPC derives the maximum completed wave from server elapsed time on the Survival run, validates the claimed wave-kill count against elapsed-time bounds and a per-wave minimum, caps milestone earnings at 250 BCoin/day, enforces one reward per run/wave, uses idempotent request receipts, and writes the BCoin ledger. Boss milestone waves award 60 BC; other waves award 10 BC. The existing final run reward remains intact. No client-supplied amount or wave number can exceed the server-validated elapsed-time bound.

### Stage 6 — mobile / desktop control polish
Complete dual-stick touch input, responsive fire/dodge buttons, safe-area spacing, configurable HUD scale/opacity/placement, vibration toggle, pause/resume, and simultaneous multitouch regression checks. Desktop keyboard/mouse stays supported.

### Stage 7 — content and final integration
Add new boss variants, elite waves, optional contracts, personal records, achievement tracking, cosmetic rewards, and clear after-action reports. Add isolated SQL runtime tests and client regression tests. Verify Android packaging and update compatibility. Release only after all checks pass.

## 6. Data preservation and deployment gates

- Preserve `bc_steel_accounts`, `bc_steel_runs`, `bc_steel_rewards`, `bc_steel_requests`, `bc_coin_accounts`, and `bc_coin_ledger`.
- Do not reset garage balances, owned tanks, paints, best kills, run receipts, BCoin balance, or lifetime totals.
- No production SQL has been applied by this branch.
- No production APK has been built or published by this branch.
- No real-device test has been performed. CI/static tests cannot establish touch feel, WebGL performance, or device-specific safe-area behavior.
