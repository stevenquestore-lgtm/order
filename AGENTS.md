# BLOODCHAOS project working rules

## Release versioning
- Never publish an Android APK with a reused or lower `versionCode`.
- Every release must have a strictly higher `versionCode` than the version recorded in `bloodchaos-ban/latest.json`.
- Increase `versionName` for every release (normally bump the patch component).
- The Android release workflow must enforce this automatically; do not rely on a manual reminder.
- Commit the resulting `app/build.gradle` version together with the release metadata so the repository always reflects the published APK.

## Development workflow
- When asked to implement or fix something, inspect the relevant project files and surrounding code before editing.
- Make the complete code changes needed for the requested result; do not substitute a quick suggestion or a superficial patch for implementation.
- Check related call sites, asset/script load order, build configuration, and compatibility where relevant.
- Run the available validation/build checks and inspect their results. Clearly distinguish verified results from things that still need testing on the user's device.
- Do not stop for progress updates or send filler status messages. Continue working until the task is complete.
- Ask the user for help only when a required action genuinely depends on them (for example, a missing secret, permission, product decision, or hands-on device test).
- Never claim that code, builds, deployments, or device tests succeeded unless the corresponding result was actually verified.
