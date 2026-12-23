/* =========================================================================
   Kesh — khusus aplikasi Android (APK)
   • Notifikasi pesanan lewat Firebase: HP berbunyi walau Kesh tertutup / layar mati,
     nada Kesh atau nada dari HP, bisa berbunyi walau mode senyap, berulang sampai dibuka
   • Simpan unduhan (Excel/PDF/PNG/cadangan) ke folder Download/Kesh, menu Bagikan Android, cetak
   • Link & QR toko memakai alamat situs GitHub Pages (bukan alamat internal APK)
   Di browser biasa semua fungsi diam (KApk.aktif() = false).
   ========================================================================= */
'use strict';

const KApk = {
  situs: (() => { try { return localStorage.getItem('kesh:situs') || ''; } catch (e) { return ''; } })(),
  st: null,            // status terakhir dari Android
  ok: false,           // token HP ini sudah terdaftar di server
  token: '',
  err: '',
  serverFb: null,      // kunci Firebase sudah dipasang di server? (null = belum tahu)

  p() { const C = window.Capacitor; return C && C.Plugins ? C.Plugins.KeshNotif : null; },
  aktif() { return !!(window.Apk && Apk.aktif() && this.p()); },

  // ---------------------------------------------------------------- mulai
  mulai() {
    if (!this.aktif()) return;
    document.documentElement.classList.add('apk-kesh');
    Apk.info().then((i) => { if (i && i.urlPembaruan) { this.situs = i.urlPembaruan; try { localStorage.setItem('kesh:situs', this.situs); } catch (e) { /* abaikan */ } } });
    const P = this.p();
    // Sengaja TIDAK mendengarkan event "pesan": pesanan baru selalu dibunyikan Android dengan nada HP,
    // juga saat Kesh sedang terbuka (nada sintesis Kesh tidak dipakai di APK).
    P.addListener('buka', (d) => this.onBuka(d));
    P.addListener('token', () => this.daftar(true));
    this.shim();
    this.kait();
    this.fotoSiap();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.diam(); this.status(); } });
    this.diam();
    this.status();
  },
  NADA_HP: { uriHp: 'content://settings/system/ringtone', judulHp: 'Nada dering bawaan HP' },
  async status() {
    try { this.st = await this.p().status(); } catch (e) { this.st = null; }
    // APK hanya memakai nada dari HP: belum pernah memilih → nada dering bawaan HP
    if (this.st && (this.st.sumber !== 'hp' || !this.st.uriHp)) {
      try { this.st = await this.p().setel(Object.assign({ sumber: 'hp' }, this.st.uriHp ? {} : this.NADA_HP)); } catch (e) { /* abaikan */ }
    }
    return this.st;
  },
  diam() { try { this.p().hentikan().catch(() => {}); } catch (e) { /* abaikan */ } },

  // pesan Firebase masuk saat Kesh sedang terbuka → muat ulang pesanan (nada dibunyikan oleh PO.notifyNew)
  onPesan() { if (typeof PO !== 'undefined' && App.session) PO.load(); },
  bukaNanti: false,
  onBuka(d) {
    this.diam();
    if (!App.session) { this.bukaNanti = true; return; }
    if (!d || d.buka !== 'kasir') go('pesanan');
    if (typeof PO !== 'undefined') PO.load();
  },

  // ---------------------------------------------------------------- daftar token ke server
  async daftar(paksa) {
    if (!this.aktif() || !App.session || navigator.onLine === false) return false;
    if (this.bukaNanti) { this.bukaNanti = false; setTimeout(() => go('pesanan'), 300); }
    try {
      const t = (await this.p().token()).token;
      this.token = t;
      const tag = t + '#' + App.session.user.username;
      let last = {}; try { last = JSON.parse(localStorage.getItem('kesh:fcmOk') || '{}'); } catch (e) { last = {}; }
      if (!paksa && last.tag === tag && Date.now() - last.t < 864e5) { this.ok = KPush.ok = true; this.err = ''; if (last.fb !== undefined) this.serverFb = last.fb; return true; }
      const r = await api('pushDaftarFcm', { token: t });
      this.ok = KPush.ok = !!r.success;
      this.err = r.success ? '' : (r.message || 'Gagal mendaftar ke server.');
      if (r.success) { this.serverFb = !!r.data.firebase; localStorage.setItem('kesh:fcmOk', JSON.stringify({ tag, t: Date.now(), fb: this.serverFb })); }
      return this.ok;
    } catch (e) {
      this.err = String((e && e.message) || e);
      this.ok = KPush.ok = false;
      return false;
    }
  },

  // ---------------------------------------------------------------- foto Google Drive
  // Di dalam APK, sebagian foto Google Drive (lh3) ditolak saat dimuat langsung oleh WebView.
  // Foto yang gagal diambil ulang lewat jalur Android (CapacitorHttp, di luar WebView), lalu disimpan
  // di HP (IndexedDB) → tampil lagi seketika, juga saat offline.
  fotoMem: new Map(),
  fotoSiap() {
    const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.CapacitorHttp;
    if (!H) return;
    window.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || img.dataset.apkFoto) return;
      const src = img.getAttribute('src') || '';
      if (!/^https:\/\/(lh3\.googleusercontent\.com|drive\.google\.com)\//.test(src)) return;
      e.stopPropagation();                      // tunda cadangan warna/huruf: coba jalur Android dulu
      img.dataset.apkFoto = '1';
      this.ambilFoto(src).then((d) => { img.src = d; }).catch(() => { img.src = 'data:image/gif;base64,'; });   // gagal → cadangan bawaan
    }, true);
  },
  idDrive(url) { const m = String(url).match(/\/d\/([\w-]{20,})/) || String(url).match(/[?&]id=([\w-]{20,})/); return m ? m[1] : ''; },
  ambilFoto(url) {
    if (this.fotoMem.has(url)) return this.fotoMem.get(url);
    const H = Capacitor.Plugins.CapacitorHttp, kunci = 'foto:' + url;
    const unduh = async (u) => {
      const r = await H.get({ url: u, responseType: 'blob', connectTimeout: 15000, readTimeout: 20000 });
      if (!r || r.status !== 200 || !r.data) throw new Error('HTTP ' + (r && r.status));
      const h = r.headers || {}, mime = String(h['Content-Type'] || h['content-type'] || 'image/jpeg').split(';')[0];
      if (!/^image\//.test(mime)) throw new Error('bukan gambar: ' + mime);
      return 'data:' + mime + ';base64,' + String(r.data).replace(/\s+/g, '');
    };
    const p = (async () => {
      try { const c = await DB.get(kunci); if (c) return c; } catch (e) { /* abaikan */ }
      let d;
      try { d = await unduh(url); }
      catch (e) { const id = this.idDrive(url); if (!id) throw e; d = await unduh('https://drive.google.com/thumbnail?id=' + id + '&sz=w600'); }
      DB.set(kunci, d).catch(() => {});
      return d;
    })();
    this.fotoMem.set(url, p);
    p.catch(() => this.fotoMem.delete(url));
    return p;
  },

  // ---------------------------------------------------------------- berkas, bagikan, cetak
  b64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  },
  async simpanUrl(url, nama) {
    try {
      const blob = await (await fetch(url)).blob();
      const r = await this.p().simpan({ nama: nama || 'kesh', data: await this.b64(blob), mime: blob.type || 'application/octet-stream' });
      if (r && r.lokasi) toast('Tersimpan di ' + r.lokasi, 'ok', 4000);
    } catch (e) { toast((e && e.message) || 'Gagal menyimpan berkas.', 'error'); }
  },
  async bagikan(d) {
    const teks = [d.text, d.url].filter(Boolean).join('\n');
    const f = d.files && d.files[0];
    if (f) return this.p().bagikan({ nama: f.name || 'kesh', mime: f.type || 'application/octet-stream', data: await this.b64(f), teks, judul: d.title || '' });
    return this.p().bagikan({ teks, judul: d.title || '' });
  },
  cetakGambar(src) {
    const ov = document.createElement('div');
    ov.className = 'apk-cetak'; ov.id = 'apk-cetak';
    ov.innerHTML = '<img alt="" src="' + src + '"><button class="btn btn-primary">Selesai</button>';
    document.body.appendChild(ov);
    document.documentElement.classList.add('apk-cetak-on');
    ov.querySelector('button').onclick = () => { ov.remove(); document.documentElement.classList.remove('apk-cetak-on'); };
    const im = ov.querySelector('img'), go2 = () => setTimeout(() => window.print(), 250);
    if (im.complete) go2(); else im.onload = go2;
  },
  shim() {
    const self = this, klik = HTMLAnchorElement.prototype.click;
    // WebView tidak bisa menyimpan unduhan blob/data → simpan lewat Android ke Download/Kesh
    HTMLAnchorElement.prototype.click = function () {
      const h = this.href || '';
      if (this.hasAttribute('download') && /^(blob:|data:)/.test(h)) { self.simpanUrl(h, this.getAttribute('download') || 'kesh'); return; }
      return klik.call(this);
    };
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest && e.target.closest('a[download]');
      if (a && /^(blob:|data:)/.test(a.href)) { e.preventDefault(); e.stopPropagation(); self.simpanUrl(a.href, a.getAttribute('download') || 'kesh'); }
    }, true);
    navigator.share = (d) => self.bagikan(d || {});
    navigator.canShare = () => true;
    window.print = () => { self.p().cetak({ judul: document.title || 'Kesh' }).catch((e) => toast((e && e.message) || 'Gagal mencetak.', 'error')); };
  },
  // tombol kembali HP & pembaruan tampilan otomatis
  kait() {
    window.AppKembali = () => {
      if (typeof Back !== 'undefined' && Back.layers.length) { history.back(); return true; }
      if (App.session && App.currentPage && App.currentPage !== 'kasir') { go('kasir'); return true; }
      try { localStorage.setItem('apk_awal', location.href); } catch (e) { /* abaikan */ }   // halaman Kasir = halaman awal → HP mengecilkan aplikasi
      return false;
    };
    window.AppBolehMuatUlang = () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
      return !(typeof Back !== 'undefined' && Back.layers.length);
    };
  },

  // ---------------------------------------------------------------- tampilan
  merekTips(m) {
    m = String(m || '');
    if (/xiaomi|redmi|poco/.test(m)) return 'Xiaomi/Redmi/POCO: Setelan → Aplikasi → Kelola aplikasi → <b>Kesh</b> → nyalakan <b>Mulai otomatis</b>, lalu <b>Penghemat baterai → Tanpa batasan</b>.';
    if (/oppo|realme|oneplus/.test(m)) return 'OPPO/realme: Setelan → Aplikasi → <b>Kesh</b> → <b>Penggunaan baterai</b> → izinkan <b>aktivitas latar belakang</b> & <b>mulai otomatis</b>.';
    if (/vivo|iqoo/.test(m)) return 'vivo/iQOO: Setelan → Baterai → <b>Konsumsi daya latar belakang tinggi</b> → nyalakan untuk <b>Kesh</b>. Juga Setelan → Aplikasi → Kesh → <b>Mulai otomatis</b>.';
    if (/samsung/.test(m)) return 'Samsung: Setelan → Aplikasi → <b>Kesh</b> → Baterai → <b>Tidak dibatasi</b>. Pastikan Kesh tidak ada di daftar <b>aplikasi tidur</b>.';
    if (/huawei|honor/.test(m)) return 'Huawei/Honor: Setelan → Baterai → <b>Peluncuran aplikasi</b> → Kesh → <b>Kelola secara manual</b> (nyalakan semua).';
    return 'Bila notifikasi telat atau tidak bunyi saat layar mati: Setelan → Aplikasi → <b>Kesh</b> → Baterai → <b>Tidak dibatasi</b>.';
  },
  siap() { const s = this.st; return !!(s && s.firebase && s.izin && s.notifAktif && s.kanalAktif && this.ok && this.serverFb !== false); },
  ringkas() {
    const s = this.st;
    if (!s) return 'Memeriksa…';
    if (!s.firebase) return 'Firebase belum terpasang di APK ini';
    if (!s.izin || !s.notifAktif) return 'Izin notifikasi belum diberikan';
    if (!s.kanalAktif) return 'Notifikasi pesanan dimatikan di Setelan';
    if (!this.ok) return this.err ? 'Belum terdaftar: ' + this.err : 'Belum terdaftar di server';
    if (this.serverFb === false) return 'Owner belum memasang kunci Firebase di server';
    return 'Aktif — HP berbunyi walau Kesh tertutup';
  },
  // baris di halaman Pesanan (menggantikan baris notifikasi browser)
  barisPesanan() {
    const s = this.st || {}, nada = s.judulHp || 'Nada dering bawaan HP';
    return (this.siap() ? '' : '<div class="notice" style="margin-bottom:12px;background:var(--paper);color:var(--text)">' + icon('bell') + '<div class="grow"><b>Notifikasi Android:</b> ' + esc(this.ringkas()) + '</div><button class="btn btn-primary btn-sm" id="apkatur">Atur</button></div>') +
      '<div class="nada-row">' + icon('bell', 'ico-sm') + '<span class="grow">' + (this.siap() ? '<span class="badge b-ok" style="margin-right:6px">Notif Android aktif</span>' : '') + '<b>Nada:</b> ' + esc(nada) +
      (s.senyap ? ' · bunyi walau senyap' : '') + (Narasi.cfg().aktif && s.suara !== false ? ' · + suara narasi' : '') + ' · ' + esc((ULANG.find((x) => x[0] === PO.ulang()) || ULANG[1])[1].replace('Terus sampai pesanan dibuka', 'terus sampai dibuka').toLowerCase()) + '</span>' +
      '<button class="btn btn-outline btn-sm" id="pontes">' + icon('play', 'ico-sm') + 'Tes</button>' + (App.isOwner ? '<button class="btn btn-outline btn-sm" id="ponada">Bunyi & suara</button>' : '') + '<button class="btn btn-outline btn-sm" id="apknada">Ganti nada</button></div>';
  },
  bindPesanan() {
    const on = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
    on('apkatur', () => this.pengaturan());
    on('apknada', () => this.pengaturan());
    on('pontes', (e) => busy(e.currentTarget, () => this.uji()));
  },
  async uji() {
    // sama seperti pesanan masuk: nada dering HP → suara narasi, diulang sesuai "Ulangi bunyi"
    const ucap = Narasi.cfg().aktif && (this.st || {}).suara !== false ? Narasi.contoh() : '';
    await this.p().uji({ nada: PO.nada(), ulang: PO.ulang(), ucap }).catch((e) => toast((e && e.message) || 'Gagal', 'error'));
    toast(PO.ulang() === 'terus' ? 'Tes berbunyi terus seperti pesanan sungguhan — ketuk/geser notifikasinya untuk berhenti.' : 'Tes dimulai: nada lalu suara. Ketuk/geser notifikasi untuk berhenti.', 'ok', 4000);
  },

  // ---------------------------------------------------------------- jendela pengaturan notifikasi HP
  async pengaturan() {
    await this.status();
    if (!this.ok) await this.daftar(true);
    const m = Modal.open({ title: 'Notifikasi pesanan (Android)', body: '<div id="apkbox"></div>', foot: '<button class="btn btn-primary grow" data-close>Selesai</button>' });
    const paint = () => {
      const s = this.st || {}, box = $('#apkbox', m); if (!box) return;
      const baris = (ok, judul, ket, tombol) => '<div class="li" style="align-items:flex-start"><span class="badge ' + (ok ? 'b-ok' : 'b-warn') + '" style="min-width:28px;justify-content:center">' + (ok ? '✓' : '!') + '</span><div class="grow"><div class="t">' + judul + '</div>' + (ket ? '<div class="s">' + ket + '</div>' : '') + '</div>' + (tombol || '') + '</div>';
      box.innerHTML = '<div class="list">' +
        baris(!!s.firebase, 'Firebase di aplikasi', s.firebase ? 'Terpasang' : 'APK ini dibangun tanpa <b>google-services.json</b>. Lihat panduan bagian Firebase, lalu bangun ulang APK.') +
        baris(s.izin && s.notifAktif, 'Izin notifikasi', s.izin && s.notifAktif ? 'Diizinkan' : 'Belum diizinkan', '<button class="btn btn-outline btn-sm" id="apkizin">Izinkan</button>') +
        baris(s.kanalAktif !== false, 'Kanal "Pesanan baru"', s.kanalAktif !== false ? 'Aktif' : 'Dimatikan di Setelan HP', s.kanalAktif !== false ? '' : '<button class="btn btn-outline btn-sm" data-set="notif">Buka</button>') +
        baris(this.ok, 'Terdaftar di server Kesh', this.ok ? 'HP ini akan menerima pesanan baru' : esc(this.err || 'Belum terdaftar'), '<button class="btn btn-outline btn-sm" id="apkdaftar">' + (this.ok ? 'Daftar ulang' : 'Daftarkan') + '</button>') +
        baris(this.serverFb !== false, 'Kunci Firebase di server', this.serverFb === false ? 'Owner belum memasangnya: <b>Akun → Notifikasi Android</b>' : this.serverFb ? 'Terpasang' : 'Belum diperiksa') +
        baris(!!s.baterai, 'Bebas dari hemat baterai', s.baterai ? 'Kesh boleh berjalan di latar belakang' : 'Disarankan: agar notifikasi tidak telat saat layar mati', s.baterai ? '' : '<button class="btn btn-outline btn-sm" data-set="baterai">Atur</button>') +
        '</div>' +
        '<div class="field" style="margin-top:14px"><span class="flabel">Nada dering pesanan di HP ini</span>' +
          '<div class="nada-row">' + icon('bell', 'ico-sm') + '<span class="grow"><b>' + esc(s.judulHp || 'Nada dering bawaan HP') + '</b><br><span class="muted small">Pilih dari nada dering, notifikasi, atau alarm yang ada di HP</span></span><button class="btn btn-primary btn-sm" id="apkpilih">Ganti nada…</button></div></div>' +
        (Narasi.cfg().aktif ? '<div class="field" style="margin-top:14px"><span class="flabel">Suara narasi</span><div class="nada-row">' + icon('bell', 'ico-sm') + '<span class="grow"><label class="row" style="gap:10px;cursor:pointer"><input type="checkbox" id="apksuara"' + (s.suara !== false ? ' checked' : '') + ' style="width:22px;height:22px"><b>Bacakan pesanan di HP ini</b></label><span class="muted small" id="apksuarast">' + (this.suaraSt ? esc(this.suaraSt) : 'Memeriksa suara Bahasa Indonesia…') + '</span></span><button class="btn btn-outline btn-sm" id="apksuaratest">' + icon('play', 'ico-sm') + 'Tes suara</button></div></div>' : '') +
        '<label class="row" style="margin-top:12px;gap:10px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="apksenyap"' + (s.senyap ? ' checked' : '') + ' style="width:22px;height:22px;margin-top:2px"><span><b>Tetap berbunyi walau HP mode senyap/getar</b><br><span class="muted small">Memakai volume <b>alarm</b> HP. Matikan bila ingin ikut mode senyap.</span></span></label>' +
        '<div class="row wrap" style="margin-top:14px"><button class="btn btn-outline btn-sm" id="apkuji">' + icon('play', 'ico-sm') + 'Tes sekarang</button><button class="btn btn-primary btn-sm" id="apkujisv" data-busy=" Menunggu 10 detik…">' + icon('bell', 'ico-sm') + 'Tes dari server</button><button class="btn btn-ghost btn-sm" data-set="notif">Setelan notifikasi HP</button></div>' +
        '<div class="hint" style="margin-top:6px"><b>Tes dari server</b>: tekan, lalu segera kunci layar HP. Dalam ±10 detik HP harus berbunyi — tandanya notifikasi pesanan sudah benar-benar jalan.</div>' +
        '<div class="notice" style="margin-top:12px">' + icon('info') + '<div>' + this.merekTips(s.merek) + '</div></div>';
      bind();
    };
    const setel = async (o) => { try { this.st = await this.p().setel(o); } catch (e) { toast((e && e.message) || 'Gagal', 'error'); } paint(); PO.paintNotif(); };
    const bind = () => {
      const on = (id, fn) => { const b = $('#' + id, m); if (b) b.onclick = fn; };
      on('apkizin', async () => { try { this.st = await this.p().izin(); } catch (e) { /* abaikan */ } if (!(this.st && this.st.izin && this.st.notifAktif)) await this.p().bukaSetelan({ jenis: 'notif' }).catch(() => {}); paint(); });
      on('apkdaftar', (e) => busy(e.currentTarget, async () => { const ok = await this.daftar(true); toast(ok ? 'HP ini terdaftar ✓' : this.err, ok ? 'ok' : 'error', 4000); paint(); PO.paintNotif(); }));
      $$('[data-set]', m).forEach((b) => b.onclick = () => this.p().bukaSetelan({ jenis: b.dataset.set }).catch((e) => toast(e.message, 'error')));
      const pilihHp = async () => {
        try { const r = await this.p().pilihNadaHp(); await setel({ sumber: 'hp', uriHp: r.uri, judulHp: r.judul }); toast('Nada "' + r.judul + '" dipakai ✓'); }
        catch (e) { if (!/batal/.test(String(e && e.message))) toast((e && e.message) || 'Gagal', 'error'); }
      };
      on('apkpilih', pilihHp);
      const sy = $('#apksenyap', m); if (sy) sy.onchange = () => setel({ senyap: sy.checked });
      const su = $('#apksuara', m); if (su) su.onchange = () => setel({ suara: su.checked });
      on('apksuaratest', (e) => busy(e.currentTarget, async () => {
        const r = await this.p().ucap({ teks: Narasi.contoh() || 'Pesanan baru.' }).catch((x) => ({ ok: false, pesan: x.message }));
        if (!r.ok) { toast(r.pesan || 'Suara Bahasa Indonesia belum tersedia.', 'warn', 6000); this.p().bukaSetelan({ jenis: 'suara' }).catch(() => {}); }
      }));
      if ($('#apksuarast', m) && !this.suaraSt) this.p().cekSuara().then((r) => { this.suaraSt = r.ok ? 'Suara Bahasa Indonesia siap ✓' : 'Data suara Bahasa Indonesia belum ada — ketuk Tes suara untuk memasangnya'; const x = $('#apksuarast', m); if (x) x.textContent = this.suaraSt; }).catch(() => {});
      on('apkuji', () => this.uji());
      on('apkujisv', (e) => busy(e.currentTarget, async () => {
        if (!this.ok) await this.daftar(true);
        if (!this.token) return toast(this.err || 'HP ini belum terdaftar.', 'error', 4000);
        toast('Kunci layar HP sekarang…', 'ok', 3000);
        const r = await api('fcmTes', { token: this.token, jeda: 10 }, { tries: 1, timeout: 60000 });
        if (!r.success) toast(r.message || 'Gagal', 'error', 6000);
      }));
    };
    paint();
  },

  // Periksa pembaruan tampilan langkah demi langkah — setiap kegagalan ditampilkan apa adanya
  async periksaPembaruan() {
    const J = Capacitor.Plugins.Jembatan, lapor = (m, t) => { toast(m, t || 'error', 9000); return false; };
    let info; try { info = await J.info(); } catch (e) { return lapor('Info aplikasi gagal dibaca: ' + e.message); }
    if (!info.urlPembaruan) return lapor('Alamat situs pembaruan belum diatur di APK ini.');
    let aset;
    try {
      const r = await fetch(info.urlPembaruan + 'aset.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return lapor('Situs membalas HTTP ' + r.status + ' (' + info.urlPembaruan + 'aset.json)');
      aset = await r.json();
    } catch (e) { return lapor('Tidak bisa membuka ' + info.urlPembaruan + 'aset.json — ' + e.message); }
    const kini = window.KESH_CONFIG.APP_VERSION;
    if (!Apk.lebihBaru(aset.versi, kini)) return lapor('Sudah versi terbaru (v' + kini + ').', 'ok');
    toast('Mengunduh v' + aset.versi + '…', 'ok', 4000);
    let h; try { h = await J.unduhVersi({ url: info.urlPembaruan, versi: aset.versi, berkas: aset.berkas }); } catch (e) { return lapor(e.message || 'Unduhan gagal.'); }
    try { localStorage.setItem('apk_ui_siap', aset.versi); localStorage.setItem('apk_ui_path', h.path); } catch (e) { /* abaikan */ }
    toast('v' + aset.versi + ' terunduh — memuat ulang…', 'ok');
    setTimeout(() => J.pakaiVersi({ path: h.path, versi: aset.versi, sekarang: true }).catch((e) => lapor(e.message)), 800);
    return true;
  },

  // ---------------------------------------------------------------- menu Akun
  secHp(sec) {
    if (!this.aktif()) return '';
    return sec('Notifikasi Android', '<div class="row wrap"><span class="badge ' + (this.siap() ? 'b-ok' : 'b-warn') + '">' + esc(this.ringkas()) + '</span><span class="grow"></span><button class="btn btn-primary btn-sm" id="apkakun">' + icon('bell', 'ico-sm') + 'Atur notifikasi & nada</button></div>' +
      '<div class="row wrap" style="margin-top:12px"><span class="muted small grow">Tampilan Kesh v' + esc(window.KESH_CONFIG.APP_VERSION) + ' — pembaruan diambil otomatis dari situs.</span><button class="btn btn-outline btn-sm" id="apkcek" data-busy=" Memeriksa…">' + icon('refresh', 'ico-sm') + 'Periksa pembaruan</button></div>');
  },
  secServer(sec) {
    return sec('Notifikasi Android (Firebase)', '<div id="fcmbox"><span class="spin" style="color:var(--maroon)"></span></div>');
  },
  async paintServer() {
    const box = $('#fcmbox'); if (!box) return;
    const r = await api('fcmStatus', {});
    if (!$('#fcmbox')) return;
    if (!r.success) { box.innerHTML = '<div class="muted">' + esc(r.message || 'Gagal memuat') + '</div>'; return; }
    const d = r.data;
    box.innerHTML = (d.terpasang
      ? '<div class="row wrap"><span class="badge b-ok">Kunci terpasang</span><span class="muted small">Proyek <b>' + esc(d.proyek) + '</b> · ' + esc(d.email) + '</span></div>'
      : '<div class="notice">' + icon('info') + '<div>Belum terpasang. Kunci ini membuat server bisa membunyikan HP kasir yang memakai <b>aplikasi Android Kesh</b>. Ikuti <b>PANDUAN-APK-FIREBASE</b> langkah 4.</div></div>') +
      '<div class="field" style="margin-top:12px"><label for="fcmjson">' + (d.terpasang ? 'Ganti kunci' : 'Kunci akun layanan (berkas .json)') + '</label>' +
      '<textarea class="input" id="fcmjson" rows="3" placeholder="Tempel seluruh isi berkas kunci (dimulai dengan { &quot;type&quot;: &quot;service_account&quot; …), atau ketuk Pilih berkas" style="font-family:monospace;font-size:12px"></textarea></div>' +
      '<div class="row wrap" style="margin-top:8px"><label class="btn btn-outline btn-sm">' + icon('upload', 'ico-sm') + 'Pilih berkas .json<input type="file" accept=".json,application/json" id="fcmfile" hidden></label><span class="grow"></span>' +
      (d.terpasang ? '<button class="btn btn-ghost btn-sm" id="fcmdel">Hapus kunci</button>' : '') + '<button class="btn btn-primary btn-sm" id="fcmsave" data-busy=" Memeriksa…">Simpan kunci</button></div>' +
      '<div class="flabel" style="margin-top:14px">HP terdaftar (' + d.hp.length + ')</div>' +
      (d.hp.length ? '<div class="list">' + d.hp.map((h) => '<div class="li">' + icon('device') + '<div class="grow"><div class="t">' + esc(h.user) + '</div><div class="s">aktif terakhir ' + (h.terakhir ? fmtTgl(h.terakhir) + ' ' + fmtJam(h.terakhir) : '-') + '</div></div></div>').join('') + '</div>'
        : '<div class="muted small">Belum ada. Pasang APK Kesh di HP kasir, masuk, lalu buka halaman Pesanan.</div>');
    const f = $('#fcmfile'); if (f) f.onchange = async () => { const x = f.files[0]; f.value = ''; if (x) $('#fcmjson').value = await x.text(); };
    const sv = $('#fcmsave'); if (sv) sv.onclick = () => busy(sv, async () => {
      const json = $('#fcmjson').value.trim(); if (!json) return toast('Tempel isi berkas kunci dulu, atau ketuk Pilih berkas.', 'warn');
      const x = await api('fcmSetel', { json });
      if (!x.success) return toast(x.message || 'Gagal', 'error', 7000);
      toast('Kunci Firebase tersimpan & valid ✓ (' + x.data.proyek + ')', 'ok', 4000);
      try { localStorage.removeItem('kesh:fcmOk'); } catch (e) { /* abaikan */ }
      if (this.aktif()) this.daftar(true);
      this.paintServer();
    });
    const dl = $('#fcmdel'); if (dl) dl.onclick = async () => {
      if (!(await Modal.confirm('Hapus kunci Firebase?', 'HP kasir yang memakai aplikasi Android tidak akan berbunyi lagi saat Kesh tertutup.', { ok: 'Hapus', danger: true }))) return;
      const x = await api('fcmSetel', { json: '' }); if (x.success) { toast('Kunci dihapus'); this.paintServer(); } else toast(x.message || 'Gagal', 'error');
    };
  },
  bindAkun() {
    const b = $('#apkakun'); if (b) b.onclick = () => this.pengaturan();
    const c = $('#apkcek'); if (c) c.onclick = () => busy(c, () => this.periksaPembaruan());
    if ($('#fcmbox')) this.paintServer();
  }
};

window.KApk = KApk;          // const tidak otomatis menjadi window.KApk
KApk.mulai();
