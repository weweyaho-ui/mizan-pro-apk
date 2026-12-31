package com.mizan.accounting;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class MainActivity extends Activity {

    private static final String START_URL = "file:///android_asset/www/index.html";
    private static final String LOCAL_PREFIX = "file:///android_asset/www/";
    private static final int REQ_SAVE_FILE = 1001;
    private static final int REQ_OPEN_FILE = 1002;

    private static final int LIGHT_STATUS_BG = Color.parseColor("#0A2A4D");
    private static final int LIGHT_NAV_BG = Color.parseColor("#FFFFFF");
    private static final int LIGHT_PAGE_BG = Color.parseColor("#F3F6FA");
    private static final int DARK_BG = Color.parseColor("#0B1220");
    private static final int DARK_NAV_BG = Color.parseColor("#131E32");

    private static final Set<String> ALLOWED_EXTERNAL_SCHEMES = new HashSet<String>(
            Arrays.asList("https", "http", "whatsapp", "tel", "sms", "mailto")
    );

    FrameLayout rootLayout;
    WebView webView;
    boolean darkBars = false;
    private String pendingSaveContent = null;
    private String pendingSaveMime = null;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(LIGHT_PAGE_BG);
        rootLayout.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        try {
            webView = new WebView(this);
            webView.setBackgroundColor(LIGHT_PAGE_BG);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            webView.setLayoutParams(new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
            ));

            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN) {
                settings.setAllowFileAccessFromFileURLs(true);
                settings.setAllowUniversalAccessFromFileURLs(false);
            }
            settings.setGeolocationEnabled(false);
            settings.setSavePassword(false);
            settings.setSaveFormData(false);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            settings.setSupportMultipleWindows(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            settings.setTextZoom(100);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            }

            webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

            webView.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    return handleUri(request.getUrl());
                }

                @SuppressWarnings("deprecation")
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, String url) {
                    return handleUri(Uri.parse(url));
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (request != null && request.isForMainFrame()) {
                        String desc = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && error != null)
                                ? String.valueOf(error.getDescription())
                                : "Unknown error";
                        showErrorScreen("تعذر تحميل النظام المحاسبي:\n" + desc);
                    }
                }
            });

            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                    // Use native Material alert dialog styled clearly in Arabic
                    new android.app.AlertDialog.Builder(MainActivity.this)
                            .setTitle("ميزان برو")
                            .setMessage(message)
                            .setPositiveButton("تأكيد", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { result.confirm(); } })
                            .setNegativeButton("إلغاء", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { result.cancel(); } })
                            .setOnCancelListener(new DialogInterface.OnCancelListener() { @Override public void onCancel(DialogInterface d) { result.cancel(); } })
                            .show();
                    return true;
                }

                @Override
                public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                    new android.app.AlertDialog.Builder(MainActivity.this)
                            .setTitle("ميزان برو")
                            .setMessage(message)
                            .setPositiveButton("حسناً", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { result.confirm(); } })
                            .setOnCancelListener(new DialogInterface.OnCancelListener() { @Override public void onCancel(DialogInterface d) { result.cancel(); } })
                            .show();
                    return true;
                }

                @Override
                public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
                    try {
                        WebView.HitTestResult result = view.getHitTestResult();
                        if (result != null && result.getExtra() != null) {
                            handleUri(Uri.parse(result.getExtra()));
                            return true;
                        }
                        WebView temp = new WebView(MainActivity.this);
                        temp.setWebViewClient(new WebViewClient() {
                            @Override
                            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                                return handleUri(req.getUrl());
                            }
                        });
                        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                        transport.setWebView(temp);
                        resultMsg.sendToTarget();
                        return true;
                    } catch (Throwable ignored) {
                        return false;
                    }
                }
            });

            rootLayout.addView(webView);
        } catch (Throwable t) {
            showErrorScreen("حدث خطأ أثناء تشغيل WebView:\n" + t.getClass().getSimpleName());
            setContentView(rootLayout);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH) {
            rootLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            Insets sys = insets.getInsets(
                                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                            );
                            Insets ime = insets.getInsets(WindowInsets.Type.ime());
                            int bottom = Math.max(sys.bottom, ime.bottom);
                            v.setPadding(sys.left, sys.top, sys.right, bottom);
                            return WindowInsets.CONSUMED;
                        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            v.setPadding(
                                    insets.getSystemWindowInsetLeft(),
                                    insets.getSystemWindowInsetTop(),
                                    insets.getSystemWindowInsetRight(),
                                    insets.getSystemWindowInsetBottom()
                            );
                            return insets.consumeSystemWindowInsets();
                        }
                    } catch (Throwable ignored) {
                    }
                    return insets;
                }
            });
        }

        setContentView(rootLayout);
        applySystemBarsSafely(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH) {
            rootLayout.requestApplyInsets();
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    private void applySystemBarsSafely(boolean isDark) {
        darkBars = isDark;
        int statusBg = isDark ? DARK_BG : LIGHT_STATUS_BG;
        int navBg = isDark ? DARK_NAV_BG : LIGHT_NAV_BG;
        int pageBg = isDark ? DARK_BG : LIGHT_PAGE_BG;
        try {
            if (rootLayout != null) rootLayout.setBackgroundColor(pageBg);
            if (webView != null) webView.setBackgroundColor(pageBg);
            Window window = getWindow();
            if (window == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.setStatusBarColor(statusBg);
                window.setNavigationBarColor(navBg);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController ctrl = window.getInsetsController();
                if (ctrl != null) {
                    // Status bar is always dark navy/slate -> keep light status icons
                    ctrl.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
                    ctrl.setSystemBarsAppearance(
                            isDark ? 0 : WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                            WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    );
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                View decor = window.getDecorView();
                if (decor != null) {
                    int flags = decor.getSystemUiVisibility();
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    decor.setSystemUiVisibility(flags);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void showErrorScreen(final String message) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (rootLayout == null) return;
            rootLayout.removeAllViews();
            TextView tv = new TextView(MainActivity.this);
            tv.setText("ميزان برو\n\n" + message);
            tv.setTextColor(LIGHT_STATUS_BG);
            tv.setTextSize(15f);
            tv.setGravity(Gravity.CENTER);
            tv.setPadding(48, 48, 48, 48);
            rootLayout.addView(tv, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
            ));
        } });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (rootLayout != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT_WATCH) {
            rootLayout.requestApplyInsets();
        }
    }

    boolean handleUri(Uri uri) {
        if (uri == null) return true;
        String url = uri.toString();
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.ROOT) : "";

        if ("file".equals(scheme)) {
            return !url.startsWith(LOCAL_PREFIX);
        }

        if (!ALLOWED_EXTERNAL_SCHEMES.contains(scheme)) {
            return true;
        }

        try {
            Intent intent = new Intent("tel".equals(scheme) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri);
            if (!"tel".equals(scheme) && !"sms".equals(scheme)) {
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException e) {
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.ROOT) : "";
            if ("whatsapp".equals(scheme) || host.contains("wa.me") || host.contains("whatsapp.com")) {
                Toast.makeText(this, "يرجى تثبيت تطبيق واتساب لإرسال الكشف", Toast.LENGTH_LONG).show();
            } else {
                Toast.makeText(this, "لا يوجد تطبيق متاح لفتح هذا الإجراء", Toast.LENGTH_SHORT).show();
            }
            return true;
        } catch (Throwable e) {
            Toast.makeText(this, "تعذر فتح الرابط", Toast.LENGTH_SHORT).show();
            return true;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != Activity.RESULT_OK || data == null || data.getData() == null) {
            if (requestCode == REQ_SAVE_FILE) {
                pendingSaveContent = null;
                pendingSaveMime = null;
            }
            return;
        }
        Uri uri = data.getData();
        if (requestCode == REQ_SAVE_FILE && pendingSaveContent != null) {
            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                if (os != null) {
                    String payload = pendingSaveContent;
                    if (pendingSaveMime != null && pendingSaveMime.contains("csv")) {
                        os.write(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});
                    }
                    os.write(payload.getBytes(StandardCharsets.UTF_8));
                    os.flush();
                    Toast.makeText(this, "تم حفظ الملف بنجاح", Toast.LENGTH_SHORT).show();
                }
            } catch (Throwable e) {
                Toast.makeText(this, "تعذر حفظ الملف", Toast.LENGTH_LONG).show();
            } finally {
                pendingSaveContent = null;
                pendingSaveMime = null;
            }
        } else if (requestCode == REQ_OPEN_FILE && webView != null) {
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is != null) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                    String text = bos.toString("UTF-8");
                    String jsArg = JSONObject.quote(text);
                    final String jsArgFinal = jsArg;
                    webView.post(new Runnable() { @Override public void run() { webView.evaluateJavascript(
                            "window.onNativeFilePicked && window.onNativeFilePicked(" + jsArgFinal + ", 'backup.json')",
                            null
                    ); } });
                }
            } catch (Throwable e) {
                Toast.makeText(this, "تعذر قراءة ملف النسخة الاحتياطية", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    private void handleBackNavigation() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "(function(){ return (window.closeActiveOverlay && window.closeActiveOverlay()) ? '1' : '0'; })()",
                new ValueCallback<String>() { @Override public void onReceiveValue(String value) {
                    if ("\"1\"".equals(value) || "1".equals(value)) {
                        return;
                    }
                    if (webView != null && webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        finish();
                    }
                } }
        );
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBackNavigation();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            handleBackNavigation();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    final class AndroidBridge {
        @JavascriptInterface
        public void openExternal(final String url) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (url != null && !url.trim().isEmpty()) {
                    handleUri(Uri.parse(url));
                }
            } });
        }

        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("mizan", text == null ? "" : text));
                }
            } });
        }

        @JavascriptInterface
        public void shareText(final String text, final String title) {
            runOnUiThread(new Runnable() { @Override public void run() {
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/plain");
                share.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                startActivity(Intent.createChooser(share, title == null || title.isEmpty() ? "مشاركة" : title));
            } });
        }

        @JavascriptInterface
        public void setBarTheme(final boolean isDark) {
            runOnUiThread(new Runnable() { @Override public void run() { applySystemBarsSafely(isDark); } });
        }

        @JavascriptInterface
        public void printDocument(final String jobName) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (webView == null) return;
                try {
                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (pm == null) {
                        Toast.makeText(MainActivity.this, "خدمة الطباعة غير متوفرة", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String name = (jobName == null || jobName.trim().isEmpty()) ? "MizanPro" : jobName.trim();
                    PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(name);
                    PrintAttributes attrs = new PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                            .build();
                    pm.print(name, adapter, attrs);
                } catch (Throwable e) {
                    Toast.makeText(MainActivity.this, "تعذر فتح نافذة الطباعة / PDF", Toast.LENGTH_SHORT).show();
                }
            } });
        }

        @JavascriptInterface
        public void saveFile(final String filename, final String mime, final String content) {
            runOnUiThread(new Runnable() { @Override public void run() {
                pendingSaveContent = content == null ? "" : content;
                pendingSaveMime = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(pendingSaveMime);
                    intent.putExtra(Intent.EXTRA_TITLE, (filename == null || filename.isEmpty()) ? "backup.json" : filename);
                    startActivityForResult(intent, REQ_SAVE_FILE);
                } catch (Throwable e) {
                    Toast.makeText(MainActivity.this, "تعذر فتح نافذة حفظ الملف", Toast.LENGTH_SHORT).show();
                }
            } });
        }

        @JavascriptInterface
        public void pickRestoreFile() {
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
                    startActivityForResult(intent, REQ_OPEN_FILE);
                } catch (Throwable e) {
                    Toast.makeText(MainActivity.this, "تعذر فتح منتقي الملفات", Toast.LENGTH_SHORT).show();
                }
            } });
        }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                }
            } });
        }
    }
}
