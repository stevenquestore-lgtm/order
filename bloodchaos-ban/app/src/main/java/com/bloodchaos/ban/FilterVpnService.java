package com.bloodchaos.ban;

import android.net.VpnService;
import android.content.Intent;
import android.os.ParcelFileDescriptor;
import android.os.IBinder;
import android.util.Log;
import java.io.FileInputStream;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.ArrayList;
import java.util.List;

public class FilterVpnService extends VpnService {
    public static final String ACTION_START = "com.bloodchaos.ban.START";
    public static final String ACTION_STATUS = "com.bloodchaos.ban.STATUS";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_BLOCKED = "blocked";
    private ParcelFileDescriptor tunnel;
    private Thread worker;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private static final String[][] HOSTS = {
        {"login0.tanksblitz.ru", "RU C0 · Москва"},
        {"login1.tanksblitz.ru", "RU C1 · Москва"},
        {"login2.tanksblitz.ru", "RU C2 · Красноярск"},
        {"login3.tanksblitz.ru", "RU C3 · Екатеринбург"},
        {"login4.tanksblitz.ru", "RU C4 · временный"},
        {"login5.tanksblitz.ru", "RU C5 · временный"}
    };

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !ACTION_START.equals(intent.getAction())) return START_NOT_STICKY;
        String mode = intent.getStringExtra(EXTRA_MODE);
        if (mode == null) mode = "C2";
        if (!"C2".equals(mode) && !"C3".equals(mode) && !"ALL".equals(mode) && !"CUSTOM".equals(mode)) {
            sendStatus("error", "Неизвестный режим фильтра: " + mode);
            stopSelf();
            return START_NOT_STICKY;
        }
        stopTunnel();
        try {
            Builder builder = new Builder()
                .setSession("BLOODCHAOS BAN · " + mode)
                .addAddress("10.77.0.1", 32)
                .addAddress("fd77:77::1", 128)
                .setMtu(1500);
            java.util.Set<Integer> blocked = new java.util.HashSet<>();
            if ("CUSTOM".equals(mode)) {
                String csv = intent.getStringExtra(EXTRA_BLOCKED);
                if (csv != null) for (String part : csv.split(",")) try { int index = Integer.parseInt(part.trim()); if (index >= 0 && index < HOSTS.length) blocked.add(index); } catch (NumberFormatException ignored) {}
            } else {
                int allowed = "C2".equals(mode) ? 2 : ("C3".equals(mode) ? 3 : -1);
                for (int i = 0; i < HOSTS.length; i++) if (allowed == -1 || i != allowed) blocked.add(i);
            }
            if (blocked.isEmpty()) throw new IllegalStateException("Ни один сервер не выбран для блокировки.");
            int count = 0;
            List<String> unresolved = new ArrayList<>();
            for (int i = 0; i < HOSTS.length; i++) {
                if (blocked.contains(i)) {
                    try {
                        Set<String> ips = resolveCluster(HOSTS[i][0]);
                        for (String ip : ips) {
                            InetAddress address = InetAddress.getByName(ip);
                            byte[] raw = address.getAddress();
                            builder.addRoute(address.getHostAddress(), raw.length == 4 ? 32 : 128);
                            count++;
                        }
                    } catch (Exception ex) {
                        unresolved.add(HOSTS[i][0]);
                        Log.w("BloodChaosBan", "All DNS resolvers failed for " + HOSTS[i][0], ex);
                    }
                }
            }
            if (count == 0) {
                throw new IllegalStateException("Не удалось получить ни одного IP-адреса кластеров. Проверь интернет на телефоне, отключи Private DNS/фильтрующий DNS или попробуй другую сеть. Не удалось разрешить: " + String.join(", ", unresolved));
            }
            tunnel = builder.establish();
            if (tunnel == null) throw new IllegalStateException("Android не разрешил создать VPN");
            running.set(true);
            String statusDetail = "Фильтр включён · " + mode + " · серверов выбрано: " + blocked.size() + " · IP добавлено: " + count;
            if (!unresolved.isEmpty()) {
                statusDetail += ". ВНИМАНИЕ: DNS не разрешил: " + String.join(", ", unresolved) + ". Эти адреса пока не фильтруются.";
            }
            sendStatus("active", statusDetail);
            final ParcelFileDescriptor active = tunnel;
            worker = new Thread(() -> {
                byte[] packet = new byte[32767];
                try (FileInputStream in = new FileInputStream(active.getFileDescriptor())) {
                    while (running.get()) {
                        int n = in.read(packet);
                        if (n < 0) break;
                        // Only routes for blocked cluster IPs enter this tunnel.
                        // Dropping these packets blocks those destinations; other traffic bypasses the VPN.
                    }
                } catch (Exception e) { if (running.get()) Log.e("BloodChaosBan", "VPN packet loop", e); }
            }, "BloodChaosBan-drop-filter");
            worker.start();
            String message = "Фильтр включён · " + mode + " · IP: " + count;
            if (!unresolved.isEmpty()) message += " · DNS пропустил " + unresolved.size() + " адрес.";
            android.widget.Toast.makeText(this, message, android.widget.Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Log.e("BloodChaosBan", "Cannot start filter", e);
            sendStatus("error", e.getMessage());
            android.widget.Toast.makeText(this, "Ошибка VPN: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
            stopSelf();
        }
        return START_STICKY;
    }


    // Resolve through HTTPS DNS so Android Private DNS / a broken system resolver
    // cannot prevent the filter from discovering cluster addresses.
    private Set<String> resolveCluster(String host) throws Exception {
        Set<String> result = new LinkedHashSet<>();
        String[] providers = {
            "https://dns.google/resolve?name=" + URLEncoder.encode(host, "UTF-8") + "&type=A",
            "https://cloudflare-dns.com/dns-query?name=" + URLEncoder.encode(host, "UTF-8") + "&type=A"
        };
        for (String endpoint : providers) {
            HttpsURLConnection connection = null;
            try {
                URL url = new URL(endpoint);
                connection = (HttpsURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(4500);
                connection.setReadTimeout(4500);
                connection.setRequestProperty("Accept", "application/dns-json");
                connection.setRequestProperty("User-Agent", "BloodChaosBan/1.1");
                if (connection.getResponseCode() == 200) {
                    byte[] data = readFully(connection.getInputStream());
                    JSONObject json = new JSONObject(new String(data, java.nio.charset.StandardCharsets.UTF_8));
                    JSONArray answers = json.optJSONArray("Answer");
                    if (answers != null) for (int i = 0; i < answers.length(); i++) {
                        JSONObject answer = answers.optJSONObject(i);
                        if (answer != null && answer.optInt("type") == 1) {
                            String ip = answer.optString("data", "");
                            if (ip.matches("[0-9]{1,3}(\\\\.[0-9]{1,3}){3}")) result.add(ip);
                        }
                    }
                }
            } catch (Exception e) {
                Log.w("BloodChaosBan", "DoH resolver failed: " + endpoint, e);
            } finally {
                if (connection != null) connection.disconnect();
            }
            if (!result.isEmpty()) return result;
        }
        // Last fallback: the system resolver, in case HTTPS DNS is filtered.
        try {
            for (InetAddress address : InetAddress.getAllByName(host)) result.add(address.getHostAddress());
        } catch (Exception e) {
            Log.w("BloodChaosBan", "System DNS fallback failed for " + host, e);
        }
        if (result.isEmpty()) throw new IllegalStateException("DNS не вернул A-запись для " + host);
        return result;
    }

    private byte[] readFully(java.io.InputStream input) throws Exception {
        try (java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[2048];
            int n;
            while ((n = input.read(buffer)) != -1) output.write(buffer, 0, n);
            return output.toByteArray();
        }
    }

    private void sendStatus(String status) { sendStatus(status, ""); }
    private void sendStatus(String status, String detail) { Intent i = new Intent(ACTION_STATUS); i.setPackage(getPackageName()); i.putExtra("status", status); i.putExtra("detail", detail); sendBroadcast(i); }

    private void stopTunnel() {
        running.set(false);
        if (tunnel != null) try { tunnel.close(); } catch (Exception ignored) {}
        tunnel = null;
        if (worker != null) { worker.interrupt(); worker = null; }
    }
    @Override public void onDestroy() { stopTunnel(); sendStatus("stopped"); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return super.onBind(intent); }
}
