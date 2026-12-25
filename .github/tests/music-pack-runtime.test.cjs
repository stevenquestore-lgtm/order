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

// The APK contains only the small starter subset; the full library is a separate verified download.
assert.match(gradle, /prepareBloodChaosMusicBase/);
assert.match(gradle, /musicBaseTrackNames\.each \{ name ->/);
assert.match(gradle, /copiedNames\.size\(\) != musicBaseTrackNames\.size\(\)/);
assert.match(gradle, /copiedNames\.toSet\(\) != musicBaseTrackNames\.toSet\(\)/);
assert.match(gradle, /BLOODCHAOS starter music verification failed/);
assert.match(gradle, /embedded \$\{copiedNames\.size\(\)\} starter tracks/);
assert.match(gradle, /exclude 'www\/music\/tracks\/\*\*'/,
  "Raw source assets stay excluded because only the starter subset is copied into the APK.");
assert.match(gradle, /createBloodChaosMusicPack/);
assert.match(gradle, /BLOODCHAOS-music-pack\.zip/);

// Tik Blood reads the APK-bundled manifest and never launches a background archive download.
assert.doesNotMatch(tik, /startAutomaticMusicPackDownload|pauseAutomaticMusicPackDownload|pack\.download\(/);
assert.match(tik, /BloodChaosMusicPack\.loadManifest\(\)/);
assert.match(tik, /BloodChaosMusicPack\.trackUrl\(currentSoundtrack\)/);
assert.match(tik, /soundtrack\.loop = true/);
assert.match(tik, /soundtrackBag = shuffle\(soundtrackFiles\.filter\(name => name !== currentSoundtrack\)\)/);
assert.match(tik, /startSoundtrack\(true\)/);
assert.match(manager, /СКАЧАТЬ ПОЛНУЮ БИБЛИОТЕКУ/);
assert.doesNotMatch(manager, /function scheduleAutoDownload\(/);
assert.doesNotMatch(manager, /АВТОМАТИЧЕСКАЯ ЗАГРУЗКА/i);
assert.ok(manager.includes("/\\.(mp3|m4a)$/i"));
assert.match(manager, /localPack=!!\(state\.installed&&bundledTrackCount<100\)/);
assert.match(manager, /'\/music-pack\/manifest\.json'/);
assert.match(manager, /'\/music-pack\/'/);
// Prefer the app-private archive even offline, so APK updates do not force a full re-download.
assert.match(manager, /localPack=!!\(state\.installed&&bundledTrackCount<100\)/);
assert.match(manager, /startDownload\('manual'\)/);
assert.doesNotMatch(manager, /scheduleAutoDownload\(/);
assert.match(manager, /addEventListener\('online'/);
assert.match(manager, /music\/tracks\/manifest\.json/);
assert.match(app, /BloodChaosMusicPack\.loadManifest\(\)/);
assert.match(app, /BloodChaosMusicPack\.trackUrl\(name\)/);
assert.match(winter, /BloodChaosMusicPack\.loadManifest\(\)/);

// Keep the separate checksum-verified archive installer and app-private persistence safe across app updates.
assert.match(java, /addPathHandler\(\"\/music-pack\/\", new WebViewAssetLoader\.InternalStoragePathHandler/);
assert.match(java, /@JavascriptInterface public String musicPackStatus\(\)/);
assert.match(java, /@JavascriptInterface public void downloadMusicPack\(/);
assert.match(java, /MessageDigest\.getInstance\(\"SHA-256\"\)/);
assert.match(java, /ZipInputStream/);
assert.match(java, /names\.length\(\) < 100/);
assert.match(java, /name\.contains\(\"\\.\\.\"\)/);
assert.match(java, /musicPackBackup\.isDirectory\(\)/);
assert.match(java, /new File\(getFilesDir\(\), \"music-pack\"\)/);
assert.match(java, /music-pack\.zip\.download/);
assert.match(java, /setRequestProperty\(\"Range\", \"bytes=\" \+ total \+ \"-\"\)/);
assert.match(java, /Content-Range/);
assert.match(java, /preservePartialArchive/);
assert.match(html, /src=\"music-pack\.js\"><\/script><script src=\"app\.js\"/);
assert.match(release, /release\/BLOODCHAOS-music-pack\.zip/);
assert.match(release, /musicPackSha256/);
assert.match(validation, /music-pack-runtime\.test\.cjs/);
assert.match(read("bloodchaos-ban/app/src/main/AndroidManifest.xml"), /android\.permission\.ACCESS_NETWORK_STATE/);
assert.match(java, /registerDefaultNetworkCallback\(networkCallback\)/);
assert.match(java, /NET_CAPABILITY_INTERNET/);
assert.match(java, /@JavascriptInterface public String networkStatus\(\)/);

console.log("Music checks passed: starter tracks embedded, full soundtrack downloaded on demand and retained, Tik Blood download-free.");

