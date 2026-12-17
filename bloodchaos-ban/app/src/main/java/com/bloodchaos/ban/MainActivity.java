package com.bloodchaos.ban;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.VpnService;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioAttributes;
import android.speech.tts.UtteranceProgressListener;
import android.speech.RecognizerIntent;
import android.speech.RecognitionListener;
import android.speech.SpeechRecognizer;
import android.media.AudioTrack;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.view.View;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import java.util.Locale;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.Socket;
import java.net.InetSocketAddress;
import java.net.InetAddress;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.IOException;
import android.speech.tts.TextToSpeech;

public class MainActivity extends Activity {
    private static final int VPN_REQUEST = 41;
    private static final int INSTALL_PERMISSION_REQUEST = 42;
    private static final String RELEASE_DOWNLOAD_PREFIX = "https://github.com/stevenquestore-lgtm/order/releases/download/";
    private String pendingMode = "CUSTOM";
    private String pendingBlocked = "";
    private WebView web;
    private boolean gameImmersiveMode = false;
    private int previousSystemUiVisibility = -1;
    private int previousRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
    private DownloadManager downloadManager;
    private long pendingDownloadId = -1L;
    private volatile boolean updateStartRequested = false;
    private Uri pendingInstallUri;
    private static final String UPDATE_DOWNLOAD_PREF = "pending_update_download_id";
    private void savePendingDownloadId() {
        getPreferences(MODE_PRIVATE).edit().putLong(UPDATE_DOWNLOAD_PREF, pendingDownloadId).apply();
    }
    private volatile AudioTrack introAudioTrack;
    private volatile AudioTrack effectAudioTrack;
    private TextToSpeech petSpeech;
    private volatile boolean petSpeechReady = false;
    private volatile boolean petSpeechInitializing = false;
    private volatile String petSpeechStatus = "not_initialized";
    private volatile long petSpeechLastStartedAt = 0L;
    private volatile String pendingPetSpeechText;
    private static final int AUDIO_PERMISSION_REQUEST = 43;
    private SpeechRecognizer hikariRecognizer;
    private boolean pendingHikariRecognition = false;
    private boolean hikariUsingOnDeviceRecognition = false;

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
                    notifyUpdateStatus("Обновление загружено. Подготовка установки…");
                    installDownloadedUpdate();
                } else if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    Toast.makeText(MainActivity.this, "Не удалось скачать обновление (код " + reason + ")", Toast.LENGTH_LONG).show();
                    pendingDownloadId = -1L;
                    savePendingDownloadId();
                    notifyUpdateStatus("Ошибка загрузки обновления");
                }
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "Ошибка обработки APK: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    };

    private void applyGameOrientation(boolean landscape) {
        setRequestedOrientation(landscape
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int bars = android.view.WindowInsets.Type.statusBars()
                        | android.view.WindowInsets.Type.navigationBars();
                if (landscape) {
                    controller.setSystemBarsBehavior(
                            android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(bars);
                } else {
                    controller.show(bars);
                }
            }
        } else {
            android.view.View decor = getWindow().getDecorView();
            if (landscape) {
                decor.setSystemUiVisibility(
                        android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
                        | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            } else {
                decor.setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
            }
        }
        if (web != null) {
            web.postDelayed(() -> {
                if (web == null) return;
                web.requestLayout();
                web.invalidate();
                web.evaluateJavascript(
                        "window.dispatchEvent(new Event('resize'));"
                        + "if(window.visualViewport){window.visualViewport.dispatchEvent(new Event('resize'));}",
                        null);
            }, 320);
        }
    }

    @Override public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (web != null) {
            web.requestLayout();
            web.invalidate();
            web.post(() -> {
                if (web != null) {
                    web.requestLayout();
                    web.evaluateJavascript(
                        "window.dispatchEvent(new Event('resize'));"
                        + "if(window.visualViewport){window.visualViewport.dispatchEvent(new Event('resize'));}",
                        null
                    );
                }
            });
        }
    }

    private void releasePetSpeech() {
        TextToSpeech old = petSpeech;
        petSpeech = null;
        petSpeechReady = false;
        if (old != null) {
            try { old.stop(); } catch (Exception ignored) {}
            try { old.shutdown(); } catch (Exception ignored) {}
        }
    }

    private void initPetSpeech() {
        if (petSpeechReady || petSpeechInitializing) return;
        if (petSpeech != null) releasePetSpeech();
        petSpeechInitializing = true;
        petSpeechStatus = "initializing";
        try {
            petSpeech = new TextToSpeech(this, status -> {
                petSpeechInitializing = false;
                if (status != TextToSpeech.SUCCESS || petSpeech == null) {
                    petSpeechStatus = "engine_init_failed";
                    releasePetSpeech();
                    return;
                }
                try {
                    petSpeech.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build());
                    petSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String utteranceId) { petSpeechLastStartedAt = System.currentTimeMillis(); petSpeechStatus = "speaking"; }
                        @Override public void onDone(String utteranceId) { petSpeechStatus = "ready"; }
                        @Override public void onError(String utteranceId) { petSpeechStatus = "speak_error"; }
                        @Override public void onError(String utteranceId, int errorCode) { petSpeechStatus = "speak_error"; }
                    });
                    int language = petSpeech.setLanguage(Locale.forLanguageTag("ru-RU"));
                    android.speech.tts.Voice best = null;
                    if (android.os.Build.VERSION.SDK_INT >= 21) {
                        java.util.Set<android.speech.tts.Voice> voices = petSpeech.getVoices();
                        if (voices != null) {
                            for (android.speech.tts.Voice candidate : voices) {
                                if (candidate == null || candidate.getLocale() == null ||
                                        !"ru".equalsIgnoreCase(candidate.getLocale().getLanguage())) continue;
                                if (best == null) {
                                    best = candidate;
                                } else {
                                    String candidateName = candidate.getName() == null ? "" : candidate.getName().toLowerCase(Locale.ROOT);
                                    String bestName = best.getName() == null ? "" : best.getName().toLowerCase(Locale.ROOT);
                                    boolean candidateFemale = candidateName.contains("female") || candidateName.contains("feminine")
                                            || candidateName.contains("жен") || candidateName.contains("woman");
                                    boolean bestFemale = bestName.contains("female") || bestName.contains("feminine")
                                            || bestName.contains("жен") || bestName.contains("woman");
                                    boolean candidateMale = !candidateFemale && (candidateName.contains("male")
                                            || candidateName.contains("masculine") || candidateName.contains("муж"));
                                    boolean bestMale = !bestFemale && (bestName.contains("male")
                                            || bestName.contains("masculine") || bestName.contains("муж"));
                                    int candidateScore = (candidate.isNetworkConnectionRequired() ? 0 : 10)
                                            + (candidateFemale ? 8 : 0) - (candidateMale ? 4 : 0);
                                    int bestScore = (best.isNetworkConnectionRequired() ? 0 : 10)
                                            + (bestFemale ? 8 : 0) - (bestMale ? 4 : 0);
                                    if (candidateScore > bestScore) best = candidate;
                                }
                            }
                        }
                        if (best != null) {
                            petSpeech.setVoice(best);
                            petSpeechReady = true;
                        }
                    }
                    if (!petSpeechReady) {
                        petSpeechReady = language != TextToSpeech.LANG_MISSING_DATA &&
                                language != TextToSpeech.LANG_NOT_SUPPORTED;
                    }
                    // If Russian voice data is unavailable, still try the device's configured TTS language.
                    if (!petSpeechReady) {
                        int fallbackLanguage = petSpeech.setLanguage(Locale.getDefault());
                        petSpeechReady = fallbackLanguage != TextToSpeech.LANG_MISSING_DATA &&
                                fallbackLanguage != TextToSpeech.LANG_NOT_SUPPORTED;
                    }
                    if (petSpeechReady) {
                        petSpeech.setSpeechRate(0.96f);
                        petSpeech.setPitch(1.08f);
                        petSpeechStatus = "ready";
                        String queued = pendingPetSpeechText;
                        pendingPetSpeechText = null;
                        if (queued != null) speakPetLine(queued);
                    } else {
                        petSpeechStatus = "russian_voice_missing";
                        releasePetSpeech();
                    }
                } catch (Exception error) {
                    petSpeechStatus = "init_error";
                    releasePetSpeech();
                }
            });
        } catch (Exception error) {
            petSpeechInitializing = false;
            petSpeechStatus = "engine_start_error";
            releasePetSpeech();
        }
    }

    private void speakPetLine(String line) {
        if (line == null || line.trim().isEmpty()) return;
        if (petSpeech == null || !petSpeechReady) {
            pendingPetSpeechText = line;
            initPetSpeech();
            return;
        }
        try {
            android.os.Bundle params = new android.os.Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
            params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
            if (android.os.Build.VERSION.SDK_INT >= 21) {
                int result = petSpeech.speak(line, TextToSpeech.QUEUE_FLUSH, params,
                        "blood-pet-" + System.currentTimeMillis());
                if (result == TextToSpeech.ERROR) {
                    petSpeechStatus = "speak_error";
                    releasePetSpeech();
                    pendingPetSpeechText = line;
                }
            } else {
                java.util.HashMap<String, String> legacyParams = new java.util.HashMap<>();
                legacyParams.put(TextToSpeech.Engine.KEY_PARAM_VOLUME, "1.0");
                legacyParams.put(TextToSpeech.Engine.KEY_PARAM_STREAM, String.valueOf(AudioManager.STREAM_MUSIC));
                petSpeech.speak(line, TextToSpeech.QUEUE_FLUSH, legacyParams);
            }
        } catch (Exception error) {
            petSpeechStatus = "speak_error";
            releasePetSpeech();
            pendingPetSpeechText = line;
        }
    }
    private boolean hasValidatedInternetConnection() {
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) return false;
            Network active = manager.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities capabilities = manager.getNetworkCapabilities(active);
            return capabilities != null
                    && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Exception ignored) {
            return false;
        }
    }

    private void resetHikariRecognizer() {
        SpeechRecognizer old = hikariRecognizer;
        hikariRecognizer = null;
        hikariUsingOnDeviceRecognition = false;
        if (old != null) {
            try { old.cancel(); } catch (Exception ignored) {}
            try { old.destroy(); } catch (Exception ignored) {}
        }
    }

    private void notifyHikariVoice(String state, String text) {
        if (web == null) return;
        String script = "window.HikariVoiceInput&&window.HikariVoiceInput.onNativeResult("
                + org.json.JSONObject.quote(state) + ","
                + org.json.JSONObject.quote(text == null ? "" : text) + ")";
        web.post(() -> { if (web != null) web.evaluateJavascript(script, null); });
    }

    private void startHikariRecognition() {
        runOnUiThread(this::startHikariRecognitionNow);
    }

    private void startHikariRecognitionNow() { startHikariRecognitionNow(false); }

    private void startHikariRecognitionNow(boolean onDeviceOnly) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingHikariRecognition = true;
            notifyHikariVoice("permission", "Нужно разрешить доступ к микрофону.");
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, AUDIO_PERMISSION_REQUEST);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            notifyHikariVoice("error", "На устройстве не найден сервис распознавания речи. Установи или включи системный сервис голосового ввода Android.");
            return;
        }
        try {
            if (hikariRecognizer != null) {
                try { hikariRecognizer.destroy(); } catch (Exception ignored) {}
                hikariRecognizer = null;
            }
            if (onDeviceOnly) {
                if (android.os.Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
                    notifyHikariVoice("error", "Офлайн-распознавание недоступно. Проверь системный сервис речи Android и русский языковой пакет.");
                    return;
                }
                hikariRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
                hikariUsingOnDeviceRecognition = true;
            } else {
                hikariRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
                hikariUsingOnDeviceRecognition = false;
            }
            final String[] lastPartialText = {""};
            final long[] lastLevelNotifyAt = {0L};
            hikariRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) { notifyHikariVoice("listening", ""); }
                @Override public void onBeginningOfSpeech() { notifyHikariVoice("listening", ""); }
                @Override public void onRmsChanged(float rmsdB) {
                    long now = System.currentTimeMillis();
                    if (rmsdB > -1.0f && now - lastLevelNotifyAt[0] >= 500L) {
                        lastLevelNotifyAt[0] = now;
                        notifyHikariVoice("level", "Микрофон активен — звук поступает.");
                    }
                }
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() { notifyHikariVoice("processing", ""); }
                @Override public void onError(int error) {
                    if (!lastPartialText[0].trim().isEmpty()) {
                        notifyHikariVoice("result", lastPartialText[0].trim());
                        return;
                    }
                    if (!hikariUsingOnDeviceRecognition && (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT)
                            && android.os.Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(MainActivity.this)) {
                        notifyHikariVoice("processing", "Сеть распознавания недоступна — пробую офлайн-режим…");
                        startHikariRecognitionNow(true);
                        return;
                    }
                    String message;
                    switch (error) {
                        case SpeechRecognizer.ERROR_AUDIO: message = "Ошибка аудиовхода. Проверь микрофон."; break;
                        case SpeechRecognizer.ERROR_CLIENT: message = "Голосовой ввод остановлен."; break;
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: message = "Нет разрешения на микрофон."; break;
                        case SpeechRecognizer.ERROR_NETWORK:
                        case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: message = "Сервис распознавания речи не смог подключиться к сети."; break;
                        case SpeechRecognizer.ERROR_NO_MATCH:
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: message = "Я не расслышала речь. Нажми микрофон и попробуй ещё раз."; break;
                        case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: message = "Распознавание уже выполняется. Подожди секунду."; break;
                        default: message = "Не удалось распознать речь. Попробуй ещё раз.";
                    }
                    notifyHikariVoice("error", message);
                }
                @Override public void onResults(Bundle results) {
                    java.util.ArrayList<String> matches = results == null ? null
                            : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    String recognized = matches != null && !matches.isEmpty() ? matches.get(0) : "";
                    if (recognized.trim().isEmpty()) recognized = lastPartialText[0];
                    notifyHikariVoice("result", recognized.trim());
                }
                @Override public void onPartialResults(Bundle partialResults) {
                    java.util.ArrayList<String> partial = partialResults == null ? null
                            : partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    String liveText = partial != null && !partial.isEmpty() ? partial.get(0) : "";
                    if (!liveText.isEmpty()) {
                        lastPartialText[0] = liveText;
                        notifyHikariVoice("partial", liveText);
                    }
                }
                @Override public void onEvent(int eventType, Bundle params) {}
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU");
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ru-RU");
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false);
            intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false);
            // Используем штатный Android endpointer: он сам завершает фразу после тишины.
            // Не задаём короткие кастомные silence-таймауты — часть сервисов их игнорирует или режет речь.
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            hikariRecognizer.startListening(intent);
        } catch (Exception error) {
            notifyHikariVoice("error", "Не удалось запустить распознавание речи Android.");
        }
    }

    private void stopHikariRecognition() {
        runOnUiThread(() -> {
            if (hikariRecognizer != null) {
                try { hikariRecognizer.cancel(); } catch (Exception ignored) {}
            }
            notifyHikariVoice("stopped", "Прослушивание остановлено.");
        });
    }

    private void setGameImmersiveMode(boolean enabled) {
        View decor = getWindow().getDecorView();
        if (enabled) {
            if (!gameImmersiveMode) {
                previousSystemUiVisibility = decor.getSystemUiVisibility();
                previousRequestedOrientation = getRequestedOrientation();
            }
            gameImmersiveMode = true;
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
            int flags = View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            decor.setSystemUiVisibility(flags);
        } else {
            gameImmersiveMode = false;
            decor.setSystemUiVisibility(previousSystemUiVisibility >= 0
                    ? previousSystemUiVisibility : View.SYSTEM_UI_FLAG_VISIBLE);
            setRequestedOrientation(previousRequestedOrientation >= 0
                    ? previousRequestedOrientation : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        }
    }

    @Override public void onBackPressed() {
        if (gameImmersiveMode) {
            setGameImmersiveMode(false);
            if (web != null) web.evaluateJavascript(
                    "window.BloodChaosExitFullscreen && window.BloodChaosExitFullscreen()", null);
            return;
        }
        super.onBackPressed();
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        initPetSpeech();
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(8,10,17));
        getWindow().setNavigationBarColor(android.graphics.Color.rgb(8,10,17));
        downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        pendingDownloadId = getPreferences(MODE_PRIVATE).getLong(UPDATE_DOWNLOAD_PREF, -1L);
        if (pendingDownloadId != -1L && downloadManager != null) {
            try (Cursor cursor = downloadManager.query(new DownloadManager.Query().setFilterById(pendingDownloadId))) {
                if (cursor == null || !cursor.moveToFirst()) {
                    pendingDownloadId = -1L;
                    savePendingDownloadId();
                } else {
                    int savedStatus = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    // Older builds could start APK downloads automatically. Cancel unfinished
                    // legacy jobs on upgrade; only a completed APK is retained for user review.
                    if (savedStatus != DownloadManager.STATUS_SUCCESSFUL) {
                        try { downloadManager.remove(pendingDownloadId); } catch (Exception ignored) { }
                        pendingDownloadId = -1L;
                        savePendingDownloadId();
                    }
                }
            } catch (Exception ignored) {
                pendingDownloadId = -1L;
                savePendingDownloadId();
            }
        }

        // Never leave an old cluster DNS tunnel running when the user reopens the app.
        stopService(new Intent(this, FilterVpnService.class));

        web = new WebView(this);
        web.setBackgroundColor(android.graphics.Color.rgb(8,10,17));
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Keep HTTPS video streams and the Supabase feed network-enabled in the WebView.
        s.setBlockNetworkLoads(false);
        s.setLoadsImagesAutomatically(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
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
        // The WebView updater owns discovery and presentation so errors and available versions are visible on the first screen.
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
                // Stop the service directly: do not start a fresh VPN service just
                // to deliver ACTION_STOP. onDestroy closes the tunnel immediately.
                stopService(new Intent(MainActivity.this, FilterVpnService.class));
                notifyWeb("stopped", "VPN-фильтр выключен. Все 6 кластеров доступны; обычное подключение восстановлено.");
            });
        }
        @JavascriptInterface public String appName() { return "BLOODCHAOS"; }
        @JavascriptInterface public void setGameFullscreen(boolean enabled) {
            runOnUiThread(() -> setGameImmersiveMode(enabled));
        }
        @JavascriptInterface public int appVersionCode() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public String appVersionName() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public void openUrl(String url) {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "Не удалось открыть ссылку", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void checkClusterPings() {
            new Thread(() -> {
                String[][] hosts = {
                    {"login0.tanksblitz.ru", "20016"}, {"login1.tanksblitz.ru", "20016"},
                    {"login2.tanksblitz.ru", "20016"}, {"login3.tanksblitz.ru", "20016"},
                    {"login4.tanksblitz.ru", "20016"}, {"login5.tanksblitz.ru", "20016"}
                };
                org.json.JSONArray results = new org.json.JSONArray();
                for (int index = 0; index < hosts.length; index++) {
                    org.json.JSONObject item = new org.json.JSONObject();
                    try {
                        long started = android.os.SystemClock.elapsedRealtime();
                        InetAddress[] addresses = InetAddress.getAllByName(hosts[index][0]);
                        if (addresses.length == 0) throw new IOException("DNS не вернул адрес");
                        boolean connected = false;
                        long elapsed = -1L;
                        for (InetAddress address : addresses) {
                            try (Socket socket = new Socket()) {
                                socket.connect(new InetSocketAddress(address, Integer.parseInt(hosts[index][1])), 1600);
                                elapsed = android.os.SystemClock.elapsedRealtime() - started;
                                connected = true;
                                break;
                            } catch (IOException ignored) { }
                        }
                        item.put("id", index);
                        item.put("ok", connected);
                        item.put("ping", connected ? elapsed : org.json.JSONObject.NULL);
                    } catch (Exception e) {
                        try { item.put("id", index); item.put("ok", false); item.put("ping", org.json.JSONObject.NULL); } catch (Exception ignored) { }
                    }
                    results.put(item);
                }
                final String payload = results.toString();
                if (web != null) web.post(() -> web.evaluateJavascript(
                        "window.BloodChaosClusterPings && window.BloodChaosClusterPings(" + org.json.JSONObject.quote(payload) + ")", null));
            }, "BloodChaos-ClusterPing").start();
        }
        @JavascriptInterface public void checkForUpdates() {
            new Thread(() -> {
                String manifest = "";
                StringBuilder errors = new StringBuilder();
                String[] sources = new String[] {
                    "https://raw.githubusercontent.com/stevenquestore-lgtm/order/main/bloodchaos-ban/latest.json",
                    "https://cdn.jsdelivr.net/gh/stevenquestore-lgtm/order@main/bloodchaos-ban/latest.json",
                    "https://api.github.com/repos/stevenquestore-lgtm/order/contents/bloodchaos-ban/latest.json?ref=main"
                };
                for (String source : sources) {
                    try {
                        manifest = fetchUpdateManifestSource(source);
                        if (manifest != null && !manifest.trim().isEmpty()) break;
                    } catch (Exception e) {
                        if (errors.length() > 0) errors.append(" | ");
                        errors.append(source.contains("raw.githubusercontent.com") ? "GitHub Raw: "
                                : source.contains("cdn.jsdelivr.net") ? "jsDelivr: " : "GitHub API: ");
                        errors.append(e.getClass().getSimpleName());
                        if (e.getMessage() != null) errors.append(" — ").append(e.getMessage());
                    }
                }
                final String result = manifest == null ? "" : manifest;
                final String failure = result.isEmpty()
                        ? (errors.length() > 0 ? errors.toString() : "Сервер не вернул манифест обновления")
                        : "";
                if (web != null) web.post(() -> web.evaluateJavascript(
                        "window.BloodChaosReceiveUpdateManifest && window.BloodChaosReceiveUpdateManifest("
                                + org.json.JSONObject.quote(result) + ","
                                + org.json.JSONObject.quote(failure) + ")", null));
            }, "bloodchaos-update-check").start();
        }
        @JavascriptInterface public void downloadUpdate(String url) {
            updateStartRequested = true;
            runOnUiThread(() -> { try { beginUpdateDownload(url, false); } finally { updateStartRequested = false; } });
        }
        @JavascriptInterface public void forceRetryUpdateDownload(String url) {
            updateStartRequested = true;
            runOnUiThread(() -> { try { beginUpdateDownload(url, true); } finally { updateStartRequested = false; } });
        }
        @JavascriptInterface public void openDownloadedUpdate() {
            runOnUiThread(() -> {
                if (pendingInstallUri == null && pendingDownloadId != -1L && downloadManager != null) {
                    pendingInstallUri = downloadManager.getUriForDownloadedFile(pendingDownloadId);
                }
                MainActivity.this.installDownloadedUpdate();
            });
        }
        @JavascriptInterface public String updateDownloadState() {
            org.json.JSONObject state = new org.json.JSONObject();
            try {
                if (downloadManager == null) {
                    state.put("state", "error");
                    state.put("message", "Системный загрузчик Android недоступен");
                    return state.toString();
                }
                if (pendingDownloadId == -1L) {
                    state.put("state", updateStartRequested ? "starting" : "idle");
                    return state.toString();
                }
                try (Cursor cursor = downloadManager.query(new DownloadManager.Query().setFilterById(pendingDownloadId))) {
                    if (cursor == null || !cursor.moveToFirst()) {
                        if (!updateStartRequested) {
                            pendingDownloadId = -1L;
                            savePendingDownloadId();
                        }
                        state.put("state", updateStartRequested ? "starting" : "idle");
                        return state.toString();
                    }
                    int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    long downloaded = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    long total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                    if (status == DownloadManager.STATUS_SUCCESSFUL) state.put("state", "downloaded");
                    else if (status == DownloadManager.STATUS_PAUSED) {
                        int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                        state.put("state", "paused");
                        state.put("reason", reason);
                        state.put("message", downloadPauseReason(reason));
                        // Paused can be temporary. Preserve the DownloadManager job and its ID.
                    } else if (status == DownloadManager.STATUS_FAILED) {
                        int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                        state.put("state", "error");
                        state.put("reason", reason);
                        state.put("message", "Android остановил загрузку (код " + reason + "). Проверь интернет и свободное место, затем нажми «ОБНОВИТЬ».");
                        long failedId = pendingDownloadId;
                        pendingDownloadId = -1L;
                        pendingInstallUri = null;
                        savePendingDownloadId();
                        try { downloadManager.remove(failedId); } catch (Exception ignored) {}
                    } else state.put("state", "downloading");
                    state.put("downloaded", downloaded);
                    state.put("total", total);
                    state.put("percent", total > 0 ? Math.max(0, Math.min(100, (int) (downloaded * 100L / total))) : -1);
                }
            } catch (Exception e) {
                try { state.put("state", "error"); state.put("message", e.getMessage()); } catch (Exception ignored) {}
            }
            return state.toString();
        }
        @JavascriptInterface public void playIntroMusic(String style) {
            runOnUiThread(() -> playNativeIntro(style));
        }
        @JavascriptInterface public void playFireworkSound() {
            runOnUiThread(MainActivity.this::playNativeFirework);
        }
        @JavascriptInterface public void playUpdateAlertSound() {
            runOnUiThread(MainActivity.this::playNativeTankShot);
        }
        @JavascriptInterface public void speak(String text) {
            if (text == null) return;
            final String line = text.length() > 220 ? text.substring(0, 220) : text;
            runOnUiThread(() -> speakPetLine(line));
        }
        @JavascriptInterface public String petSpeechStatus() {
            if (petSpeechReady) return petSpeechStatus;
            if (petSpeechInitializing) return "initializing";
            return petSpeechStatus;
        }
        @JavascriptInterface public long petSpeechLastStartedAt() { return petSpeechLastStartedAt; }
        @JavascriptInterface public void stopSpeech() {
            runOnUiThread(() -> { if (petSpeech != null) petSpeech.stop(); });
        }
        @JavascriptInterface public void setGameOrientation(boolean landscape) {
            runOnUiThread(() -> applyGameOrientation(landscape));
        }
        @JavascriptInterface public void startVoiceRecognition() { startHikariRecognition(); }
        @JavascriptInterface public void stopVoiceRecognition() { stopHikariRecognition(); }
    }

    private void playNativeIntro(String style) {
        stopTrack(introAudioTrack);
        final String selected = style == null ? "winter" : style;
        new Thread(() -> {
            final int rate = 22050;
            final int count = rate * 7;
            double[] notes;
            double[][] chords;
            if ("winter".equals(selected)) {
                notes = new double[]{523.25,659.25,783.99,659.25,587.33,659.25,523.25,392,440,523.25,587.33,523.25,440,392};
            } else if ("bells".equals(selected)) {
                notes = new double[]{659.25,783.99,880,783.99,659.25,587.33,659.25,783.99,880,1046.5,880,783.99,659.25,587.33};
            } else if ("aurora".equals(selected)) {
                notes = new double[]{392,493.88,587.33,659.25,587.33,493.88,440,392,523.25,659.25,783.99,659.25,523.25,493.88};
            } else if ("clair".equals(selected)) {
                notes = new double[]{392,440,493.88,587.33,659.25,587.33,493.88,440,392,329.63,392,440,493.88,523.25};
            } else if ("moonlight".equals(selected)) {
                notes = new double[]{277.18,329.63,369.99,415.3,369.99,329.63,277.18,246.94,277.18,329.63,369.99,415.3,369.99,329.63};
            } else if ("fur_elise".equals(selected)) {
                notes = new double[]{659.25,622.25,659.25,622.25,659.25,494,587.33,523.25,440,261.63,329.63,440,494,329.63};
            } else if ("canon".equals(selected)) {
                notes = new double[]{392,370,392,330,349.23,330,349.23,293.66,329.63,293.66,329.63,246.94,261.63,246.94};
            } else if ("gymnopedie".equals(selected)) {
                notes = new double[]{392,493.88,587.33,493.88,392,329.63,392,493.88,587.33,493.88,392,329.63,349.23,440};
            } else if ("swan".equals(selected)) {
                notes = new double[]{659.25,783.99,880,987.77,880,783.99,659.25,587.33,659.25,783.99,880,783.99,659.25,587.33};
            } else if ("sugar".equals(selected)) {
                notes = new double[]{783.99,880,987.77,1174.66,987.77,880,783.99,698.46,783.99,880,987.77,880,783.99,698.46};
            } else if ("ave".equals(selected)) {
                notes = new double[]{523.25,587.33,659.25,698.46,783.99,698.46,659.25,587.33,523.25,493.88,523.25,587.33,659.25,587.33};
            } else if ("nocturne".equals(selected)) {
                notes = new double[]{523.25,622.25,698.46,783.99,698.46,622.25,587.33,523.25,466.16,523.25,587.33,622.25,698.46,622.25};
            } else if ("prelude".equals(selected)) {
                notes = new double[]{392,493.88,587.33,659.25,587.33,493.88,392,329.63,392,493.88,587.33,659.25,587.33,493.88};
            } else if ("greensleeves".equals(selected)) {
                notes = new double[]{392,466.16,523.25,587.33,659.25,587.33,523.25,466.16,392,349.23,392,466.16,523.25,466.16};
            } else if ("turkish".equals(selected)) {
                notes = new double[]{659.25,783.99,880,1046.5,880,783.99,659.25,587.33,698.46,880,1046.5,1174.66,1046.5,880};
            } else { notes = new double[]{523.25,659.25,783.99,659.25,587.33,659.25,523.25,392,440,523.25,587.33,523.25,440,392}; }
            chords = new double[][]{{261.63,329.63,392},{220,261.63,329.63},{196,246.94,293.66},{220,277.18,329.63}};
            short[] pcm = new short[count];
            for (int i = 0; i < count; i++) {
                double t = i / (double) rate;
                int chordIndex = Math.min(3, (int) (t / 1.75));
                double sample = 0;
                for (double hz : chords[chordIndex]) sample += Math.sin(2 * Math.PI * hz * t) * 0.035;
                int noteIndex = (int) ((t - 0.18) / 0.445);
                if (noteIndex >= 0 && noteIndex < notes.length) {
                    double local = (t - 0.18) - noteIndex * 0.445;
                    double envelope = Math.min(1.0, local / 0.035) * Math.exp(-local * 5.2);
                    sample += Math.sin(2 * Math.PI * notes[noteIndex] * t) * envelope * 0.19;
                    if (!"aurora".equals(selected)) sample += Math.sin(2 * Math.PI * notes[noteIndex] * 2.01 * t) * envelope * 0.045;
                }
                double fade = Math.min(1.0, t / 0.65) * Math.min(1.0, (7.0 - t) / 0.9);
                sample *= fade * 0.72;
                pcm[i] = (short) (Math.max(-1, Math.min(1, sample)) * 32767);
            }
            playPcm(pcm, true);
        }, "BLOODCHAOS-Intro-Music").start();
    }

    private void playNativeTankShot() {
        stopTrack(effectAudioTrack);
        new Thread(() -> {
            final int rate = 22050;
            final int count = (int) (rate * 0.95);
            short[] pcm = new short[count];
            java.util.Random random = new java.util.Random();
            for (int i = 0; i < count; i++) {
                double t = i / (double) rate;
                double attack = Math.min(1.0, t / 0.012);
                double low = Math.sin(2 * Math.PI * (82 - 34 * Math.min(1.0, t / 0.8)) * t)
                        * Math.exp(-t * 3.8) * 0.72;
                double crack = (random.nextDouble() * 2 - 1) * Math.exp(-t * 24) * 0.32;
                double tail = Math.sin(2 * Math.PI * 43 * t) * Math.exp(-t * 5.2) * 0.28;
                double sample = (low + crack + tail) * attack * 0.68;
                pcm[i] = (short) (Math.max(-1, Math.min(1, sample)) * 32767);
            }
            playPcm(pcm, false);
        }, "BLOODCHAOS-Tank-Update-Alert").start();
    }

    private void playNativeFirework() {
        stopTrack(effectAudioTrack);
        new Thread(() -> {
            final int rate = 22050;
            final int count = (int) (rate * 1.75);
            short[] pcm = new short[count];
            java.util.Random random = new java.util.Random();
            final double[] bursts = {0.05, 0.62, 1.18};
            for (int i = 0; i < count; i++) {
                double t = i / (double) rate;
                double sample = 0.0;
                for (int b = 0; b < bursts.length; b++) {
                    double local = t - bursts[b];
                    if (local < 0) continue;
                    double decay = Math.exp(-local * (b == 0 ? 3.8 : 4.8));
                    double boom = Math.sin(2 * Math.PI * (118 - 66 * Math.min(1.0, local / 0.48)) * local)
                            * Math.exp(-local * 5.2) * 0.34;
                    double crackle = (random.nextDouble() * 2 - 1) * Math.exp(-local * 7.2) * 0.17;
                    double sparkle = Math.sin(2 * Math.PI * (720 + 430 * Math.sin(local * 17 + b)) * local)
                            * Math.exp(-local * 5.8) * 0.045;
                    sample += (boom + crackle + sparkle) * decay;
                }
                pcm[i] = (short) (Math.max(-1, Math.min(1, sample * 0.72)) * 32767);
            }
            playPcm(pcm, false);
        }, "BLOODCHAOS-Firework-Sound").start();
    }

    private void playPcm(short[] pcm, boolean intro) {
        AudioTrack track = null;
        try {
            track = new AudioTrack(AudioManager.STREAM_MUSIC, 22050, AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, pcm.length * 2, AudioTrack.MODE_STATIC);
            if (track.getState() != AudioTrack.STATE_INITIALIZED) {
                track.release();
                return;
            }
            if (intro) introAudioTrack = track; else effectAudioTrack = track;
            track.setVolume(0.72f);
            track.write(pcm, 0, pcm.length);
            track.play();
            while (track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING &&
                    track.getPlaybackHeadPosition() < pcm.length) {
                Thread.sleep(80);
            }
        } catch (Exception ignored) {
        } finally {
            if (track != null) {
                try { track.stop(); } catch (Exception ignored) {}
                try { track.release(); } catch (Exception ignored) {}
            }
            if (intro && introAudioTrack == track) introAudioTrack = null;
            if (!intro && effectAudioTrack == track) effectAudioTrack = null;
        }
    }

    private void stopTrack(AudioTrack track) {
        if (track == null) return;
        try { track.pause(); track.flush(); track.stop(); } catch (Exception ignored) {}
        try { track.release(); } catch (Exception ignored) {}
    }

    private String downloadPauseReason(int reason) {
        switch (reason) {
            case DownloadManager.PAUSED_WAITING_TO_RETRY:
                return "Android ждёт повторной попытки соединения (код " + reason + "). Ссылка и манифест проверены; повторная загрузка будет создана заново.";
            case DownloadManager.PAUSED_WAITING_FOR_NETWORK:
                return "Android не видит подходящую сеть или интернет";
            case DownloadManager.PAUSED_QUEUED_FOR_WIFI:
                return "Android ожидает Wi-Fi для загрузки";
            case DownloadManager.PAUSED_UNKNOWN:
            default:
                return "Android приостановил загрузку (причина " + reason + ")";
        }
    }

    private void beginUpdateDownload(String url, boolean forceRetry) {
        if (downloadManager == null) {
            notifyUpdateStatus("Не удалось запустить системный загрузчик Android");
            Toast.makeText(this, "Системный загрузчик Android недоступен", Toast.LENGTH_LONG).show();
            return;
        }
        if (url == null || !url.startsWith(RELEASE_DOWNLOAD_PREFIX) || !url.endsWith(".apk")) {
            Toast.makeText(this, "Недопустимая ссылка обновления", Toast.LENGTH_LONG).show();
            return;
        }
        // Recover stale DownloadManager entries left by interrupted upgrades in older app builds.
        if (pendingDownloadId != -1L) {
            boolean canStartNewDownload = forceRetry;
            try (Cursor cursor = downloadManager.query(new DownloadManager.Query().setFilterById(pendingDownloadId))) {
                if (forceRetry) {
                    // A user-requested retry also clears a DownloadManager job that is stuck in RUNNING.
                    canStartNewDownload = true;
                } else
                if (cursor == null || !cursor.moveToFirst()) {
                    canStartNewDownload = true;
                } else {
                    int existingStatus = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    if (existingStatus == DownloadManager.STATUS_SUCCESSFUL) {
                        pendingInstallUri = downloadManager.getUriForDownloadedFile(pendingDownloadId);
                        installDownloadedUpdate();
                        return;
                    }
                    if (existingStatus == DownloadManager.STATUS_FAILED) {
                        canStartNewDownload = true;
                    } else if (existingStatus == DownloadManager.STATUS_PAUSED && forceRetry) {
                        canStartNewDownload = true;
                    } else if (existingStatus == DownloadManager.STATUS_PAUSED) {
                        int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                        notifyUpdateStatus(downloadPauseReason(reason));
                        return;
                    } else {
                        Toast.makeText(this, "Загрузка уже идёт. Она будет продолжена без создания второй копии.", Toast.LENGTH_LONG).show();
                        notifyUpdateStatus("Загрузка уже выполняется. Продолжаем существующую задачу Android.");
                        return;
                    }
                }
            } catch (Exception ignored) {
                canStartNewDownload = true;
            }
            if (canStartNewDownload) {
                try { downloadManager.remove(pendingDownloadId); } catch (Exception ignored) {}
                pendingDownloadId = -1L;
                pendingInstallUri = null;
                savePendingDownloadId();
            }
        }
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("BLOODCHAOS — обновление");
            request.setDescription("Загрузка новой версии приложения");
            request.setMimeType("application/vnd.android.package-archive");
            // GitHub Release assets are served through a redirect to object storage.
            // Send an explicit client identity and binary accept header so Android's
            // DownloadManager negotiates the APK response consistently across redirects.
            request.addRequestHeader("User-Agent", "BLOODCHAOS-Android-Updater/1.7");
            request.addRequestHeader("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(true);
            request.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI | DownloadManager.Request.NETWORK_MOBILE);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS,
                    "BLOODCHAOS-update-" + System.currentTimeMillis() + ".apk");
            pendingDownloadId = downloadManager.enqueue(request);
            savePendingDownloadId();
            Toast.makeText(this, "Обновление загружается. Прогресс виден в приложении и уведомлениях.", Toast.LENGTH_LONG).show();
            notifyUpdateStatus("Загрузка APK началась. Если она остановится, повторная попытка перезапустит зависшую загрузку.");
        } catch (Exception e) {
            pendingDownloadId = -1L;
            savePendingDownloadId();
            Toast.makeText(this, "Не удалось начать загрузку: " + e.getMessage(), Toast.LENGTH_LONG).show();
            notifyUpdateStatus("Не удалось начать загрузку");
        }
    }

    private String fetchUpdateManifestSource(String source) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(source).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept",
                    source.contains("api.github.com")
                            ? "application/vnd.github.raw+json"
                            : "application/json");
            connection.setRequestProperty("Cache-Control", "no-cache");
            connection.setRequestProperty("User-Agent", "BLOODCHAOS-Android-Updater");
            int code = connection.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                throw new IOException("HTTP " + code);
            }
            StringBuilder body = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(connection.getInputStream(), "UTF-8"))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            String json = body.toString();
            org.json.JSONObject manifest = new org.json.JSONObject(json);
            String versionName = manifest.optString("versionName", "").trim();
            int versionCode = manifest.optInt("versionCode", 0);
            String apkUrl = manifest.optString("apkUrl", "");
            if (versionName.isEmpty() || versionCode <= 0
                    || !apkUrl.startsWith(RELEASE_DOWNLOAD_PREFIX) || !apkUrl.endsWith(".apk")) {
                throw new IOException("Некорректный манифест обновления");
            }
            return json;
        } finally {
            if (connection != null) connection.disconnect();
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
            // Use the dedicated package-install action and explicitly grant the
            // installer access to the DownloadManager content URI. ClipData is
            // required by some Android builds to propagate URI permissions.
            Intent install = new Intent(Intent.ACTION_INSTALL_PACKAGE);
            install.setDataAndType(pendingInstallUri, "application/vnd.android.package-archive");
            install.setClipData(ClipData.newRawUri("BLOODCHAOS update", pendingInstallUri));
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            install.putExtra(Intent.EXTRA_RETURN_RESULT, true);
            startActivity(install);
            pendingDownloadId = -1L;
            savePendingDownloadId();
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

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == AUDIO_PERMISSION_REQUEST && pendingHikariRecognition) {
            pendingHikariRecognition = false;
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startHikariRecognitionNow();
            } else {
                notifyHikariVoice("error", "Доступ к микрофону не разрешён. Разреши его в настройках приложения.");
            }
        }
    }

    @Override protected void onPause() {
        if (web != null) {
            // Stop Tik Blood requests and media before Android backgrounds the WebView.
            web.evaluateJavascript("if(window.BCTikBloodCleanup){window.BCTikBloodCleanup();}", null);
            web.onPause();
            web.pauseTimers();
        }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
            web.evaluateJavascript("if(window.BCTikBloodResume){window.BCTikBloodResume();}", null);
        }
        // Recreate the Android speech service after returning from a network outage
        // or after reopening the app, so a stale recognizer session is not reused.
        resetHikariRecognizer();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            try { web.evaluateJavascript("if(window.BCTikBloodCleanup){window.BCTikBloodCleanup();}", null); } catch (Exception ignored) {}
            try { web.stopLoading(); } catch (Exception ignored) {}
            try { web.removeAllViews(); web.destroy(); } catch (Exception ignored) {}
            web = null;
        }
        try { unregisterReceiver(statusReceiver); } catch (Exception ignored) {}
        try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) {}
        stopTrack(introAudioTrack); stopTrack(effectAudioTrack);
        if (hikariRecognizer != null) { try { hikariRecognizer.destroy(); } catch (Exception ignored) {} hikariRecognizer = null; }
        if (petSpeech != null) { petSpeech.stop(); petSpeech.shutdown(); petSpeech = null; petSpeechReady = false; }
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
