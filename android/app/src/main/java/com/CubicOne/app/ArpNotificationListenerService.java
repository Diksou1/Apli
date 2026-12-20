package com.CubicOne.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.app.Notification;
import android.os.Bundle;
import android.util.Log;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lee notificaciones Yape/BCP. Encola si el bridge JS aun no esta listo.
 */
public class ArpNotificationListenerService extends NotificationListenerService {
    private static final String TAG = "ApliARP";
    private static final String PREFS = "apli_arp_queue";
    private static final String KEY_Q = "pending";
    private static ArpNotificationsPlugin pluginRef;

    public static void setPlugin(ArpNotificationsPlugin plugin) {
        pluginRef = plugin;
        if (plugin != null) {
            try {
                plugin.flushPendingQueue();
            } catch (Exception e) {
                Log.w(TAG, "flush on setPlugin", e);
            }
        }
    }

    /** La Activity se destruyó: no emitir a una WebView muerta (se perdería el pago). */
    public static void clearPlugin(ArpNotificationsPlugin plugin) {
        if (pluginRef == plugin) pluginRef = null;
    }

    public static boolean isEnabled(Context context) {
        String pkg = context.getPackageName();
        String flat = Settings.Secure.getString(
            context.getContentResolver(),
            "enabled_notification_listeners"
        );
        if (flat == null || flat.isEmpty()) return false;
        for (String part : flat.split(":")) {
            ComponentName cn = ComponentName.unflattenFromString(part);
            if (cn != null && pkg.equals(cn.getPackageName())) return true;
        }
        return flat.toLowerCase(Locale.US).contains(pkg.toLowerCase(Locale.US));
    }

    public static void openSettings(Context context) {
        Intent intent = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        Log.i(TAG, "listener connected");
        if (ArpUploader.isConfigured(getApplicationContext())) {
            ArpUploader.flushQueueAsync(getApplicationContext());
        } else if (pluginRef != null) {
            try { pluginRef.flushPendingQueue(); } catch (Exception ignored) {}
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = String.valueOf(sbn.getPackageName() == null ? "" : sbn.getPackageName()).toLowerCase(Locale.US);
        if (!isPaymentPackage(pkg)) {
            Log.d(TAG, "skip pkg=" + pkg);
            return;
        }

        Notification n = sbn.getNotification();
        if (n == null) return;
        // Samsung a veces solo entrega el resumen del grupo; el backend es idempotente.
        Bundle extras = n.extras;
        if (extras == null) return;

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence bigCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        CharSequence inboxCs = null;
        try {
            CharSequence[] lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            if (lines != null && lines.length > 0) {
                StringBuilder ib = new StringBuilder();
                for (CharSequence line : lines) {
                    if (line != null && line.length() > 0) ib.append(line).append('\n');
                }
                inboxCs = ib.toString();
            }
        } catch (Exception ignored) {}

        String title = titleCs == null ? "" : titleCs.toString().trim();
        String text = textCs == null ? "" : textCs.toString().trim();
        String big = bigCs == null ? "" : bigCs.toString().trim();
        String inbox = inboxCs == null ? "" : inboxCs.toString().trim();

        StringBuilder raw = new StringBuilder();
        if (!title.isEmpty()) raw.append(title).append('\n');
        if (!big.isEmpty()) raw.append(big);
        else if (!inbox.isEmpty()) raw.append(inbox);
        else if (!text.isEmpty()) raw.append(text);

        String payload = raw.toString().trim();
        if (payload.isEmpty()) {
            Log.d(TAG, "empty payload pkg=" + pkg);
            return;
        }

        boolean ok = isYapePackage(pkg) || looksLikeYape(payload) || looksLikeYape(title + " " + text);
        if (!ok) {
            Log.d(TAG, "filtered payload=" + payload.substring(0, Math.min(80, payload.length())));
            return;
        }

        Log.i(TAG, "yape hit pkg=" + pkg + " len=" + payload.length());
        deliverOrQueue(payload, pkg, sbn.getPostTime());
    }

    private void deliverOrQueue(String payload, String pkg, long postedAt) {
        Context ctx = getApplicationContext();
        if (ArpUploader.isConfigured(ctx)) {
            ArpUploader.uploadAsync(ctx, payload, pkg, postedAt);
            if (pluginRef != null) {
                try { pluginRef.emitYapeNotification(payload, pkg, postedAt); } catch (Exception ignored) {}
            }
            return;
        }
        if (pluginRef != null) {
            try {
                pluginRef.emitYapeNotification(payload, pkg, postedAt);
                return;
            } catch (Exception e) {
                Log.w(TAG, "emit failed, queue", e);
            }
        }
        enqueue(ctx, payload, pkg, postedAt);
    }

    static synchronized void enqueue(Context ctx, String payload, String pkg, long postedAt) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(KEY_Q, "[]"));
            JSONObject o = new JSONObject();
            o.put("raw", payload);
            o.put("packageName", pkg == null ? "" : pkg);
            o.put("ts", postedAt > 0 ? postedAt : System.currentTimeMillis());
            arr.put(o);
            while (arr.length() > 100) {
                JSONArray next = new JSONArray();
                for (int i = 1; i < arr.length(); i++) next.put(arr.get(i));
                arr = next;
            }
            sp.edit().putString(KEY_Q, arr.toString()).commit();
            Log.i(TAG, "queued pending=" + arr.length());
        } catch (Exception e) {
            Log.e(TAG, "enqueue", e);
        }
    }

    static synchronized JSONArray drainQueue(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
            String raw = sp.getString(KEY_Q, "[]");
            sp.edit().putString(KEY_Q, "[]").commit();
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static boolean isYapePackage(String pkg) {
        return pkg.contains("yape")
            || pkg.equals("com.bcp.innovacion.yapeapp")
            || pkg.equals("com.bcp.bo.wallet")
            || pkg.contains("com.bcp.innovacion");
    }

    private static boolean isPaymentPackage(String pkg) {
        if (isYapePackage(pkg)) return true;
        if (pkg.contains("bcp") || pkg.contains("viabcp")) return true;
        if (pkg.contains("peru") && pkg.contains("bank")) return true;
        return pkg.contains("com.bcp.");
    }

    private static boolean looksLikeYape(String s) {
        String t = s.toLowerCase(Locale.US);
        if (t.contains("yape") || t.contains("yapearon") || t.contains("te yapearon")) return true;
        if (t.contains("recibiste") || t.contains("te enviaron") || t.contains("transferencia")) return true;
        if ((t.contains("s/") || t.contains("soles")) && t.matches("(?s).*\\d+.*")) return true;
        return false;
    }
}