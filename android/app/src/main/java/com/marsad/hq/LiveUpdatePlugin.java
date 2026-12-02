package com.marsad.hq;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Saves a newer build of the HQ page (downloaded from the owner's GitHub repo) so the WebView can load it without reinstalling the app. */
@CapacitorPlugin(name = "LiveUpdate")
public class LiveUpdatePlugin extends Plugin {
    @PluginMethod
    public void install(PluginCall call) {
        String html = call.getString("html");
        String build = call.getString("build", "0").replaceAll("[^0-9]", "");
        if (html == null || html.length() < 100000 || build.isEmpty()) {
            call.reject("invalid update");
            return;
        }
        try {
            File root = new File(getContext().getFilesDir(), "live");
            File dir = new File(root, build);
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("cannot create folder");
                return;
            }
            File tmp = new File(dir, "index.tmp");
            try (OutputStream os = new FileOutputStream(tmp)) {
                os.write(html.getBytes(StandardCharsets.UTF_8));
            }
            File out = new File(dir, "index.html");
            if (out.exists()) out.delete();
            if (!tmp.renameTo(out)) {
                call.reject("cannot save");
                return;
            }
            // keep only the newest build on disk
            File[] old = root.listFiles();
            if (old != null) for (File d : old) if (d.isDirectory() && !d.getName().equals(build)) deleteTree(d);
            JSObject r = new JSObject();
            r.put("path", dir.getAbsolutePath());
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    private static void deleteTree(File f) {
        File[] k = f.listFiles();
        if (k != null) for (File c : k) deleteTree(c);
        f.delete();
    }
}
