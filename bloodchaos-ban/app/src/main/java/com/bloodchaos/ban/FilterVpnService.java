package com.bloodchaos.ban;

import android.net.VpnService;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.content.Intent;
import android.os.ParcelFileDescriptor;
import android.os.IBinder;
import android.util.Log;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

public class FilterVpnService extends VpnService {
    public static final String ACTION_START = "com.bloodchaos.ban.START";
    public static final String ACTION_STOP = "com.bloodchaos.ban.STOP";
    public static final String ACTION_STATUS = "com.bloodchaos.ban.STATUS";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_BLOCKED = "blocked";
    private static final String TAG = "BloodChaosBan";
    private static final String[][] HOSTS = {
        {"login0.tanksblitz.ru", "RU C0 · Москва"},
        {"login1.tanksblitz.ru", "RU C1 · Москва"},
        {"login2.tanksblitz.ru", "RU C2 · Красноярск"},
        {"login3.tanksblitz.ru", "RU C3 · Екатеринбург"},
        {"login4.tanksblitz.ru", "RU C4 · временный"},
        {"login5.tanksblitz.ru", "RU C5 · временный"}
    };
    private ParcelFileDescriptor tunnel;
    private Thread worker;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final Set<String> blockedHosts = Collections.synchronizedSet(new HashSet<>());

