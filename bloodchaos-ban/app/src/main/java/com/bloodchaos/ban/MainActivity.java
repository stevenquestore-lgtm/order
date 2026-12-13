package com.bloodchaos.ban;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.content.IntentFilter;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.net.VpnService;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final int VPN_REQUEST = 41;
    private String pendingMode = "C2";
    private String pendingBlocked = "0,1,3,4,5";
    private WebView web;
    private final BroadcastReceiver statusReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { notifyWeb(intent.getStringExtra("status"), intent.getStringExtra("detail")); }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(8,10,17));
        getWindow().setNavigationBarColor(android.graphics.Color.rgb(8,10,17));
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
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return assetLoader.shouldInterceptRequest(Uri.parse(url));
            }
        });
        web.addJavascriptInterface(new Bridge(), "BloodChaos");
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
        if (android.os.Build.VERSION.SDK_INT >= 33) registerReceiver(statusReceiver, new IntentFilter(FilterVpnService.ACTION_STATUS), Context.RECEIVER_NOT_EXPORTED); else registerReceiver(statusReceiver, new IntentFilter(FilterVpnService.ACTION_STATUS));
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
            runOnUiThread(() -> {
                stopService(new Intent(MainActivity.this, FilterVpnService.class));
            });
        }
        @JavascriptInterface public String appName() { return "BLOODCHAOS"; }
        @JavascriptInterface public void openUrl(String url) { runOnUiThread(() -> { try { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); startActivity(i); } catch (Exception e) { Toast.makeText(MainActivity.this, "Не удалось открыть ссылку", Toast.LENGTH_SHORT).show(); } }); }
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
        String safeDetail = detail == null ? "" : detail.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        if (web != null) web.post(() -> web.evaluateJavascript("window.setFilterStatus('" + status + "','" + safeDetail + "')", null));
    }

    @Override protected void onDestroy() { try { unregisterReceiver(statusReceiver); } catch (Exception ignored) {} super.onDestroy(); }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == VPN_REQUEST) {
            if (result == RESULT_OK) launchFilter();
            else { Toast.makeText(this, "Разрешение VPN не выдано", Toast.LENGTH_LONG).show(); notifyWeb("denied"); }
        }
    }
}
