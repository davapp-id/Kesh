/* Penghubung tampilan web ↔ APK Android (dipasang oleh skill gas-apk-android).
 * Aman dimuat di browser biasa: semua fungsi diam bila bukan di APK.
 *
 *  - Pembaruan tampilan tanpa APK baru: membandingkan aset.json di situs dengan aset.json bawaan,
 *    mengunduh versi baru di latar, lalu memakainya saat aplikasi ditinggalkan (layar lain / HP dikunci).
 *    Bila versi baru gagal terbuka 2 kali, Android otomatis kembali ke tampilan bawaan APK.
 *  - Tombol kembali bawaan HP: memanggil window.AppKembali() bila aplikasi menyediakannya
 *    (kembalikan true bila sudah ditangani), selain itu mundur satu halaman; di halaman awal aplikasi dikecilkan.
 *  - Link ke situs lain (target=_blank, window.open, wa.me, accounts.google.com, dll.) dibuka di browser HP,
 *    karena Google melarang masuk akun Google di dalam aplikasi (WebView).
 *
 *  API: Apk.aktif(), Apk.info(), Apk.cekPembaruan(paksa), Apk.bukaLuar(url), Apk.versiTampilan()
 *  Kait opsional dari aplikasi:
 *    window.AppKembali = () => true/false          // tutup lembar/menu yang terbuka, dll.
 *    window.AppBolehMuatUlang = () => true/false   // false saat pengguna sedang mengetik/mengisi formulir
 */
