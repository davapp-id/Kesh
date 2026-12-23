/* =========================================================================
   Kesh — Pesanan Online (dari halaman toko.html)
   • Cek pesanan baru tiap 30 detik (sangat ringan: hanya membaca angka status)
   • Bunyi + notifikasi + angka merah di menu saat ada pesanan baru
   • Terima → (isi ongkir bila diantar) → Siap → Terima pembayaran = transaksi biasa
   ========================================================================= */
'use strict';

const PO_LABEL = { Baru: 'Baru', Diterima: 'Diproses', Siap: 'Siap', Selesai: 'Selesai', Ditolak: 'Ditolak', Dibatalkan: 'Dibatalkan' };
const PO_BADGE = { Baru: 'b-warn', Diterima: 'b-info', Siap: 'b-ok', Selesai: 'b-ok', Ditolak: 'b-bad', Dibatalkan: 'b-bad' };

function tokoLink() {
  // di APK alamat halaman adalah https://localhost → pakai alamat situs GitHub Pages
  const dasar = window.KApk && KApk.aktif() && KApk.situs ? KApk.situs : location.href.split('#')[0];
  return new URL('toko.html', dasar).href;
}
function waNum(w) { w = String(w || '').replace(/\D/g, ''); return w.indexOf('0') === 0 ? '62' + w.slice(1) : w; }
function waOpen(no, text) { window.open('https://wa.me/' + waNum(no) + '?text=' + encodeURIComponent(text), '_blank', 'noopener'); }
function agoText(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'baru saja'; if (s < 3600) return Math.floor(s / 60) + ' mnt lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
  return fmtTgl(d) + ' ' + fmtJam(d);
}
// Foto kecil donat/isi di rincian pesanan (memakai foto topping dari menu)
function poThumbs(it) {
  const src = Object.keys(it.topping || {}).length ? it.topping : null;
  if (!src) return '';
  const tops = M.list('topping'), out = [];
  Object.keys(src).forEach((id) => { const t = tops.find((x) => x.ID === id) || {}; for (let i = 0; i < Math.min(24, num(src[id])); i++) out.push(topImg(t, 'po-dot')); });
  return out.length ? '<div class="po-dots" aria-hidden="true">' + out.slice(0, 24).join('') + '</div>' : '';
}
function kmText(v) { return v === '' || v === undefined || v === null ? '' : '±' + num(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km'; }
const ULANG = [['1', 'Sekali'], ['3', '3 kali'], ['terus', 'Terus sampai pesanan dibuka']];
function itemTitle(it) { return it.qty + '× ' + it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : ''); }

// ---------------------------------------------------------------- notifikasi latar belakang (Web Push)
// HP tetap berbunyi saat ada pesanan baru walau Kesh/Chrome di belakang atau layar mati
const KPush = {
  ok: false,
  bisa() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },
  b64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const r = atob(s); return Uint8Array.from(r, (c) => c.charCodeAt(0)); },
  // alamat server + token untuk Service Worker (dibaca saat ada colekan push)
  async simpanAkses() {
    try { const c = await caches.open('push-data'); await c.put(new URL('__kesh-push', location.href).href, new Response(JSON.stringify({ gas: window.KESH_CONFIG.GAS_URL, token: (App.session && App.session.token) || '' }))); } catch (e) { /* tidak didukung */ }
  },
  async daftar(paksa) {
    if (window.KApk && KApk.aktif()) return KApk.daftar(paksa);      // APK Android: lewat Firebase
    if (!this.bisa() || Notification.permission !== 'granted' || !App.session || navigator.onLine === false) return false;
    await this.simpanAkses();
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      const k = await api('pushKunci', {}, { tries: 1 }); if (!k.success) return false;
      if (sub && localStorage.getItem('kesh:pushKey') !== k.data.kunci) { try { await sub.unsubscribe(); } catch (e) { /* abaikan */ } sub = null; }
      if (!sub) { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.b64(k.data.kunci) }); localStorage.setItem('kesh:pushKey', k.data.kunci); }
      const tag = sub.endpoint + '#' + App.session.user.username, last = JSON.parse(localStorage.getItem('kesh:pushOk') || '{}');
      if (!paksa && last.tag === tag && Date.now() - last.t < 864e5) { this.ok = true; return true; }
      const r = await api('pushDaftar', { endpoint: sub.endpoint });
      if (r.success) localStorage.setItem('kesh:pushOk', JSON.stringify({ tag, t: Date.now() }));
      this.ok = !!r.success; return this.ok;
    } catch (e) { console.warn('push', e); this.ok = false; return false; }
  }
};

// ---------------------------------------------------------------- suara narasi pesanan
// Kalimat sama persis dengan server (narasiTeks_ di Kode.gs). Di APK dibacakan Android; di browser lewat speechSynthesis.
const NARASI_BAGIAN = [['nama', 'Nama pemesan'], ['cara', 'Ambil / diantar'], ['item', 'Rincian pesanan'], ['total', 'Total harga'], ['bayar', 'Cara bayar']];
const Narasi = {
  cfg() { return { aktif: String(App.setting('Narasi_Aktif', 'Y')) !== 'N', isi: String(App.setting('Narasi_Isi', 'nama,cara,total')).split(',').map((x) => x.trim()).filter(Boolean) }; },
  terbilang(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'], t = (x) => this.terbilang(x);
    if (n < 12) return s[n];
    if (n < 20) return t(n - 10) + ' belas';
    if (n < 100) return t(Math.floor(n / 10)) + ' puluh' + (n % 10 ? ' ' + t(n % 10) : '');
    if (n < 200) return 'seratus' + (n % 100 ? ' ' + t(n % 100) : '');
    if (n < 1000) return t(Math.floor(n / 100)) + ' ratus' + (n % 100 ? ' ' + t(n % 100) : '');
    if (n < 2000) return 'seribu' + (n % 1000 ? ' ' + t(n % 1000) : '');
    if (n < 1e6) return t(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + t(n % 1000) : '');
    if (n < 1e9) return t(Math.floor(n / 1e6)) + ' juta' + (n % 1e6 ? ' ' + t(n % 1e6) : '');
    return t(Math.floor(n / 1e9)) + ' miliar' + (n % 1e9 ? ' ' + t(n % 1e9) : '');
  },
  // baru/cek: daftar pesanan Kesh (o.Nama, o.Cara, o.Items, o.Total, o.Bayar)
  teks(baru, cek, cfg) {
    cfg = cfg || this.cfg();
    if (!cfg.aktif) return '';
    const ada = (k) => cfg.isi.indexOf(k) >= 0;
    const satu = (o) => {
      const p = [];
      if (ada('nama') && o.Nama) p.push('dari ' + o.Nama);
      if (ada('cara')) p.push(o.Cara === 'Antar' ? 'diantar' : 'diambil');
      let t = p.join(', ');
      const it = o.Items || [];
      if (ada('item') && it.length) t += (t ? '. ' : '') + 'Isi: ' + it.slice(0, 6).map((x) => (x.qty || 1) + ' ' + x.nama + (x.isi ? ' isi ' + x.isi : '') + (x.varianNama ? ' ' + x.varianNama : '')).join(', ');
      if (ada('total')) t += (t ? '. ' : '') + 'Total ' + this.terbilang(o.Total) + ' rupiah';
      if (ada('bayar') && o.Bayar) t += (t ? '. ' : '') + (o.Bayar === 'Transfer' ? 'Bayar transfer' : 'Bayar di tempat');
      return t;
    };
    if (baru.length === 1) { const t = satu(baru[0]); return 'Pesanan baru' + (t ? (/^dari /.test(t) ? ' ' : '. ') + t : '') + '.'; }
    if (baru.length > 1) return 'Ada ' + this.terbilang(baru.length) + ' pesanan baru. ' + baru.slice(0, 3).map((o) => { const t = satu(o); return t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : ''; }).join(' ');
    if (cek.length) return 'Bukti transfer masuk' + (ada('nama') && cek[0].Nama ? ' dari ' + cek.slice(0, 3).map((o) => o.Nama).join(' dan ') : '') + '.';
    return '';
  },
  contoh(cfg) { return this.teks([{ Nama: 'Budi', Cara: 'Ambil', Total: 20000, Bayar: 'Transfer', Items: [{ nama: 'Donat Box', isi: 6, qty: 1 }, { nama: 'Roti Keju', qty: 2 }] }], [], cfg); },
  // bacakan (APK: suara Android; browser: speechSynthesis)
  async ucap(t) {
    if (!t) return false;
    if (window.KApk && KApk.aktif()) { try { const r = await KApk.p().ucap({ teks: t }); return !!(r && r.ok); } catch (e) { return false; } }
    if (!window.speechSynthesis) return false;
    try {
      const u = new SpeechSynthesisUtterance(t); u.lang = 'id-ID'; u.rate = 0.95; u.volume = 1;
      const v = speechSynthesis.getVoices().find((x) => /^id|^in/i.test(x.lang)); if (v) u.voice = v;
      return await new Promise((res) => {                      // tunggu sampai selesai dibacakan
        const t = setTimeout(() => res(true), 15000);
        u.onend = u.onerror = () => { clearTimeout(t); res(true); };
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      });
    } catch (e) { return false; }
  }
};

