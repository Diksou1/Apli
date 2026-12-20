package com.CubicOne.app;

import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "ArpNotifications")
public class ArpNotificationsPlugin extends Plugin {
    private static final String TAG = "ApliARP";

    @Override
    public void load() {
        super.load();
        ArpNotificationListenerService.setPlugin(this);
        flushPendingQueue();
    }

    @Override
    protected void handleOnDestroy() {
        ArpNotificationListenerService.clearPlugin(this);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isNotificationAccessEnabled(PluginCall call) {
        boolean enabled = ArpNotificationListenerService.isEnabled(getContext());
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        ret.put("value", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        ArpNotificationListenerService.openSettings(getContext());
        call.resolve();
    }

    /** Guarda API + clave del dispositivo: el servicio sube directo al backend aunque la app esté cerrada. */
    @PluginMethod
    public void configure(PluginCall call) {
        String apiBase = call.getString("apiBase", "");
        String deviceKey = call.getString("deviceKey", "");
        if (apiBase == null || apiBase.isEmpty() || deviceKey == null || deviceKey.isEmpty()) {
            call.reject("apiBase y deviceKey requeridos");
            return;
        }
        ArpUploader.saveConfig(getContext(), apiBase, deviceKey);
        ArpUploader.flushQueueAsync(getContext());
        JSObject ret = new JSObject();
        ret.put("configured", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void drainPending(PluginCall call) {
        int n = flushPendingQueue();
        JSObject ret = new JSObject();
        ret.put("flushed", n);
        call.resolve(ret);
    }

    public void emitYapeNotification(String raw, String packageName, long postedAt) {
        JSObject data = new JSObject();
        data.put("raw", raw);
        data.put("text", raw);
        data.put("packageName", packageName == null ? "" : packageName);
        data.put("postedAt", postedAt);
        Log.i(TAG, "emit to JS len=" + (raw == null ? 0 : raw.length()));
        notifyListeners("yapeNotification", data);
    }

    public int flushPendingQueue() {
        if (ArpUploader.isConfigured(getContext())) {
            ArpUploader.flushQueueAsync(getContext());
            return 0;
        }
        try {
            JSONArray arr = ArpNotificationListenerService.drainQueue(getContext());
            int n = 0;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                String raw = o.optString("raw", "");
                String pkg = o.optString("packageName", "");
                long ts = o.optLong("ts", System.currentTimeMillis());
                if (raw == null || raw.trim().isEmpty()) continue;
                emitYapeNotification(raw, pkg, ts);
                n++;
            }
            if (n > 0) Log.i(TAG, "flushed " + n);
            return n;
        } catch (Exception e) {
            Log.w(TAG, "flushPendingQueue", e);
            return 0;
        }
    }
}
