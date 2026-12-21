package app.zhivinka.offline.preview;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.util.ArrayList;
import java.util.Collections;

/** Only the local, bundled document can be loaded. No INTERNET permission. */
public final class GameActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String PAGE = ORIGIN + "/index.html";
    private static final int CAPTURE = 1, OPEN = 2;
    private WebView web;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> picker;
    private ExportFile export;
    private boolean pickingAlbum;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xfffffaf0);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        root.addView(web);
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        export = new ExportFile(this);
        web.addJavascriptInterface(export, "ZhivinkaExport");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                if (req.isForMainFrame() && PAGE.equals(req.getUrl().toString()) && "GET".equals(req.getMethod())) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                Uri origin = request.getOrigin();
                if (pending != null || !"https".equals(origin.getScheme()) ||
                        !"appassets.androidplatform.net".equals(origin.getAuthority()) || !PAGE.equals(web.getUrl())) {
                    request.deny();
                    return;
                }
                ArrayList<String> missing = new ArrayList<>();
                for (String resource : request.getResources()) {
                    String permission = permissionFor(resource);
                    if (permission == null) { request.deny(); return; }
                    if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) missing.add(permission);
                }
                pending = request;
                if (missing.isEmpty()) grantCapture();
                else requestPermissions(missing.toArray(new String[0]), CAPTURE);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request == pending) pending = null;
            }
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (picker != null || !PAGE.equals(w.getUrl())) return false;
                picker = callback;
                pickingAlbum = false;
                for (String mime : params.getAcceptTypes()) {
                    if ("application/json".equals(mime)) pickingAlbum = true;
                }
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType(pickingAlbum ? "application/json" : "image/*"), OPEN);
                } catch (RuntimeException e) {
                    picker = null; callback.onReceiveValue(null);
                }
                return true;
            }
        });
        web.loadUrl(PAGE);
    }

    private static String permissionFor(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }
    private void grantCapture() {
        PermissionRequest request = pending;
        pending = null;
        if (request == null) return;
        for (String resource : request.getResources()) {
            String permission = permissionFor(resource);
            if (permission == null || checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                request.deny(); return;
            }
        }
        request.grant(request.getResources());
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == CAPTURE) grantCapture();
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (code == OPEN && picker != null) {
            ValueCallback<Uri[]> callback = picker;
            picker = null;
            try {
                String type = uri == null ? null : getContentResolver().getType(uri);
                if (type == null || (pickingAlbum ? !"application/json".equals(type) : !type.startsWith("image/"))) uri = null;
            } catch (RuntimeException error) { uri = null; }
            callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
        } else if (code == ExportFile.SAVE) export.save(uri);
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("(()=>{const d=document.activeElement?.closest('dialog[open]')||" +
                "Array.from(document.querySelectorAll('dialog[open]')).pop();" +
                "if(d){d.close();return true}if(!document.getElementById('home').hidden)return false;" +
                "document.getElementById('new')?.click();return true})()",
                result -> { if (!"true".equals(result)) finish(); });
    }
    @Override protected void onPause() {
        // WebView.onPause does not suspend JavaScript/WebAudio. The existing
        // JavaScript narration owner saves the playhead and stays paused.
        if (PAGE.equals(web.getUrl())) {
            web.evaluateJavascript("window.dispatchEvent(new Event('zhivinka:background'))", null);
        }
        web.onPause();
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        if (pending != null) pending.deny();
        web.removeJavascriptInterface("ZhivinkaExport");
        web.destroy();
        export.discard();
        super.onDestroy();
    }
}
