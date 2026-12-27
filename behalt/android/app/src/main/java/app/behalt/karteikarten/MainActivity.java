package app.behalt.karteikarten;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;

/** Zeigt die Web-App aus den Assets und ergänzt, was eine WebView allein nicht kann. */
public class MainActivity extends Activity {
    // Von Google für App-Inhalte reservierte Adresse; sie zeigt auf nichts im Internet.
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int PICK = 1, SAVE = 2, NOTIFY = 3;
    private static final int MAX_SHARED = 10 * 1024 * 1024;
    private static final int MIN_WEBVIEW = 123;   // ab hier kennt CSS light-dark()

    private FrameLayout root;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private String toSave, wantedTime;
    private volatile String shared;
    private TextToSpeech tts;
    private boolean ttsReady;
    private int top, bottom;
    private long lastCrash;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.grund));
        setContentView(root);
        edgeToEdge();
        createWeb();
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
        if (state == null) receive(getIntent());
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        checkWebView();
    }

    // ---------- Fenster ----------

    private void edgeToEdge() {
        Window w = getWindow();
        boolean light = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) != Configuration.UI_MODE_NIGHT_YES;
        if (Build.VERSION.SDK_INT < 35) {
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            int bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c = w.getDecorView().getWindowInsetsController();
            if (c != null) c.setSystemBarsAppearance(light ? bars : 0, bars);
        } else {
            int f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if (light) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            w.getDecorView().setSystemUiVisibility(f);
        }
        // Oben und unten reicht die Seite unter die Leisten und bekommt deren Höhe als CSS-Wert;
        // seitliche Aussparungen und die Tastatur verkleinern die Ansicht selbst.
        root.setOnApplyWindowInsetsListener((v, in) -> {
            int left, right, keyboard;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left;
                right = bars.right;
                top = bars.top;
                bottom = bars.bottom;
                keyboard = in.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                left = in.getSystemWindowInsetLeft();
                right = in.getSystemWindowInsetRight();
                top = in.getSystemWindowInsetTop();
                bottom = in.getSystemWindowInsetBottom();
                keyboard = bottom > dp(120) ? bottom : 0;   // vor Android 11 zählt die Tastatur hier mit
            }
            if (keyboard > 0) bottom = 0;
            v.setPadding(left, 0, right, keyboard);
            sendInsets();
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
        });
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void sendInsets() {
        float d = getResources().getDisplayMetrics().density;
        js(String.format(Locale.ROOT, "{const s=(document.documentElement||{}).style;if(s){s.setProperty('--oben','%.1fpx');s.setProperty('--unten','%.1fpx')}}", top / d, bottom / d));
    }

    // ---------- WebView ----------

    private void createWeb() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        web.addJavascriptInterface(new Bridge(), "BehaltAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                // Endungen wie .csv kennen viele Dateiverwaltungen nicht; außer bei Bildern alles anbieten
                boolean image = p.getAcceptTypes().length == 1 && "image/*".equals(p.getAcceptTypes()[0]);
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(image ? "image/*" : "*/*");
                if (open(i, PICK)) return true;
                picker = null;
                return false;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null ? "" : u.getPath();
            try {
                InputStream in = getAssets().open("web" + path);
                Map<String, String> h = Collections.singletonMap("Cache-Control", "no-cache");
                return new WebResourceResponse(mime(path), text(path) ? "utf-8" : null, 200, "OK", h, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            String scheme = r.getUrl().getScheme();
            if ("https".equals(scheme) || "http".equals(scheme)) open(new Intent(Intent.ACTION_VIEW, r.getUrl()), 0);
            return true;   // Fremde Seiten nie hier laden: Sie hätten Zugriff auf die Brücke
        }

        @Override
        public void onPageFinished(WebView v, String url) { sendInsets(); }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Meist aus Speichermangel: neu aufbauen statt abstürzen. Passiert es sofort wieder, aufhören.
            long now = SystemClock.elapsedRealtime();
            boolean again = lastCrash > 0 && now - lastCrash < 30000;
            lastCrash = now;
            root.removeView(web);
            web.destroy();
            web = null;
            if (again) { finish(); return true; }
            createWeb();
            web.loadUrl(START);
            return true;
        }
    }

    private static boolean text(String p) { return p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".css") || p.endsWith(".svg"); }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    private void event(String name, String value) {
        runOnUiThread(() -> js("self.App&&App.native&&App.native(" + JSONObject.quote(name) + "," + value + ")"));
    }

    private void checkWebView() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null) return;
        try {
            if (Integer.parseInt(p.versionName.split("\\.")[0]) >= MIN_WEBVIEW) return;
        } catch (NumberFormatException e) { return; }
        new AlertDialog.Builder(this).setTitle(R.string.webview_title).setMessage(R.string.webview_text)
            .setPositiveButton(R.string.webview_update, (d, w) -> open(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + p.packageName)), 0))
            .setNegativeButton(R.string.later, null).show();
    }

    // ---------- Zurück ----------

    private void back() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(self.App&&App.back&&App.back())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    @Override
    @SuppressWarnings({"deprecation", "GestureBackNavigation"})   // ab Android 13 übernimmt der Callback aus onCreate
    public void onBackPressed() { back(); }

    // ---------- Von anderen Apps geteilt ----------

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        receive(i);
    }

    private void receive(Intent i) {
        String a = i == null ? null : i.getAction();
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        Uri u = null;
        if (Intent.ACTION_VIEW.equals(a)) u = i.getData();
        else if (Intent.ACTION_SEND.equals(a)) {
            if (Build.VERSION.SDK_INT >= 33) u = i.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
            else u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (u == null && t != null) { shared = t.toString(); event("geteilt", "1"); return; }
        }
        // Nur Inhalte anderer Apps, keine Pfade in die eigenen Daten
        if (u == null || !"content".equals(u.getScheme()) || (getPackageName() + ".teilen").equals(u.getAuthority())) return;
        final Uri src = u;
        new Thread(() -> {
            try (InputStream in = getContentResolver().openInputStream(src)) {
                if (in == null) throw new IOException();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) {
                    out.write(b, 0, n);
                    if (out.size() > MAX_SHARED) throw new IOException();
                }
                shared = new String(out.toByteArray(), StandardCharsets.UTF_8);
                event("geteilt", "1");
            } catch (IOException | RuntimeException e) {
                event("lesen", "false");
            }
        }).start();
    }

    // ---------- Ergebnisse ----------

    private boolean open(Intent i, int code) {
        try {
            if (code == 0) startActivity(i); else startActivityForResult(i, code);
            return true;
        } catch (ActivityNotFoundException e) { return false; }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK && picker != null) {
            picker.onReceiveValue(u == null ? null : new Uri[] { u });
            picker = null;
        }
        if (code == SAVE) {
            final String text = toSave;
            toSave = null;
            if (u == null || text == null) return;
            new Thread(() -> {
                boolean ok = false;
                try (OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
                    if (out != null) { out.write(text.getBytes(StandardCharsets.UTF_8)); ok = true; }
                } catch (IOException | RuntimeException e) { ok = false; }
                event("gespeichert", String.valueOf(ok));
            }).start();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code != NOTIFY || wantedTime == null) return;
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        Reminder.set(this, ok, wantedTime);
        event("erinnerung", String.valueOf(ok));
        wantedTime = null;
    }

    // ---------- Lebenszyklus ----------

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() {
        if (tts != null) tts.stop();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        Reminder.clear(this);
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---------- Brücke zur Seite (Gegenstück: js/native.js); Aufrufe kommen nicht im UI-Thread an ----------

    private final class Bridge {
        @JavascriptInterface
        public void speak(String text, String lang) {
            runOnUiThread(() -> {
                if (tts == null) {
                    tts = new TextToSpeech(MainActivity.this, st -> {
                        ttsReady = st == TextToSpeech.SUCCESS;
                        if (ttsReady) say(text, lang); else event("stimme", "false");
                    });
                } else if (ttsReady) say(text, lang);
                else event("stimme", "false");
            });
        }

        private void say(String text, String lang) {
            if (tts.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) { event("stimme", "false"); return; }
            tts.setSpeechRate(0.95f);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "karte");
        }

        @JavascriptInterface
        public void hush() { runOnUiThread(() -> { if (tts != null) tts.stop(); }); }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Behalt", text)));
        }

        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                toSave = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                if (!open(i, SAVE)) event("gespeichert", "false");
            });
        }

        @JavascriptInterface
        public void shareText(String text) {
            open(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null), 0);
        }

        @JavascriptInterface
        public void shareFile(String name, String text) {
            try {
                File f = ShareProvider.file(MainActivity.this, name);
                try (FileOutputStream out = new FileOutputStream(f)) { out.write(text.getBytes(StandardCharsets.UTF_8)); }
                Uri u = ShareProvider.uri(MainActivity.this, f);
                Intent i = new Intent(Intent.ACTION_SEND).setType("application/json").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri(name, u));   // ohne ClipData gilt die Leseerlaubnis nicht für die Auswahl
                open(Intent.createChooser(i, null), 0);
            } catch (IOException e) { event("gespeichert", "false"); }
        }

        @JavascriptInterface
        public String takeShared() {
            String s = shared;
            shared = null;
            return s == null ? "" : s;
        }

        @JavascriptInterface
        public String reminder() { return Reminder.state(MainActivity.this); }

        @JavascriptInterface
        public void setReminder(boolean on, String time) {
            runOnUiThread(() -> {
                if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    wantedTime = time;
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFY);
                    return;
                }
                Reminder.set(MainActivity.this, on, time);
                if (on && !Reminder.allowed(MainActivity.this)) event("erinnerung", "false");
            });
        }

        @JavascriptInterface
        public void plan(String json) { Reminder.plan(MainActivity.this, json); }
    }
}
