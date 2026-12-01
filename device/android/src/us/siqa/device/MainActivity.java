package us.siqa.device;

import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.IntentFilter;
import android.os.UserManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.io.InputStream;

public class MainActivity extends Activity {
    private static final String ASSET_HOST = "device.siqa.local";
    private static final String HOME_URL = "https://" + ASSET_HOST + "/index.html";
    private static final long IDLE_MS = 20 * 60 * 1000L;

    private FrameLayout root, fullscreenBox;
    private WebView home, gems;
    private TextView homeButton;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private ValueCallback<Uri[]> fileCallback;
    private final Handler handler = new Handler();
    private long lastTouch = System.currentTimeMillis();
    private SharedPreferences prefs;
    private DevicePolicyManager dpm;
    private Updater updater;
    private Wifi wifi;
    private Voice voice;
    private volatile String updateStatus = "";
    private static final long UPDATE_EVERY_MS = 5 * 60 * 1000L; // screens; the app itself is checked every 6 hours
    private ComponentName admin;
    private String shownUrl = null;

    private boolean isOwner() {
        return dpm != null && dpm.isDeviceOwnerApp(getPackageName());
    }

    private boolean kioskWanted() {
        return prefs.getBoolean("kiosk", isOwner());
    }

    /** Full lockdown when Siqa Home is the device owner. Safe to call repeatedly. */
    private void applyOwnerPolicies() {
        if (!isOwner()) return;
        try {
            dpm.setLockTaskPackages(admin, new String[]{
                    getPackageName(), "com.google.android.documentsui", "com.android.documentsui"});
            IntentFilter home = new IntentFilter(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, home, new ComponentName(this, MainActivity.class));
            dpm.setKeyguardDisabled(admin, true);
            dpm.setStatusBarDisabled(admin, true);
            dpm.addUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT);
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "7");
        } catch (Exception ignored) { }
        // Wi-Fi scanning needs location permission and location turned on
        String[] perms = { "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION", "android.permission.RECORD_AUDIO" };
        for (String p : perms) {
            try { dpm.setPermissionGrantState(admin, getPackageName(), p, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED); } catch (Exception ignored) { }
        }
        try {
            DevicePolicyManager.class.getMethod("setLocationEnabled", ComponentName.class, boolean.class).invoke(dpm, admin, true);
        } catch (Exception ignored) { }
    }

    private void releaseOwner() {
        if (!isOwner()) return;
        try { stopLockTask(); } catch (Exception ignored) { }
        try {
            dpm.clearPackagePersistentPreferredActivities(admin, getPackageName());
            dpm.setKeyguardDisabled(admin, false);
            dpm.setStatusBarDisabled(admin, false);
            dpm.clearUserRestriction(admin, UserManager.DISALLOW_SAFE_BOOT);
            dpm.setGlobalSetting(admin, Settings.Global.STAY_ON_WHILE_PLUGGED_IN, "0");
            dpm.setLockTaskPackages(admin, new String[]{});
            dpm.clearDeviceOwnerApp(getPackageName());
        } catch (Exception ignored) { }
        prefs.edit().putBoolean("kiosk", false).apply();
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("siqa", Context.MODE_PRIVATE);
        dpm = (DevicePolicyManager) getSystemService(Context.DEVICE_POLICY_SERVICE);
        wifi = new Wifi(this);
        admin = new ComponentName(this, AdminReceiver.class);
        applyOwnerPolicies();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0a0f1c"));

        home = makeWebView();
        home.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (ASSET_HOST.equals(u.getHost())) {
                    String path = u.getPath();
                    if (path == null || path.equals("/")) path = "/index.html";
                    try {
                        java.io.File ota = path.equals("/index.html") ? Updater.activeWebFile(MainActivity.this, prefs) : null;
                        InputStream in = ota != null ? new java.io.FileInputStream(ota) : getAssets().open(path.substring(1));
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript" : "application/octet-stream";
                        return new WebResourceResponse(mime, "utf-8", in);
                    } catch (Exception e) {
                        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
                    }
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !url.startsWith("https://" + ASSET_HOST);
            }
        });
        home.addJavascriptInterface(new Bridge(), "SiqaDevice");
        root.addView(home, match());

        gems = makeWebView();
        gems.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                // stay inside the app: web links load here, app/intent links are ignored
                return !(url.startsWith("https://") || url.startsWith("http://"));
            }
        });
        gems.setVisibility(View.GONE);
        root.addView(gems, match());

        homeButton = new TextView(this);
        homeButton.setText("←  Home");
        homeButton.setTextColor(Color.parseColor("#0a0f1c"));
        homeButton.setTextSize(17);
        homeButton.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        homeButton.setGravity(Gravity.CENTER);
        int pad = dp(22);
        homeButton.setPadding(pad, 0, pad, 0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#d4ac73"));
        bg.setCornerRadius(dp(26));
        homeButton.setBackground(bg);
        homeButton.setElevation(dp(8));
        homeButton.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { showHome(); }
        });
        FrameLayout.LayoutParams hp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(52), Gravity.BOTTOM | Gravity.LEFT);
        hp.setMargins(dp(20), 0, 0, dp(20));
        homeButton.setVisibility(View.GONE);
        root.addView(homeButton, hp);

        fullscreenBox = new FrameLayout(this);
        fullscreenBox.setBackgroundColor(Color.BLACK);
        fullscreenBox.setVisibility(View.GONE);
        root.addView(fullscreenBox, match());

        setContentView(root);
        home.loadUrl(HOME_URL);
        voice = new Voice(this, home);

        updater = new Updater(this, prefs, new Updater.Listener() {
            public void webUpdated() {
                runOnUiThread(new Runnable() { public void run() {
                    home.evaluateJavascript("window.siqaUpdateReady && window.siqaUpdateReady()", null);
                } });
            }
            public void status(String st) { updateStatus = st; }
        });
        handler.postDelayed(updateCheck, 15000);
        handler.postDelayed(idleCheck, 30000);
    }

    private FrameLayout.LayoutParams match() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private WebView makeWebView() {
        WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setAllowFileAccess(false);
        w.setBackgroundColor(Color.parseColor("#0a0f1c"));
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback cb) {
                if (customView != null) { cb.onCustomViewHidden(); return; }
                customView = view; customCallback = cb;
                fullscreenBox.addView(view, match());
                fullscreenBox.setVisibility(View.VISIBLE);
                immersive();
            }

            @Override
            public void onHideCustomView() { exitFullscreenVideo(); }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("audio/*");
                    startActivityForResult(Intent.createChooser(i, "Choose athan audio"), 7);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        return w;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == 21 && results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) voice.listen();
        else if (code == 21) home.evaluateJavascript("window.siqaVoice && window.siqaVoice('error','permission')", null);
    }

    @Override
    protected void onDestroy() {
        if (voice != null) voice.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == 7 && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    private void exitFullscreenVideo() {
        if (customView == null) return;
        fullscreenBox.removeView(customView);
        fullscreenBox.setVisibility(View.GONE);
        customView = null;
        if (customCallback != null) customCallback.onCustomViewHidden();
        customCallback = null;
        immersive();
    }

    private void openGems(String url) {
        String cur = gems.getUrl();
        if (url != null && (!url.equals(shownUrl) || cur == null || !cur.startsWith(url))) { gems.loadUrl(url); shownUrl = url; }
        gems.onResume();
        gems.setVisibility(View.VISIBLE);
        homeButton.setVisibility(View.VISIBLE);
        homeButton.bringToFront();
        lastTouch = System.currentTimeMillis();
    }

    private void showHome() {
        exitFullscreenVideo();
        if (gems.getVisibility() == View.VISIBLE) {
            gems.evaluateJavascript("document.querySelectorAll('video,audio').forEach(function(m){m.pause()})", null);
            gems.onPause();
            gems.setVisibility(View.GONE);
        }
        homeButton.setVisibility(View.GONE);
    }

    private final Runnable updateCheck = new Runnable() {
        public void run() {
            updater.checkAsync(false);
            handler.postDelayed(this, UPDATE_EVERY_MS);
        }
    };

    private final Runnable idleCheck = new Runnable() {
        public void run() {
            if (gems.getVisibility() == View.VISIBLE && System.currentTimeMillis() - lastTouch > IDLE_MS) {
                gems.evaluateJavascript("Array.prototype.some.call(document.querySelectorAll('video'),function(v){return !v.paused})",
                        new ValueCallback<String>() {
                            public void onReceiveValue(String playing) {
                                if (!"true".equals(playing)) showHome();
                            }
                        });
            }
            handler.postDelayed(this, 30000);
        }
    };

    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        lastTouch = System.currentTimeMillis();
        return super.dispatchTouchEvent(ev);
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onResume() {
        super.onResume();
        immersive();
        home.onResume();
        if (kioskWanted()) {
            try { startLockTask(); } catch (Exception ignored) { }
        }
    }

    @Override
    public void onBackPressed() {
        if (customView != null) { exitFullscreenVideo(); return; }
        if (gems.getVisibility() == View.VISIBLE) {
            if (gems.canGoBack()) gems.goBack(); else showHome();
            return;
        }
        // in-app screens (Gems, speaker, player) handle Back themselves; the home screen ignores it
        home.evaluateJavascript("window.siqaBack && window.siqaBack()", null);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        return super.onKeyDown(keyCode, event);
    }

    private class Bridge {
        @JavascriptInterface
        public void openGems(final String url) {
            runOnUiThread(new Runnable() { public void run() { MainActivity.this.openGems(url); } });
        }

        @JavascriptInterface
        public void showHome() {
            runOnUiThread(new Runnable() { public void run() { MainActivity.this.showHome(); } });
        }

        @JavascriptInterface
        public void lockKiosk() {
            prefs.edit().putBoolean("kiosk", true).apply();
            runOnUiThread(new Runnable() { public void run() { try { startLockTask(); } catch (Exception ignored) { } } });
        }

        @JavascriptInterface
        public void unlockKiosk() {
            prefs.edit().putBoolean("kiosk", false).apply();
            runOnUiThread(new Runnable() { public void run() { try { stopLockTask(); } catch (Exception ignored) { } } });
        }

        @JavascriptInterface
        public boolean isDeviceOwner() { return isOwner(); }

        @JavascriptInterface
        public boolean voiceAvailable() { return voice.available(); }

        @JavascriptInterface
        public void listen() {
            if (checkSelfPermission("android.permission.RECORD_AUDIO") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(new Runnable() { public void run() {
                    requestPermissions(new String[]{ "android.permission.RECORD_AUDIO" }, 21);
                } });
                return;
            }
            voice.listen();
        }

        @JavascriptInterface
        public void stopListening() { voice.stopListening(); }

        @JavascriptInterface
        public void speak(String text) { voice.speak(text); }

        @JavascriptInterface
        public void stopSpeaking() { voice.stopSpeaking(); }

        @JavascriptInterface
        public String wifiStatus() { return wifi.status(isOwner()); }

        @JavascriptInterface
        public String wifiScan() { return wifi.scan(); }

        @JavascriptInterface
        public String wifiConnect(String ssid, String password, String security, boolean hidden) {
            return wifi.connect(ssid, password, security, hidden);
        }

        @JavascriptInterface
        public void openWifiSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try { stopLockTask(); } catch (Exception ignored) { }
                    try { startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS)); } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public void checkUpdates() { updateStatus = "Checking…"; updater.checkAsync(true); }

        @JavascriptInterface
        public String getUpdateStatus() { return updateStatus; }

        @JavascriptInterface
        public String getVersion() {
            String name = "";
            try { name = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) { }
            return "Siqa Home " + name + " · app " + updater.appVersionCode() + " · screens " + updater.webVersion();
        }

        @JavascriptInterface
        public boolean isKiosk() { return kioskWanted(); }

        @JavascriptInterface
        public void releaseDeviceOwner() {
            runOnUiThread(new Runnable() { public void run() { releaseOwner(); } });
        }

        @JavascriptInterface
        public void openSystemSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try { stopLockTask(); } catch (Exception ignored) { }
                    startActivity(new Intent(Settings.ACTION_SETTINGS));
                }
            });
        }
    }
}
