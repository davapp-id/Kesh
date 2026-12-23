package __PAKET__;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * Notifikasi pesanan Kesh di HP Android.
 * - Nada: nada Kesh yang dibundel (res/raw/kesh_*.ogg) atau nada pilihan dari HP.
 * - "Bunyi walau senyap": suara diputar lewat jalur ALARM sehingga tetap terdengar saat HP mode senyap/getar.
 * - "Terus sampai dibuka": FLAG_INSISTENT → nada diulang terus sampai notifikasi diketuk atau digeser.
 * Pengaturan disimpan per HP (SharedPreferences "kesh_notif").
 */
public final class KeshNotif {
    static final String PREF = "kesh_notif";
    static final int ID_PESANAN = 7001;
    static final int ID_TES = 7002;
    static final String[] NADA = {"dingdong", "kasir", "telepon", "alarm", "marimba", "bip"};
    static final String[] NAMA_NADA = {"Ding-dong bel", "Kaching kasir", "Dering telepon", "Alarm nyaring", "Marimba ceria", "Bip bip"};

    private KeshNotif() {}

    static SharedPreferences sp(Context c) { return c.getSharedPreferences(PREF, Context.MODE_PRIVATE); }

    static String validNada(String n) {
        if (n != null) for (String x : NADA) if (x.equals(n)) return n;
        return "dingdong";
    }

    static String namaNada(String n) {
        for (int i = 0; i < NADA.length; i++) if (NADA[i].equals(n)) return NAMA_NADA[i];
        return NAMA_NADA[0];
    }

    /** Suara yang dipakai sekarang (nada dari server dipakai bila HP tidak memilih nada sendiri). */
    static Uri suara(Context c, String nadaServer) {
        SharedPreferences p = sp(c);
        String uriHp = p.getString("uriHp", "");
        if ("hp".equals(p.getString("sumber", "app")) && uriHp.length() > 0) return Uri.parse(uriHp);
        String nada = validNada(nadaServer != null && nadaServer.length() > 0 ? nadaServer : p.getString("nada", "dingdong"));
        return Uri.parse("android.resource://" + c.getPackageName() + "/raw/kesh_" + nada);
    }

    static boolean senyap(Context c) { return sp(c).getBoolean("senyap", true); }

    /** Membuat (bila perlu) kanal notifikasi untuk nada & mode saat ini. Kanal lama dibersihkan. */
    static String kanal(Context c, String nadaServer) {
        SharedPreferences p = sp(c);
        boolean pakaiHp = "hp".equals(p.getString("sumber", "app")) && p.getString("uriHp", "").length() > 0;
        String nada = validNada(nadaServer != null && nadaServer.length() > 0 ? nadaServer : p.getString("nada", "dingdong"));
        String kunci = pakaiHp ? "hp" + Integer.toHexString(p.getString("uriHp", "").hashCode()) : nada;
        boolean alarm = senyap(c);
        String id = "psn_" + kunci + (alarm ? "_a" : "_n");
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm.getNotificationChannel(id) == null) {
                String label = pakaiHp ? p.getString("judulHp", "Nada HP") : namaNada(nada);
                NotificationChannel ch = new NotificationChannel(id, "Pesanan baru · " + label, NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Berbunyi saat ada pesanan online baru atau bukti bayar masuk.");
                AudioAttributes aa = new AudioAttributes.Builder()
                        .setUsage(alarm ? AudioAttributes.USAGE_ALARM : AudioAttributes.USAGE_NOTIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                ch.setSound(suara(c, nadaServer), aa);
                ch.enableVibration(true);
                ch.setVibrationPattern(new long[]{0, 500, 200, 500, 200, 500});
                ch.enableLights(true);
                ch.setLightColor(0xFFC8102E);
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                ch.setBypassDnd(true);
                nm.createNotificationChannel(ch);
            }
            for (NotificationChannel x : nm.getNotificationChannels()) {
                if (x.getId().startsWith("psn_") && !x.getId().equals(id)) nm.deleteNotificationChannel(x.getId());
            }
        }
        return id;
    }

