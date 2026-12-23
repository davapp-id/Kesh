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
 * Mesin dibuka lebih dulu (sambil nada berdering) supaya suara langsung keluar begitu nada selesai.
 * Semua pemanggilan dari thread latar — ucap() menunggu sampai selesai dibacakan.
 */
public final class KeshSuara {
    static final Locale ID = new Locale("id", "ID");

    private final Context c;
    private final CountDownLatch siap = new CountDownLatch(1);
    private volatile int status = TextToSpeech.ERROR;
    private TextToSpeech tts;
    private String galat;

    private KeshSuara(Context c) { this.c = c.getApplicationContext(); }

    /** Mulai membuka mesin suara (tidak menunggu). */
    static KeshSuara buka(Context c) {
        KeshSuara s = new KeshSuara(c);
        try { s.tts = new TextToSpeech(s.c, st -> { s.status = st; s.siap.countDown(); }); }
        catch (Exception e) { s.galat = "Mesin suara HP tidak bisa dibuka."; s.siap.countDown(); }
        return s;
    }

    private boolean siapkan() {
        try { siap.await(6, TimeUnit.SECONDS); } catch (InterruptedException e) { return false; }
        if (galat != null) return false;
        if (status != TextToSpeech.SUCCESS || tts == null) { galat = "Mesin suara HP tidak bisa dibuka."; return false; }
        int b = tts.setLanguage(ID);
        if (b == TextToSpeech.LANG_MISSING_DATA || b == TextToSpeech.LANG_NOT_SUPPORTED) {
            b = tts.setLanguage(new Locale("in", "ID"));
            if (b == TextToSpeech.LANG_MISSING_DATA || b == TextToSpeech.LANG_NOT_SUPPORTED) { galat = "Data suara Bahasa Indonesia belum terpasang di HP ini."; return false; }
        }
        tts.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(KeshNotif.senyap(c) ? AudioAttributes.USAGE_ALARM : AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build());
        tts.setSpeechRate(0.95f);
        return true;
    }

    /** Bacakan teks dan tunggu sampai selesai. Hasil: null = berhasil, selain itu pesan kenapa gagal. */
    String ucap(String teks, long batasMs) {
        if (teks == null || teks.trim().isEmpty()) return "Tidak ada teks.";
        if (!siapkan()) return galat;
        try {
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
        }
    }

    void tutup() {
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception e) { /* abaikan */ } }
    }

    /** Sekali pakai: buka, bacakan, tutup. */
    static String ucap(Context c, String teks, long batasMs) {
        KeshSuara s = buka(c);
        try { return s.ucap(teks, batasMs); } finally { s.tutup(); }
    }

    /** true bila suara Bahasa Indonesia tersedia di HP. */
    static boolean ada(Context c) {
        KeshSuara s = buka(c);
        try {
            try { s.siap.await(6, TimeUnit.SECONDS); } catch (InterruptedException e) { return false; }
            if (s.status != TextToSpeech.SUCCESS || s.tts == null) return false;
            int a = s.tts.isLanguageAvailable(ID);
            if (a < 0) a = s.tts.isLanguageAvailable(new Locale("in", "ID"));
            return a >= TextToSpeech.LANG_AVAILABLE;
        } catch (Exception e) {
            return false;
        } finally { s.tutup(); }
    }
}
