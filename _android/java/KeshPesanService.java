package __PAKET__;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * Menerima pesan Firebase dari server Kesh (Apps Script) — juga saat aplikasi di latar belakang atau tertutup.
 * Server mengirim "data message" berprioritas tinggi berisi: jenis, judul, isi, nada, ulang, buka.
 * - Aplikasi sedang terbuka di layar → diteruskan ke tampilan (tampilan memuat ulang pesanan & membunyikan nada sendiri).
 * - Selain itu → notifikasi berbunyi dengan nada pilihan, berulang terus bila "ulang" = "terus".
 */
public class KeshPesanService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage m) {
        Map<String, String> d = m.getData();
        String jenis = d.get("jenis");
        String judul = d.get("judul");
        String isi = d.get("isi");
        if ((judul == null || judul.isEmpty()) && m.getNotification() != null) {
            judul = m.getNotification().getTitle();
            isi = m.getNotification().getBody();
        }
        if (!"tes".equals(jenis) && KeshNotifPlugin.kabariTampilan(d)) return;
        String ulang = d.get("ulang"), ucap = d.get("ucap");
        int id = "tes".equals(jenis) ? KeshNotif.ID_TES : KeshNotif.ID_PESANAN;
        if (ucap != null && !ucap.trim().isEmpty() && KeshNotif.sp(this).getBoolean("suara", true))
            KeshNotif.tampilDenganSuara(this, id, judul, isi, d.get("nada"), ulang, d.get("buka"), ucap);
        else if ("3".equals(ulang)) KeshNotif.tampilBerulang(this, id, judul, isi, d.get("nada"), 3, d.get("buka"));
        else KeshNotif.tampil(this, id, judul, isi, d.get("nada"), "terus".equals(ulang), d.get("buka"));
    }

    @Override
    public void onNewToken(@NonNull String token) {
        KeshNotif.sp(this).edit().putString("token", token).apply();
        KeshNotifPlugin.tokenBaru(token);
    }
}