    /** true bila kanal pesanan saat ini tidak dimatikan pengguna di Setelan. */
    static boolean kanalAktif(Context c) {
        if (Build.VERSION.SDK_INT < 26) return true;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = nm.getNotificationChannel(kanal(c, null));
        return ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** Lama satu kali nada (ms). Nada HP bisa panjang → dibatasi; gagal dibaca → 3 detik. */
    static long lamaNada(Context c, String nadaServer) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(c, suara(c, nadaServer));
            String v = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            long ms = v == null ? 0 : Long.parseLong(v);
            return ms > 300 ? ms : 3000;
        } catch (Exception e) {
            return 3000;
        } finally {
            try { r.release(); } catch (Exception e) { /* abaikan */ }
        }
    }

    /**
     * Berbunyi kira-kira `kali` putaran: notifikasi dibuat berulang (FLAG_INSISTENT), lalu setelah waktunya
     * diganti notifikasi yang sama tanpa bunyi (tetap terlihat). Dibatasi 15 detik agar layanan Firebase tidak dihentikan.
     * Bila notifikasi sudah diketuk/digeser sebelum waktunya, tidak dimunculkan lagi.
     */
    static void tampilBerulang(Context c, int id, String judul, String isi, String nadaServer, int kali, String buka) {
        tampil(c, id, judul, isi, nadaServer, true, buka);
        long tunggu = Math.min(15000L, Math.max(2500L, lamaNada(c, nadaServer) * kali + 400L));
        try { Thread.sleep(tunggu); } catch (InterruptedException e) { /* lanjut */ }
        if (!masihTampil(c, id)) return;
        tampilDiam(c, id, judul, isi, nadaServer, buka);
    }

    /**
     * Nada lalu suara narasi. ulang "3": nada+suara diulang sampai 3 kali (dibatasi ±15 detik);
     * "terus": nada berulang terus (FLAG_INSISTENT) dan narasi dibacakan sekali. Berhenti bila notifikasi sudah diketuk/digeser.
     */
    static void tampilDenganSuara(Context c, int id, String judul, String isi, String nadaServer, String ulang, String buka, String ucap) {
        long mulai = System.currentTimeMillis(), jedaNada = Math.min(3000L, Math.max(1200L, lamaNada(c, nadaServer)));
        boolean terus = "terus".equals(ulang);
        int kali = "3".equals(ulang) ? 3 : 1;
        tampil(c, id, judul, isi, nadaServer, terus, buka);
        for (int i = 0; i < kali; i++) {
            if (i > 0) {
                if (!masihTampil(c, id) || System.currentTimeMillis() - mulai > 12000L) return;
                tampil(c, id, judul, isi, nadaServer, false, buka);          // nada lagi
            }
            try { Thread.sleep(jedaNada); } catch (InterruptedException e) { return; }
            if (!masihTampil(c, id)) return;
            KeshSuara.ucap(c, ucap, 9000L);
        }
    }

    static boolean masihTampil(Context c, int id) {
        if (Build.VERSION.SDK_INT < 23) return true;
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getId() == id) return true;
        } catch (Exception e) { /* abaikan */ }
        return false;
    }

    /** Notifikasi yang sama, tanpa bunyi lagi (menghentikan bunyi berulang). */
    static void tampilDiam(Context c, int id, String judul, String isi, String nadaServer, String buka) {
        NotificationCompat.Builder b = pembangun(c, id, judul, isi, nadaServer, buka).setOnlyAlertOnce(true).setSilent(true);
        try { NotificationManagerCompat.from(c).notify(id, b.build()); } catch (SecurityException e) { /* izin belum ada */ }
    }

    /** Menampilkan notifikasi pesanan yang berbunyi. terus = berulang sampai diketuk/digeser. */
    static void tampil(Context c, int id, String judul, String isi, String nadaServer, boolean terus, String buka) {
        NotificationCompat.Builder b = pembangun(c, id, judul, isi, nadaServer, buka);
        if (Build.VERSION.SDK_INT < 26) {
            b.setSound(suara(c, nadaServer), senyap(c) ? AudioManager.STREAM_ALARM : AudioManager.STREAM_NOTIFICATION);
            b.setVibrate(new long[]{0, 500, 200, 500, 200, 500});
            b.setLights(0xFFC8102E, 800, 800);
        }
        Notification n = b.build();
        if (terus) n.flags |= Notification.FLAG_INSISTENT;
        try {
            NotificationManagerCompat.from(c).notify(id, n);
        } catch (SecurityException e) {
            // izin notifikasi belum diberikan (Android 13+)
        }
    }

    /** Isi notifikasi pesanan (tanpa bunyi khusus Android < 8). */
    static NotificationCompat.Builder pembangun(Context c, int id, String judul, String isi, String nadaServer, String buka) {
        String ch = kanal(c, nadaServer);
        Intent it = new Intent(c, MainActivity.class);
        it.setAction("kesh.BUKA." + System.currentTimeMillis());
        it.putExtra("kesh_buka", buka == null || buka.isEmpty() ? "pesanan" : buka);
        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(c, id, it, f);
        return new NotificationCompat.Builder(c, ch)
                .setSmallIcon(R.drawable.ic_stat_kesh)
                .setColor(0xFF4A1820)
                .setContentTitle(judul == null || judul.isEmpty() ? "Pesanan online baru" : judul)
                .setContentText(isi == null ? "" : isi.split("\n")[0])
                .setStyle(new NotificationCompat.BigTextStyle().bigText(isi == null ? "" : isi))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(senyap(c) ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOnlyAlertOnce(false)
                .setContentIntent(pi)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true);
    }

    /** Menghentikan bunyi & menghapus notifikasi pesanan. Hasil: jumlah notifikasi pesanan yang tadi tampil. */
    static int hentikan(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        int ada = 0;
        if (Build.VERSION.SDK_INT >= 23) {
            try {
                for (StatusBarNotification s : nm.getActiveNotifications()) if (s.getId() == ID_PESANAN) ada++;
            } catch (Exception e) { /* abaikan */ }
        }
        nm.cancel(ID_PESANAN);
        nm.cancel(ID_TES);
        return ada;
    }
}