    private boolean hasCompetingVpn() {
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (manager == null) return false;
            for (Network network : manager.getAllNetworks()) {
                NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
                if (capabilities != null && capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                    return true;
                }
            }
        } catch (Exception error) {
            Log.w(TAG, "Unable to inspect VPN ownership before tunnel creation", error);
        }
        return false;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopTunnel();
            sendStatus("stopped", "VPN-фильтр выключен. Обычное подключение восстановлено.");
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        if (!ACTION_START.equals(intent.getAction())) {
            stopTunnel();
            sendStatus("stopped", "VPN-фильтр не запущен.");
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        String mode = intent.getStringExtra(EXTRA_MODE);
        if (mode == null) mode = "CUSTOM";
        if (!"C2".equals(mode) && !"C3".equals(mode) && !"ALL".equals(mode) && !"CUSTOM".equals(mode)) {
            sendStatus("error", "Неизвестный режим фильтра: " + mode);
            stopSelf();
            return START_NOT_STICKY;
        }
        boolean replacingOwnTunnel = tunnel != null || running.get();
        stopTunnel();
        // Re-check immediately before establish(): an external VPN may have
        // become active while Android's VPN-consent dialog was on screen.
        // When updating our own filter, do not mistake its just-released VPN
        // network for a competing third-party tunnel.
        if (!replacingOwnTunnel && hasCompetingVpn()) {
            sendStatus("denied", "Другой VPN уже активен. Сначала выключи его, затем включай Cluster Ban.");
            Log.w(TAG, "Refusing to establish Cluster Ban while another VPN transport is active");
            stopSelf(startId);
            return START_NOT_STICKY;
        }
        try {
            blockedHosts.clear();
            Set<Integer> blockedIndexes = new HashSet<>();
            if ("CUSTOM".equals(mode)) {
                String csv = intent.getStringExtra(EXTRA_BLOCKED);
                if (csv != null) for (String part : csv.split(",")) {
                    try { int index = Integer.parseInt(part.trim()); if (index >= 0 && index < HOSTS.length) blockedIndexes.add(index); }
                    catch (NumberFormatException ignored) {}
                }
            } else {
                int allowed = "C2".equals(mode) ? 2 : ("C3".equals(mode) ? 3 : -1);
                for (int i = 0; i < HOSTS.length; i++) if (allowed == -1 || i != allowed) blockedIndexes.add(i);
            }
            // An empty selection is valid and means every listed cluster is allowed.
            for (int index : blockedIndexes) blockedHosts.add(HOSTS[index][0]);

            // DNS interception: no startup DNS lookup of the game cluster hostnames is needed.
            // Android sends UDP/53 requests to this local VPN DNS address. Selected cluster
            // names receive NXDOMAIN; every other DNS query is forwarded to the upstream resolver.
            Builder builder = new Builder()
                // Only Tanks Blitz is routed through this DNS filter. Other apps keep
                // their normal network and DNS configuration.
                .addAllowedApplication("com.tanksblitz")
                .setSession("BLOODCHAOS BAN · " + mode)
                .addAddress("10.0.0.1", 32)
                .addDnsServer("10.0.0.2")
                .addRoute("10.0.0.2", 32)
                .setMtu(1500);
            tunnel = builder.establish();
            if (tunnel == null) throw new IllegalStateException("Android не разрешил создать VPN");
            running.set(true);
            sendStatus("active", "DNS-фильтр включён · " + mode + " · заблокировано кластеров: " + blockedHosts.size());
            final ParcelFileDescriptor active = tunnel;
            worker = new Thread(() -> runPacketLoop(active), "BloodChaosBan-DNS-filter");
            worker.start();
            android.widget.Toast.makeText(this, "VPN-фильтр активен · " + mode + " · кластеров: " + blockedHosts.size(), android.widget.Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Log.e(TAG, "Cannot start DNS filter", e);
            sendStatus("error", e.getMessage());
            android.widget.Toast.makeText(this, "Ошибка VPN: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void runPacketLoop(ParcelFileDescriptor active) {
        try (FileInputStream input = new FileInputStream(active.getFileDescriptor());
             FileOutputStream output = new FileOutputStream(active.getFileDescriptor())) {
            byte[] packet = new byte[32767];
            while (running.get()) {
                int length = input.read(packet);
                if (length <= 0) continue;
                handleIpPacket(packet, length, output);
            }
        } catch (Exception e) {
            if (running.get()) {
                Log.e(TAG, "DNS packet loop failed", e);
                sendStatus("error", "Ошибка обработки DNS-пакетов: " + e.getMessage());
                running.set(false);
                stopSelf();
            }
        }
    }

    private void handleIpPacket(byte[] raw, int length, FileOutputStream output) {
        if (length < 28 || ((raw[0] >>> 4) & 0xF) != 4) return;
        int ihl = (raw[0] & 0x0F) * 4;
        if (ihl < 20 || length < ihl + 8 || (raw[9] & 0xFF) != 17) return;
        int srcPort = ((raw[ihl] & 0xFF) << 8) | (raw[ihl + 1] & 0xFF);
        int dstPort = ((raw[ihl + 2] & 0xFF) << 8) | (raw[ihl + 3] & 0xFF);
        if (dstPort != 53) return;
        byte[] srcIp = new byte[] {raw[12],raw[13],raw[14],raw[15]};
        byte[] dstIp = new byte[] {raw[16],raw[17],raw[18],raw[19]};
        byte[] dnsQuery = new byte[length - ihl - 8];
        System.arraycopy(raw, ihl + 8, dnsQuery, 0, dnsQuery.length);
        if (dnsQuery.length < 12) return;
        String domain = parseDnsDomain(dnsQuery);
        byte[] response;
        if (domain != null && blockedHosts.contains(domain)) {
            response = buildNxDomainResponse(dnsQuery);
            Log.i(TAG, "Blocked DNS query: " + domain);
        } else {
            response = forwardDnsToUpstream(dnsQuery);
        }
        if (response == null) return;
        byte[] responsePacket = buildUdpIpPacket(dstIp, srcIp, dstPort, srcPort, response);
        try {
            synchronized (output) { output.write(responsePacket); output.flush(); }
        } catch (java.io.IOException e) {
            Log.e(TAG, "Cannot write DNS response to VPN tunnel", e);
            running.set(false);
        }
    }

    private String parseDnsDomain(byte[] dns) {
        try {
            int pos = 12;
            StringBuilder name = new StringBuilder();
            while (pos < dns.length) {
                int len = dns[pos++] & 0xFF;
                if (len == 0) break;
                if ((len & 0xC0) != 0 || pos + len > dns.length) return null;
                if (name.length() > 0) name.append('.');
                name.append(new String(dns, pos, len, java.nio.charset.StandardCharsets.US_ASCII).toLowerCase(java.util.Locale.ROOT));
                pos += len;
            }
            return name.length() == 0 ? null : name.toString();
        } catch (Exception e) { return null; }
    }

    private byte[] buildNxDomainResponse(byte[] query) {
        byte[] response = query.clone();
        response[2] = (byte) ((response[2] & 0xFF) | 0x80);
        response[3] = (byte) ((response[3] & 0xF0) | 0x03);
        for (int i = 6; i <= 11; i++) response[i] = 0;
        return response;
    }

    private byte[] forwardDnsToUpstream(byte[] query) {
        // Use independent public resolvers so a single unreachable DNS endpoint
        // cannot silently black-hole all game-server lookups while the filter is on.
        String[] resolvers = {"1.1.1.1", "8.8.8.8", "9.9.9.9"};
        for (String resolver : resolvers) {
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                if (!protect(socket)) throw new IllegalStateException("Не удалось вывести DNS-запрос за пределы VPN");
                socket.setSoTimeout(1400);
                InetAddress upstream = InetAddress.getByName(resolver);
                socket.send(new DatagramPacket(query, query.length, upstream, 53));
                byte[] buffer = new byte[4096];
                DatagramPacket reply = new DatagramPacket(buffer, buffer.length);
                socket.receive(reply);
                if (reply.getLength() < 12 || buffer[0] != query[0] || buffer[1] != query[1]) {
                    Log.w(TAG, "Invalid DNS reply from " + resolver);
                    continue;
                }
                byte[] result = new byte[reply.getLength()];
                System.arraycopy(buffer, 0, result, 0, reply.getLength());
                return result;
            } catch (Exception e) {
                Log.w(TAG, "Upstream DNS request failed via " + resolver, e);
            } finally {
                if (socket != null) socket.close();
            }
        }
        // Return SERVFAIL instead of silently dropping the DNS packet.
        byte[] failed = query.clone();
        failed[2] = (byte) ((failed[2] & 0xFF) | 0x80);
        failed[3] = (byte) ((failed[3] & 0xF0) | 0x02);
        for (int i = 6; i <= 11; i++) failed[i] = 0;
        return failed;
    }

    private byte[] buildUdpIpPacket(byte[] srcIp, byte[] dstIp, int srcPort, int dstPort, byte[] payload) {
        int udpLength = 8 + payload.length;
        int totalLength = 20 + udpLength;
        ByteBuffer buffer = ByteBuffer.allocate(totalLength);
        buffer.put((byte) 0x45); buffer.put((byte) 0);
        buffer.putShort((short) totalLength); buffer.putShort((short) 0);
        buffer.putShort((short) 0x4000); buffer.put((byte) 64); buffer.put((byte) 17);
        buffer.putShort((short) 0); buffer.put(srcIp); buffer.put(dstIp);
        byte[] packet = buffer.array();
        int sum = 0;
        for (int i = 0; i < 20; i += 2) sum += ((packet[i] & 0xFF) << 8) | (packet[i + 1] & 0xFF);
        while ((sum >>> 16) != 0) sum = (sum & 0xFFFF) + (sum >>> 16);
        int checksum = (~sum) & 0xFFFF;
        packet[10] = (byte) (checksum >>> 8); packet[11] = (byte) checksum;
        buffer.position(20);
        buffer.putShort((short) srcPort); buffer.putShort((short) dstPort);
        buffer.putShort((short) udpLength); buffer.putShort((short) 0); buffer.put(payload);
        return packet;
    }

    private void sendStatus(String status) { sendStatus(status, ""); }
    private void sendStatus(String status, String detail) { Intent i = new Intent(ACTION_STATUS); i.setPackage(getPackageName()); i.putExtra("status", status); i.putExtra("detail", detail); sendBroadcast(i); }

    private synchronized void stopTunnel() {
        boolean wasRunning = running.getAndSet(false);
        ParcelFileDescriptor activeTunnel = tunnel;
        tunnel = null;
        Thread activeWorker = worker;
        worker = null;
        if (activeWorker != null) activeWorker.interrupt();
        boolean tunnelClosed = activeTunnel == null;
        if (activeTunnel != null) {
            try { activeTunnel.close(); tunnelClosed = true; }
            catch (Exception error) { Log.w(TAG, "Could not close DNS VPN tunnel", error); }
        }
        blockedHosts.clear();
        Log.i(TAG, "Cluster DNS tunnel released; wasRunning=" + wasRunning
                + "; blockedHostsCleared=" + blockedHosts.isEmpty()
                + "; tunnelClosed=" + tunnelClosed);
    }

    @Override public void onRevoke() {
        try {
            stopTunnel();
            sendStatus("stopped", "VPN-разрешение отозвано. DNS-фильтр выключен.");
        } finally {
            stopSelf();
            super.onRevoke();
        }
    }
    @Override public void onTaskRemoved(Intent rootIntent) {
        // If the user swipes BLOODCHAOS away from Recents, release only our VPN tunnel.
        try {
            stopTunnel();
            sendStatus("stopped", "Приложение закрыто: все кластеры снова доступны.");
        } finally {
            stopSelf();
            super.onTaskRemoved(rootIntent);
        }
    }

    @Override public void onDestroy() {
        try {
            stopTunnel();
            sendStatus("stopped", "VPN-фильтр выключен. Обычное подключение восстановлено.");
        } finally {
            super.onDestroy();
        }
    }
    @Override public IBinder onBind(Intent intent) { return super.onBind(intent); }
}
