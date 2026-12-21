package __PAKET__;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

/**
 * Aktivitas utama __NAMA__.
 * - Mendaftarkan plugin Jembatan (pembaruan tampilan otomatis + buka link di browser).
 * - Tombol kembali bawaan HP ditanyakan dulu ke tampilan (window.TombolKembali). Bila tampilan tidak menanganinya,
 *   aplikasi hanya dikecilkan (tidak ditutup paksa).
 * - Pengaman pembaruan: tampilan versi baru yang gagal terbuka 2 kali → otomatis kembali ke tampilan bawaan APK.
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(JembatanPlugin.class);
        amankanPembaruan();
        super.onCreate(savedInstanceState);
        pasangTombolKembali();
    }

    private void pasangTombolKembali() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) { moveTaskToBack(true); return; }
                wv.evaluateJavascript(
                        "(function(){try{return window.TombolKembali?String(window.TombolKembali()):'false'}catch(e){return 'false'}})()",
                        hasil -> { if (hasil == null || !hasil.contains("true")) moveTaskToBack(true); });
            }
        });
    }

    private void amankanPembaruan() {
        SharedPreferences sp = getSharedPreferences(JembatanPlugin.PREF_PERBARUAN, Context.MODE_PRIVATE);
        if (!sp.getBoolean("uji", false)) return;
        int n = sp.getInt("percobaan", 0);
        if (n >= 2) {
            getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit()
                    .remove(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH).apply();
            sp.edit().putBoolean("uji", false).putInt("percobaan", 0).putString("gagalVersi", sp.getString("versiUji", "")).putString("versiAktif", "").apply();
        } else {
            sp.edit().putInt("percobaan", n + 1).apply();
        }
    }
}
