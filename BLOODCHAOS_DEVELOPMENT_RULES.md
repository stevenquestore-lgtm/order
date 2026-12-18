# BLOODCHAOS Development & Release Rules

These rules are mandatory for every future BLOODCHAOS change. The goal is to prevent a new feature or fix from breaking anything that already works and to make rollback fast and predictable.

## 1. Protected known-good baseline
- Treat the user-confirmed working release **v1.7.159 (versionCode 275)** as the historical comparison baseline for the current VPN/startup regression.
- Never overwrite, delete, or silently repurpose a known-good release. Keep its APK, manifest metadata, source tag/ref, and checksum available for comparison and rollback.
- Before diagnosing a regression, compare the affected files and relevant dependencies between the last confirmed working version and the failing version. Record the exact diff and distinguish **proven causes** from **suspicions**.
- A release is not considered device-verified until the user tests it on their device. CI success is not proof of device/network success.

## 2. Isolate every change
- One task / one logical fix per feature branch and pull request. Do not mix unrelated features, refactors, UI changes, or monetization work into a bug-fix release.
- Keep new functionality in separate modules/files with narrow, documented interfaces. Prefer additive event/API contracts over editing shared core logic.
- Do not copy entire working modules or create competing implementations as a shortcut. Reuse existing contracts and keep a single source of truth.
- Avoid touching authentication, startup, navigation, music, HIKARI, BLOOD AI, Tik Blood, BCOIN, rooms, rewards, or saved progress unless the task specifically requires it.
- Do not start a later roadmap stage while the user is still testing the current stage or has not explicitly approved it.

## 3. Mandatory pre-change procedure
1. Fetch the current main commit and inspect the target files before editing.
2. Identify the last user-confirmed working version and compare it with the current failing version.
3. Write down: symptom, reproduction conditions (VPN on/off, network, account state), proven cause(s), hypotheses, files that must change, and files explicitly out of scope.
4. Create a dedicated branch from the current main commit. Never experiment directly on main or on a release tag.
5. Keep the patch as small as possible. If a change touches a shared core path, explain why and add focused regression tests.

## 4. Mandatory regression and build gates
A change must not be merged or released until all applicable checks pass:
- Existing automated tests for affected and adjacent modules, plus new regression tests for the reported failure.
- JavaScript syntax and SQL validation where applicable.
- Android debug APK build.
- Signed release-candidate APK build and signature verification.
- Manifest/version/APK metadata consistency and checksum verification.
- Upgrade compatibility test from the previous signed release; no accidental downgrade or versionCode reuse.
- Review the complete diff for unrelated changes, secrets, debug bypasses, and data-destructive operations.
- If any gate fails or is inconclusive, stop; fix it or leave the PR open. Never label an unverified build as ready.

## 5. Versioning and release integrity
- Every published update must increment both `versionName` and `versionCode`; versionCode must increase monotonically.
- Verify that `latest.json`, the release tag, APK filename, embedded package metadata, and SHA-256 all refer to the same build.
- Never publish a candidate artifact as a production release or share an unverified download link.
- Release notes must list the actual changes and explicitly mention any known limitations.

## 6. Data safety and backward compatibility
- No destructive database migrations, account resets, save wipes, reward/BCoin resets, or progress rewrites as part of an ordinary fix.
- Prefer additive, backward-compatible schema and data changes. If a migration is unavoidable, include a tested rollback/forward-recovery plan and preserve existing records.
- Never bypass account, entitlement, moderation, or security checks merely to make a test pass.

## 7. Rollback and recovery
- Keep the last known-good production APK and its exact manifest/checksum easy to locate.
- If a release causes a regression, stop further rollout immediately, restore the previous known-good release pointer/artifact, and prepare a focused hotfix on a separate branch.
- Do not try to repair a failed release by stacking unrelated emergency edits on top of it.
- Keep a short release record: version, commit, PR, CI run, APK checksum, and rollback target.

## 8. Required PR checklist
- [ ] Compared against the correct known-good version; findings marked proven vs suspected.
- [ ] Scope is one logical task; unrelated modules untouched.
- [ ] New behavior is isolated behind a separate module/interface where practical.
- [ ] Regression tests added and existing tests pass.
- [ ] Debug and signed release APK builds pass.
- [ ] Signature, metadata, checksum, and upgrade compatibility pass.
- [ ] No destructive data/schema changes.
- [ ] Rollback artifact and target are identified.
- [ ] User-facing release notes are accurate; no claim of device testing before the user tests it.

**Default rule: preserve what works; isolate what changes; prove it with tests; release only when rollback is ready.**