(function (g) {
  'use strict';
  const J = () => (g.Capacitor && g.Capacitor.Plugins ? g.Capacitor.Plugins.Jembatan : null);
  const Apk = {};
  Apk.aktif = () => !!(g.Capacitor && g.Capacitor.isNativePlatform && g.Capacitor.isNativePlatform() && J());
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* abaikan */ } return null; };
  Apk.lebihBaru = (a, b) => {
    const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
    return false;
  };
  Apk.info = async () => { if (!Apk.aktif()) return null; try { return await J().info(); } catch (e) { return null; } };
  Apk.bukaLuar = (url) => { if (Apk.aktif()) return J().bukaLuar({ url: String(url) }).catch(() => { location.href = url; }); g.open(url, '_blank', 'noopener'); return Promise.resolve(); };

  // ---------------------------------------------------------------- versi tampilan
  let versiIni = null;
  Apk.versiTampilan = async () => {
    if (versiIni) return versiIni;
    try { const r = await fetch('aset.json', { cache: 'no-store' }); versiIni = (await r.json()).versi || '0'; } catch (e) { versiIni = '0'; }
    return versiIni;
  };

  // ---------------------------------------------------------------- pembaruan tampilan
  const JEDA = 15 * 60e3;
  let siap = null;
  const boleh = () => !(typeof g.AppBolehMuatUlang === 'function' && !g.AppBolehMuatUlang());
  Apk.pakaiOtomatis = () => {
    if (!siap || !Apk.aktif() || !boleh()) return false;
    const v = siap; siap = null;
    J().pakaiVersi({ path: v.path, versi: v.versi, sekarang: true }).catch(() => {});
    return true;
  };
  /** Mengembalikan {terbaru} | {siap, path} | {gagal} | null (offline / bukan APK) */
  Apk.cekPembaruan = async (paksa) => {
    if (!Apk.aktif() || navigator.onLine === false) return null;
    if (!paksa && Date.now() - Number(ls('apk_cek_ui') || 0) < JEDA) return null;
    ls('apk_cek_ui', String(Date.now()));
    const info = await Apk.info();
    if (!info || !info.urlPembaruan) return null;
    let aset;
    try {
      const r = await fetch(info.urlPembaruan + 'aset.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return null;
      aset = await r.json();
    } catch (e) { return null; }
    const kini = await Apk.versiTampilan();
    if (!aset || !aset.versi || !Array.isArray(aset.berkas) || !Apk.lebihBaru(aset.versi, kini) || aset.versi === info.gagalVersi) return { terbaru: true, versi: kini };
    if (ls('apk_ui_siap') === aset.versi && ls('apk_ui_path')) { siap = { path: ls('apk_ui_path'), versi: aset.versi }; return { siap: aset.versi, path: siap.path }; }
    try {
      const r = await J().unduhVersi({ url: info.urlPembaruan, versi: aset.versi, berkas: aset.berkas });
      await J().pakaiVersi({ path: r.path, versi: aset.versi, sekarang: false });
      ls('apk_ui_siap', aset.versi); ls('apk_ui_path', r.path);
      siap = { path: r.path, versi: aset.versi };
      if (document.visibilityState === 'hidden') Apk.pakaiOtomatis();
      return { siap: aset.versi, path: r.path };
    } catch (e) { console.warn('Pembaruan tampilan gagal', e); return { gagal: true }; }
  };
  /** Pakai versi yang sudah siap sekarang juga (mis. dari tombol "Perbarui sekarang") */
  Apk.pakaiSekarang = () => { if (!siap) return false; const v = siap; siap = null; J().pakaiVersi({ path: v.path, versi: v.versi, sekarang: true }).catch(() => {}); return true; };

  // ---------------------------------------------------------------- tombol kembali
  g.TombolKembali = function () {
    try { if (typeof g.AppKembali === 'function' && g.AppKembali()) return true; } catch (e) { /* lanjut */ }
    const awal = ls('apk_awal') || '';
    if (history.length > 1 && location.href !== awal) { history.back(); return true; }
    return false;
  };

  // ---------------------------------------------------------------- link keluar
  const LUAR = /^(mailto:|tel:|whatsapp:|intent:)|^https?:\/\/(wa\.me|api\.whatsapp\.com|accounts\.google\.com|play\.google\.com|github\.com|docs\.google\.com|drive\.google\.com|script\.google\.com)/i;
  function pasangLinkLuar() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const href = a.href;
      const lain = /^https?:/.test(href) && new URL(href).origin !== location.origin;
      if (LUAR.test(href) || (a.target === '_blank' && lain) || (lain && a.dataset.luar !== 'tidak')) { e.preventDefault(); Apk.bukaLuar(href); }
    }, true);
    const asli = g.open;
    g.open = function (url, nama, fitur) {
      if (url && /^(https?:|mailto:|tel:|whatsapp:)/.test(String(url)) && (LUAR.test(url) || new URL(url, location.href).origin !== location.origin)) { Apk.bukaLuar(url); return null; }
      return asli.call(g, url, nama, fitur);
    };
  }

  // ---------------------------------------------------------------- mulai
  function mulai() {
    if (!Apk.aktif()) return;
    document.documentElement.classList.add('apk');
    ls('apk_awal', location.href);
    // Android 15+ menggambar aplikasi sampai ke balik tombol navigasi HP: sediakan variabel jarak aman
    // (--apk-aman-atas / --apk-aman-bawah) dan penutup di belakang tombol navigasi agar isi tidak tercampur.
    const st = document.createElement('style');
    st.textContent = ':root{--apk-aman-bawah:max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px));--apk-aman-atas:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))}' +
      '.apk-pelindung-nav{position:fixed;left:0;right:0;bottom:0;height:var(--apk-aman-bawah);z-index:2147483000;pointer-events:none}';
    document.head.appendChild(st);
    const pn = document.createElement('div'); pn.className = 'apk-pelindung-nav'; pn.setAttribute('aria-hidden', 'true');
    document.body.appendChild(pn);
    const warnai = () => { const c = getComputedStyle(document.body).backgroundColor; pn.style.background = c && c !== 'rgba(0, 0, 0, 0)' ? c : '#fff'; };
    warnai(); setInterval(warnai, 2000);
    pasangLinkLuar();
    setTimeout(() => { J().versiSehat().catch(() => {}); }, 3000);   // tampilan ini berhasil terbuka
    setTimeout(() => Apk.cekPembaruan(), 4000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') Apk.cekPembaruan(); else Apk.pakaiOtomatis();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mulai); else mulai();
  g.Apk = Apk;
})(window);
