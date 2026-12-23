package __PAKET__;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.PowerManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.WebView;

import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Map;

/**
 * Jembatan tampilan Kesh ↔ Android untuk notifikasi pesanan (Firebase) dan berkas.
 *   token()        token Firebase HP ini (didaftarkan tampilan ke server Apps Script)
 *   status()       izin notifikasi, kanal, hemat baterai, Firebase, pengaturan nada
 *   izin()         minta izin notifikasi (Android 13+)
 *   setel()        sumber nada (app/hp), nada, bunyi walau senyap
 *   pilihNadaHp()  buka pemilih nada dering bawaan HP
 *   uji()          tampilkan notifikasi tes sekarang
 *   hentikan()     hentikan bunyi & hapus notifikasi pesanan
 *   bukaSetelan()  buka Setelan: notif | baterai | aplikasi
 *   simpan()       simpan berkas (base64) ke folder Download/Kesh
 *   bagikan()      bagikan teks / berkas lewat menu Bagikan Android
 *   cetak()        cetak halaman yang tampil (pengganti window.print)
 *   ucap()         bacakan teks (suara narasi) · cekSuara() suara Bahasa Indonesia tersedia?
 * Event ke tampilan: "pesan" (pesanan masuk saat aplikasi terbuka), "buka" (notifikasi diketuk), "token" (token baru).
 */
@CapacitorPlugin(
        name = "KeshNotif",
        permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notif") }
)
public class KeshNotifPlugin extends Plugin {

    static volatile KeshNotifPlugin aktif;
    static volatile boolean diDepan;

    @Override
    public void load() {
        aktif = this;
        diDepan = true;
        Activity a = getActivity();
        if (a != null) cekIntent(a.getIntent());
    }

    @Override
    protected void handleOnResume() { diDepan = true; aktif = this; }

    @Override
    protected void handleOnPause() { diDepan = false; }

    @Override
    protected void handleOnDestroy() { diDepan = false; if (aktif == this) aktif = null; }

    @Override
    protected void handleOnNewIntent(Intent intent) { cekIntent(intent); }

    private void cekIntent(Intent i) {
        if (i == null || !i.hasExtra("kesh_buka")) return;
        JSObject o = new JSObject();
        o.put("buka", i.getStringExtra("kesh_buka"));
        i.removeExtra("kesh_buka");
        notifyListeners("buka", o, true);
    }

    /** Dipanggil layanan Firebase. true = tampilan yang terbuka sudah menangani (tidak perlu notifikasi). */
    static boolean kabariTampilan(Map<String, String> d) {
        KeshNotifPlugin p = aktif;
        if (p == null || !diDepan || !p.hasListeners("pesan")) return false;
        JSObject o = new JSObject();
        for (Map.Entry<String, String> e : d.entrySet()) o.put(e.getKey(), e.getValue());
        p.notifyListeners("pesan", o);
        return true;
    }

    static void tokenBaru(String t) {
        KeshNotifPlugin p = aktif;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("token", t);
        p.notifyListeners("token", o, true);
    }

    private boolean firebaseAda() {
        try { return !FirebaseApp.getApps(getContext()).isEmpty(); } catch (Throwable e) { return false; }
    }

