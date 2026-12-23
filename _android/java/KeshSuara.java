package __PAKET__;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Suara narasi pesanan memakai mesin teks-ke-suara bawaan HP (Google), Bahasa Indonesia.
 * Dipanggil dari thread latar (layanan Firebase / plugin) — menunggu sampai selesai dibacakan.
 */
public final class KeshSuara {
    private KeshSuara() {}

    static final Locale ID = new Locale("id", "ID");

    /** Hasil: null = berhasil dibacakan; selain itu pesan kenapa gagal. */
    static String ucap(Context c, String teks, long batasMs) {
        if (teks == null || teks.trim().isEmpty()) return "Tidak ada teks.";
        final CountDownLatch siap = new CountDownLatch(1);
        final int[] st = {TextToSpeech.ERROR};
        final TextToSpeech[] h = new TextToSpeech[1];
        try {
            h[0] = new TextToSpeech(c.getApplicationContext(), s -> { st[0] = s; siap.countDown(); });
            siap.await(6, TimeUnit.SECONDS);
            TextToSpeech tts = h[0];
            if (st[0] != TextToSpeech.SUCCESS) return "Mesin suara HP tidak bisa dibuka.";
            int b = tts.setLanguage(ID);
            if (b == TextToSpeech.LANG_MISSING_DATA || b == TextToSpeech.LANG_NOT_SUPPORTED) {
                b = tts.setLanguage(new Locale("in", "ID"));
                if (b == TextToSpeech.LANG_MISSING_DATA || b == TextToSpeech.LANG_NOT_SUPPORTED) return "Data suara Bahasa Indonesia belum terpasang di HP ini.";
            }
            tts.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(KeshNotif.senyap(c) ? AudioAttributes.USAGE_ALARM : AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build());
            tts.setSpeechRate(0.95f);
            final CountDownLatch selesai = new CountDownLatch(1);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { selesai.countDown(); }
                @Override public void onError(String id) { selesai.countDown(); }
            });
            Bundle p = new Bundle();
            p.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f);
            if (tts.speak(teks, TextToSpeech.QUEUE_FLUSH, p, "kesh-" + System.currentTimeMillis()) != TextToSpeech.SUCCESS) return "Suara gagal diputar.";
            selesai.await(batasMs, TimeUnit.MILLISECONDS);
            return null;
        } catch (Exception e) {
            return "Suara gagal: " + e.getMessage();
        } finally {
            if (h[0] != null) { try { h[0].stop(); h[0].shutdown(); } catch (Exception e) { /* abaikan */ } }
        }
    }

    /** true bila suara Bahasa Indonesia tersedia di HP. */
    static boolean ada(Context c) {
        final CountDownLatch siap = new CountDownLatch(1);
        final int[] st = {TextToSpeech.ERROR};
        TextToSpeech tts = null;
        try {
            tts = new TextToSpeech(c.getApplicationContext(), s -> { st[0] = s; siap.countDown(); });
            siap.await(6, TimeUnit.SECONDS);
            if (st[0] != TextToSpeech.SUCCESS) return false;
            int a = tts.isLanguageAvailable(ID);
            if (a < 0) a = tts.isLanguageAvailable(new Locale("in", "ID"));
            return a >= TextToSpeech.LANG_AVAILABLE;
        } catch (Exception e) {
            return false;
        } finally {
            if (tts != null) { try { tts.shutdown(); } catch (Exception e) { /* abaikan */ } }
        }
    }
}
