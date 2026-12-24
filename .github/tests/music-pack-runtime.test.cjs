const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const gradle = read("bloodchaos-ban/app/build.gradle");
const java = read("bloodchaos-ban/app/src/main/java/com/bloodchaos/ban/MainActivity.java");
const html = read("bloodchaos-ban/app/src/main/assets/www/index.html");
const manager = read("bloodchaos-ban/app/src/main/assets/www/music-pack.js");
const app = read("bloodchaos-ban/app/src/main/assets/www/app.js");
const tik = read("bloodchaos-ban/app/src/main/assets/www/tik-blood.js");
const winter = read("bloodchaos-ban/app/src/main/assets/www/new-year-events.js");
const release = read(".github/workflows/bloodchaos-ban.yml");
const validation = read(".github/workflows/bloodchaos-validation.yml");

assert.match(gradle, /exclude 'www\/music\/tracks\/\*\*'/, "The complete extracted library must not be copied into the APK.");
assert.match(gradle, /def musicBaseTrackNames = \[/, "The APK must retain an offline starter library.");
assert.match(gradle, /prepareBloodChaosMusicBase/, "The starter music task must be part of asset preparation.");
assert.match(gradle, /createBloodChaosMusicPack/, "The full downloadable pack must be built from the same verified source tracks.");
assert.match(gradle, /BLOODCHAOS-music-pack\.zip/, "The archive output name must be stable.");
assert.ok(gradle.includes('SHA-256 ${hash}.'), "The archive must log its SHA-256 digest.");
assert.match(java, /addPathHandler\("\/music-pack\/", new WebViewAssetLoader\.InternalStoragePathHandler/, "WebView must serve the installed pack from private app storage.");
assert.match(java, /@JavascriptInterface public String musicPackStatus\(\)/, "The UI needs native pack status.");
assert.match(java, /@JavascriptInterface public void downloadMusicPack\(/, "The UI needs a native download entry point.");
assert.match(java, /MessageDigest\.getInstance\("SHA-256"\)/, "The archive must be checksum-verified before installation.");
assert.match(java, /ZipInputStream/, "The archive must be safely extracted.");
assert.match(java, /names\.length\(\) < 100/, "Partial music archives must be rejected.");
assert.match(java, /name\.contains\("\.\."\)/, "Archive path traversal must be rejected.");
assert.match(java, /musicPackBackup\.isDirectory\(\)/, "An interrupted atomic swap must restore the previous music pack.");
assert.match(manager, /musicPackStatus/, "The manager must read native installation state.");
assert.match(manager, /downloadMusicPack/, "The manager must expose the native pack downloader.");
assert.match(tik, /function startAutomaticMusicPackDownload\\(\\)/,
  "Tik Blood must restore automatic installation of the complete soundtrack catalog.");
assert.match(tik, /pack\\.download\\(["']tikblood["']\\)/,
  "Tik Blood must resume the complete soundtrack archive after video playback starts.");
assert.match(tik, /pauseAutomaticMusicPackDownload\\(["']waiting["']\\)/,
  "Tik Blood must pause the archive transfer when the active clip buffers.");assert.match(tik.slice(tik.indexOf("function deactivateFeed()"), tik.indexOf("window.BCTikBloodCleanup")), /cancelDownload\?\.\("tikblood"\)/,
  "Leaving Tik Blood must still pause any legacy Tik Blood-owned archive download.");
assert.match(manager, /native\.downloadMusicPack\(meta\.url,meta\.sha256,Number\(meta\.size\),owner==='tikblood'\)/,
  "The full music archive must remain manually downloadable from the Music section.");
assert.doesNotMatch(html, /id="tbDownloadMusicPack"/, "Tik Blood must not show a manual full-library download button.");
assert.match(tik, /await loadSoundtrackLibrary\(\)/, "Tik Blood must reload the full random track pool after automatic installation.");
assert.match(tik, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== previousTrack\)\)/, "The random soundtrack bag must exclude the last played track.");
assert.match(manager, /\/music-pack\/manifest\.json/, "The manager must prefer the installed full library.");
assert.match(manager, /music-pack\.json/, "The manager must read build-generated download metadata.");
assert.match(app, /BloodChaosMusicPack\.loadManifest\(\)/, "BLOODCHAOS Music must use the shared library manifest.");
assert.match(app, /BloodChaosMusicPack\.trackUrl\(name\)/, "BLOODCHAOS Music and gift playback must resolve installed pack URLs.");
assert.match(tik, /BloodChaosMusicPack\.loadManifest\(\)/, "Tik Blood must use the shared library manifest.");
assert.match(tik, /BloodChaosMusicPack\.trackUrl\(currentSoundtrack\)/, "Tik Blood soundtrack must use installed pack URLs.");
assert.match(winter, /BloodChaosMusicPack\.loadManifest\(\)/, "Winter gift drops must select from tracks actually installed offline.");
assert.match(winter, /bc:music-pack-updated/, "Winter gift track selection must refresh after a full pack install.");
assert.match(html, /id="bcMusicPackDownload"/, "The full-library download control must be visible in the Music section.");
assert.match(html, /src="music-pack\.js"><\/script><script src="app\.js"/, "The music manager must load before app.js.");
assert.match(release, /release\/BLOODCHAOS-music-pack\.zip/, "The release must attach the full offline music archive.");
assert.match(release, /musicPackSha256/, "The release manifest must publish the archive checksum.");
assert.match(validation, /music-pack-runtime\.test\.cjs/, "PR validation must run the music pack regression test.");

// Installed music lives under getFilesDir(), not cacheDir or the APK assets.
// Android in-place APK updates preserve app-private files; startup only removes
// abandoned staging/backup trees and never deletes the installed music-pack directory.
assert.match(java, /new File\(getFilesDir\(\), "music-pack"\)/);
assert.match(java, /new File\(getFilesDir\(\), "music-pack\.zip\.download"\)/, "The partial archive must survive cache cleanup and app restarts.");
assert.match(java, /setRequestProperty\("Range", "bytes=" \+ total \+ "-"\)/, "Resuming a paused download must use HTTP byte ranges.");
assert.match(java, /Content-Range/, "The resumed byte range must be validated before appending.");
assert.match(java, /preservePartialArchive/, "A paused or interrupted download must preserve its verified partial archive.");
assert.match(java, /musicPackDirectory\.isDirectory\(\)/);
assert.match(java, /putString\("music_pack_sha256", expectedSha256\)/);
assert.match(java, /deleteMusicPackTree\(musicPackStaging\)/);
assert.doesNotMatch(java.slice(java.indexOf("File musicPackDirectory = new File(getFilesDir(), \"music-pack\")"), java.indexOf("WebViewAssetLoader assetLoader")), /deleteMusicPackTree\(musicPackDirectory\)/);
assert.match(tik, /soundtrack\\.loop = true/,
  "Tik Blood must keep one selected random song assigned to each video.");
assert.match(tik, /pauseAutomaticMusicPackDownload\\(["']stalled["']\\)/,
  "Tik Blood must pause the music archive transfer when video networking stalls.");assert.match(tik.slice(tik.indexOf("function deactivateFeed()"), tik.indexOf("window.BCTikBloodCleanup")), /cancelDownload/,
  "The feed cleanup must stop any legacy Tik Blood-owned music download.");
assert.match(tik, /Do not call play\(\) here: Android may reject playback outside a user gesture/);
console.log("Offline music persistence and non-disruptive soundtrack refresh checks passed.");

console.log("Offline music pack checks passed: APK starter set, private storage, verified archive, Music/Tik Blood integration and release metadata.");


assert.match(read("bloodchaos-ban/app/src/main/AndroidManifest.xml"), /android\.permission\.ACCESS_NETWORK_STATE/,
  "Android WebView needs network-state visibility so online/offline state follows the device network.");
assert.match(java, /registerDefaultNetworkCallback\(networkCallback\)/,
  "Native Android connectivity changes must be observed.");
assert.match(java, /NET_CAPABILITY_INTERNET/,
  "Network status must be based on Android INTERNET capability, not a stale WebView flag.");
assert.match(java, /window\.dispatchEvent\(new Event\(s\.online\?'online':'offline'\)\)/,
  "Native network transitions must reach Hikari and Tik Blood reconnect handlers.");
assert.match(java, /@JavascriptInterface public String networkStatus\(\)/,
  "The WebView must be able to query the real Android network state.");
