package us.siqa.device;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * In-app Wi-Fi setup. Joining networks from an app only works when Siqa Home is the device owner
 * (Android 10+ blocks it for ordinary apps); otherwise the caller falls back to Android's Wi-Fi settings.
 */
class Wifi {
    private static final int KEYMGMT_SAE = 8; // WifiConfiguration.KeyMgmt.SAE (WPA3), API 29+

    private final Context ctx;
    private final WifiManager wm;
    private final ConnectivityManager cm;

    Wifi(Context c) {
        ctx = c.getApplicationContext();
        wm = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
        cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
    }

    private static String security(String caps) {
        if (caps == null) return "open";
        if (caps.contains("EAP")) return "enterprise";
        if (caps.contains("SAE") && !caps.contains("PSK")) return "wpa3";
        if (caps.contains("PSK") || caps.contains("WPA")) return "wpa";
        if (caps.contains("WEP")) return "wep";
        return "open";
    }

    private static String unquote(String s) {
        if (s == null) return "";
        if (s.length() >= 2 && s.startsWith("\"") && s.endsWith("\"")) return s.substring(1, s.length() - 1);
        return s;
    }

    String currentSsid() {
        try {
            WifiInfo i = wm.getConnectionInfo();
            String s = unquote(i == null ? null : i.getSSID());
            return s.equals("<unknown ssid>") ? "" : s;
        } catch (Exception e) { return ""; }
    }

    boolean online() {
        try {
            Network n = cm.getActiveNetwork();
            if (n == null) return false;
            NetworkCapabilities c = cm.getNetworkCapabilities(n);
            return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Exception e) { return false; }
    }

    String status(boolean owner) {
        try {
            JSONObject o = new JSONObject();
            o.put("enabled", wm.isWifiEnabled());
            o.put("ssid", currentSsid());
            o.put("online", online());
            o.put("owner", owner);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    /** Starts a scan and returns what's known now; call again a few seconds later for fresh results. */
    String scan() {
        try {
            if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
            wm.startScan();
            List<ScanResult> list = wm.getScanResults();
            Map<String, ScanResult> best = new HashMap<String, ScanResult>();
            if (list != null) for (ScanResult r : list) {
                if (r.SSID == null || r.SSID.length() == 0) continue;
                ScanResult b = best.get(r.SSID);
                if (b == null || r.level > b.level) best.put(r.SSID, r);
            }
            String cur = currentSsid();
            JSONArray out = new JSONArray();
            for (ScanResult r : best.values()) {
                JSONObject o = new JSONObject();
                o.put("ssid", r.SSID);
                o.put("level", WifiManager.calculateSignalLevel(r.level, 4));
                o.put("security", security(r.capabilities));
                o.put("connected", r.SSID.equals(cur));
                out.put(o);
            }
            return out.toString();
        } catch (Exception e) { return "[]"; }
    }

    /** Returns "ok", "unsupported", "needs_settings" or "error: ...". */
    String connect(String ssid, String password, String security, boolean hidden) {
        try {
            if ("enterprise".equals(security) || "wep".equals(security)) return "unsupported";
            if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
            WifiConfiguration c = new WifiConfiguration();
            c.SSID = "\"" + ssid + "\"";
            c.hiddenSSID = hidden;
            if ("open".equals(security)) {
                c.allowedKeyManagement.set(WifiConfiguration.KeyMgmt.NONE);
            } else {
                c.preSharedKey = "\"" + password + "\"";
                c.allowedKeyManagement.set("wpa3".equals(security) ? KEYMGMT_SAE : WifiConfiguration.KeyMgmt.WPA_PSK);
            }
            int id = -1;
            List<WifiConfiguration> existing = null;
            try { existing = wm.getConfiguredNetworks(); } catch (Exception ignored) { }
            if (existing != null) for (WifiConfiguration e : existing) {
                if (c.SSID.equals(e.SSID)) { c.networkId = e.networkId; id = wm.updateNetwork(c); break; }
            }
            if (id == -1) id = wm.addNetwork(c);
            if (id == -1) return "needs_settings";
            wm.disconnect();
            boolean ok = wm.enableNetwork(id, true);
            wm.reconnect();
            return ok ? "ok" : "needs_settings";
        } catch (SecurityException se) {
            return "needs_settings";
        } catch (Exception e) {
            return "error: " + e.getMessage();
        }
    }
}
