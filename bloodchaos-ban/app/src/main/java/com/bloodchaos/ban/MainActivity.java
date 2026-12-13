package com.bloodchaos.ban;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.net.VpnService;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

public class MainActivity extends Activity {
    private static final int VPN_REQUEST = 41;
    private static final int INSTALL_PERMISSION_REQUEST = 42;
    private static final String RELEASE_DOWNLOAD_PREFIX = "https://github.com/stevenquestore-lgtm/order/releases/download/";
    private String pendingMode = "C2";
    private String pendingBlocked = "0,1,3,4,5";
    private WebView web;
    private DownloadManager downloadManager;
    private long pendingDownloadId = -1L;
    private Uri pendingInstallUri;

    private final BroadcastReceiver statusReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            notifyWeb(intent.getStringExtra("status"), intent.getStringExtra("detail"));
        }
    };

    private final BroadcastReceiver downloadReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
            if (id != pendingDownloadId || downloadManager == null) return;
            try (Cursor cursor = downloadManager.query(new DownloadManager.Query().setFilterById(id))) {
                if (cursor == null || !cursor.moveToFirst()) return;
                int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    pendingInstallUri = downloadManager.getUriForDownloadedFile(id);
                    Toast.makeText(MainActivity.this, "Обновление загружено. Подготовка установки…", Toast.LENGTH_LONG).show();
                    installDownloadedUpdate();
                } else if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    Toast.makeText(MainActivity.this, "Не удалось скачать обновление (код " + reason + ")", Toast.LENGTH_LONG).show();
                    notifyUpdateStatus("Ошибка загрузки обновления");
                    pendingDownloadId = -1L;
                }
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "Ошибка обработки APK: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(8,10,17));
        getWindow().setNavigationBarColor(android.graphics.Color.rgb(8,10,17));
        downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        web = new WebView(this);
        web.setBackgroundColor(android.graphics.Color.rgb(8,10,17));
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClientCompat() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, android.webkit.WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return assetLoader.shouldInterceptRequest(Uri.parse(url));
            }
        });
        web.addJavascriptInterface(new Bridge(), "BloodChaos");
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
        IntentFilter statusFilter = new IntentFilter(FilterVpnService.ACTION_STATUS);
        IntentFilter downloadFilter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            registerReceiver(statusReceiver, statusFilter, Context.RECEIVER_NOT_EXPORTED);
            registerReceiver(downloadReceiver, downloadFilter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(statusReceiver, statusFilter);
            registerReceiver(downloadReceiver, downloadFilter);
        }
    }

    private class Bridge {
        @JavascriptInterface public void start(String mode, String blockedCsv) {
            runOnUiThread(() -> {
                pendingMode = mode;
                pendingBlocked = blockedCsv == null ? "" : blockedCsv;
                Intent prepare = VpnService.prepare(MainActivity.this);
                if (prepare != null) startActivityForResult(prepare, VPN_REQUEST);
                else launchFilter();
            });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, FilterVpnService.class)));
        }
        @JavascriptInterface public String appName() { return "BLOODCHAOS"; }
        @JavascriptInterface public int appVersionCode() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public String appVersionName() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public void openUrl(String url) {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "Не удалось открыть ссылку", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void downloadUpdate(String url) {
            runOnUiThread(() -> beginUpdateDownload(url));
        }
    }

    private void beginUpdateDownload(String url) {
        if (url == null || !url.startsWith(RELEASE_DOWNLOAD_PREFIX) || !url.endsWith(".apk")) {
            Toast.makeText(this, "Недопустимая ссылка обновления", Toast.LENGTH_LONG).show();
            return;
        }
        if (pendingDownloadId != -1L) {
            Toast.makeText(this, "Загрузка обновления уже выполняется", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("BLOODCHAOS — обновление");
            request.setDescription("Загрузка новой версии приложения");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(false);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS,
                    "BLOODCHAOS-update-" + System.currentTimeMillis() + ".apk");
            pendingDownloadId = downloadManager.enqueue(request);
            Toast.makeText(this, "Обновление загружается. Уведомление появится после завершения.", Toast.LENGTH_LONG).show();
            notifyUpdateStatus("Загрузка APK…");
        } catch (Exception e) {
            pendingDownloadId = -1L;
            Toast.makeText(this, "Не удалось начать загрузку: " + e.getMessage(), Toast.LENGTH_LONG).show();
            notifyUpdateStatus("Не удалось начать загрузку");
        }
    }

    private void installDownloadedUpdate() {
        if (pendingInstallUri == null) return;
        if (android.os.Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(settings, INSTALL_PERMISSION_REQUEST);
            return;
        }
        try {
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(pendingInstallUri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(install);
            pendingDownloadId = -1L;
        } catch (Exception e) {
            Toast.makeText(this, "Не удалось открыть установщик Android: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void notifyUpdateStatus(String status) {
        if (web != null) web.post(() -> web.evaluateJavascript(
                "window.BloodChaosUpdateStatus && window.BloodChaosUpdateStatus(" + org.json.JSONObject.quote(status) + ")", null));
    }

    private void launchFilter() {
        Intent i = new Intent(this, FilterVpnService.class);
        i.setAction(FilterVpnService.ACTION_START);
        i.putExtra(FilterVpnService.EXTRA_MODE, pendingMode);
        i.putExtra(FilterVpnService.EXTRA_BLOCKED, pendingBlocked);
        startService(i);
        notifyWeb("starting");
    }

    private void notifyWeb(String status) { notifyWeb(status, ""); }
    private void notifyWeb(String status, String detail) {
        String safeStatus = status == null ? "" : status.replace("\\", "\\\\").replace("'", "\\'");
        String safeDetail = detail == null ? "" : detail.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        if (web != null) web.post(() -> web.evaluateJavascript(
                "window.setFilterStatus('" + safeStatus + "','" + safeDetail + "')", null));
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(statusReceiver); } catch (Exception ignored) {}
        try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) {}
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == VPN_REQUEST) {
            if (result == RESULT_OK) launchFilter();
            else { Toast.makeText(this, "Разрешение VPN не выдано", Toast.LENGTH_LONG).show(); notifyWeb("denied"); }
        } else if (request == INSTALL_PERMISSION_REQUEST) {
            if (android.os.Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) installDownloadedUpdate();
            else Toast.makeText(this, "Разреши установку приложений для BLOODCHAOS в настройках Android", Toast.LENGTH_LONG).show();
        }
    }
}
