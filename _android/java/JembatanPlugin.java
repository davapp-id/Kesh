package __PAKET__;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Jembatan tampilan web ↔ Android:
 *   info()            versi APK, alamat situs untuk pembaruan, versi tampilan aktif
 *   unduhVersi()      unduh semua berkas tampilan versi baru (dari aset.json situs) ke penyimpanan aplikasi
 *   pakaiVersi()      pakai versi yang sudah diunduh (dicoba dulu; gagal 2x → kembali ke bawaan)
 *   versiSehat()      dipanggil tampilan setelah berhasil terbuka
 *   kembaliBawaan()   kembali ke tampilan bawaan APK
 *   bukaLuar()        buka link di browser HP (mis. halaman masuk Google, WhatsApp, unduhan)
 */
@CapacitorPlugin(name = "Jembatan")
public class JembatanPlugin extends Plugin {

    static final String PREF_PERBARUAN = "jembatan_perbaruan";

    @PluginMethod
    public void info(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            r.put("versiApk", pi.versionName);
            r.put("buildApk", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) {
            r.put("versiApk", "");
            r.put("buildApk", 0);
        }
        SharedPreferences sp = c.getSharedPreferences(PREF_PERBARUAN, Context.MODE_PRIVATE);
        r.put("urlPembaruan", getConfig().getString("urlPembaruan", ""));
        r.put("repo", getConfig().getString("repo", ""));
        r.put("versiWeb", sp.getString("versiAktif", ""));
        r.put("gagalVersi", sp.getString("gagalVersi", ""));
        r.put("paket", c.getPackageName());
        call.resolve(r);
    }

    @PluginMethod
    public void unduhVersi(PluginCall call) {
        final String url = call.getString("url", "");
        final String versi = call.getString("versi", "").replaceAll("[^0-9A-Za-z._-]", "");
        final JSArray berkas = call.getArray("berkas", new JSArray());
        if (url.isEmpty() || versi.isEmpty() || berkas.length() == 0) { call.reject("Data pembaruan tidak lengkap."); return; }
        new Thread(() -> {
            File akar = new File(getContext().getFilesDir(), "web");
            File sementara = new File(akar, versi + ".unduh");
            File tujuan = new File(akar, versi);
            try {
                hapus(sementara);
                for (int i = 0; i < berkas.length(); i++) {
                    String jalur = berkas.getString(i);
                    if (jalur.contains("..") || jalur.startsWith("/")) throw new Exception("Jalur tidak valid: " + jalur);
                    File f = new File(sementara, jalur);
                    File induk = f.getParentFile();
                    if (induk != null && !induk.exists() && !induk.mkdirs()) throw new Exception("Gagal membuat folder");
                    unduh(url + jalur + "?v=" + Uri.encode(versi), f);
                }
                if (!new File(sementara, "index.html").exists()) throw new Exception("index.html tidak ada");
                hapus(tujuan);
                if (!sementara.renameTo(tujuan)) throw new Exception("Gagal menyimpan versi");
                JSObject r = new JSObject();
                r.put("path", tujuan.getAbsolutePath());
                call.resolve(r);
            } catch (Exception e) {
                hapus(sementara);
                call.reject("Pembaruan gagal diunduh: " + e.getMessage());
            }
        }).start();
    }

    private static void unduh(String alamat, File ke) throws Exception {
        HttpURLConnection k = (HttpURLConnection) new URL(alamat).openConnection();
        k.setConnectTimeout(15000);
        k.setReadTimeout(30000);
        k.setUseCaches(false);
        int kode = k.getResponseCode();
        if (kode != 200) throw new Exception("HTTP " + kode + " " + alamat);
        try (InputStream in = k.getInputStream(); OutputStream out = new FileOutputStream(ke)) {
            byte[] b = new byte[16384];
            int n;
            long total = 0;
            while ((n = in.read(b)) > 0) { out.write(b, 0, n); total += n; }
            if (total == 0) throw new Exception("Berkas kosong: " + alamat);
        } finally {
            k.disconnect();
        }
    }

    static void hapus(File f) {
        if (f == null || !f.exists()) return;
        File[] isi = f.listFiles();
        if (isi != null) for (File x : isi) hapus(x);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    @PluginMethod
    public void pakaiVersi(PluginCall call) {
        String path = call.getString("path", "");
        String versi = call.getString("versi", "");
        boolean sekarang = Boolean.TRUE.equals(call.getBoolean("sekarang", false));
        if (path.isEmpty() || !new File(path, "index.html").exists()) { call.reject("Versi belum lengkap."); return; }
        Context c = getContext();
        c.getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit()
                .putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, path).apply();
        c.getSharedPreferences(PREF_PERBARUAN, Context.MODE_PRIVATE).edit()
                .putBoolean("uji", true).putInt("percobaan", 0).putString("versiUji", versi).apply();
        call.resolve();
        if (sekarang) getActivity().runOnUiThread(() -> getBridge().setServerBasePath(path));
    }

    @PluginMethod
    public void versiSehat(PluginCall call) {
        Context c = getContext();
        SharedPreferences sp = c.getSharedPreferences(PREF_PERBARUAN, Context.MODE_PRIVATE);
        String aktif = c.getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE)
                .getString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, "");
        SharedPreferences.Editor e = sp.edit().putBoolean("uji", false).putInt("percobaan", 0);
        if (sp.getBoolean("uji", false)) e.putString("versiAktif", sp.getString("versiUji", ""));
        e.apply();
        File akar = new File(c.getFilesDir(), "web");
        File[] isi = akar.listFiles();
        if (isi != null) for (File f : isi) if (aktif == null || !aktif.equals(f.getAbsolutePath())) hapus(f);
        call.resolve();
    }

    @PluginMethod
    public void kembaliBawaan(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit()
                .remove(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH).apply();
        c.getSharedPreferences(PREF_PERBARUAN, Context.MODE_PRIVATE).edit().putBoolean("uji", false).putString("versiAktif", "").apply();
        call.resolve();
        getActivity().runOnUiThread(() -> getBridge().setServerAssetPath("public"));
    }

    @PluginMethod
    public void bukaLuar(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.matches("^(https?|mailto|tel|whatsapp|intent):.*")) { call.reject("Alamat tidak valid."); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("Tidak ada aplikasi untuk membuka alamat ini.");
        }
    }
}