const PO = {
  st: { ver: '', baru: 0, cek: 0, aktif: 0 }, ver: '', list: null, tab: 'aktif', timer: null, loading: null,
  seen: (() => { try { return new Set(JSON.parse(localStorage.getItem('kesh:poSeen') || '[]')); } catch (e) { return new Set(); } })(),
  dibayar: {},                                         // pesanan yang sudah dibayar di perangkat ini (menunggu sinkron)

  // ------------------------------------------------ pemantau latar
  start() {
    if (this._started) return; this._started = true;
    DB.get('po:list').then((c) => { if (c && !this.list) { this.list = c; this.paint(); } }).catch(() => {});
    DB.get('po:dibayar').then((c) => { this.dibayar = c || {}; }).catch(() => {});
    const tick = () => { clearTimeout(this.timer); this.timer = setTimeout(() => { this.ping().finally(tick); }, document.visibilityState === 'visible' ? 30000 : 120000); };
    tick();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.ping(); tick(); } });
    window.addEventListener('online', () => this.ping());
    document.addEventListener('kesh:pesananDibayar', (e) => this.markPaid(e.detail));
    document.addEventListener('kesh:synced', () => { if (Object.keys(this.dibayar).length) this.load(); });
    App.hooks.po = (s) => this.onState(s);
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'kesh-push') this.ping(); });
    KPush.daftar().then(() => { if (App.currentPage === 'pesanan') this.paintNotif(); });
  },
  async ping() {
    if (!App.session || navigator.onLine === false) return;
    const r = await api('pesananPing', {}, { tries: 1, timeout: 20000 });
    if (r.success) this.onState(r.data);
  },
  onState(s) {
    if (!s) return;
    this.st = s; this.badge();
    if (s.ver !== this.ver) { this.ver = s.ver; if (s.aktif || App.currentPage === 'pesanan' || this.list === null) this.load(); else if (this.list) { this.list = this.list.filter((o) => PO_AKTIF_C.indexOf(o.Status) < 0 || this.dibayar[o.ID]); this.paint(); } }
  },
  badge() {
    const n = (this.st.baru || 0) + (this.st.cek || 0);
    $$('[data-badge="pesanan"]').forEach((b) => { b.hidden = !n; b.textContent = n; });
    const t = $('#potabs'); if (t) this.tabs();
  },
  async load() {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const r = await api('pesananList', {});
      if (!r.success) return;
      // pesanan yang sudah dibayar di sini tetap tampil "Selesai" sampai server mengonfirmasi
      const list = r.data.list;
      list.forEach((o) => { const p = this.dibayar[o.ID]; if (p) { if (o.Status === 'Selesai') delete this.dibayar[o.ID]; else { o.Status = 'Selesai'; o.No_Nota = p.nota; o._lokal = true; } } });
      DB.set('po:dibayar', this.dibayar);
      this.list = list; DB.set('po:list', list);
      if (r.data.po) { this.st = r.data.po; this.ver = r.data.po.ver; this.badge(); }
      this.notifyNew();
      this.paint();
    })().finally(() => { this.loading = null; });
    return this.loading;
  },
  notifyNew() {
    const baru = (this.list || []).filter((o) => o.Status === 'Baru' && !this.seen.has(o.ID));
    const cek = (this.list || []).filter((o) => o.Status_Bayar === 'Menunggu Cek' && PO_AKTIF_C.indexOf(o.Status) >= 0 && !this.seen.has(o.ID + ':bukti'));
    if (!baru.length && !cek.length) return;
    baru.forEach((o) => this.seen.add(o.ID)); cek.forEach((o) => this.seen.add(o.ID + ':bukti'));
    localStorage.setItem('kesh:poSeen', JSON.stringify(Array.from(this.seen).slice(-300)));
    const title = baru.length ? (baru.length === 1 ? 'Pesanan online baru' : baru.length + ' pesanan online baru') : 'Bukti bayar masuk';
    const body = baru.length ? baru.map((o) => o.Nama + ' · ' + rp(o.Total) + ' · ' + (o.Cara === 'Antar' ? 'diantar' : 'ambil')).join('\n') : cek.map((o) => o.ID + ' · ' + o.Nama).join('\n');
    // APK di latar belakang: notifikasi Android (Firebase) yang berbunyi — jangan dobel
    // APK: pesanan selalu dibunyikan Android dengan nada HP (juga saat Kesh terbuka) — nada Kesh tidak dipakai
    const apkLatar = window.KApk && KApk.aktif() && KApk.siap();
    if (!apkLatar) this.bunyiPesanan(Narasi.teks(baru, cek));
    if (navigator.vibrate && !apkLatar) navigator.vibrate([180, 80, 180]);
    if (App.currentPage !== 'pesanan') toastAction(title + ': ' + body.split('\n')[0], 'Lihat', () => go('pesanan'));
    if (window.Notification && Notification.permission === 'granted' && (document.visibilityState !== 'visible' || App.currentPage !== 'pesanan')) {
      const opt = { body, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: 'kesh-pesanan', renotify: !KPush.ok };   // bila push aktif, SW sudah membunyikan
      (navigator.serviceWorker && navigator.serviceWorker.controller ? navigator.serviceWorker.ready.then((r) => r.showNotification(title, opt)) : Promise.reject()).catch(() => { try { new Notification(title, opt); } catch (e) { /* tidak didukung */ } });
    }
  },
  // ------------------------------------------------ nada dering (dipilih owner, berlaku di semua HP kasir)
  nada() { return Nada.valid(App.setting('Nada_Pesanan', 'dingdong')); },
  ulang() { const u = String(App.setting('Nada_Ulang', '3')); return ULANG.some((x) => x[0] === u) ? u : '3'; },
  // Nada lalu suara narasi (jeda < 1 detik), diulang sesuai "Ulangi bunyi". Tanpa teks: nada saja seperti biasa.
  async bunyiPesanan(teks, tes) {
    if (!teks) { if (tes) Nada.play(this.nada(), this.ulang() === '3' ? 3 : 1); else this.beep(); return; }
    const u = this.ulang(), id = this.nada(), kali = u === '3' ? 3 : 1, tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
    const lama = Math.round(Nada.samples(id, 1).y.length / Nada.RATE * 1000);
    for (let i = 0; i < kali; i++) {
      if (i) await tunggu(500);
      Nada.play(id, 1); await tunggu(lama + 200);
      await Narasi.ucap(teks);
    }
    if (u === 'terus' && !tes) this.ringLoop();
  },
  beep() {
    const u = this.ulang();
    Nada.play(this.nada(), u === '1' ? 1 : 3);
    if (u === 'terus') this.ringLoop();
  },
  // "Terus sampai dibuka": berbunyi tiap 12 detik selama masih ada pesanan Baru dan halaman Pesanan belum dibuka (maks. 10 menit)
  ringLoop() {
    if (this._ring) return;
    const t0 = Date.now();
    this._ring = setInterval(() => {
      const masih = (this.list || []).some((o) => o.Status === 'Baru');
      const dilihat = App.currentPage === 'pesanan' && document.visibilityState === 'visible';
      if (!masih || dilihat || Date.now() - t0 > 600000) return this.stopRing();
      Nada.play(this.nada(), 2); if (navigator.vibrate) navigator.vibrate([300, 120, 300]);
    }, 12000);
  },
  stopRing() { clearInterval(this._ring); this._ring = null; },
  nadaPicker() {
    let pilih = this.nada(), ul = this.ulang();
    const owner = App.isOwner, apk = window.KApk && KApk.aktif();   // APK: nada diambil dari HP, di sini hanya cara mengulang
    const nar = Narasi.cfg();
    const m = Modal.open({
      title: apk ? 'Bunyi & suara pesanan' : 'Nada & suara pesanan',
      body: (apk ? '<div class="hint" style="margin:0 0 4px">Nada dering dipilih di masing-masing HP (Pesanan → Ganti nada). Pengaturan ini berlaku di semua HP kasir.</div>' :
        '<div class="hint" style="margin:0 0 10px">Ketuk ▶ untuk mendengar. Berlaku di semua HP kasir.</div><div class="nada-list" role="radiogroup">' +
        Nada.LIST.map(([id, nm]) => '<div class="nada-it' + (id === pilih ? ' on' : '') + '" data-n="' + id + '" role="radio" aria-checked="' + (id === pilih) + '" tabindex="0"><span class="nada-r"></span><b class="grow">' + esc(nm) + '</b><button class="icon-btn" data-play="' + id + '" aria-label="Dengar ' + esc(nm) + '">' + icon('play') + '</button></div>').join('') + '</div>') +
        '<div class="field" style="margin-top:14px"><label>Ulangi bunyi</label><div class="pills wrap" id="nul">' + ULANG.map(([k, l]) => '<button class="pill' + (k === ul ? ' active' : '') + '" data-u="' + k + '">' + l + '</button>').join('') + '</div></div>' +
        '<div class="field nar-box" style="margin-top:16px"><label class="row" style="gap:12px;cursor:pointer"><span class="switch"><input type="checkbox" id="naron"' + (nar.aktif ? ' checked' : '') + (owner ? '' : ' disabled') + '><span></span></span><span><b>Suara narasi</b><br><span class="small muted">Setelah nada, HP membacakan pesanan dengan suara</span></span></label>' +
          '<div id="narisi" style="margin-top:10px"' + (nar.aktif ? '' : ' hidden') + '><div class="flabel">Yang dibacakan</div><div class="sf-ceks">' + NARASI_BAGIAN.map(([k, l]) => '<label class="sf-cek"><input type="checkbox" data-nar="' + k + '"' + (nar.isi.indexOf(k) >= 0 ? ' checked' : '') + (owner ? '' : ' disabled') + '><span>' + l + '</span></label>').join('') + '</div>' +
          '<div class="nar-contoh"><span class="small muted">Contoh:</span> <i id="nartxt"></i></div><button class="btn btn-outline btn-sm" id="nartes">' + icon('play', 'ico-sm') + 'Dengar contoh</button></div></div>' +
        (apk ? '' : '<div class="notice" style="margin-top:12px">' + icon('info') + '<div>Agar nyaring: besarkan <b>volume media</b> HP, matikan mode senyap, dan biarkan Kesh tetap terbuka (boleh di latar belakang).' + ' Suara narasi di browser hanya terdengar saat Kesh terbuka; di aplikasi Android juga saat tertutup.</div></div>'),
      foot: '<button class="btn btn-outline" data-close>' + (owner ? 'Batal' : 'Tutup') + '</button>' + (owner ? '<button class="btn btn-primary grow" id="nsave" data-busy=" Menyimpan…">Simpan</button>' : '')
    });
    const paintSel = () => { $$('.nada-it', m).forEach((r) => { const on = r.dataset.n === pilih; r.classList.toggle('on', on); r.setAttribute('aria-checked', on); }); $$('#nul [data-u]', m).forEach((b) => b.classList.toggle('active', b.dataset.u === ul)); };
    $$('.nada-it', m).forEach((r) => r.onclick = (e) => { if (e.target.closest('[data-play]')) return; if (owner) { pilih = r.dataset.n; paintSel(); } Nada.play(r.dataset.n, 1); });
    $$('[data-play]', m).forEach((b) => b.onclick = () => Nada.play(b.dataset.play, 1));
    $$('#nul [data-u]', m).forEach((b) => b.onclick = () => { if (owner) { ul = b.dataset.u; paintSel(); } });
    const paintNar = () => { $('#narisi', m).hidden = !nar.aktif; $('#nartxt', m).textContent = '"' + (Narasi.contoh(Object.assign({}, nar, { aktif: true })) || 'Pesanan baru.') + '"'; };
    $('#naron', m).onchange = (e) => { nar.aktif = e.target.checked; paintNar(); };
    $$('[data-nar]', m).forEach((c) => c.onchange = () => { nar.isi = $$('[data-nar]', m).filter((x) => x.checked).map((x) => x.dataset.nar); paintNar(); });
    $('#nartes', m).onclick = (e) => busy(e.currentTarget, async () => { const ok = await Narasi.ucap(Narasi.contoh(Object.assign({}, nar, { aktif: true })) || 'Pesanan baru.'); if (!ok) toast(apk ? 'Suara belum bisa dibacakan. Buka Pesanan → Ganti nada → Suara narasi.' : 'Browser ini tidak mendukung suara narasi.', 'warn', 4500); });
    paintNar();
    const sv = $('#nsave', m); if (sv) sv.onclick = () => busy(sv, async () => {
      const kv = { Nada_Pesanan: pilih, Nada_Ulang: ul, Narasi_Aktif: nar.aktif ? 'Y' : 'N', Narasi_Isi: nar.isi.join(',') };
      const r = await api('simpanPengaturan', kv);
      if (!r.success) return toast(r.message || 'Gagal menyimpan', 'error');
      [App.menu && App.menu.pengaturan, App.owner && App.owner.pengaturan].forEach((o) => { if (o) Object.assign(o, kv); });
      if (App.menu) DB.set('menu', App.menu).catch(() => {});
      m.close(); this.paintNotif(); toast('Pengaturan bunyi & suara disimpan ✓');
    });
  },
  markPaid(d) {
    this.dibayar[d.id] = { nota: d.nota, t: Date.now() }; DB.set('po:dibayar', this.dibayar);
    const o = (this.list || []).find((x) => x.ID === d.id);
    if (o) { o.Status = 'Selesai'; o.No_Nota = d.nota; o._lokal = true; DB.set('po:list', this.list); }
    this.paint();
  },

  // ------------------------------------------------ halaman
  template() {
    return '<div class="page-head"><h2>Pesanan Online</h2><span class="grow"></span><button class="btn btn-outline btn-sm" id="polink">' + icon('link', 'ico-sm') + 'Link toko</button><button class="btn btn-outline btn-sm" id="porefresh" aria-label="Muat ulang">' + icon('refresh', 'ico-sm') + '<span class="hide-m">Muat ulang</span></button></div>' +
      '<div id="ponotif"></div><div class="pills" id="potabs" role="tablist"></div><div id="polist" class="po-list"></div>';
  },
  init(el) {
    $('#porefresh', el).onclick = () => busy($('#porefresh', el), () => this.load());
    $('#polink', el).onclick = () => this.shareLink();
  },
  show() { this.stopRing(); if (window.KApk) KApk.diam(); this.paintNotif(); this.paint(); if (navigator.onLine !== false) this.load(); },
  paintNotif() {
    const el = $('#ponotif'); if (!el) return;
    if (window.KApk && KApk.aktif()) { el.innerHTML = KApk.barisPesanan(); KApk.bindPesanan(); $('#ponada') && ($('#ponada').onclick = () => this.nadaPicker()); return; }
    const can = window.Notification && Notification.permission === 'default';
    const izin = window.Notification ? Notification.permission : 'x';
    el.innerHTML = (can ? '<div class="notice" style="margin-bottom:12px;background:var(--paper);color:var(--text)">' + icon('bell') + '<div class="grow"><b>Nyalakan notifikasi</b> agar HP berbunyi saat ada pesanan baru — juga saat Kesh di latar belakang atau layar mati.</div><button class="btn btn-primary btn-sm" id="ponon">Nyalakan</button></div>'
        : izin === 'denied' ? '<div class="notice" style="margin-bottom:12px">' + icon('info') + '<div>Notifikasi diblokir di HP ini. Buka ikon gembok/⋮ di Chrome → <b>Setelan situs → Notifikasi → Izinkan</b>, lalu muat ulang Kesh.</div></div>'
        : izin === 'granted' && KPush.bisa() && !KPush.ok ? '<div class="notice" style="margin-bottom:12px">' + icon('info') + '<div class="grow">Notifikasi latar belakang belum aktif di HP ini.</div><button class="btn btn-outline btn-sm" id="popush">Aktifkan</button></div>' : '') +
      '<div class="nada-row">' + icon('bell', 'ico-sm') + '<span class="grow">' + (KPush.ok ? '<span class="badge b-ok" style="margin-right:6px">Notif latar belakang aktif</span>' : '') + '<b>Nada:</b> ' + esc(Nada.nama(this.nada())) + ' · ' + esc((ULANG.find((x) => x[0] === this.ulang()) || ULANG[1])[1].replace('Terus sampai pesanan dibuka', 'terus sampai dibuka').toLowerCase()) + '</span><button class="btn btn-outline btn-sm" id="pontes">' + icon('play', 'ico-sm') + 'Tes</button><button class="btn btn-outline btn-sm" id="ponada">' + (App.isOwner ? 'Ubah' : 'Lihat') + '</button></div>';
    const b = $('#ponon'); if (b) b.onclick = async () => { try { await Notification.requestPermission(); } catch (e) { /* abaikan */ } Nada.play(this.nada(), 1); await KPush.daftar(true); this.paintNotif(); };
    const pp = $('#popush'); if (pp) pp.onclick = () => busy(pp, async () => { const ok = await KPush.daftar(true); toast(ok ? 'Notifikasi latar belakang aktif ✓' : 'Belum berhasil. Pastikan online & Chrome versi terbaru.', ok ? 'ok' : 'warn', 3500); this.paintNotif(); });
    $('#pontes').onclick = (e) => busy(e.currentTarget, () => this.bunyiPesanan(Narasi.cfg().aktif ? Narasi.contoh() : '', true));   // sama seperti pesanan masuk
    $('#ponada').onclick = () => this.nadaPicker();
  },
  groups() {
    const L = this.list || [];
    return { aktif: L.filter((o) => o.Status === 'Baru'), proses: L.filter((o) => o.Status === 'Diterima' || o.Status === 'Siap'), selesai: L.filter((o) => PO_AKTIF_C.indexOf(o.Status) < 0) };
  },
  tabs() {
    const g = this.groups(), el = $('#potabs'); if (!el) return;
    el.innerHTML = [['aktif', 'Baru', g.aktif.length], ['proses', 'Diproses', g.proses.length], ['selesai', 'Selesai', 0]].map(([k, l, n]) => '<button class="pill' + (this.tab === k ? ' active' : '') + '" data-t="' + k + '">' + l + (n ? ' <b class="pcount">' + n + '</b>' : '') + '</button>').join('');
    $$('[data-t]', el).forEach((b) => b.onclick = () => { this.tab = b.dataset.t; this.paint(); });
  },
  paint() {
    this.badge();
    const el = $('#polist'); if (!el || App.currentPage !== 'pesanan') return;
    this.tabs();
    if (this.list === null) { el.innerHTML = Array(3).fill('<div class="card po-card"><div class="skel" style="height:16px;width:40%"></div><div class="skel" style="height:14px;margin-top:10px"></div><div class="skel" style="height:14px;width:70%;margin-top:8px"></div></div>').join(''); return; }
    const rows = this.groups()[this.tab];
    if (!rows.length) {
      el.innerHTML = '<div class="empty">' + icon('pesanan') + '<div>' + (this.tab === 'aktif' ? 'Belum ada pesanan baru.<br><span class="small">Bagikan link toko ke pelanggan lewat WhatsApp/Instagram.</span><br><button class="btn btn-primary btn-sm" style="margin-top:12px" id="poshare2">' + icon('link', 'ico-sm') + 'Bagikan link toko</button>' : this.tab === 'proses' ? 'Tidak ada pesanan yang sedang diproses.' : 'Belum ada pesanan selesai dalam 3 hari terakhir.') + '</div></div>';
      const s2 = $('#poshare2'); if (s2) s2.onclick = () => this.shareLink();
      return;
    }
    const o2 = (id) => (this.list || []).find((x) => x.ID === id);
    el.innerHTML = rows.map((o) => this.card(o)).join('');
    $$('[data-po]', el).forEach((c) => c.onclick = (e) => { if (e.target.closest('[data-wa]')) return; this.detail(o2(c.dataset.po)); });
    $$('[data-wa]', el).forEach((b) => b.onclick = () => waOpen(b.dataset.wa, 'Halo ' + (o2(b.dataset.id) || {}).Nama + ', '));
  },
  payBadge(o) {
    if (o.Status_Bayar === 'Lunas') return '<span class="badge b-ok">Lunas</span>';
    if (o.Status_Bayar === 'Menunggu Cek') return '<span class="badge b-warn">' + icon('image', 'ico-sm') + 'Cek bukti ' + esc(o.Bayar) + '</span>';
    return o.Bayar === 'Di Tempat' ? '<span class="badge b-plain">' + (o.Cara === 'Antar' ? 'Bayar saat diterima' : 'Bayar di toko') + '</span>' : '<span class="badge b-warn">' + esc(o.Bayar) + (o.Cara === 'Antar' && o.Status === 'Baru' && o.Gratis_Ongkir !== 'Y' ? ' setelah ongkir' : ' — belum ada bukti') + '</span>';
  },
  card(o) {
    const items = (o.Items || []).map(itemTitle);
    return '<div class="card po-card' + (o.Status === 'Baru' ? ' is-new' : '') + '" data-po="' + esc(o.ID) + '" role="button" tabindex="0">' +
      '<div class="row between"><div class="row" style="gap:8px"><b class="po-name">' + esc(o.Nama) + '</b><span class="badge ' + PO_BADGE[o.Status] + '">' + PO_LABEL[o.Status] + (o._lokal ? ' (menunggu kirim)' : '') + '</span></div><span class="small muted">' + agoText(o.Waktu) + '</span></div>' +
      '<div class="po-meta">' + (o.Cara === 'Antar' ? icon('antar', 'ico-sm') + '<span>Diantar' + (kmText(o.Jarak_Km) ? ' ' + kmText(o.Jarak_Km) : '') + ' · ' + (String(o.Alamat || '').trim() ? esc(String(o.Alamat).slice(0, 60)) : 'ke titik lokasi') + '</span>' + (o.Gratis_Ongkir === 'Y' ? '<span class="badge b-ok">Gratis ongkir</span>' : '') : icon('store', 'ico-sm') + '<span>Ambil di toko</span>') + '</div>' +
      '<div class="po-items">' + esc(items.slice(0, 3).join(' · ')) + (items.length > 3 ? ' <span class="muted">+' + (items.length - 3) + ' lagi</span>' : '') + '</div>' +
      '<div class="row between" style="margin-top:10px;gap:8px;flex-wrap:wrap"><div class="row wrap" style="gap:6px"><b class="num">' + rp(o.Total) + '</b>' + (num(o.Ongkir) ? '<span class="small muted">(ongkir ' + rp(o.Ongkir) + ')</span>' : (o.Cara === 'Antar' && o.Status === 'Baru' && o.Gratis_Ongkir !== 'Y' ? '<span class="small muted">+ ongkir</span>' : '')) + this.payBadge(o) + '</div>' +
      '<div class="row" style="gap:6px"><span class="small muted">' + esc(o.ID) + '</span><button class="icon-btn" data-wa="' + esc(o.WA) + '" data-id="' + esc(o.ID) + '" aria-label="Chat WhatsApp">' + icon('wa') + '</button></div></div></div>';
  },
  asOrder(o) { return { id: o.ID, nama: o.Nama, items: o.Items, subtotal: num(o.Subtotal), ongkir: num(o.Ongkir), total: num(o.Total), bayar: o.Bayar, statusBayar: o.Status_Bayar, cara: o.Cara }; },
  dapurTrx(o) { return { nota: o.ID, waktu: o.Waktu, items: o.Items, namaPembeli: o.Nama, pesananId: o.ID, cara: o.Cara }; },
  msg(o, jenis, extra) {
    const toko = App.setting('Nama_Usaha', 'Teras Visena');
    const items = (o.Items || []).map((it) => '• ' + itemTitle(it) + (it.toppingText ? ' (' + it.toppingText + ')' : '') + (it.ucapan ? ' — tulisan "' + it.ucapan + '"' : '')).join('\n');
    const total = 'Subtotal ' + rp(o.Subtotal) + (o.Cara === 'Antar' ? '\nOngkir ' + rp(o.Ongkir) : '') + '\n*Total ' + rp(o.Total) + '*';
    const bayar = o.Status_Bayar === 'Lunas' ? 'Pembayaran sudah kami terima. Terima kasih!' : o.Bayar === 'Di Tempat' ? (o.Cara === 'Antar' ? 'Pembayaran saat pesanan diterima.' : 'Pembayaran di toko saat mengambil.') : 'Silakan transfer sesuai total di atas, lalu kirim bukti lewat halaman pesanan.';
    const link = '\n\nCek status pesanan: ' + tokoLink();
    if (jenis === 'terima') return 'Halo ' + o.Nama + ', pesanan *' + o.ID + '* di ' + toko + ' sudah kami terima dan sedang disiapkan 🙏\n\n' + items + '\n\n' + total + '\n' + bayar + (extra ? '\n\n' + extra : '') + link;
    if (jenis === 'siap') return 'Halo ' + o.Nama + ', pesanan *' + o.ID + '* ' + (o.Cara === 'Antar' ? 'sedang diantar ke alamat Anda 🛵' : 'sudah siap diambil di ' + toko + ' 😊') + '\n' + total + '\n' + bayar + link;
    if (jenis === 'tolak') return 'Mohon maaf ' + o.Nama + ', pesanan *' + o.ID + '* di ' + toko + ' belum bisa kami proses' + (extra ? ': ' + extra : '.') + '\nSilakan balas pesan ini bila ingin memesan menu lain. Terima kasih 🙏';
    return 'Halo ' + o.Nama + ', ';
  },
  async act(o, aksi, data = {}) {
    if (navigator.onLine === false) { toast('Butuh internet untuk memproses pesanan online.', 'warn'); return null; }
    const r = await api('pesananUpdate', Object.assign({ id: o.ID, aksi }, data));
    if (!r.success) { toast(r.message || 'Gagal', 'error', 4500); if (r.data && r.data.pesanan) this.replace(r.data.pesanan); return null; }
    this.replace(r.data.pesanan);
    if (r.data.po) { this.st = r.data.po; this.ver = r.data.po.ver; this.badge(); }
    return r.data.pesanan;
  },
  replace(p) { const i = (this.list || []).findIndex((x) => x.ID === p.ID); if (i >= 0) this.list[i] = p; else (this.list = this.list || []).unshift(p); DB.set('po:list', this.list); this.paint(); },
  detail(o) {
    if (!o) return;
    const aktif = PO_AKTIF_C.indexOf(o.Status) >= 0 && !o._lokal;
    const m = Modal.open({
      cls: 'wide po-detail', title: o.ID,
      body: '<div class="row wrap" style="gap:8px;margin-bottom:10px"><span class="badge ' + PO_BADGE[o.Status] + '">' + PO_LABEL[o.Status] + '</span>' + this.payBadge(o) + '<span class="small muted">' + fmtTglPanjang(o.Waktu) + ' ' + fmtJam(o.Waktu) + '</span></div>' +
        '<div class="po-who"><div class="grow"><b style="font-size:18px">' + esc(o.Nama) + '</b><div class="small muted">+' + esc(o.WA) + '</div></div><button class="btn btn-outline btn-sm" id="dwa">' + icon('wa', 'ico-sm') + 'Chat</button></div>' +
        (o.Cara === 'Antar' ? '<div class="notice" style="background:var(--paper);color:var(--text);margin-top:10px">' + icon('antar') + '<div class="grow"><b>Diantar</b>' + (kmText(o.Jarak_Km) ? ' <span class="small muted">' + kmText(o.Jarak_Km) + ' dari toko (garis lurus)</span>' : '') + (o.Gratis_Ongkir === 'Y' ? ' <span class="badge b-ok">Gratis ongkir</span>' : '') + '<div style="white-space:pre-wrap">' + (String(o.Alamat || '').trim() ? linkify(o.Alamat) : '<span class="muted">Alamat tidak ditulis — antar ke titik lokasi di bawah.</span>') + '</div>' +
          (o.Titik ? '<a class="btn btn-outline btn-sm" style="margin-top:8px" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(o.Titik) + '" target="_blank" rel="noopener">' + icon('map', 'ico-sm') + 'Buka titik lokasi di Maps</a>' : '') + '</div></div>' : '<div class="notice" style="background:var(--paper);color:var(--text);margin-top:10px">' + icon('store') + '<div><b>Ambil di toko</b></div></div>') +
        (o.Catatan ? '<div class="notice" style="margin-top:10px">' + icon('info') + '<div><b>Catatan pembeli:</b> ' + esc(o.Catatan) + '</div></div>' : '') +
        '<div style="margin-top:12px">' + (o.Items || []).map((it) => '<div class="cart-item"><div class="ln"><div class="grow"><b>' + esc(itemTitle(it)) + '</b>' + poThumbs(it) + (it.toppingText ? '<div class="sub">' + esc(it.toppingText) + '</div>' : '') + (it.opsiText ? '<div class="sub">' + esc(it.opsiText) + '</div>' : '') + (it.ucapan ? '<span class="ucap">Ucapan: ' + esc(it.ucapan) + ' (' + it.keping + ' keping)</span>' : '') + '</div><b>' + rp(it.subtotal) + '</b></div></div>').join('') + '</div>' +
        '<div class="summary"><div class="sumline"><span>Subtotal</span><span>' + rp(o.Subtotal) + '</span></div>' + (o.Cara === 'Antar' ? '<div class="sumline"><span>Ongkir' + (aktif && o.Status !== 'Baru' ? ' <button class="linkbtn" id="dongkir">ubah</button>' : '') + '</span><span>' + (o.Status === 'Baru' ? (o.Gratis_Ongkir === 'Y' ? 'gratis' : 'ditentukan saat diterima') : (num(o.Ongkir) ? rp(o.Ongkir) : 'gratis')) + '</span></div>' : '') + '<div class="tot"><span>Total</span><b>' + rp(o.Total) + '</b></div></div>' +
        (o.Bukti ? '<button class="btn btn-outline btn-block" id="dbukti" style="margin-top:12px">' + icon('image', 'ico-sm') + 'Lihat bukti bayar</button>' : '') +
        (o.Catatan_Toko ? '<div class="hint" style="margin-top:10px">Pesan toko ke pembeli: ' + esc(o.Catatan_Toko) + '</div>' : '') +
        (o.No_Nota ? '<div class="hint" style="margin-top:6px">Nota: <b>' + esc(o.No_Nota) + '</b>' + (o._lokal ? ' (tersimpan di perangkat, menunggu kirim)' : '') + '</div>' : '') +
        (o.Petugas ? '<div class="hint">Diproses oleh ' + esc(o.Petugas) + '</div>' : ''),
      foot: (aktif ? '<button class="btn btn-ghost" id="dbatal" style="color:var(--bad)">' + (o.Status === 'Baru' ? 'Tolak' : 'Batalkan') + '</button>' : '') +
        '<button class="btn btn-outline" id="ddapur">' + icon('printer', 'ico-sm') + 'Catatan dapur</button>' +
        (o.Status === 'Baru' && aktif ? '<button class="btn btn-primary grow" id="dterima">' + icon('check', 'ico-sm') + 'Terima pesanan</button>' : '') +
        (o.Status === 'Diterima' && aktif ? '<button class="btn btn-outline" id="dsiap">' + (o.Cara === 'Antar' ? 'Siap diantar' : 'Siap diambil') + '</button>' : '') +
        ((o.Status === 'Diterima' || o.Status === 'Siap') && aktif ? '<button class="btn btn-primary grow" id="dbayar">' + (o.Status_Bayar === 'Lunas' ? 'Selesaikan pesanan' : 'Terima pembayaran') + '</button>' : '')
    });
    const re = (p) => { m.close(); if (p) this.detail(p); };
    $('#dwa', m).onclick = () => waOpen(o.WA, this.msg(o, ''));
    $('#ddapur', m).onclick = () => busy($('#ddapur', m), () => Printer.print(Receipt.dapur(this.dapurTrx(o)), { logo: false, jenis: 'dapur' }));
    const bk = $('#dbukti', m); if (bk) bk.onclick = () => this.bukti(o, re);
    const t = $('#dterima', m); if (t) t.onclick = () => this.terima(o, re);
    const s = $('#dsiap', m); if (s) s.onclick = () => busy(s, async () => { const p = await this.act(o, 'siap'); if (p) { re(p); this.offerWa(p, 'siap'); } });
    const b = $('#dbayar', m); if (b) b.onclick = () => { m.close(); PayDialog.open(this.asOrder(o)); };
    const og = $('#dongkir', m); if (og) og.onclick = async () => { const v = await Modal.prompt('Ubah ongkir', 'Ongkir (Rp)', { value: String(num(o.Ongkir)), type: 'number', ok: 'Simpan' }); if (v === null) return; const p = await this.act(o, 'ongkir', { ongkir: num(v) }); if (p) re(p); };
    const bt = $('#dbatal', m); if (bt) bt.onclick = async () => {
      const alasan = await Modal.prompt(o.Status === 'Baru' ? 'Tolak pesanan' : 'Batalkan pesanan', 'Alasan (dikirim ke pembeli)', { placeholder: 'Contoh: stok topping coklat habis', ok: o.Status === 'Baru' ? 'Tolak' : 'Batalkan', textarea: true });
      if (alasan === null) return;
      const p = await this.act(o, o.Status === 'Baru' ? 'tolak' : 'batal', { pesan: alasan });
      if (p) { m.close(); this.offerWa(p, 'tolak', alasan); }
    };
  },
  terima(o, re) {
    const antar = o.Cara === 'Antar';
    const mm = Modal.open({
      title: 'Terima pesanan ' + o.ID,
      body: (antar ? '<div class="field"><label for="tong">Ongkir (Rp) <span style="color:var(--bad)">*</span></label><input class="input num" id="tong" type="number" inputmode="numeric" min="0" placeholder="Contoh: 10000"' + (o.Gratis_Ongkir === 'Y' ? ' value="0"' : '') + '>' +
          (o.Gratis_Ongkir === 'Y' ? '<div class="hint" style="color:var(--ok);font-weight:600">Gratis ongkir otomatis — jarak ' + kmText(o.Jarak_Km) + (num(App.setting('Gratis_Ongkir_Km')) ? ' (batas ' + num(App.setting('Gratis_Ongkir_Km')).toLocaleString('id-ID') + ' km)' : '') + '. Boleh diubah bila perlu.</div>' : '') +
          '<div class="hint">Alamat: ' + esc(String(o.Alamat).slice(0, 120)) + (kmText(o.Jarak_Km) ? ' · ' + kmText(o.Jarak_Km) + ' dari toko' : '') + '</div></div>' : '') +
        '<div class="field" style="margin-top:10px"><label for="tmsg">Pesan untuk pembeli (opsional)</label><textarea class="input" id="tmsg" placeholder="' + (antar ? 'Contoh: diantar sekitar jam 4 sore' : 'Contoh: bisa diambil mulai jam 10') + '"></textarea></div>' +
        '<div class="summary"><div class="sumline"><span>Subtotal</span><span>' + rp(o.Subtotal) + '</span></div>' + (antar ? '<div class="sumline"><span>Ongkir</span><span id="tongv">Rp0</span></div>' : '') + '<div class="tot"><span>Total</span><b id="ttot">' + rp(o.Subtotal) + '</b></div></div>',
      foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary grow" id="tok">' + icon('check', 'ico-sm') + 'Terima</button>'
    });
    const inp = $('#tong', mm);
    if (inp) { inp.oninput = () => { $('#tongv', mm).textContent = rp(inp.value); $('#ttot', mm).textContent = rp(num(o.Subtotal) + num(inp.value)); }; if (o.Gratis_Ongkir !== 'Y') setTimeout(() => inp.focus(), 50); }
    $('#tok', mm).onclick = () => busy($('#tok', mm), async () => {
      if (antar && inp.value === '') { inp.classList.add('is-error'); return toast('Isi ongkir dulu (boleh 0).', 'warn'); }
      const pesan = $('#tmsg', mm).value.trim();
      const p = await this.act(o, 'terima', Object.assign({ pesan }, antar ? { ongkir: num(inp.value) } : {}));
      if (!p) return;
      mm.close(); re(p);
      this.offerWa(p, 'terima', pesan);
    });
  },
  offerWa(p, jenis, extra) {
    toastAction(jenis === 'tolak' ? 'Pesanan ' + p.ID + ' ditolak.' : jenis === 'siap' ? 'Pesanan ' + p.ID + ' siap.' : 'Pesanan ' + p.ID + ' diterima.', 'Kabari via WA', () => waOpen(p.WA, this.msg(p, jenis, extra)), 7000);
  },
  async bukti(o, re) {
    const mm = Modal.open({ title: 'Bukti bayar ' + o.ID, body: '<div id="bimg" style="text-align:center;min-height:200px;display:grid;place-items:center"><span class="spin" style="color:var(--maroon)"></span></div>', foot: '<button class="btn btn-outline" data-close>Tutup</button>' + (o.Status_Bayar !== 'Lunas' && PO_AKTIF_C.indexOf(o.Status) >= 0 ? '<button class="btn btn-ok grow" id="blunas">' + icon('check', 'ico-sm') + 'Sudah masuk — tandai lunas</button>' : '') });
    const r = await api('buktiBayar', { id: o.ID });
    const box = $('#bimg', mm); if (!box) return;
    box.innerHTML = r.success ? '<img src="' + r.data.dataUrl + '" alt="Bukti bayar" style="max-width:100%;max-height:65vh;border-radius:10px">' : '<div class="muted">' + esc(r.message || 'Gagal memuat') + '</div>';
    const l = $('#blunas', mm); if (l) l.onclick = () => busy(l, async () => { const p = await this.act(o, 'lunas'); if (p) { mm.close(); re(p); toast('Ditandai lunas ✓'); } });
  },
  async shareLink() {
    const url = tokoLink(), nama = App.setting('Nama_Usaha', 'Teras Visena');
    const text = 'Pesan ' + nama + ' sekarang bisa lewat HP 🍩🥐\nPilih menu, ambil di toko atau diantar:\n' + url;
    const m = Modal.open({
      title: 'Link toko online',
      body: '<div class="field"><label>Alamat toko online</label><div class="row" style="gap:8px"><input class="input" readonly value="' + esc(url) + '" id="lkurl"><button class="btn btn-outline" id="lkcopy" aria-label="Salin">' + icon('copy', 'ico-sm') + '</button></div><div class="hint">Bagikan ke pelanggan lewat status WhatsApp, Instagram, atau cetak di meja kasir.</div></div>' +
        '<button class="btn btn-outline btn-block" id="lkqr" style="margin-top:4px">' + icon('qr', 'ico-sm') + 'QR code toko — tampilkan, unduh, cetak</button>',
      foot: '<a class="btn btn-outline" href="' + esc(url) + '" target="_blank" rel="noopener">Buka</a><button class="btn btn-primary grow" id="lkwa">' + icon('wa', 'ico-sm') + 'Bagikan ke WhatsApp</button>'
    });
    $('#lkcopy', m).onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link disalin'); } catch (e) { $('#lkurl', m).select(); document.execCommand('copy'); toast('Link disalin'); } };
    $('#lkqr', m).onclick = () => { m.close(); TokoQR.open(); };
    $('#lkwa', m).onclick = () => { if (navigator.share) navigator.share({ title: nama, text }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); };
  }
};
const PO_AKTIF_C = ['Baru', 'Diterima', 'Siap'];

function linkify(s) { return esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">Buka peta</a>'); }
// Toast dengan tombol aksi
function toastAction(msg, label, fn, ms = 6000) {
  const el = document.createElement('div');
  el.className = 'toast toast-act'; el.setAttribute('role', 'status');
  el.innerHTML = '<span class="grow">' + esc(msg) + '</span><button class="btn btn-sm">' + esc(label) + '</button>';
  $('button', el).onclick = () => { fn(); el.remove(); };
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, ms);
}

registerPage('pesanan', { title: 'Pesanan Online', template: () => PO.template(), init: (el) => PO.init(el), show: () => PO.show() });

// =========================================================================
// QR code toko online — tampil, unduh PNG, bagikan, cetak (bekerja offline)
// =========================================================================
const TokoQR = {
  async lib() {
    if (window.qrcode) return;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/qrcode.min.js?v=' + window.KESH_CONFIG.APP_VERSION; s.onload = res; s.onerror = () => rej(new Error('Modul QR gagal dimuat. Periksa internet lalu coba lagi.')); document.head.appendChild(s); });
  },
  // Poster 1200×1600 (rasio A-series ±3:4): nama toko, QR besar, langkah singkat, alamat link
  async poster(url) {
    await this.lib();
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), W = 1200, H = 1600, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), nama = App.setting('Nama_Usaha', 'Teras Visena'), tag = App.setting('Tagline', '');
    const serif = (getComputedStyle(document.documentElement).getPropertyValue('--serif') || '').trim() || 'Georgia, serif';
    const sans = (getComputedStyle(document.body).fontFamily || 'sans-serif');
    try { await document.fonts.ready; } catch (e) { /* abaikan */ }
    const MAR = '#4A1820', CRE = '#F6EFE2', GOLD = '#C8924A';
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const fit = (txt, font, max, size) => { let s = size; do { g.font = font.replace('%', s); s -= 2; } while (g.measureText(txt).width > max && s > 20); };
    g.fillStyle = CRE; g.fillRect(0, 0, W, H);
    g.fillStyle = MAR; g.fillRect(0, 0, W, 360);
    let x0 = W / 2;
    const logo = App.setting('Logo');
    if (/^data:image\//.test(logo)) {
      const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = logo; });
      if (im) { g.fillStyle = '#FBF4E6'; rr(W / 2 - 70, 46, 140, 140, 28); g.fill(); g.save(); rr(W / 2 - 64, 52, 128, 128, 24); g.clip(); g.drawImage(im, W / 2 - 64, 52, 128, 128); g.restore(); }
    }
    g.textAlign = 'center'; g.fillStyle = CRE;
    fit(nama, '600 %px ' + serif, W - 140, 84); g.fillText(nama, x0, /^data:image\//.test(logo) ? 272 : 200);
    if (tag) { g.fillStyle = '#E8D3AE'; fit(tag, '500 %px ' + sans, W - 160, 38); g.fillText(tag, x0, /^data:image\//.test(logo) ? 326 : 262); }
    // kartu QR
    const box = 800, bx = (W - box) / 2, by = 430;
    g.fillStyle = 'rgba(74,24,32,.10)'; rr(bx + 6, by + 12, box, box, 40); g.fill();
    g.fillStyle = '#FFFFFF'; rr(bx, by, box, box, 40); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 6; rr(bx, by, box, box, 40); g.stroke();
    const quiet = 4, cell = Math.floor((box - 80) / (n + quiet * 2)), qs = cell * (n + quiet * 2), qx = bx + (box - qs) / 2 + quiet * cell, qy = by + (box - qs) / 2 + quiet * cell;
    g.fillStyle = '#2A0C12';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect(qx + k * cell, qy + r * cell, cell, cell);
    // teks bawah
    g.fillStyle = MAR; g.font = '700 64px ' + sans; g.fillText('Scan untuk pesan online', x0, 1340);
    g.fillStyle = '#6B5A50'; g.font = '500 36px ' + sans; g.fillText('Pilih menu  •  Isi nama & WA  •  Ambil / diantar', x0, 1408);
    g.fillStyle = '#8A7A6E'; fit(url, '500 %px ' + sans, W - 120, 28); g.fillText(url, x0, 1500);
    return c;
  },
  async open() {
    const url = tokoLink(), nama = App.setting('Nama_Usaha', 'Teras Visena');
    const m = Modal.open({
      title: 'QR code toko online',
      body: '<div class="qr-prev" id="qrbox"><span class="spin" style="color:var(--maroon)"></span></div><div class="hint" style="text-align:center;margin-top:8px">Tempel di meja kasir, etalase, atau bagikan ke status WhatsApp. Pelanggan cukup scan dengan kamera HP.</div>',
      foot: '<button class="btn btn-outline" id="qrprint" disabled>' + icon('printer', 'ico-sm') + 'Cetak</button><button class="btn btn-outline" id="qrshare" disabled>' + icon('share', 'ico-sm') + 'Bagikan</button><button class="btn btn-primary grow" id="qrdl" disabled>' + icon('download', 'ico-sm') + 'Unduh PNG</button>'
    });
    let c;
    try { c = await this.poster(url); } catch (e) { $('#qrbox', m).innerHTML = '<div class="muted">' + esc(e.message) + '</div>'; return; }
    const png = c.toDataURL('image/png'), file = 'QR-' + nama.replace(/[^\w]+/g, '-') + '.png';
    $('#qrbox', m).innerHTML = '<img src="' + png + '" alt="QR code toko ' + esc(nama) + '">';
    ['qrprint', 'qrshare', 'qrdl'].forEach((id) => { $('#' + id, m).disabled = false; });
    $('#qrdl', m).onclick = () => { const a = document.createElement('a'); a.href = png; a.download = file; document.body.appendChild(a); a.click(); a.remove(); toast('QR diunduh ✓'); };
    $('#qrshare', m).onclick = async () => {
      try {
        const blob = await new Promise((r) => c.toBlob(r, 'image/png')), f = new File([blob], file, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: nama, text: 'Pesan ' + nama + ' online: ' + url });
        else { $('#qrdl', m).click(); toast('HP ini belum bisa membagikan gambar langsung — QR diunduh, silakan kirim dari galeri.', 'warn', 4500); }
      } catch (e) { /* dibatalkan */ }
    };
    $('#qrprint', m).onclick = () => {
      if (window.KApk && KApk.aktif()) return KApk.cetakGambar(png);
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
      const d = f.contentDocument; d.open();
      d.write('<!doctype html><html><head><title>QR ' + esc(nama) + '</title><style>@page{size:A5;margin:10mm}html,body{margin:0}img{display:block;width:100%;height:auto;max-height:190mm;object-fit:contain;margin:0 auto}</style></head><body><img src="' + png + '"></body></html>');
      d.close();
      const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Gagal membuka dialog cetak.', 'error'); } setTimeout(() => f.remove(), 60000); };
      const im = d.querySelector('img'); if (im.complete) setTimeout(go, 100); else im.onload = go;
    };
  }
};
