package com.bloodchaos.ban;

import android.app.Activity;
import android.app.AlertDialog;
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
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.content.ActivityNotFoundException;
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
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import android.speech.tts.TextToSpeech;

public class MainActivity extends Activity {
    private static final int VPN_REQUEST = 41;
    private static final int INSTALL_PERMISSION_REQUEST = 42;
    private static final int BLASTAR_REQUEST = 61;
    private boolean blastarActive = false;
    private String activeBlastarSessionId = "";
    private static final String RELEASE_DOWNLOAD_PREFIX = "https://github.com/stevenquestore-lgtm/order/releases/download/";
    private static final String RELEASE_ASSET_API_PREFIX = "https://api.github.com/repos/stevenquestore-lgtm/order/releases/assets/";
    private static final String RELEASE_LATEST_DOWNLOAD_PREFIX = "https://github.com/stevenquestore-lgtm/order/releases/latest/download/";
    private final Handler updateHandler = new Handler(Looper.getMainLooper());
    private final ArrayList<String> updateUrls = new ArrayList<>();
    private int updateUrlIndex = 0;
    private int updateAttemptCount = 0;
    private String expectedUpdateSha256 = "";
    private long expectedUpdateSize = -1L;
    private volatile boolean updateVerifying = false;
    private volatile boolean pendingDownloadVerified = false;
    private static final String UPDATE_SHA_PREF = "pending_update_sha256";
    private static final String UPDATE_SIZE_PREF = "pending_update_size";
    private static final String UPDATE_URLS_PREF = "pending_update_urls";
    private static final String UPDATE_ATTEMPTS_PREF = "pending_update_attempts";
    private String pendingMode = "CUSTOM";
    private String pendingBlocked = "";
    private boolean filterStartPending = false;
    private boolean clusterFilterStarted = false;
    private boolean clusterBanResetDone = false;
    private final Object clusterBanResetLock = new Object();
    private WebView web;
    private volatile String pendingAuthCallbackUrl;
    private volatile boolean webPageReady = false;
    private static final int WEB_FILE_CHOOSER_REQUEST = 71;
    private ValueCallback<Uri[]> pendingWebFileChooser;
    private ConnectivityManager.NetworkCallback networkCallback;
    private volatile Boolean lastDispatchedInternetAvailable = null;
    private volatile Boolean lastDefaultNetworkBlocked = null;
    private volatile boolean musicPackDownloading = false;
    private volatile long musicPackDownloadedBytes = 0L;
    private volatile long musicPackTotalBytes = 0L;
    private volatile String musicPackError = "";
    private volatile String musicPackRequestedSha256 = "";
    private volatile boolean musicPackStartedByTikBlood = false;
    private volatile boolean musicPackCancelRequested = false;
    private volatile boolean musicPackPauseRequested = false;
    private volatile HttpURLConnection musicPackConnection;
    private final Object musicPackDownloadLock = new Object();
    private boolean gameImmersiveMode = false;
    private int previousSystemUiVisibility = -1;
    private int previousRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
    private DownloadManager downloadManager;
    private long pendingDownloadId = -1L;
    private volatile boolean updateStartRequested = false;
    private Uri pendingInstallUri;
    private static final String UPDATE_DOWNLOAD_PREF = "pending_update_download_id";
    private void savePendingDownloadId() {
        getPreferences(MODE_PRIVATE).edit()
                .putLong(UPDATE_DOWNLOAD_PREF, pendingDownloadId)
                .putBoolean("update_download_manual", pendingDownloadId != -1L)
                .apply();
    }
    private void saveUpdateMetadata() {
        org.json.JSONArray urls = new org.json.JSONArray();
        for (String url : updateUrls) urls.put(url);
        getPreferences(MODE_PRIVATE).edit()
                .putString(UPDATE_SHA_PREF, expectedUpdateSha256)
                .putLong(UPDATE_SIZE_PREF, expectedUpdateSize)
                .putString(UPDATE_URLS_PREF, urls.toString())
                .putInt(UPDATE_ATTEMPTS_PREF, updateAttemptCount)
                .apply();
    }
    private void loadUpdateMetadata() {
        android.content.SharedPreferences prefs = getPreferences(MODE_PRIVATE);
        expectedUpdateSha256 = prefs.getString(UPDATE_SHA_PREF, "");
        expectedUpdateSize = prefs.getLong(UPDATE_SIZE_PREF, -1L);
        updateAttemptCount = prefs.getInt(UPDATE_ATTEMPTS_PREF, 0);
        try {
            org.json.JSONArray urls = new org.json.JSONArray(prefs.getString(UPDATE_URLS_PREF, "[]"));
            for (int i = 0; i < urls.length(); i++) {
                String url = urls.optString(i, "");
                if (isAllowedUpdateUrl(url) && !updateUrls.contains(url)) updateUrls.add(url);
            }
        } catch (Exception ignored) { }
    }
    private boolean isAllowedUpdateUrl(String url) {
        if (url == null) return false;
        return (url.startsWith(RELEASE_DOWNLOAD_PREFIX) && url.endsWith(".apk"))
                || (url.startsWith(RELEASE_LATEST_DOWNLOAD_PREFIX) && url.endsWith(".apk"))
                || url.startsWith(RELEASE_ASSET_API_PREFIX);
    }
    private void resetUpdateMetadata(String sha256, long size, ArrayList<String> urls) {
        updateHandler.removeCallbacksAndMessages(null);
        updateUrls.clear();
        if (urls != null) updateUrls.addAll(urls);
        updateUrlIndex = 0;
        updateAttemptCount = 0;
        expectedUpdateSha256 = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
        expectedUpdateSize = size;
        pendingDownloadVerified = false;
        updateVerifying = false;
        saveUpdateMetadata();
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
            String status = intent.getStringExtra("status");
            String detail = intent.getStringExtra("detail");
            if ("denied".equals(status) && detail != null
                    && detail.toLowerCase(Locale.ROOT).contains("vpn")
                    && detail.toLowerCase(Locale.ROOT).contains("активен")) {
                runOnUiThread(() -> showExternalVpnSwitchPrompt());
                return;
            }
            notifyWeb(status, detail);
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
                    String mediaType = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_MEDIA_TYPE));
                    if (mediaType != null && !mediaType.isEmpty()
                            && !(mediaType.toLowerCase(Locale.ROOT).contains("application/vnd.android.package-archive")
                            || mediaType.toLowerCase(Locale.ROOT).contains("application/octet-stream")
                            || mediaType.toLowerCase(Locale.ROOT).contains("application/zip"))) {
                        throw new IOException("Неожиданный Content-Type APK: " + mediaType);
                    }
                    pendingInstallUri = downloadManager.getUriForDownloadedFile(id);
                    if (pendingInstallUri == null) throw new IOException("DownloadManager не вернул URI APK");
                    pendingDownloadVerified = false;
                    updateVerifying = true;
                    notifyUpdateStatus("APK загружен. Проверяем размер, формат и SHA-256…");
                    verifyDownloadedUpdate(id, pendingInstallUri);
                } else if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    String failedUrl = updateUrls.isEmpty() ? "неизвестный URL" : updateUrls.get(Math.min(updateUrlIndex, updateUrls.size() - 1));
                    Log.e("BLOODCHAOS-UPDATER", "Download failed: " + failedUrl + " reason=" + reason);
                    try { downloadManager.remove(id); } catch (Exception ignored) { }
                    pendingDownloadId = -1L;
                    pendingInstallUri = null;
                    pendingDownloadVerified = false;
                    updateVerifying = false;
                    savePendingDownloadId();
                    scheduleUpdateRetry("Сервер не отдал APK (код " + reason + ").");
                }
            } catch (Exception e) {
                Log.e("BLOODCHAOS-UPDATER", "Download completion handling failed", e);
                try { if (downloadManager != null) downloadManager.remove(id); } catch (Exception ignored) { }
                if (id == pendingDownloadId) {
                    pendingDownloadId = -1L;
                    pendingInstallUri = null;
                    pendingDownloadVerified = false;
                    updateVerifying = false;
                    savePendingDownloadId();
                    scheduleUpdateRetry("Ответ загрузчика не прошёл проверку: " + e.getMessage());
                } else {
                    notifyUpdateStatus("Ошибка обработки APK: " + e.getMessage());
                }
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
        resetClusterBanState("activity_exit");
        super.onBackPressed();
    }

    private void handleAuthCallbackIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        String host = data.getHost();
        String path = data.getPath();
        boolean supabaseVerify = "https".equalsIgnoreCase(data.getScheme())
                && host != null && "xqesmgtcxzafhsclwway.supabase.co".equalsIgnoreCase(host)
                && path != null && "/auth/v1/verify".equals(path);
        boolean appCallback = "bloodchaos".equalsIgnoreCase(data.getScheme())
                && host != null && "auth-callback".equalsIgnoreCase(host);
        if (!supabaseVerify && !appCallback) return;
        pendingAuthCallbackUrl = data.toString();
        deliverPendingAuthCallback();
    }

    private void deliverPendingAuthCallback() {
        if (web == null || !webPageReady || pendingAuthCallbackUrl == null) return;
        final String callbackUrl = pendingAuthCallbackUrl;
        pendingAuthCallbackUrl = null;
        web.post(() -> {
            if (web == null) return;
            String script = "window.BloodChaosHandleAuthCallback && window.BloodChaosHandleAuthCallback("
                    + org.json.JSONObject.quote(callbackUrl) + ");";
            web.evaluateJavascript(script, null);
        });
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        // Recover cleanly from a stale cluster-filter service left by an interrupted session.
        resetClusterBanState("startup_recovery");
        initPetSpeech();
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(8,10,17));
        getWindow().setNavigationBarColor(android.graphics.Color.rgb(8,10,17));
        downloadManager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        loadUpdateMetadata();
        pendingDownloadId = getPreferences(MODE_PRIVATE).getLong(UPDATE_DOWNLOAD_PREF, -1L);
        boolean savedManualDownload = getPreferences(MODE_PRIVATE).getBoolean("update_download_manual", false);
        if (pendingDownloadId != -1L && !savedManualDownload && downloadManager != null) {
            // Cancel unfinished downloads created by legacy automatic-update builds.
            // Current manual downloads are explicitly marked when the user presses Download.
            try { downloadManager.remove(pendingDownloadId); } catch (Exception ignored) { }
            pendingDownloadId = -1L;
            savePendingDownloadId();
        }
        if (pendingDownloadId != -1L && downloadManager != null) {
            try (Cursor cursor = downloadManager.query(new DownloadManager.Query().setFilterById(pendingDownloadId))) {
                if (cursor == null || !cursor.moveToFirst()) {
                    pendingDownloadId = -1L;
                    savePendingDownloadId();
                } else {
                    int savedStatus = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    // Keep active/paused DownloadManager jobs across app restarts. Android owns
                    // the transfer and can continue it while BLOODCHAOS is closed or backgrounded.
                    if (savedStatus == DownloadManager.STATUS_FAILED) {
                        try { downloadManager.remove(pendingDownloadId); } catch (Exception ignored) { }
                        pendingDownloadId = -1L;
                        savePendingDownloadId();
                    } else if (savedStatus == DownloadManager.STATUS_SUCCESSFUL) {
                        pendingInstallUri = downloadManager.getUriForDownloadedFile(pendingDownloadId);
                        if (pendingInstallUri != null) {
                            updateVerifying = true;
                            verifyDownloadedUpdate(pendingDownloadId, pendingInstallUri);
                        }
                    }
                }
            } catch (Exception error) {
                Log.e("BLOODCHAOS-UPDATER", "Could not restore pending download", error);
                pendingDownloadId = -1L;
                savePendingDownloadId();
            }
        }

        // Never leave an old cluster DNS tunnel running when the user reopens the app.
        stopService(new Intent(MainActivity.this, FilterVpnService.class));

        web = new WebView(this);
        web.setBackgroundColor(android.graphics.Color.rgb(8,10,17));
        File musicPackDirectory = new File(getFilesDir(), "music-pack");
        File musicPackBackup = new File(getFilesDir(), "music-pack.previous");
        File musicPackStaging = new File(getFilesDir(), "music-pack.installing");
        // Recover safely if Android stopped the process during the atomic pack swap.
        if (!musicPackDirectory.isDirectory() && musicPackBackup.isDirectory()) musicPackBackup.renameTo(musicPackDirectory);
        else if (musicPackDirectory.isDirectory()) deleteMusicPackTree(musicPackBackup);
        deleteMusicPackTree(musicPackStaging);
        if (!musicPackDirectory.exists()) musicPackDirectory.mkdirs();
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .addPathHandler("/music-pack/", new WebViewAssetLoader.InternalStoragePathHandler(this, musicPackDirectory))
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
        // Android's native WebView file chooser returns a user-selected content:// URI for product photos.
        // JavaScript is limited to the trusted bundled app origin; file:// access remains disabled.
        s.setAllowContentAccess(true);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        web.setWebViewClient(new WebViewClientCompat() {
            @Override public void onReceivedError(WebView view, android.webkit.WebResourceRequest request, androidx.webkit.WebResourceErrorCompat error) {
                super.onReceivedError(view, request, error);
                if (request == null || request.getUrl() == null || error == null) return;
                Uri failedUri = request.getUrl();
                if (!"https".equalsIgnoreCase(failedUri.getScheme()) || "appassets.androidplatform.net".equalsIgnoreCase(failedUri.getHost())) return;
                reportWebViewNetworkFailure(error.getErrorCode(), 0, request.isForMainFrame());
            }
            @Override public void onReceivedHttpError(WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceResponse response) {
                super.onReceivedHttpError(view, request, response);
                if (request == null || request.getUrl() == null || response == null) return;
                Uri failedUri = request.getUrl();
                if (!"https".equalsIgnoreCase(failedUri.getScheme()) || "appassets.androidplatform.net".equalsIgnoreCase(failedUri.getHost())) return;
                if (response.getStatusCode() >= 400) reportWebViewNetworkFailure(0, response.getStatusCode(), request.isForMainFrame());
            }
            @Override public void onReceivedSslError(WebView view,
                    android.webkit.SslErrorHandler handler, android.net.http.SslError error) {
                Log.e("BLOODCHAOS-NETWORK", "WebView TLS certificate validation failed: "
                        + (error == null ? "unknown" : error.toString()));
                // Never bypass certificate validation.
                handler.cancel();
                reportWebViewNetworkFailure(-11, 0, true);
            }
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && url.startsWith("https://appassets.androidplatform.net/assets/www/")) {
                    webPageReady = true;
                    deliverPendingAuthCallback();
                }
            }
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, android.webkit.WebResourceRequest request) {
                Uri uri = request.getUrl();
                return assetLoader.shouldInterceptRequest(uri);
            }
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                Uri uri = Uri.parse(url);
                return assetLoader.shouldInterceptRequest(uri);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage message) {
                if (message != null) {
                    Log.e("BLOODCHAOS-JS", message.message()
                            + " source=" + message.sourceId()
                            + " line=" + message.lineNumber()
                            + " level=" + message.messageLevel());
                }
                return true;
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (pendingWebFileChooser != null) pendingWebFileChooser.onReceiveValue(null);
                pendingWebFileChooser = filePathCallback;
                try {
                    Intent picker = fileChooserParams.createIntent();
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    picker.setType("image/*");
                    picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    startActivityForResult(picker, WEB_FILE_CHOOSER_REQUEST);
                    return true;
                } catch (ActivityNotFoundException error) {
                    pendingWebFileChooser = null;
                    filePathCallback.onReceiveValue(null);
                    Toast.makeText(MainActivity.this, "Не найден выборщик изображений", Toast.LENGTH_LONG).show();
                    return false;
                } catch (Exception error) {
                    pendingWebFileChooser = null;
                    filePathCallback.onReceiveValue(null);
                    Log.e("BLOODCHAOS-MARKET", "Could not open product image picker", error);
                    return false;
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "BloodChaos");
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
        handleAuthCallbackIntent(getIntent());
        registerNetworkMonitor();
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

    @Override public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthCallbackIntent(intent);
    }

    private org.json.JSONObject probeHttpsEndpoint(String endpoint) {
        org.json.JSONObject item = new org.json.JSONObject();
        long started = System.currentTimeMillis();
        HttpURLConnection connection = null;
        try {
            // Use Android's default DNS, TLS trust store and system ProxySelector.
            // No hard-coded resolver, custom TrustManager or proxy override is applied.
            connection = (HttpURLConnection) new URL(endpoint).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setUseCaches(false);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Cache-Control", "no-cache");
            int status = connection.getResponseCode();
            item.put("state", status >= 500 ? "http_service_error" : "reachable");
            item.put("httpStatus", status);
        } catch (Exception error) {
            String state = "connection_error";
            if (error instanceof java.net.UnknownHostException) state = "dns_error";
            else if (error instanceof javax.net.ssl.SSLException) state = "tls_error";
            else if (error instanceof java.net.SocketTimeoutException) state = "timeout";
            itemPutSafe(item, "state", state);
            itemPutSafe(item, "errorType", error.getClass().getSimpleName());
            Log.w("BLOODCHAOS-NETWORK", "HTTPS probe " + endpoint + " failed: " + state, error);
        } finally {
            if (connection != null) connection.disconnect();
        }
        itemPutSafe(item, "durationMs", System.currentTimeMillis() - started);
        return item;
    }

    private void itemPutSafe(org.json.JSONObject item, String key, Object value) {
        try { item.put(key, value); } catch (Exception ignored) { }
    }

    private void reportWebViewNetworkFailure(int errorCode, int httpStatus, boolean mainFrame) {
        Log.w("BLOODCHAOS-NETWORK", "WebView external request failed: netCode=" + errorCode + ", httpStatus=" + httpStatus + ", mainFrame=" + mainFrame);
        if (web == null) return;
        String script = "window.dispatchEvent(new CustomEvent('bc:webview-network-error',{detail:{code:" + errorCode
                + ",httpStatus:" + httpStatus + ",mainFrame:" + mainFrame + "}}));";
        web.post(() -> { if (web != null) web.evaluateJavascript(script, null); });
    }

    private org.json.JSONObject currentNetworkStatus() {
        org.json.JSONObject status = new org.json.JSONObject();
        boolean online = false, internet = false, validated = false, vpn = false;
        String transport = "none";
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            Network active = manager == null ? null : manager.getActiveNetwork();
            NetworkCapabilities caps = active == null || manager == null ? null : manager.getNetworkCapabilities(active);
            if (caps != null) {
                android.net.LinkProperties links = manager.getLinkProperties(active);
                if (links != null) {
                    org.json.JSONArray dns = new org.json.JSONArray();
                    for (InetAddress server : links.getDnsServers()) dns.put(server.getHostAddress());
                    status.put("systemDnsServers", dns);
                    android.net.ProxyInfo proxy = links.getHttpProxy();
                    status.put("systemProxyConfigured", proxy != null);
                    if (proxy != null) {
                        status.put("systemProxyHost", proxy.getHost());
                        status.put("systemProxyPort", proxy.getPort());
                        status.put("systemProxyPac", proxy.getPacFileUrl() != null
                                && !Uri.EMPTY.equals(proxy.getPacFileUrl()));
                    }
                } else {
                    status.put("systemDnsServers", new org.json.JSONArray());
                    status.put("systemProxyConfigured", false);
                }
                internet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
                vpn = caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
                // The default route is the VPN tunnel when VPN transport is active.
                if (vpn) transport = "vpn";
                else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) transport = "wifi";
                else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) transport = "cellular";
                else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) transport = "ethernet";
                online = internet;
            }
        } catch (Exception error) {
            Log.w("BLOODCHAOS-NETWORK", "Could not read Android default network", error);
        }
        try {
            status.put("online", online);
            status.put("internet", internet);
            status.put("validated", validated);
            status.put("vpn", vpn);
            // Android cannot determine whether a carrier, VPN provider, or firewall blocks Supabase.
            // Keep the legacy field explicitly unknown instead of reporting a false negative.
            status.put("blocked", org.json.JSONObject.NULL);
            status.put("systemBlocked", lastDefaultNetworkBlocked == null ? org.json.JSONObject.NULL : lastDefaultNetworkBlocked);
            status.put("blockStatus", lastDefaultNetworkBlocked == null ? "not_determined" : (lastDefaultNetworkBlocked ? "system_blocked" : "system_allowed"));
            status.put("transport", transport);
            status.put("checkedAt", System.currentTimeMillis());
        } catch (Exception ignored) { }
        return status;
    }

    private void dispatchNativeNetworkStatus(String reason) {
        if (web == null) return;
        org.json.JSONObject status = currentNetworkStatus();
        try { status.put("reason", reason == null ? "unknown" : reason); } catch (Exception ignored) { }
        final boolean internetAvailable = status.optBoolean("internet", false);
        final boolean connectivityChanged = lastDispatchedInternetAvailable == null
                || lastDispatchedInternetAvailable.booleanValue() != internetAvailable;
        lastDispatchedInternetAvailable = internetAvailable;
        String payload = status.toString();
        web.post(() -> {
            if (web == null) return;
            // Android capability snapshots are diagnostic hints, not authority to disable app networking.
            // Never force Chromium offline from them; let real requests determine reachability.
            web.setNetworkAvailable(true);
            String script = "(function(){var s=" + payload + ";"
                    + "window.dispatchEvent(new CustomEvent('bc:native-network',{detail:s}));"
                    + (connectivityChanged && internetAvailable
                        ? "window.dispatchEvent(new Event('online'));"
                        : "")
                    + "})();";
            web.evaluateJavascript(script, null);
        });
    }

    private void registerNetworkMonitor() {
        if (android.os.Build.VERSION.SDK_INT < 24 || networkCallback != null) {
            dispatchNativeNetworkStatus("startup");
            return;
        }
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) {
                dispatchNativeNetworkStatus("manager_unavailable");
                return;
            }
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) {
                    lastDefaultNetworkBlocked = null;
                    updateHandler.postDelayed(() -> dispatchNativeNetworkStatus("network_available"), 350);
                }
                @Override public void onLost(Network network) {
                    lastDefaultNetworkBlocked = null;
                    updateHandler.postDelayed(() -> dispatchNativeNetworkStatus("network_lost"), 650);
                }
                @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
                    updateHandler.post(() -> dispatchNativeNetworkStatus("capabilities_changed"));
                }
                @Override public void onLinkPropertiesChanged(Network network, android.net.LinkProperties properties) {
                    updateHandler.post(() -> dispatchNativeNetworkStatus("link_properties_changed"));
                }
                @Override public void onBlockedStatusChanged(Network network, boolean blocked) {
                    lastDefaultNetworkBlocked = blocked;
                    updateHandler.post(() -> dispatchNativeNetworkStatus("system_block_status_changed"));
                }
            };
            manager.registerDefaultNetworkCallback(networkCallback);
            dispatchNativeNetworkStatus("monitor_registered");
            Log.i("BLOODCHAOS-NETWORK", "Android default-network monitor registered");
        } catch (Exception error) {
            networkCallback = null;
            Log.e("BLOODCHAOS-NETWORK", "Could not register Android network monitor", error);
            dispatchNativeNetworkStatus("monitor_error");
        }
    }

    private void unregisterNetworkMonitor() {
        if (networkCallback == null) return;
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager != null) manager.unregisterNetworkCallback(networkCallback);
        } catch (Exception error) {
            Log.w("BLOODCHAOS-NETWORK", "Could not unregister Android network monitor", error);
        } finally {
            networkCallback = null;
        }
    }

    private class Bridge {
        @JavascriptInterface public String networkStatus() { return currentNetworkStatus().toString(); }
        @JavascriptInterface public void runNetworkProbe() {
            new Thread(() -> {
                org.json.JSONObject result = new org.json.JSONObject();
                try {
                    result.put("android", currentNetworkStatus());
                    result.put("google", probeHttpsEndpoint("https://www.google.com/generate_204"));
                    result.put("supabase", probeHttpsEndpoint("https://xqesmgtcxzafhsclwway.supabase.co/auth/v1/health"));
                    result.put("checkedAt", System.currentTimeMillis());
                } catch (Exception error) {
                    Log.e("BLOODCHAOS-NETWORK", "Native network probe failed", error);
                    try { result.put("probeError", error.getClass().getSimpleName()); } catch (Exception ignored) { }
                }
                final String payload = result.toString();
                Log.i("BLOODCHAOS-NETWORK", "Native reachability probe: " + payload);
                runOnUiThread(() -> {
                    if (web != null) web.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('bc:native-network-probe',{detail:" + payload + "}));", null);
                });
            }, "BLOODCHAOS-Network-Probe").start();
        }
        @JavascriptInterface public void startBlastarGame(String sessionId) {
            runOnUiThread(() -> {
                if (blastarActive) return;
                String safeSessionId = sessionId == null ? "" : sessionId.trim();
                if (!safeSessionId.isEmpty() && !safeSessionId.matches("[0-9a-fA-F-]{36}")) {
                    Toast.makeText(MainActivity.this, "Некорректная игровая сессия", Toast.LENGTH_SHORT).show();
                    return;
                }
                try {
                    blastarActive = true;
                    activeBlastarSessionId = safeSessionId;
                    Intent intent = new Intent(MainActivity.this, com.bloodchaos.ban.blastar.MainActivity.class);
                    intent.putExtra("bc_arcade_session_id", safeSessionId);
                    startActivityForResult(intent, BLASTAR_REQUEST);
                } catch (Exception error) {
                    blastarActive = false;
                    activeBlastarSessionId = "";
                    Toast.makeText(MainActivity.this, "BLOOD SPACE не удалось запустить: " + error.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void start(String mode, String blockedCsv) {
            runOnUiThread(() -> {
                pendingMode = mode;
                pendingBlocked = blockedCsv == null ? "" : blockedCsv;
                if (!clusterFilterStarted && hasActiveVpnNetwork()) {
                    showExternalVpnSwitchPrompt();
                    return;
                }
                requestClusterBanVpnPermission();
            });
        }
        @JavascriptInterface public void stop() {
            runOnUiThread(() -> {
                resetClusterBanState("user_stop");
                notifyWeb("stopped", "VPN-фильтр выключен. Все 6 кластеров доступны; обычное подключение восстановлено.");
            });
        }
        @JavascriptInterface public String musicPackStatus() {
            org.json.JSONObject state = new org.json.JSONObject();
            try {
                File directory = new File(getFilesDir(), "music-pack");
                File manifest = new File(directory, "manifest.json");
                state.put("installed", manifest.isFile() && manifest.length() > 2L);
                state.put("installedSha256", getPreferences(MODE_PRIVATE).getString("music_pack_sha256", ""));
                File partialArchive = new File(getFilesDir(), "music-pack.zip.download");
                long partialBytes = partialArchive.isFile() ? partialArchive.length() : 0L;
                state.put("downloading", musicPackDownloading);
                state.put("paused", !musicPackDownloading && partialBytes > 0L);
                state.put("startedByTikBlood", musicPackStartedByTikBlood);
                state.put("downloadedBytes", musicPackDownloading ? musicPackDownloadedBytes : partialBytes);
                long expectedPartialSize = getPreferences(MODE_PRIVATE).getLong("music_pack_partial_size", musicPackTotalBytes);
                state.put("totalBytes", musicPackDownloading || musicPackTotalBytes > 0L ? musicPackTotalBytes : expectedPartialSize);
                state.put("error", musicPackError);
            } catch (Exception error) {
                try { state.put("installed", false); state.put("downloading", musicPackDownloading); state.put("error", error.getMessage()); } catch (Exception ignored) { }
            }
            return state.toString();
        }
        @JavascriptInterface public void downloadMusicPack(String url, String sha256, long size, boolean startedByTikBlood) {
            final String safeUrl = url == null ? "" : url.trim();
            final String safeHash = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
            if (!safeUrl.matches("https://github\\.com/stevenquestore-lgtm/order/releases/download/v[0-9]+\\.[0-9]+\\.[0-9]+/BLOODCHAOS-music-pack\\.zip")
                    || !safeHash.matches("[0-9a-f]{64}") || size < 1024L * 1024L || size > 900L * 1024L * 1024L) {
                musicPackError = "Сервер передал некорректные данные музыкального архива.";
                return;
            }
            File installedDirectory = new File(getFilesDir(), "music-pack");
            long requiredSpace = size * 2L + 64L * 1024L * 1024L + musicPackDirectorySize(installedDirectory);
            long availableSpace = new android.os.StatFs(getFilesDir().getAbsolutePath()).getAvailableBytes();
            if (availableSpace < requiredSpace) {
                musicPackError = "Недостаточно свободного места. Нужно примерно " + (requiredSpace / (1024L * 1024L)) + " МБ.";
                return;
            }
            File partialArchive = new File(getFilesDir(), "music-pack.zip.download");
            android.content.SharedPreferences prefs = getPreferences(MODE_PRIVATE);
            String partialSha = prefs.getString("music_pack_partial_sha256", "");
            long partialSize = prefs.getLong("music_pack_partial_size", -1L);
            if (!safeHash.equalsIgnoreCase(partialSha) || partialSize != size || partialArchive.length() > size) {
                partialArchive.delete();
            }
            prefs.edit().putString("music_pack_partial_sha256", safeHash)
                    .putLong("music_pack_partial_size", size).apply();
            synchronized (musicPackDownloadLock) {
                if (musicPackDownloading) return;
                String installedHash = prefs.getString("music_pack_sha256", "");
                if (installedHash.equalsIgnoreCase(safeHash)) {
                    partialArchive.delete();
                    prefs.edit().remove("music_pack_partial_sha256").remove("music_pack_partial_size").apply();
                    musicPackError = "";
                    return;
                }
                musicPackDownloading = true;
                musicPackCancelRequested = false;
                musicPackPauseRequested = false;
                musicPackStartedByTikBlood = startedByTikBlood;
                musicPackDownloadedBytes = partialArchive.isFile() ? partialArchive.length() : 0L;
                musicPackTotalBytes = size;
                musicPackError = "";
                musicPackRequestedSha256 = safeHash;
            }
            new Thread(() -> downloadAndInstallMusicPack(safeUrl, safeHash, size), "BLOODCHAOS-Music-Pack").start();
        }
        private void pauseTikBloodMusicPackDownload() {
            synchronized (musicPackDownloadLock) {
                if (!musicPackDownloading || !musicPackStartedByTikBlood) return;
                musicPackPauseRequested = true;
                musicPackCancelRequested = true;
                HttpURLConnection connection = musicPackConnection;
                if (connection != null) connection.disconnect();
            }
        }
        @JavascriptInterface public void cancelTikBloodMusicPackDownload() {
            pauseTikBloodMusicPackDownload();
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
            runOnUiThread(() -> {
                try {
                    ArrayList<String> urls = new ArrayList<>();
                    if (isAllowedUpdateUrl(url)) urls.add(url);
                    resetUpdateMetadata("", -1L, urls);
                    beginUpdateDownload(url, false);
                } finally { updateStartRequested = false; }
            });
        }
        @JavascriptInterface public void forceRetryUpdateDownload(String url) {
            updateStartRequested = true;
            runOnUiThread(() -> {
                try {
                    ArrayList<String> urls = new ArrayList<>();
                    if (isAllowedUpdateUrl(url)) urls.add(url);
                    resetUpdateMetadata("", -1L, urls);
                    beginUpdateDownload(url, true);
                } finally { updateStartRequested = false; }
            });
        }
        @JavascriptInterface public void downloadUpdateWithManifest(String urlsJson, String sha256, long size) {
            updateStartRequested = true;
            runOnUiThread(() -> {
                try {
                    org.json.JSONArray parsed = new org.json.JSONArray(urlsJson == null ? "[]" : urlsJson);
                    ArrayList<String> urls = new ArrayList<>();
                    for (int i = 0; i < parsed.length(); i++) {
                        String candidate = parsed.optString(i, "");
                        if (isAllowedUpdateUrl(candidate) && !urls.contains(candidate)) urls.add(candidate);
                    }
                    String hash = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
                    if (urls.isEmpty()) throw new IllegalArgumentException("В манифесте нет рабочих ссылок APK");
                    if (!hash.matches("[a-f0-9]{64}")) throw new IllegalArgumentException("В манифесте отсутствует корректный SHA-256");
                    if (size <= 0L) throw new IllegalArgumentException("В манифесте не указан размер APK");
                    resetUpdateMetadata(hash, size, urls);
                    beginUpdateDownload(urls.get(0), true);
                } catch (Exception error) {
                    Log.e("BLOODCHAOS-UPDATER", "Invalid update manifest passed to downloader", error);
                    notifyUpdateStatus("Не удалось подготовить загрузку: " + error.getMessage());
                } finally { updateStartRequested = false; }
            });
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
                    if (status == DownloadManager.STATUS_SUCCESSFUL) state.put("state", pendingDownloadVerified ? "downloaded" : "verifying");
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
                    state.put("verified", pendingDownloadVerified);
                    state.put("verifying", updateVerifying);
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

    private void ensureMusicPackDownloadActive() throws IOException {
        if (musicPackCancelRequested || Thread.currentThread().isInterrupted()) {
            throw new java.io.InterruptedIOException("Загрузка музыкальной библиотеки отменена.");
        }
    }

    private void downloadAndInstallMusicPack(String url, String expectedSha256, long expectedSize) {
        File archive = new File(getFilesDir(), "music-pack.zip.download");
        File staging = new File(getFilesDir(), "music-pack.installing");
        File installed = new File(getFilesDir(), "music-pack");
        File backup = new File(getFilesDir(), "music-pack.previous");
        HttpURLConnection connection = null;
        boolean preservePartialArchive = false;
        try {
            long total = archive.isFile() ? archive.length() : 0L;
            if (total < 0L || total > expectedSize) {
                archive.delete();
                total = 0L;
            }
            musicPackTotalBytes = expectedSize;
            musicPackDownloadedBytes = total;
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            if (total > 0L) {
                try (InputStream existing = new java.io.FileInputStream(archive)) {
                    byte[] prefix = new byte[65536];
                    int count;
                    long hashed = 0L;
                    while ((count = existing.read(prefix)) != -1) {
                        ensureMusicPackDownloadActive();
                        digest.update(prefix, 0, count);
                        hashed += count;
                    }
                    if (hashed != total) throw new IOException("Не удалось проверить сохранённую часть музыкального архива.");
                }
            }
            if (total < expectedSize) {
                URL source = new URL(url);
                connection = (HttpURLConnection) source.openConnection();
                musicPackConnection = connection;
                ensureMusicPackDownloadActive();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(30000);
                connection.setReadTimeout(120000);
                connection.setRequestProperty("User-Agent", "BLOODCHAOS-Offline-Music/1.0");
                connection.setRequestProperty("Accept", "application/zip, application/octet-stream, */*");
                if (total > 0L) connection.setRequestProperty("Range", "bytes=" + total + "-");
                ensureMusicPackDownloadActive();
                int responseCode = connection.getResponseCode();
                ensureMusicPackDownloadActive();
                if (responseCode == HttpURLConnection.HTTP_OK && total > 0L) {
                    // The host ignored Range. Restart cleanly instead of appending a second copy.
                    total = 0L;
                    digest.reset();
                    archive.delete();
                } else if (responseCode == HttpURLConnection.HTTP_PARTIAL) {
                    String contentRange = connection.getHeaderField("Content-Range");
                    if (contentRange == null || !contentRange.startsWith("bytes " + total + "-")) {
                        throw new IOException("Сервер вернул неверный диапазон музыкального архива.");
                    }
                } else if (responseCode != HttpURLConnection.HTTP_OK) {
                    throw new IOException("Сервер музыкальной библиотеки ответил: HTTP " + responseCode);
                }
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(archive, total > 0L)) {
                    byte[] buffer = new byte[65536];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        ensureMusicPackDownloadActive();
                        total += count;
                        if (total > expectedSize || total > 900L * 1024L * 1024L) throw new IOException("Размер музыкального архива превышает ожидаемый.");
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                        musicPackDownloadedBytes = total;
                    }
                    output.getFD().sync();
                }
            }
            if (total != expectedSize) throw new IOException("Музыкальный архив загружен не полностью: " + total + " из " + expectedSize + " байт.");
            StringBuilder actualHash = new StringBuilder();
            for (byte value : digest.digest()) actualHash.append(String.format(Locale.ROOT, "%02x", value & 0xff));
            if (!expectedSha256.equalsIgnoreCase(actualHash.toString())) throw new IOException("SHA-256 музыкального архива не совпал. Архив отклонён.");
            deleteMusicPackTree(staging);
            if (!staging.mkdirs() && !staging.isDirectory()) throw new IOException("Не удалось подготовить место для музыкальной библиотеки.");
            int entries = 0;
            long expandedBytes = 0L;
            try (ZipInputStream zip = new ZipInputStream(new java.io.BufferedInputStream(new java.io.FileInputStream(archive)))) {
                ZipEntry entry;
                byte[] buffer = new byte[65536];
                while ((entry = zip.getNextEntry()) != null) {
                    ensureMusicPackDownloadActive();
                    if (entry.isDirectory()) throw new IOException("В музыкальном архиве обнаружена неожиданная папка.");
                    String name = entry.getName();
                    if (name == null || name.contains("/") || name.contains("\\\\") || name.contains("..")
                            || !(name.equals("manifest.json") || name.matches("[a-zA-Z0-9 _().,&'А-Яа-яЁё-]+\\.(mp3|m4a)"))) {
                        throw new IOException("Недопустимое имя файла в музыкальном архиве.");
                    }
                    if (++entries > 200) throw new IOException("В музыкальном архиве слишком много файлов.");
                    File outputFile = new File(staging, name);
                    try (FileOutputStream output = new FileOutputStream(outputFile)) {
                        int count;
                        while ((count = zip.read(buffer)) != -1) {
                            ensureMusicPackDownloadActive();
                            expandedBytes += count;
                            if (expandedBytes > 900L * 1024L * 1024L) throw new IOException("Распакованный музыкальный архив слишком велик.");
                            output.write(buffer, 0, count);
                        }
                    }
                    zip.closeEntry();
                }
            }
            File manifestFile = new File(staging, "manifest.json");
            if (!manifestFile.isFile() || manifestFile.length() < 10L) throw new IOException("В музыкальном архиве нет manifest.json.");
            String manifestText;
            try (InputStream input = new java.io.FileInputStream(manifestFile)) {
                java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) bytes.write(buffer, 0, count);
                manifestText = bytes.toString("UTF-8");
            }
            org.json.JSONArray names = new org.json.JSONArray(manifestText);
            if (names.length() < 100 || names.length() + 1 != entries) throw new IOException("Полная музыкальная библиотека неполная или повреждена.");
            java.util.HashSet<String> unique = new java.util.HashSet<>();
            for (int i = 0; i < names.length(); i++) {
                String name = names.optString(i, "");
                if (!name.matches("[a-zA-Z0-9 _().,&'А-Яа-яЁё-]+\\.(mp3|m4a)") || !unique.add(name)) {
                    throw new IOException("Список музыкальных файлов содержит ошибку.");
                }
                File track = new File(staging, name);
                if (!track.isFile() || track.length() < 1024L) throw new IOException("Не найден трек из музыкального списка: " + name);
            }
            ensureMusicPackDownloadActive();
            deleteMusicPackTree(backup);
            if (installed.exists() && !installed.renameTo(backup)) throw new IOException("Не удалось сохранить предыдущую музыкальную библиотеку.");
            if (!staging.renameTo(installed)) {
                if (backup.exists()) backup.renameTo(installed);
                throw new IOException("Не удалось установить новую музыкальную библиотеку.");
            }
            deleteMusicPackTree(backup);
            getPreferences(MODE_PRIVATE).edit().putString("music_pack_sha256", expectedSha256)
                    .remove("music_pack_partial_sha256").remove("music_pack_partial_size").apply();
            musicPackError = "";
            preservePartialArchive = false;
            Log.i("BLOODCHAOS-MUSIC", "Installed verified offline library: " + names.length() + " tracks, " + total + " bytes.");
        } catch (Exception error) {
            if (musicPackPauseRequested) {
                preservePartialArchive = archive.isFile() && archive.length() > 0L;
                musicPackError = "";
                Log.i("BLOODCHAOS-MUSIC", "Tik Blood music-pack download paused; keeping " + (archive.isFile() ? archive.length() : 0L) + " bytes for resume.");
            } else {
                preservePartialArchive = archive.isFile() && archive.length() > 0L && archive.length() < expectedSize;
                musicPackError = error.getMessage() == null ? "Не удалось загрузить музыкальную библиотеку." : error.getMessage();
                Log.e("BLOODCHAOS-MUSIC", "Offline music pack installation failed", error);
            }
            deleteMusicPackTree(staging);
        } finally {
            if (connection != null) connection.disconnect();
            if (musicPackConnection == connection) musicPackConnection = null;
            if (!preservePartialArchive) archive.delete();
            synchronized (musicPackDownloadLock) {
                musicPackDownloading = false;
                musicPackStartedByTikBlood = false;
                musicPackCancelRequested = false;
                musicPackPauseRequested = false;
            }
            runOnUiThread(() -> {
                if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('bc:music-pack-updated'))", null);
                if (!musicPackError.isEmpty()) Toast.makeText(MainActivity.this, musicPackError, Toast.LENGTH_LONG).show();
            });
        }
    }

    private long musicPackDirectorySize(File target) {
        if (target == null || !target.exists()) return 0L;
        if (target.isFile()) return target.length();
        long total = 0L;
        File[] children = target.listFiles();
        if (children != null) for (File child : children) total += musicPackDirectorySize(child);
        return total;
    }

    private void deleteMusicPackTree(File target) {
        if (target == null || !target.exists()) return;
        File[] children = target.listFiles();
        if (children != null) for (File child : children) deleteMusicPackTree(child);
        if (!target.delete()) Log.w("BLOODCHAOS-MUSIC", "Could not delete temporary music path: " + target.getAbsolutePath());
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
        if (!isAllowedUpdateUrl(url)) {
            Toast.makeText(this, "Недопустимая ссылка обновления", Toast.LENGTH_LONG).show();
            Log.e("BLOODCHAOS-UPDATER", "Rejected update URL: " + url);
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
            request.addRequestHeader("User-Agent", "BLOODCHAOS-Android-Updater/2.0");
            request.addRequestHeader("Accept", url.startsWith(RELEASE_ASSET_API_PREFIX)
                    ? "application/octet-stream"
                    : "application/vnd.android.package-archive, application/octet-stream, */*");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(true);
            request.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI | DownloadManager.Request.NETWORK_MOBILE);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS,
                    "BLOODCHAOS-update-" + System.currentTimeMillis() + ".apk");
            pendingDownloadVerified = false;
            updateVerifying = false;
            pendingInstallUri = null;
            pendingDownloadId = downloadManager.enqueue(request);
            savePendingDownloadId();
            Log.i("BLOODCHAOS-UPDATER", "Started APK download from " + url + " (attempt " + (updateAttemptCount + 1) + ")");
            Toast.makeText(this, "Обновление загружается. Прогресс виден в приложении и уведомлениях.", Toast.LENGTH_LONG).show();
            notifyUpdateStatus("Загрузка APK началась. Если она остановится, повторная попытка перезапустит зависшую загрузку.");
        } catch (Exception e) {
            Log.e("BLOODCHAOS-UPDATER", "Could not enqueue APK URL " + url, e);
            pendingDownloadId = -1L;
            savePendingDownloadId();
            Toast.makeText(this, "Не удалось начать загрузку: " + e.getMessage(), Toast.LENGTH_LONG).show();
            scheduleUpdateRetry("Не удалось запустить загрузку: " + e.getMessage());
        }
    }

    private String fetchUpdateManifestSource(String source) throws Exception {
        HttpURLConnection connection = null;
        try {
            String separator = source.contains("?") ? "&" : "?";
            connection = (HttpURLConnection) new URL(source + separator + "t=" + System.currentTimeMillis()).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept",
                    source.contains("api.github.com")
                            ? "application/vnd.github.raw+json"
                            : "application/json");
            connection.setRequestProperty("Cache-Control", "no-cache, no-store, max-age=0");
            connection.setRequestProperty("Pragma", "no-cache");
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
            org.json.JSONArray urls = manifest.optJSONArray("urls");
            if (urls == null) {
                urls = new org.json.JSONArray();
                if (!apkUrl.isEmpty()) urls.put(apkUrl);
            }
            boolean hasValidUrl = false;
            for (int i = 0; i < urls.length(); i++) {
                if (isAllowedUpdateUrl(urls.optString(i, ""))) hasValidUrl = true;
            }
            String sha256 = manifest.optString("sha256", "");
            long size = manifest.optLong("size", -1L);
            if (versionName.isEmpty() || versionCode <= 0 || !hasValidUrl
                    || (!sha256.isEmpty() && !sha256.matches("(?i)[a-f0-9]{64}"))
                    || (size != -1L && size <= 0L)) {
                throw new IOException("Некорректный манифест обновления");
            }
            return json;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void verifyDownloadedUpdate(long downloadId, Uri uri) {
        if (uri == null) return;
        updateVerifying = true;
        pendingDownloadVerified = false;
        new Thread(() -> {
            String failure = null;
            long actualSize = 0L;
            String actualHash = "";
            try (InputStream input = getContentResolver().openInputStream(uri)) {
                if (input == null) throw new IOException("Не удалось открыть скачанный APK");
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[64 * 1024];
                byte[] header = new byte[4];
                int headerCount = 0;
                while (headerCount < header.length) {
                    int read = input.read(header, headerCount, header.length - headerCount);
                    if (read < 0) break;
                    headerCount += read;
                }
                if (headerCount != 4 || header[0] != 0x50 || header[1] != 0x4b
                        || header[2] != 0x03 || header[3] != 0x04) {
                    throw new IOException("Сервер вернул не APK/ZIP (возможно HTML-страницу)");
                }
                digest.update(header, 0, headerCount);
                actualSize += headerCount;
                int count;
                while ((count = input.read(buffer)) != -1) {
                    digest.update(buffer, 0, count);
                    actualSize += count;
                }
                StringBuilder hex = new StringBuilder();
                for (byte value : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", value & 0xff));
                actualHash = hex.toString();
                if (expectedUpdateSize > 0L && actualSize != expectedUpdateSize) {
                    throw new IOException("Размер APK не совпал: " + actualSize + " из " + expectedUpdateSize + " байт");
                }
                if (!expectedUpdateSha256.isEmpty() && !expectedUpdateSha256.equalsIgnoreCase(actualHash)) {
                    throw new IOException("SHA-256 APK не совпал");
                }
            } catch (Exception error) {
                failure = error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage();
            }
            final String resultError = failure;
            final long verifiedSize = actualSize;
            final String verifiedHash = actualHash;
            runOnUiThread(() -> {
                updateVerifying = false;
                if (downloadId != pendingDownloadId) return;
                if (resultError == null) {
                    pendingDownloadVerified = true;
                    Log.i("BLOODCHAOS-UPDATER", "APK verified: " + verifiedSize + " bytes SHA-256 " + verifiedHash);
                    notifyUpdateStatus("APK проверен: размер и SHA-256 совпали. Открываем установщик…");
                    installDownloadedUpdate();
                } else {
                    Log.e("BLOODCHAOS-UPDATER", "APK verification failed: " + resultError);
                    try { if (downloadManager != null) downloadManager.remove(downloadId); } catch (Exception ignored) { }
                    pendingDownloadId = -1L;
                    pendingInstallUri = null;
                    pendingDownloadVerified = false;
                    savePendingDownloadId();
                    scheduleUpdateRetry("Проверка файла не пройдена: " + resultError);
                }
            });
        }, "BLOODCHAOS-APK-verify").start();
    }

    private void scheduleUpdateRetry(String cause) {
        if (updateUrls.isEmpty()) {
            notifyUpdateStatus(cause + " Нет резервной ссылки. Нажми «Скачать вручную».");
            return;
        }
        int maxAttempts = Math.max(3, updateUrls.size() * 2);
        updateAttemptCount++;
        if (updateAttemptCount >= maxAttempts) {
            saveUpdateMetadata();
            notifyUpdateStatus(cause + " Не удалось скачать после " + maxAttempts
                    + " попыток. Попробуй вручную через браузер.");
            return;
        }
        updateUrlIndex = (updateUrlIndex + 1) % updateUrls.size();
        saveUpdateMetadata();
        long delay = updateAttemptCount == 1 ? 1000L : updateAttemptCount == 2 ? 2000L : 4000L;
        String nextUrl = updateUrls.get(updateUrlIndex);
        Log.w("BLOODCHAOS-UPDATER", cause + " Next mirror: " + nextUrl
                + " attempt " + (updateAttemptCount + 1) + "/" + maxAttempts);
        notifyUpdateStatus(cause + " Повторяем через " + (delay / 1000L)
                + " сек. (попытка " + (updateAttemptCount + 1) + "/" + maxAttempts + ")…");
        updateHandler.postDelayed(() -> {
            if (pendingDownloadId == -1L) beginUpdateDownload(nextUrl, false);
        }, delay);
    }

    private void installDownloadedUpdate() {
        if (pendingInstallUri == null) return;
        if (!expectedUpdateSha256.isEmpty() && !pendingDownloadVerified) {
            notifyUpdateStatus("Установка заблокирована: APK ещё не прошёл проверку SHA-256.");
            return;
        }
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

    private boolean hasActiveVpnNetwork() {
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (manager == null) return false;
            for (Network network : manager.getAllNetworks()) {
                NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
                if (capabilities != null && capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return true;
            }
        } catch (Exception error) {
            Log.w("BLOODCHAOS-CLUSTER", "Could not inspect active VPN state", error);
        }
        return false;
    }

    private void resetClusterBanState(String reason) {
        synchronized (clusterBanResetLock) {
            // Mark the session inactive, but always repeat cleanup operations:
            // stopService/remove prefs are safe to call more than once.
            clusterBanResetDone = true;
        }
        try {
            filterStartPending = false;
            clusterFilterStarted = false;
            pendingMode = "CUSTOM";
            pendingBlocked = "";
            stopService(new Intent(this, FilterVpnService.class));
            getPreferences(MODE_PRIVATE).edit()
                    .remove("cluster_ban_active")
                    .remove("cluster_ban_blocked")
                    .remove("cluster_ban_server")
                    .remove("cluster_ban_selected_server")
                    .remove("cluster_ban_hosts")
                    .remove("cluster_ban_temp_hosts")
                    .remove("cluster_ban_temp_ips")
                    .apply();
            if (web != null) web.post(() -> web.evaluateJavascript(
                    "window.BloodChaosResetClusterBan && window.BloodChaosResetClusterBan()", null));
            Log.i("BLOODCHAOS-CLUSTER", "Reset requested: " + reason + "; service stop requested; flags cleared");
        } catch (Exception error) {
            Log.e("BLOODCHAOS-CLUSTER", "Reset failed: " + reason, error);
        } finally {
            Log.i("BLOODCHAOS-CLUSTER", "Reset finished: " + reason);
        }
    }

    private void showExternalVpnSwitchPrompt() {
        filterStartPending = false;
        notifyWeb("denied", "Обнаружен внешний VPN. Отключи его вручную и нажми «Проверить снова».");
        new AlertDialog.Builder(this)
                .setTitle("Отключи внешний VPN")
                .setMessage("Сейчас работает другое VPN-приложение. Android разрешает только один активный VPN. Отключи внешний VPN вручную в его приложении или быстрых настройках, вернись сюда и нажми «Проверить снова».")
                .setNegativeButton("Отмена", (dialog, which) ->
                        notifyWeb("denied", "Cluster Ban не запущен. Внешний VPN не изменён."))
                .setPositiveButton("Проверить снова", (dialog, which) -> {
                    if (hasActiveVpnNetwork()) {
                        showExternalVpnSwitchPrompt();
                    } else {
                        showClusterBanLaunchConfirmation();
                    }
                })
                .setOnCancelListener(dialog ->
                        notifyWeb("denied", "Cluster Ban не запущен. Внешний VPN не изменён."))
                .show();
    }

    private void showClusterBanLaunchConfirmation() {
        if (hasActiveVpnNetwork()) {
            showExternalVpnSwitchPrompt();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Внешний VPN отключён")
                .setMessage("Другой VPN больше не обнаружен. Запустить встроенный фильтр Cluster Ban?")
                .setNegativeButton("Не сейчас", (dialog, which) ->
                        notifyWeb("stopped", "Cluster Ban пока выключен. Можно пользоваться приложением в обычном режиме."))
                .setPositiveButton("Запустить Cluster Ban", (dialog, which) -> {
                    if (hasActiveVpnNetwork()) {
                        showExternalVpnSwitchPrompt();
                    } else {
                        requestClusterBanVpnPermission();
                    }
                })
                .show();
    }

    private void requestClusterBanVpnPermission() {
        if (!clusterFilterStarted && hasActiveVpnNetwork()) {
            showExternalVpnSwitchPrompt();
            return;
        }
        filterStartPending = true;
        Intent prepare = VpnService.prepare(MainActivity.this);
        if (prepare != null) startActivityForResult(prepare, VPN_REQUEST);
        else launchFilter();
    }

    private void launchFilter() {
        filterStartPending = false;
        if (!clusterFilterStarted && hasActiveVpnNetwork()) {
            filterStartPending = false;
            Log.w("BLOODCHAOS-CLUSTER", "Cluster filter not started: another VPN is already active");
            showExternalVpnSwitchPrompt();
            return;
        }
        synchronized (clusterBanResetLock) { clusterBanResetDone = false; }
        Intent i = new Intent(this, FilterVpnService.class);
        i.setAction(FilterVpnService.ACTION_START);
        i.putExtra(FilterVpnService.EXTRA_MODE, pendingMode);
        i.putExtra(FilterVpnService.EXTRA_BLOCKED, pendingBlocked);
        startService(i);
        clusterFilterStarted = true;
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
        // Do not stop Cluster Ban here: Android calls onPause when the user
        // switches from BLOODCHAOS to Tanks Blitz. The filter is a session service.
        // Tik Blood is always cleaned up first. Keep the WebView renderer and JS
        // timers alive only while the user-started BLOODCHAOS MUSIC playlist is
        // active, so its ended handler can load and play the next offline track.
        // Otherwise pause the WebView after the cleanup script has actually run.
        if (musicPackStartedByTikBlood) new Bridge().pauseTikBloodMusicPackDownload();
        if (web != null) {
            web.evaluateJavascript(
                    "window.dispatchEvent(new Event('bc:app-background'));"
                    + "if(window.BCTikBloodCleanup){window.BCTikBloodCleanup();}"
                    + "!!(window.BloodChaosMusicBackgroundActive&&window.BloodChaosMusicBackgroundActive())",
                    value -> {
                        boolean keepMusicAlive = "true".equals(value);
                        if (!keepMusicAlive && web != null) {
                            web.onPause();
                            web.pauseTimers();
                        }
                    });
        }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        // Retry registration if Android rejected the monitor during startup; this is idempotent.
        registerNetworkMonitor();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
            web.evaluateJavascript("if(window.BCTikBloodResume){window.BCTikBloodResume();}if(window.BloodChaosMusicOnForeground){window.BloodChaosMusicOnForeground();}", null);
        }
        dispatchNativeNetworkStatus("activity_resume");
        // Recreate the Android speech service after returning from a network outage
        // or after reopening the app, so a stale recognizer session is not reused.
        resetHikariRecognizer();
    }

    @Override protected void onDestroy() {
        if (pendingWebFileChooser != null) { pendingWebFileChooser.onReceiveValue(null); pendingWebFileChooser = null; }
        try { resetClusterBanState("onDestroy"); }
        finally {
        unregisterNetworkMonitor();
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
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == WEB_FILE_CHOOSER_REQUEST) {
            ValueCallback<Uri[]> callback = pendingWebFileChooser;
            pendingWebFileChooser = null;
            if (callback != null) {
                Uri[] selected = null;
                if (result == RESULT_OK && data != null) {
                    ClipData clip = data.getClipData();
                    if (clip != null && clip.getItemCount() > 0) {
                        selected = new Uri[clip.getItemCount()];
                        for (int i = 0; i < clip.getItemCount(); i++) selected[i] = clip.getItemAt(i).getUri();
                    } else if (data.getData() != null) {
                        selected = new Uri[]{data.getData()};
                    }
                }
                callback.onReceiveValue(selected);
            }
            return;
        }
        if (request == VPN_REQUEST) {
            if (result == RESULT_OK) launchFilter();
            else { filterStartPending = false; resetClusterBanState("vpn_permission_denied"); Toast.makeText(this, "Разрешение VPN не выдано", Toast.LENGTH_LONG).show(); notifyWeb("denied"); }
        } else if (request == INSTALL_PERMISSION_REQUEST) {
            if (android.os.Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) installDownloadedUpdate();
            else Toast.makeText(this, "Разреши установку приложений для BLOODCHAOS в настройках Android", Toast.LENGTH_LONG).show();
        } else if (request == BLASTAR_REQUEST) {
            blastarActive = false;
            org.json.JSONObject payload = new org.json.JSONObject();
            try {
                boolean completed = result == RESULT_OK && data != null && data.getBooleanExtra("completed", false);
                payload.put("completed", completed);
                String returnedSessionId = data == null ? null : data.getStringExtra("session_id");
                payload.put("session_id", returnedSessionId == null || returnedSessionId.isEmpty() ? activeBlastarSessionId : returnedSessionId);
                payload.put("level", data == null ? 0 : data.getIntExtra("level", 0));
                payload.put("score", data == null ? 0 : data.getIntExtra("score", 0));
                payload.put("enemies", data == null ? 0 : data.getIntExtra("enemies", 0));
                payload.put("stars", data == null ? 0 : data.getIntExtra("stars", 0));
            } catch (Exception ignored) { }
            activeBlastarSessionId = "";
            if (web != null) {
                final String resultJson = payload.toString();
                web.post(() -> {
                    if (web != null) web.evaluateJavascript(
                        "window.BloodChaosBlastarResult && window.BloodChaosBlastarResult(" + resultJson + ")", null);
                });
            }
        }
    }
}
