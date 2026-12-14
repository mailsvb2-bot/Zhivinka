package app.zhivinka.offline.preview;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.*;

/** File destination is chosen in Android's document picker, never by JavaScript. */
public final class ExportFile {
    static final int SAVE = 3;
    private final Activity owner;
    private File file;
    private OutputStream output;
    private String mime, extension;
    private int size;

    ExportFile(Activity owner) { this.owner = owner; }
    @JavascriptInterface public synchronized boolean start(String type) {
        if (file != null) return false;
        switch (type) {
            case "image/jpeg": extension = "jpg"; break;
            case "application/json": extension = "json"; break;
            case "image/png": extension = "png"; break;
            case "image/gif": extension = "gif"; break;
            case "video/webm": extension = "webm"; break;
            case "video/mp4": extension = "mp4"; break;
            default: return false;
        }
        try {
            mime = type;
            size = 0;
            file = File.createTempFile("zhivinka-", ".tmp", owner.getCacheDir());
            output = new BufferedOutputStream(new FileOutputStream(file));
            return true;
        } catch (IOException e) { discard(); return false; }
    }
    @JavascriptInterface public synchronized boolean append(String encoded) {
        if (output == null) return false;
        try {
            if (encoded.length() > 131072) throw new IOException();
            byte[] chunk = Base64.decode(encoded, Base64.NO_WRAP);
            size += chunk.length;
            if (size > 64*1024*1024) throw new IOException();
            output.write(chunk);
            return true;
        } catch (IOException | IllegalArgumentException error) { discard(); return false; }
    }
    @JavascriptInterface public synchronized void finish(boolean success) {
        if (output == null) return;
        try { output.close(); } catch (IOException e) { success = false; }
        output = null;
        if (!success || size == 0) { discard(); return; }
        owner.runOnUiThread(() -> {
            try {
                owner.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(mime)
                        .putExtra(Intent.EXTRA_TITLE, "zhivinka."+extension), SAVE);
            } catch (RuntimeException e) { discard(); notifyResult(false); }
        });
    }
    private void notifyResult(boolean ok) {
        owner.runOnUiThread(() -> Toast.makeText(owner,
                ok ? "Сохранено" : "Не удалось сохранить файл", Toast.LENGTH_SHORT).show());
    }
    synchronized void save(Uri uri) {
        if (file == null || uri == null) { discard(); return; }
        File source = file;
        file = null;
        new Thread(() -> {
            try (InputStream input = new FileInputStream(source);
                 OutputStream out = owner.getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException();
                byte[] bytes = new byte[65536];
                int n;
                while ((n = input.read(bytes)) > 0) out.write(bytes, 0, n);
                out.flush();
            } catch (IOException | RuntimeException error) {
                notifyResult(false); return;
            } finally { source.delete(); }
            notifyResult(true);
        }).start();
    }
    synchronized void discard() {
        if (output != null) try { output.close(); } catch (IOException ignored) { }
        output = null;
        if (file != null) file.delete();
        file = null;
    }
}