    // ------------------------------------------------------------------ token & status
    @PluginMethod
    public void token(PluginCall call) {
        if (!firebaseAda()) { call.reject("Firebase belum terpasang di APK ini (google-services.json belum diisi saat build)."); return; }
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
                if (t.isSuccessful() && t.getResult() != null) {
                    KeshNotif.sp(getContext()).edit().putString("token", t.getResult()).apply();
                    JSObject r = new JSObject();
                    r.put("token", t.getResult());
                    call.resolve(r);
                } else {
                    Exception e = t.getException();
                    call.reject("Gagal mengambil token Firebase: " + (e != null ? e.getMessage() : "tidak diketahui") + ". Pastikan HP online & Layanan Google Play aktif.");
                }
            });
        } catch (Exception e) {
            call.reject("Gagal mengambil token Firebase: " + e.getMessage());
        }
    }

    private boolean izinOk() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return getPermissionState("notif") == PermissionState.GRANTED;
    }

    private JSObject statusObj() {
        Context c = getContext();
        SharedPreferences p = KeshNotif.sp(c);
        JSObject r = new JSObject();
        r.put("izin", izinOk());
        r.put("notifAktif", NotificationManagerCompat.from(c).areNotificationsEnabled());
        r.put("kanalAktif", KeshNotif.kanalAktif(c));
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        r.put("baterai", Build.VERSION.SDK_INT < 23 || (pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName())));
        r.put("firebase", firebaseAda());
        r.put("sumber", p.getString("sumber", "app"));
        r.put("nada", p.getString("nada", "dingdong"));
        r.put("uriHp", p.getString("uriHp", ""));
        r.put("judulHp", p.getString("judulHp", ""));
        r.put("senyap", p.getBoolean("senyap", true));
        r.put("suara", p.getBoolean("suara", true));
        r.put("android", Build.VERSION.SDK_INT);
        r.put("merek", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase());
        return r;
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(statusObj()); }

    @PluginMethod
    public void izin(PluginCall call) {
        if (izinOk()) { call.resolve(statusObj()); return; }
        requestPermissionForAlias("notif", call, "izinCb");
    }

    @PermissionCallback
    private void izinCb(PluginCall call) { call.resolve(statusObj()); }

    // ------------------------------------------------------------------ nada
    @PluginMethod
    public void setel(PluginCall call) {
        SharedPreferences.Editor e = KeshNotif.sp(getContext()).edit();
        if (call.hasOption("sumber")) e.putString("sumber", "hp".equals(call.getString("sumber")) ? "hp" : "app");
        if (call.hasOption("nada")) e.putString("nada", KeshNotif.validNada(call.getString("nada")));
        if (call.hasOption("uriHp")) e.putString("uriHp", call.getString("uriHp", ""));
        if (call.hasOption("judulHp")) e.putString("judulHp", call.getString("judulHp", ""));
        if (call.hasOption("senyap")) e.putBoolean("senyap", Boolean.TRUE.equals(call.getBoolean("senyap", true)));
        if (call.hasOption("suara")) e.putBoolean("suara", Boolean.TRUE.equals(call.getBoolean("suara", true)));
        e.apply();
        KeshNotif.kanal(getContext(), null);
        call.resolve(statusObj());
    }

    @PluginMethod
    public void pilihNadaHp(PluginCall call) {
        Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALL);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Pilih nada pesanan Kesh");
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        i.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
        String lama = KeshNotif.sp(getContext()).getString("uriHp", "");
        if (lama.length() > 0) i.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, Uri.parse(lama));
        startActivityForResult(call, i, "nadaCb");
    }

    @ActivityCallback
    private void nadaCb(PluginCall call, ActivityResult hasil) {
        if (call == null) return;
        Intent data = hasil.getData();
        Uri u = data != null ? (Uri) data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI) : null;
        if (hasil.getResultCode() != Activity.RESULT_OK || u == null) { call.reject("batal"); return; }
        String judul = "Nada HP";
        try {
            Ringtone r = RingtoneManager.getRingtone(getContext(), u);
            if (r != null) judul = r.getTitle(getContext());
        } catch (Exception e) { /* abaikan */ }
        JSObject o = new JSObject();
        o.put("uri", u.toString());
        o.put("judul", judul);
        call.resolve(o);
    }

    @PluginMethod
    public void uji(PluginCall call) {
        // Tes = sama persis dengan pesanan masuk: nada dering HP lalu suara narasi (bila ada teks & suara HP ini menyala)
        final Context c = getContext();
        final String nada = call.getString("nada", ""), ulang = call.getString("ulang", ""), ucap = call.getString("ucap", "");
        final String judul = "🔔 Tes notifikasi Kesh", isi = "Begini bunyinya saat ada pesanan online baru.";
        final boolean pakaiSuara = ucap != null && !ucap.trim().isEmpty() && KeshNotif.sp(c).getBoolean("suara", true);
        new Thread(() -> {
            if (pakaiSuara) KeshNotif.tampilDenganSuara(c, KeshNotif.ID_TES, judul, isi, nada, ulang, "pesanan", ucap);
            else if ("3".equals(ulang)) KeshNotif.tampilBerulang(c, KeshNotif.ID_TES, judul, isi, nada, 3, "pesanan");
            else KeshNotif.tampil(c, KeshNotif.ID_TES, judul, isi, nada, "terus".equals(ulang), "pesanan");
        }).start();
        call.resolve(statusObj());
    }

    // suara narasi: bacakan teks (menunggu sampai selesai)
    @PluginMethod
    public void ucap(PluginCall call) {
        final String teks = call.getString("teks", "");
        final Context c = getContext();
        new Thread(() -> {
            String err = KeshSuara.ucap(c, teks, 15000L);
            JSObject o = new JSObject();
            o.put("ok", err == null);
            o.put("pesan", err == null ? "" : err);
            call.resolve(o);
        }).start();
    }

    @PluginMethod
    public void cekSuara(PluginCall call) {
        final Context c = getContext();
        new Thread(() -> { JSObject o = new JSObject(); o.put("ok", KeshSuara.ada(c)); call.resolve(o); }).start();
    }

    @PluginMethod
    public void hentikan(PluginCall call) {
        JSObject o = new JSObject();
        o.put("ada", KeshNotif.hentikan(getContext()));
        call.resolve(o);
    }

    // ------------------------------------------------------------------ setelan HP
    @PluginMethod
    public void bukaSetelan(PluginCall call) {
        Context c = getContext();
        String jenis = call.getString("jenis", "notif");
        Intent i;
        if ("baterai".equals(jenis) && Build.VERSION.SDK_INT >= 23) {
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isIgnoringBatteryOptimizations(c.getPackageName())) {
                i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName()));
            } else {
                i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            }
        } else if ("suara".equals(jenis)) {
            i = new Intent("android.speech.tts.engine.INSTALL_TTS_DATA");   // pasang data suara (Bahasa Indonesia)
            if (i.resolveActivity(c.getPackageManager()) == null) i = new Intent("com.android.settings.TTS_SETTINGS");
        } else if ("notif".equals(jenis) && Build.VERSION.SDK_INT >= 26) {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        } else {
            i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
        } catch (Exception e) {
            try {
                Intent j = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
                j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(j);
            } catch (Exception e2) { call.reject("Setelan tidak bisa dibuka di HP ini."); return; }
        }
        call.resolve();
    }

    // ------------------------------------------------------------------ berkas
    private File keCache(String nama, byte[] isi) throws Exception {
        File dir = new File(getContext().getCacheDir(), "bagikan");
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("Folder sementara gagal dibuat.");
        File f = new File(dir, nama);
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(isi); }
        return f;
    }

    private static String namaAman(String n) {
        String s = n == null ? "" : n.replaceAll("[\\\\/:*?\"<>|]+", "_").trim();
        return s.isEmpty() ? "kesh-" + System.currentTimeMillis() : s;
    }

    private void bagikanBerkas(File f, String mime, String teks) {
        Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent s = new Intent(Intent.ACTION_SEND);
        s.setType(mime);
        s.putExtra(Intent.EXTRA_STREAM, u);
        if (teks != null && !teks.isEmpty()) s.putExtra(Intent.EXTRA_TEXT, teks);
        s.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent ch = Intent.createChooser(s, "Bagikan");
        ch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(ch);
    }

    @PluginMethod
    public void simpan(PluginCall call) {
        String nama = namaAman(call.getString("nama", ""));
        String mime = call.getString("mime", "application/octet-stream");
        String data = call.getString("data", "");
        try {
            byte[] isi = Base64.decode(data, Base64.DEFAULT);
            JSObject r = new JSObject();
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, nama);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kesh");
                Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new Exception("Folder Download tidak bisa ditulisi.");
                try (OutputStream o = cr.openOutputStream(u)) {
                    if (o == null) throw new Exception("Berkas tidak bisa dibuat.");
                    o.write(isi);
                }
                r.put("lokasi", "Download/Kesh/" + nama);
                r.put("dibagikan", false);
            } else {
                bagikanBerkas(keCache(nama, isi), mime, null);
                r.put("lokasi", "");
                r.put("dibagikan", true);
            }
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Gagal menyimpan berkas: " + e.getMessage());
        }
    }

    @PluginMethod
    public void bagikan(PluginCall call) {
        String teks = call.getString("teks", "");
        String judul = call.getString("judul", "");
        String data = call.getString("data", "");
        try {
            if (data != null && !data.isEmpty()) {
                File f = keCache(namaAman(call.getString("nama", "")), Base64.decode(data, Base64.DEFAULT));
                bagikanBerkas(f, call.getString("mime", "application/octet-stream"), teks);
            } else {
                Intent s = new Intent(Intent.ACTION_SEND);
                s.setType("text/plain");
                s.putExtra(Intent.EXTRA_TEXT, teks);
                if (judul != null && !judul.isEmpty()) s.putExtra(Intent.EXTRA_SUBJECT, judul);
                Intent ch = Intent.createChooser(s, "Bagikan");
                ch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(ch);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membagikan: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cetak(PluginCall call) {
        String judul = call.getString("judul", "Kesh");
        Activity a = getActivity();
        if (a == null) { call.reject("Aplikasi belum siap."); return; }
        a.runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                PrintManager pm = (PrintManager) a.getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter ad = wv.createPrintDocumentAdapter(judul);
                pm.print(judul, ad, new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception e) {
                call.reject("Dialog cetak gagal dibuka: " + e.getMessage());
            }
        });
    }
}
