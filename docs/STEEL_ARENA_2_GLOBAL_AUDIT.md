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

- Added an independent right-side mobile aim/turret joystick; left joystick remains movement/turn.
- Added persistent turret aim angle while the player is moving and firing.
- Mouse look now also adjusts turret aim, retaining desktop pointer-lock/drag behavior.
- Updated mobile layout sizing, spacing, safe-area positioning, and compact landscape sizing for both sticks.
- Added a dedicated regression test for the dual-stick contract.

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

### Stage 3 — permanent tank progression
Add a new isolated server-owned Steel Arena upgrade record. Proposed branches: armor, engine, cannon, reload, special systems. Purchases must debit BCoin through a security-definer RPC, use idempotency request IDs, lock the profile and coin wallet in the established order, write a BCoin ledger entry, and return canonical state. Do not store authoritative upgrades only in localStorage. Do not apply a migration to production automatically.

### Stage 4 — wave build system
Keep current temporary upgrade choice after each completed Survival wave. Expand the pool with shield, critical hit, armor-piercing, repair drone, and tactical modules; add rarity and duplicate stacking caps. Add special reward choice every fifth wave / boss. Temporary run buffs reset after the run; permanent hangar upgrades do not.

### Stage 5 — BCoin reward integration and economy balance
Preserve the existing server-confirmed run reward path. Extend reward rules only inside a server migration after validating time/wave bounds, daily caps, run uniqueness, idempotency, and the BCoin ledger. Wave milestone rewards must be computed server-side from validated elapsed time; never trust a client-supplied wave reward amount. Existing balances and ledger history remain untouched.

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
