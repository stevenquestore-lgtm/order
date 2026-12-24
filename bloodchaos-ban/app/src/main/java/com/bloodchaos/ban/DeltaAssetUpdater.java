package com.bloodchaos.ban;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

final class DeltaAssetUpdater {
    private static final String TAG = "BLOODCHAOS-DELTA";
    private static final String MANIFEST_URL =
            "https://raw.githubusercontent.com/stevenquestore-lgtm/order/main/bloodchaos-ban/delta-manifest.json";
    private static final String RAW_ASSET_PREFIX =
            "https://raw.githubusercontent.com/stevenquestore-lgtm/order/main/bloodchaos-ban/app/src/main/assets/www/";
    private static final String CURRENT_DIR = "delta-assets";
    private static final String STAGING_DIR = "delta-assets.installing";
    private static final String BACKUP_DIR = "delta-assets.previous";
    private static final int MAX_MANIFEST_BYTES = 1024 * 1024;
    private static final long MAX_FILE_BYTES = 20L * 1024L * 1024L;
    private static final long MAX_TOTAL_BYTES = 60L * 1024L * 1024L;

    private DeltaAssetUpdater() {}

    static void prepare(Context context) {
        File current = new File(context.getFilesDir(), CURRENT_DIR);
        File staging = new File(context.getFilesDir(), STAGING_DIR);
        File backup = new File(context.getFilesDir(), BACKUP_DIR);
        if (!current.exists() && backup.isDirectory()) backup.renameTo(current);
        deleteTree(staging);
        if (current.isDirectory()) deleteTree(backup);
        if (!current.exists()) current.mkdirs();
    }

    static WebResourceResponse intercept(Context context, Uri uri) {
        if (uri == null || !"appassets.androidplatform.net".equals(uri.getHost())) return null;
        String path = uri.getPath();
        final String prefix = "/assets/www/";
        if (path == null || !path.startsWith(prefix)) return null;
        String relative = path.substring(prefix.length());
        if (!isSafeAssetPath(relative)) return null;
        try {
            File root = new File(context.getFilesDir(), CURRENT_DIR);
            File file = safeChild(root, relative);
            if (!file.isFile()) return null;
            return new WebResourceResponse(mimeType(relative), "UTF-8", new FileInputStream(file));
        } catch (Exception error) {
            Log.w(TAG, "Could not serve delta asset " + relative, error);
            return null;
        }
    }

