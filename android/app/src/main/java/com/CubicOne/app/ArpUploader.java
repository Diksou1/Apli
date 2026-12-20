package com.CubicOne.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sube notificaciones Yape directo al backend (POST /arp/notification con x-arp-key).
 * Si falla la red, quedan en la cola persistente y se reintentan en la siguiente notificación
 * o al abrir la app.
 */
final class ArpUploader {
    private static final String TAG = "ApliARP";
    private static final String PREFS = "apli_arp_cfg";
    private static final String KEY_API = "apiBase";
    private static final String KEY_DEVICE = "deviceKey";
    private static final ExecutorService EXEC = Executors.newSingleThreadExecutor();

    private ArpUploader() {}

    static void saveConfig(Context ctx, String apiBase, String deviceKey) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_API, apiBase.replaceAll("/+$", ""))
            .putString(KEY_DEVICE, deviceKey)
            .apply();
        Log.i(TAG, "config guardada");
    }

    static boolean isConfigured(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return !sp.getString(KEY_API, "").isEmpty() && !sp.getString(KEY_DEVICE, "").isEmpty();
    }

    /** Encola y sube en segundo plano (primero la cola pendiente, luego la nueva). */
    static void uploadAsync(Context ctx, String raw, String pkg, long postedAt) {
        final Context app = ctx.getApplicationContext();
        ArpNotificationListenerService.enqueue(app, raw, pkg, postedAt);
        flushQueueAsync(app);
    }

    static void flushQueueAsync(Context ctx) {
        final Context app = ctx.getApplicationContext();
        EXEC.execute(() -> flushQueue(app));
    }

    private static void flushQueue(Context ctx) {
        if (!isConfigured(ctx)) return;
        JSONArray arr = ArpNotificationListenerService.drainQueue(ctx);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            String raw = o.optString("raw", "");
            if (raw.trim().isEmpty()) continue;
            String pkg = o.optString("packageName", "");
            long ts = o.optLong("ts", System.currentTimeMillis());
            if (!post(ctx, raw, pkg, ts)) {
                ArpNotificationListenerService.enqueue(ctx, raw, pkg, ts);
            }
        }
    }

    private static boolean post(Context ctx, String raw, String pkg, long postedAt) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String api = sp.getString(KEY_API, "");
        String key = sp.getString(KEY_DEVICE, "");
        HttpURLConnection conn = null;
        try {
            JSONObject body = new JSONObject();
            body.put("raw", raw);
            body.put("packageName", pkg == null ? "" : pkg);
            body.put("postedAt", postedAt);
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);

            conn = (HttpURLConnection) new URL(api + "/arp/notification").openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            conn.setRequestProperty("x-arp-key", key);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
            int code = conn.getResponseCode();
            Log.i(TAG, "upload status=" + code);
            // Solo 2xx cuenta como guardado. 4xx/5xx se reintenta (un 401 JWT no debe tirar el pago).
            return code >= 200 && code < 300;
        } catch (Exception e) {
            Log.w(TAG, "upload falló, queda en cola", e);
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
