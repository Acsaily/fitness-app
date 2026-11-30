package com.zhiwo.fitness;

import android.app.Activity;
import android.util.AtomicFile;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Proxy;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManagerFactory;

final class FitnessSync {
    private static final int MAX_RESPONSE = 2 * 1024 * 1024;
    private static final String PREFIX = "/v1/fitness/";
    private final Activity owner;
    private final WebView web;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final URL origin;
    private final String token;
    private final SSLContext tls;
    private final boolean daily;
    private volatile boolean closed;

    static AtomicFile pairingFile(Activity owner, boolean daily) {
        return new AtomicFile(new File(owner.getFilesDir(), daily ? "fitness-daily-pairing.json" : "fitness-sync-config.json"));
    }

    static FitnessSync fromConfig(Activity owner, WebView web, boolean daily) {
        try (InputStream stream = pairingFile(owner, daily).openRead()) {
            return new FitnessSync(owner, web, new JSONObject(read(stream, 32 * 1024)), daily);
        } catch (Exception error) {
            return null;
        }
    }

    private FitnessSync(Activity owner, WebView web, JSONObject config, boolean daily) throws Exception {
        this.owner = owner;
        this.web = web;
        this.daily = daily;
        origin = new URL(config.getString("origin"));
        token = config.getString("token");
        if (!"https".equals(origin.getProtocol()) || !privateAddress(origin.getHost()) || origin.getPort() != (daily ? 8799 : 8798) ||
            !origin.getPath().isEmpty() || origin.getUserInfo() != null || origin.getQuery() != null ||
            origin.getRef() != null || !token.matches("[0-9a-f]{64}")) throw new IllegalArgumentException("pairing");
        Certificate certificate = CertificateFactory.getInstance("X.509").generateCertificate(
            new ByteArrayInputStream(config.getString("certificate").getBytes(StandardCharsets.UTF_8)));
        KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null, null);
        store.setCertificateEntry("fitness", certificate);
        TrustManagerFactory trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        trust.init(store);
        tls = SSLContext.getInstance("TLS");
        tls.init(null, trust.getTrustManagers(), null);
    }

    private static boolean privateAddress(String host) {
        if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) return false;
        String[] octets = host.split("\\.");
        for (String octet : octets) if (Integer.parseInt(octet) > 255) return false;
        int one = Integer.parseInt(octets[0]), two = Integer.parseInt(octets[1]);
        return one == 10 || one == 192 && two == 168 || one == 172 && two >= 16 && two <= 31;
    }

    static String read(InputStream stream, int limit) throws Exception {
        if (stream == null) throw new IllegalArgumentException("empty response");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] block = new byte[8192];
        for (int count; (count = stream.read(block)) != -1;) {
            if (bytes.size() + count > limit) throw new IllegalArgumentException("response too large");
            bytes.write(block, 0, count);
        }
        return bytes.toString("UTF-8");
    }

    @JavascriptInterface public String loadState() {
        return owner.getSharedPreferences(daily ? "fitness_daily_sync" : "fitness_trial_sync", 0).getString("checkpoint", "");
    }

    @JavascriptInterface public boolean saveState(String data) {
        if (data.getBytes(StandardCharsets.UTF_8).length > MAX_RESPONSE) return false;
        return owner.getSharedPreferences(daily ? "fitness_daily_sync" : "fitness_trial_sync", 0).edit().putString("checkpoint", data).commit();
    }

    @JavascriptInterface public boolean isDaily() { return daily; }

    static void pair(Activity owner, WebView web, String json, boolean daily, Runnable success, Runnable failure) {
        new Thread(() -> {
            FitnessSync candidate = null;
            try {
                JSONObject config = new JSONObject(json);
                if (!(daily ? "fitness-pairing" : "fitness-pairing-test").equals(config.optString("format")))
                    throw new IllegalArgumentException("pairing type");
                candidate = new FitnessSync(owner, web, config, daily);
                Reply reply = candidate.call("plans", "");
                if (reply.status != 200 || new JSONObject(reply.body).optJSONArray("items") == null)
                    throw new IllegalArgumentException("pairing response");
                AtomicFile file = pairingFile(owner, daily);
                FileOutputStream output = file.startWrite();
                try {
                    output.write(config.toString().getBytes(StandardCharsets.UTF_8));
                    file.finishWrite(output);
                } catch (Exception error) {
                    file.failWrite(output);
                    throw error;
                }
                owner.runOnUiThread(success);
            } catch (Exception error) {
                owner.runOnUiThread(failure);
            } finally { if (candidate != null) candidate.close(); }
        }, "fitness-pair").start();
    }

    @JavascriptInterface public void request(String request, String action, String day, String data) {
        if (closed || !request.matches("[a-zA-Z0-9-]{1,50}")) return;
        String route;
        if ("push".equals(action)) route = "sync";
        else if ("plans".equals(action)) route = "plans";
        else if ("archive".equals(action)) route = "mobile-archive";
        else if ("receipt".equals(action) && day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) route = "plans/" + day;
        else return;
        worker.execute(() -> exchange(request, route, data));
    }

    private void exchange(String request, String route, String data) {
        Reply reply;
        try { reply = call(route, data); } catch (Exception error) { reply = new Reply(0, ""); }
        String call = "window.FitnessTrialSync?.receive(" + JSONObject.quote(request) + "," + reply.status + "," + JSONObject.quote(reply.body) + ")";
        owner.runOnUiThread(() -> { if (!closed) web.evaluateJavascript(call, null); });
    }

    private static final class Reply {
        final int status;
        final String body;
        Reply(int status, String body) { this.status = status; this.body = body; }
    }

    private Reply call(String route, String data) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(origin, PREFIX + route).openConnection(Proxy.NO_PROXY);
        try {
            connection.setSSLSocketFactory(tls.getSocketFactory());
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(5000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            if (!data.isEmpty()) {
                byte[] payload = data.getBytes(StandardCharsets.UTF_8);
                if (payload.length > ("mobile-archive".equals(route) ? 33 * 1024 * 1024 : 128 * 1024)) throw new IllegalArgumentException("request too large");
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                connection.setFixedLengthStreamingMode(payload.length);
                connection.setDoOutput(true);
                try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            }
            int status = connection.getResponseCode();
            try (InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                return new Reply(status, read(stream, MAX_RESPONSE));
            }
        } finally {
            connection.disconnect();
        }
    }

    void close() {
        closed = true;
        worker.shutdownNow();
    }
}
