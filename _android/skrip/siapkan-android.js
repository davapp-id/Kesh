#!/usr/bin/env node
/* Dijalankan SETELAH "npx cap add android" + "npx cap sync android" (di GitHub Actions).
 * Menyesuaikan proyek Android hasil Capacitor:
 *   1. MainActivity + JembatanPlugin (pembaruan tampilan otomatis, tombol kembali, buka link di browser)
 *   2. Tanda tangan rilis dari kunci (env APK_KUNCI_FILE / APK_KUNCI_SANDI / APK_KUNCI_ALIAS)
 *   3. versionCode (env APK_BUILD) & versionName (env APK_VERSI)
 *   4. Izin tambahan dari apk.config.json (mis. CAMERA, RECORD_AUDIO)
 *   5. Plugin Java tambahan (apk.config.json "pluginTambahan") + sumber daya _android/res (nada, ikon notifikasi)
 *   6. Firebase Cloud Messaging (apk.config.json "firebase"): pustaka, layanan penerima pesan, google-services.json
 * Aman dijalankan berulang. */
const fs = require('fs');
const path = require('path');
const ANDROID = path.resolve(__dirname, '..');
const PROYEK = path.join(ANDROID, 'android');
const cfg = JSON.parse(fs.readFileSync(path.join(ANDROID, 'apk.config.json'), 'utf8'));
const cap = JSON.parse(fs.readFileSync(path.join(ANDROID, 'capacitor.config.json'), 'utf8'));
const paket = cap.appId;
const gagal = (m) => { console.error('GAGAL: ' + m); process.exit(1); };
if (!fs.existsSync(PROYEK)) gagal('folder android/ belum ada. Jalankan "npx cap add android" dulu.');

// 1. Java
const dirJava = path.join(PROYEK, 'app/src/main/java', ...paket.split('.'));
fs.mkdirSync(dirJava, { recursive: true });
const PH_PAKET = new RegExp('__' + 'PAKET__', 'g'), PH_NAMA = new RegExp('__' + 'NAMA__', 'g');   // ditulis terpisah agar tidak ikut terganti saat pemasangan
for (const f of fs.readdirSync(path.join(ANDROID, 'java')).filter((n) => n.endsWith('.java'))) {
  let isi = fs.readFileSync(path.join(ANDROID, 'java', f), 'utf8').replace(PH_PAKET, paket).replace(PH_NAMA, cap.appName);
  if (f === 'MainActivity.java') {
    for (const pl of cfg.pluginTambahan || []) {
      if (!isi.includes('registerPlugin(' + pl + '.class)')) isi = isi.replace('registerPlugin(JembatanPlugin.class);', 'registerPlugin(JembatanPlugin.class);\n        registerPlugin(' + pl + '.class);');
    }
  }
  fs.writeFileSync(path.join(dirJava, f), isi);
}
// 5b. Sumber daya tambahan (_android/res → app/src/main/res)
salinRes(path.join(ANDROID, 'res'), path.join(PROYEK, 'app/src/main/res'));
// MainActivity bawaan Capacitor (bila paketnya berbeda) dihapus agar tidak ganda
for (const f of walk(path.join(PROYEK, 'app/src/main/java'))) {
  if (path.basename(f) === 'MainActivity.java' && path.dirname(f) !== dirJava) fs.rmSync(f);
}

// 2 & 3. build.gradle
const gradle = path.join(PROYEK, 'app/build.gradle');
let g = fs.readFileSync(gradle, 'utf8');
if (!/signingConfigs\s*\{[\s\S]*?rilis/.test(g)) {
  g = g.replace(/android\s*\{/, `android {
    signingConfigs {
        rilis {
            if (System.getenv("APK_KUNCI_FILE")) {
                storeFile file(System.getenv("APK_KUNCI_FILE"))
                storeType "pkcs12"
                storePassword System.getenv("APK_KUNCI_SANDI")
                keyAlias System.getenv("APK_KUNCI_ALIAS")
                keyPassword System.getenv("APK_KUNCI_SANDI")
            }
        }
    }`);
  g = g.replace(/buildTypes\s*\{\s*release\s*\{/, (m) => m + `
            if (System.getenv("APK_KUNCI_FILE")) signingConfig signingConfigs.rilis`);
}
// Catatan: tanpa spasi sebelum "(" — di Groovy `versionCode (x).toInteger()` terbaca versionCode(x).toInteger() → gagal
g = g.replace(/versionCode\s+\S+.*$/m, 'versionCode(Integer.parseInt(System.getenv("APK_BUILD") ?: "1"))')
     .replace(/versionName\s+"[^"]*"/, 'versionName(System.getenv("APK_VERSI") ?: "1.0.0")');
if (!/signingConfig signingConfigs\.rilis/.test(g)) gagal('blok buildTypes.release tidak ditemukan di app/build.gradle (format Capacitor berubah?).');
fs.writeFileSync(gradle, g);

// 4. Izin tambahan
const manifest = path.join(PROYEK, 'app/src/main/AndroidManifest.xml');
let m = fs.readFileSync(manifest, 'utf8');
for (const izin of cfg.izinTambahan || []) {
  const nama = izin.includes('.') ? izin : 'android.permission.' + izin;
  if (!m.includes('"' + nama + '"')) m = m.replace(/<application/, `<uses-permission android:name="${nama}" />\n\n    <application`);
}
// 6. Firebase Cloud Messaging
if (cfg.firebase) {
  const fb = cfg.firebase;
  let g2 = fs.readFileSync(gradle, 'utf8');
  if (!g2.includes('firebase-messaging')) {
    g2 = g2.replace(/dependencies\s*\{/, (x) => x + `\n    implementation "com.google.firebase:firebase-messaging:${fb.messaging || '25.0.1'}"`);
    fs.writeFileSync(gradle, g2);
  }
  if (!m.includes('com.google.firebase.MESSAGING_EVENT')) {
    m = m.replace(/<\/application>/, `    <service android:name=".${fb.layanan || 'KeshPesanService'}" android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
        <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_kesh" />
        <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:value="#4A1820" />
    </application>`);
  }
  // Android 11+: izin "melihat" mesin teks-ke-suara (suara narasi pesanan)
  if (!m.includes('android.intent.action.TTS_SERVICE')) {
    m = m.replace(/<application/, '<queries>\n        <intent>\n            <action android:name="android.intent.action.TTS_SERVICE" />\n        </intent>\n    </queries>\n\n    <application');
  }
  const gs = path.join(PROYEK, 'app/google-services.json');
  if (!fs.existsSync(gs) || !fs.readFileSync(gs, 'utf8').trim()) console.warn('PERINGATAN: app/google-services.json belum ada — APK dibangun TANPA notifikasi Firebase.');
  else if (!fs.readFileSync(gs, 'utf8').includes('"' + paket + '"')) gagal('google-services.json bukan untuk paket ' + paket + '. Tambahkan aplikasi Android dengan nama paket itu di Firebase lalu unduh ulang.');
}
fs.writeFileSync(manifest, m);
console.log('Proyek Android disesuaikan:', paket, '·', (cfg.izinTambahan || []).length, 'izin tambahan', cfg.firebase ? '· Firebase' : '');

function salinRes(dari, ke) {
  if (!fs.existsSync(dari)) return;
  for (const n of fs.readdirSync(dari)) {
    const a = path.join(dari, n), b = path.join(ke, n);
    if (fs.statSync(a).isDirectory()) { fs.mkdirSync(b, { recursive: true }); salinRes(a, b); } else fs.copyFileSync(a, b);
  }
}
function walk(d) {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
}