    static JSONObject apply(Context context) throws Exception {
        prepare(context);
        JSONObject manifest = new JSONObject(readUrl(MANIFEST_URL, MAX_MANIFEST_BYTES));
        if (manifest.optInt("schemaVersion", 0) != 1) throw new IOException("Неподдерживаемая версия манифеста ресурсов.");
        int assetVersion = manifest.optInt("assetVersion", 0);
        int minimumAppCode = manifest.optInt("minAppVersionCode", 0);
        if (assetVersion < 1) throw new IOException("В манифесте не указан номер версии ресурсов.");
        if (BuildConfig.VERSION_CODE < minimumAppCode) {
            throw new IOException("Для ресурсного обновления сначала установи новую версию APK.");
        }
        JSONArray files = manifest.optJSONArray("files");
        if (files == null || files.length() > 200) throw new IOException("Некорректный список файлов обновления.");

        File current = new File(context.getFilesDir(), CURRENT_DIR);
        File staging = new File(context.getFilesDir(), STAGING_DIR);
        File backup = new File(context.getFilesDir(), BACKUP_DIR);
        deleteTree(staging);
        if (!staging.mkdirs() && !staging.isDirectory()) throw new IOException("Не удалось подготовить папку обновления.");

        long totalExpected = 0L;
        int downloadedFiles = 0;
        long downloadedBytes = 0L;
        Set<String> seen = new HashSet<>();

        try {
            for (int i = 0; i < files.length(); i++) {
                JSONObject item = files.getJSONObject(i);
                String relative = item.optString("path", "");
                String expectedHash = item.optString("sha256", "").toLowerCase(Locale.ROOT);
                long expectedSize = item.optLong("size", -1L);
                if (!isSafeAssetPath(relative) || !seen.add(relative)) {
                    throw new IOException("В манифесте обнаружен недопустимый или повторяющийся путь.");
                }
                if (!expectedHash.matches("[a-f0-9]{64}") || expectedSize < 1L || expectedSize > MAX_FILE_BYTES) {
                    throw new IOException("Некорректная контрольная сумма или размер файла: " + relative);
                }
                totalExpected += expectedSize;
                if (totalExpected > MAX_TOTAL_BYTES) throw new IOException("Суммарный размер ресурсного обновления слишком велик.");

                File stagedFile = safeChild(staging, relative);
                File existingOverride = safeChild(current, relative);
                if (existingOverride.isFile() && expectedHash.equals(sha256(existingOverride))) {
                    copyFile(existingOverride, stagedFile);
                    continue;
                }
                if (matchesPackagedAsset(context, relative, expectedHash)) {
                    continue;
                }

                String sourceUrl = RAW_ASSET_PREFIX + relative;
                File parent = stagedFile.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                    throw new IOException("Не удалось создать папку для " + relative);
                }
                File temporary = new File(parent, stagedFile.getName() + ".download");
                downloadVerified(sourceUrl, temporary, expectedSize, expectedHash);
                if (!temporary.renameTo(stagedFile)) {
                    copyFile(temporary, stagedFile);
                    temporary.delete();
                }
                downloadedFiles++;
                downloadedBytes += expectedSize;
            }

            boolean changed = !sameTree(current, staging);
            if (changed) {
                deleteTree(backup);
                if (current.exists() && !current.renameTo(backup)) {
                    throw new IOException("Не удалось сохранить предыдущие ресурсы приложения.");
                }
                if (!staging.renameTo(current)) {
                    if (backup.exists()) backup.renameTo(current);
                    throw new IOException("Не удалось активировать новое ресурсное обновление.");
                }
                deleteTree(backup);
            } else {
                deleteTree(staging);
            }

            SharedPreferences prefs = context.getSharedPreferences("bc_delta_assets", Context.MODE_PRIVATE);
            prefs.edit().putInt("asset_version", assetVersion).apply();
            JSONObject result = new JSONObject();
            result.put("changed", changed);
            result.put("assetVersion", assetVersion);
            result.put("updatedFiles", downloadedFiles);
            result.put("downloadedBytes", downloadedBytes);
            result.put("message", downloadedFiles > 0
                    ? "Загружены только изменённые ресурсы BLOODCHAOS."
                    : "Все ресурсы уже актуальны.");
            return result;
        } catch (Exception error) {
            deleteTree(staging);
            throw error;
        }
    }

    private static boolean matchesPackagedAsset(Context context, String relative, String expectedHash) {
        try (InputStream input = context.getAssets().open("www/" + relative)) {
            return expectedHash.equals(sha256(input));
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void downloadVerified(String url, File target, long expectedSize, String expectedHash) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(60000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "BLOODCHAOS-Delta-Updater/1.0");
            connection.setRequestProperty("Accept", "application/octet-stream");
            int code = connection.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) throw new IOException("Сервер ресурсов ответил кодом " + code + ".");
            long responseLength = connection.getContentLengthLong();
            if (responseLength > 0L && responseLength != expectedSize) throw new IOException("Размер ресурса не совпадает с манифестом.");
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long count = 0L;
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[16384];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    count += read;
                    if (count > expectedSize || count > MAX_FILE_BYTES) throw new IOException("Размер загружаемого ресурса превышен.");
                    digest.update(buffer, 0, read);
                    output.write(buffer, 0, read);
                }
                output.getFD().sync();
            }
            String actualHash = toHex(digest.digest());
            if (count != expectedSize || !expectedHash.equals(actualHash)) {
                target.delete();
                throw new IOException("Ресурс не прошёл проверку целостности: " + target.getName());
            }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String readUrl(String url, int maxBytes) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "BLOODCHAOS-Delta-Updater/1.0");
            connection.setRequestProperty("Accept", "application/json");
            int code = connection.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) throw new IOException("Не удалось получить манифест ресурсов (HTTP " + code + ").");
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (output.size() + read > maxBytes) throw new IOException("Манифест ресурсного обновления слишком большой.");
                    output.write(buffer, 0, read);
                }
                return output.toString("UTF-8");
            }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static boolean isSafeAssetPath(String path) {
        if (path == null || path.isEmpty() || path.startsWith("/") || path.contains("..")
                || path.contains("\\") || !path.matches("[A-Za-z0-9._/-]+")) return false;
        String lower = path.toLowerCase(Locale.ROOT);
        return lower.endsWith(".js") || lower.endsWith(".css") || lower.endsWith(".json")
                || lower.endsWith(".svg") || lower.endsWith(".html") || lower.endsWith(".png")
                || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp")
                || lower.endsWith(".woff2") || lower.endsWith(".ttf");
    }

    private static File safeChild(File root, String relative) throws IOException {
        File file = new File(root, relative);
        String rootPath = root.getCanonicalPath() + File.separator;
        if (!file.getCanonicalPath().startsWith(rootPath)) throw new IOException("Путь ресурса выходит за пределы папки обновления.");
        return file;
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    private static String sha256(File file) throws Exception {
        try (InputStream input = new FileInputStream(file)) { return sha256(input); }
    }

    private static String sha256(InputStream input) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buffer = new byte[16384];
        int read;
        while ((read = input.read(buffer)) != -1) digest.update(buffer, 0, read);
        return toHex(digest.digest());
    }

    private static String toHex(byte[] bytes) {
        StringBuilder out = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) out.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        return out.toString();
    }

    private static void copyFile(File source, File target) throws IOException {
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Не удалось создать папку ресурса.");
        try (InputStream input = new FileInputStream(source); FileOutputStream output = new FileOutputStream(target)) {
            byte[] buffer = new byte[16384];
            int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            output.getFD().sync();
        }
    }

    private static boolean sameTree(File first, File second) throws Exception {
        Set<String> a = new HashSet<>();
        Set<String> b = new HashSet<>();
        collectFiles(first, first, a);
        collectFiles(second, second, b);
        if (!a.equals(b)) return false;
        for (String relative : a) {
            if (!sha256(new File(first, relative)).equals(sha256(new File(second, relative)))) return false;
        }
        return true;
    }

    private static void collectFiles(File root, File current, Set<String> out) throws IOException {
        File[] children = current.listFiles();
        if (children == null) return;
        for (File child : children) {
            if (child.isDirectory()) collectFiles(root, child, out);
            else if (child.isFile()) out.add(root.toURI().relativize(child.toURI()).getPath());
        }
    }

    private static void deleteTree(File file) {
        if (file == null || !file.exists()) return;
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        file.delete();
    }
}
