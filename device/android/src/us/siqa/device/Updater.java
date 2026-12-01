package us.siqa.device;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Keeps Siqa Home current without anyone touching the tablet.
 *
 * Screens: the home screen, Gems, settings, Quran tab — built from siqa-web-app/device/web on every
 * deploy and served at siqa.us/device/. The tablet checks version.txt every few minutes, downloads
 * index.html when it changes and keeps it, so it keeps working offline. The copy inside the APK is
 * only used until the first download.
 *
 * App: the native shell (this code) — built by the "Siqa Home APK" GitHub Action, which publishes
 * manifest.json + the APK to the repo's "device-latest" release. Installed silently (device owner).
 * Android itself refuses an APK not signed with this app's key; we also check that before installing.
 */
public class Updater {
    static final String SITE = "https://www.siqa.us/device/";
    static final String MANIFEST_URL = "https://github.com/solostack25/siqa-web-app/releases/download/device-latest/manifest.json";
    private static final String MARKER = "<!-- siqa-home ";

    public interface Listener { void webUpdated(); void status(String s); }

    private final Activity act;
    private final SharedPreferences prefs;
    private final Listener listener;
    private volatile boolean busy = false;
    private long lastAppCheck = 0;

    Updater(Activity act, SharedPreferences prefs, Listener l) { this.act = act; this.prefs = prefs; this.listener = l; }

    /** The downloaded screens, if there are any yet. */
    static File activeWebFile(Context c, SharedPreferences prefs) {
        File f = new File(c.getFilesDir(), "web/index.html");
        return f.exists() && prefs.getString("webVersion", null) != null ? f : null;
    }

    int appVersionCode() {
        try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    String webVersion() { return prefs.getString("webVersion", "built-in"); }

    /** Screens every call; the app at most every 6 hours unless forced. */
    void checkAsync(final boolean forceApp) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            public void run() {
                try {
                    checkScreens();
                    if (forceApp || System.currentTimeMillis() - lastAppCheck > 6 * 3600 * 1000L) { lastAppCheck = System.currentTimeMillis(); checkApp(); }
                } catch (Exception e) { listener.status("Update check failed: " + e.getMessage()); }
                finally { busy = false; }
            }
        }).start();
    }

    private void checkScreens() throws Exception {
        String v = new String(download(SITE + "version.txt?t=" + System.currentTimeMillis()), "UTF-8").trim();
        if (v.isEmpty() || v.length() > 64 || v.equals(prefs.getString("webVersion", ""))) { listener.status("Up to date · screens " + webVersion()); return; }
        byte[] html = download(SITE + "index.html?v=" + v);
        String head = new String(html, 0, Math.min(html.length, 80), "UTF-8");
        if (!head.startsWith(MARKER) || html.length < 10000) { listener.status("Screen update skipped: unexpected file"); return; }
        File dir = new File(act.getFilesDir(), "web");
        dir.mkdirs();
        File tmp = new File(dir, "index.html.tmp");
        FileOutputStream out = new FileOutputStream(tmp);
        out.write(html);
        out.close();
        File dest = new File(dir, "index.html");
        if (!tmp.renameTo(dest)) throw new Exception("could not save");
        prefs.edit().putString("webVersion", v).apply();
        listener.status("New screens ready (" + v + ")");
        listener.webUpdated();
    }

    private void checkApp() throws Exception {
        byte[] raw = download(MANIFEST_URL + "?t=" + System.currentTimeMillis());
        JSONObject m = new JSONObject(new String(raw, "UTF-8"));
        JSONObject apk = m.optJSONObject("apk");
        if (apk == null || apk.optInt("versionCode", 0) <= appVersionCode()) return;
        listener.status("Downloading app update " + apk.optString("versionName", String.valueOf(apk.optInt("versionCode"))));
        byte[] bytes = download(apk.getString("url"));
        if (!sha256(bytes).equalsIgnoreCase(apk.getString("sha256"))) { listener.status("App update rejected: checksum"); return; }
        if (!sameSigner(bytes)) { listener.status("App update rejected: not signed by Siqa"); return; }
        install(bytes);
    }

    /** The update must be signed with the same key as the installed app. */
    private boolean sameSigner(byte[] apk) {
        try {
            File f = new File(act.getCacheDir(), "check.apk");
            FileOutputStream o = new FileOutputStream(f); o.write(apk); o.close();
            PackageManager pm = act.getPackageManager();
            PackageInfo other = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
            PackageInfo mine = pm.getPackageInfo(act.getPackageName(), PackageManager.GET_SIGNATURES);
            f.delete();
            if (other == null || other.signatures == null || mine.signatures == null) return false;
            if (!act.getPackageName().equals(other.packageName)) return false;
            return Arrays.equals(sigs(other.signatures), sigs(mine.signatures));
        } catch (Exception e) { return false; }
    }

    private static String[] sigs(Signature[] s) throws Exception {
        String[] out = new String[s.length];
        for (int i = 0; i < s.length; i++) out[i] = sha256(s[i].toByteArray());
        Arrays.sort(out);
        return out;
    }

    private void install(byte[] apk) throws Exception {
        PackageInstaller pi = act.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(act.getPackageName());
        int id = pi.createSession(params);
        PackageInstaller.Session s = pi.openSession(id);
        OutputStream os = s.openWrite("siqa-home.apk", 0, apk.length);
        os.write(apk);
        s.fsync(os);
        os.close();
        Intent i = new Intent(act, InstallReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | 33554432; // FLAG_MUTABLE (API 31+): the system adds the status extras
        PendingIntent p = PendingIntent.getBroadcast(act, id, i, flags);
        listener.status("Installing app update");
        s.commit(p.getIntentSender());
        s.close();
    }

    static String sha256(byte[] b) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-256").digest(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : d) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private static byte[] download(String url) throws Exception {
        URL u = new URL(url);
        for (int hops = 0; hops < 5; hops++) {
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect without location");
                u = new URL(u, loc);
                if (!"https".equals(u.getProtocol())) throw new Exception("insecure redirect");
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("HTTP " + code); }
            InputStream in = c.getInputStream();
            try { return readAll(in); } finally { in.close(); c.disconnect(); }
        }
        throw new Exception("too many redirects");
    }

    static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return bo.toByteArray();
    }
}
