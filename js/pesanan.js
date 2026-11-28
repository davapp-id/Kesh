/* =========================================================================
   Kesh — Pesanan Online (dari halaman toko.html)
   • Cek pesanan baru tiap 30 detik (sangat ringan: hanya membaca angka status)
   • Bunyi + notifikasi + angka merah di menu saat ada pesanan baru
   • Terima → (isi ongkir bila diantar) → Siap → Terima pembayaran = transaksi biasa
   ========================================================================= */
'use strict';

const PO_LABEL = { Baru: 'Baru', Diterima: 'Diproses', Siap: 'Siap', Selesai: 'Selesai', Ditolak: 'Ditolak', Dibatalkan: 'Dibatalkan' };
const PO_BADGE = { Baru: 'b-warn', Diterima: 'b-info', Siap: 'b-ok', Selesai: 'b-ok', Ditolak: 'b-bad', Dibatalkan: 'b-bad' };

function tokoLink() { return new URL('toko.html', location.href.split('#')[0]).href; }
function waNum(w) { w = String(w || '').replace(/\D/g, ''); return w.indexOf('0') === 0 ? '62' + w.slice(1) : w; }
function waOpen(no, text) { window.open('https://wa.me/' + waNum(no) + '?text=' + encodeURIComponent(text), '_blank', 'noopener'); }
function agoText(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'baru saja'; if (s < 3600) return Math.floor(s / 60) + ' mnt lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
  return fmtTgl(d) + ' ' + fmtJam(d);
}
function itemTitle(it) { return it.qty + '× ' + it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : ''); }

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
    this.beep();
    if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
    if (App.currentPage !== 'pesanan') toastAction(title + ': ' + body.split('\n')[0], 'Lihat', () => go('pesanan'));
    if (window.Notification && Notification.permission === 'granted' && (document.visibilityState !== 'visible' || App.currentPage !== 'pesanan')) {
      const opt = { body, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: 'kesh-pesanan', renotify: true };
      (navigator.serviceWorker && navigator.serviceWorker.controller ? navigator.serviceWorker.ready.then((r) => r.showNotification(title, opt)) : Promise.reject()).catch(() => { try { new Notification(title, opt); } catch (e) { /* tidak didukung */ } });
    }
  },
  beep() {
    try {
      const C = this._ac || (this._ac = new (window.AudioContext || window.webkitAudioContext)());
      if (C.state === 'suspended') C.resume();
      [988, 784, 988].forEach((f, i) => {
        const o = C.createOscillator(), g = C.createGain(), t0 = C.currentTime + i * 0.22;
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(C.destination);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        o.start(t0); o.stop(t0 + 0.22);
      });
    } catch (e) { /* audio tidak tersedia */ }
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
  show() { this.paintNotif(); this.paint(); if (navigator.onLine !== false) this.load(); },
  paintNotif() {
    const el = $('#ponotif'); if (!el) return;
    const can = window.Notification && Notification.permission === 'default';
    el.innerHTML = can ? '<div class="notice" style="margin-bottom:12px;background:var(--paper);color:var(--text)">' + icon('bell') + '<div class="grow">Nyalakan notifikasi agar HP berbunyi saat ada pesanan baru.</div><button class="btn btn-primary btn-sm" id="ponon">Nyalakan</button></div>' : '';
    const b = $('#ponon'); if (b) b.onclick = async () => { try { await Notification.requestPermission(); } catch (e) { /* abaikan */ } this.beep(); this.paintNotif(); };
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
    return o.Bayar === 'Di Tempat' ? '<span class="badge b-plain">' + (o.Cara === 'Antar' ? 'Bayar saat diterima' : 'Bayar di toko') + '</span>' : '<span class="badge b-warn">' + esc(o.Bayar) + (o.Cara === 'Antar' && o.Status === 'Baru' ? ' setelah ongkir' : ' — belum ada bukti') + '</span>';
  },
  card(o) {
    const items = (o.Items || []).map(itemTitle);
    return '<div class="card po-card' + (o.Status === 'Baru' ? ' is-new' : '') + '" data-po="' + esc(o.ID) + '" role="button" tabindex="0">' +
      '<div class="row between"><div class="row" style="gap:8px"><b class="po-name">' + esc(o.Nama) + '</b><span class="badge ' + PO_BADGE[o.Status] + '">' + PO_LABEL[o.Status] + (o._lokal ? ' (menunggu kirim)' : '') + '</span></div><span class="small muted">' + agoText(o.Waktu) + '</span></div>' +
      '<div class="po-meta">' + (o.Cara === 'Antar' ? icon('antar', 'ico-sm') + '<span>Diantar · ' + esc(String(o.Alamat || '').slice(0, 60)) + '</span>' : icon('store', 'ico-sm') + '<span>Ambil di toko</span>') + '</div>' +
      '<div class="po-items">' + esc(items.slice(0, 3).join(' · ')) + (items.length > 3 ? ' <span class="muted">+' + (items.length - 3) + ' lagi</span>' : '') + '</div>' +
      '<div class="row between" style="margin-top:10px;gap:8px;flex-wrap:wrap"><div class="row wrap" style="gap:6px"><b class="num">' + rp(o.Total) + '</b>' + (num(o.Ongkir) ? '<span class="small muted">(ongkir ' + rp(o.Ongkir) + ')</span>' : (o.Cara === 'Antar' && o.Status === 'Baru' ? '<span class="small muted">+ ongkir</span>' : '')) + this.payBadge(o) + '</div>' +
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
      cls: 'wide', title: o.ID,
      body: '<div class="row wrap" style="gap:8px;margin-bottom:10px"><span class="badge ' + PO_BADGE[o.Status] + '">' + PO_LABEL[o.Status] + '</span>' + this.payBadge(o) + '<span class="small muted">' + fmtTglPanjang(o.Waktu) + ' ' + fmtJam(o.Waktu) + '</span></div>' +
        '<div class="po-who"><div class="grow"><b style="font-size:18px">' + esc(o.Nama) + '</b><div class="small muted">+' + esc(o.WA) + '</div></div><button class="btn btn-outline btn-sm" id="dwa">' + icon('wa', 'ico-sm') + 'Chat</button></div>' +
        (o.Cara === 'Antar' ? '<div class="notice" style="background:var(--paper);color:var(--text);margin-top:10px">' + icon('antar') + '<div class="grow"><b>Diantar</b><div style="white-space:pre-wrap">' + linkify(o.Alamat) + '</div></div></div>' : '<div class="notice" style="background:var(--paper);color:var(--text);margin-top:10px">' + icon('store') + '<div><b>Ambil di toko</b></div></div>') +
        (o.Catatan ? '<div class="notice" style="margin-top:10px">' + icon('info') + '<div><b>Catatan pembeli:</b> ' + esc(o.Catatan) + '</div></div>' : '') +
        '<div style="margin-top:12px">' + (o.Items || []).map((it) => '<div class="cart-item"><div class="ln"><div class="grow"><b>' + esc(itemTitle(it)) + '</b>' + (it.toppingText ? '<div class="sub">' + esc(it.toppingText) + '</div>' : '') + (it.opsiText ? '<div class="sub">' + esc(it.opsiText) + '</div>' : '') + (it.ucapan ? '<span class="ucap">Ucapan: ' + esc(it.ucapan) + ' (' + it.keping + ' keping)</span>' : '') + '</div><b>' + rp(it.subtotal) + '</b></div></div>').join('') + '</div>' +
        '<div class="summary"><div class="sumline"><span>Subtotal</span><span>' + rp(o.Subtotal) + '</span></div>' + (o.Cara === 'Antar' ? '<div class="sumline"><span>Ongkir' + (aktif && o.Status !== 'Baru' ? ' <button class="linkbtn" id="dongkir">ubah</button>' : '') + '</span><span>' + (o.Status === 'Baru' ? 'ditentukan saat diterima' : rp(o.Ongkir)) + '</span></div>' : '') + '<div class="tot"><span>Total</span><b>' + rp(o.Total) + '</b></div></div>' +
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
    $('#ddapur', m).onclick = () => busy($('#ddapur', m), () => Printer.print(Receipt.dapur(this.dapurTrx(o)), { logo: false }));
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
      body: (antar ? '<div class="field"><label for="tong">Ongkir (Rp) <span style="color:var(--bad)">*</span></label><input class="input num" id="tong" type="number" inputmode="numeric" min="0" placeholder="Contoh: 10000"><div class="hint">Alamat: ' + esc(String(o.Alamat).slice(0, 120)) + (App.setting('Ongkir_Info') ? '' : '') + '</div></div>' : '') +
        '<div class="field" style="margin-top:10px"><label for="tmsg">Pesan untuk pembeli (opsional)</label><textarea class="input" id="tmsg" placeholder="' + (antar ? 'Contoh: diantar sekitar jam 4 sore' : 'Contoh: bisa diambil mulai jam 10') + '"></textarea></div>' +
        '<div class="summary"><div class="sumline"><span>Subtotal</span><span>' + rp(o.Subtotal) + '</span></div>' + (antar ? '<div class="sumline"><span>Ongkir</span><span id="tongv">Rp0</span></div>' : '') + '<div class="tot"><span>Total</span><b id="ttot">' + rp(o.Subtotal) + '</b></div></div>',
      foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary grow" id="tok">' + icon('check', 'ico-sm') + 'Terima</button>'
    });
    const inp = $('#tong', mm);
    if (inp) { inp.oninput = () => { $('#tongv', mm).textContent = rp(inp.value); $('#ttot', mm).textContent = rp(num(o.Subtotal) + num(inp.value)); }; setTimeout(() => inp.focus(), 50); }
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
      body: '<div class="field"><label>Alamat toko online</label><div class="row" style="gap:8px"><input class="input" readonly value="' + esc(url) + '" id="lkurl"><button class="btn btn-outline" id="lkcopy" aria-label="Salin">' + icon('copy', 'ico-sm') + '</button></div><div class="hint">Bagikan ke pelanggan lewat status WhatsApp, Instagram, atau cetak di meja kasir.</div></div>',
      foot: '<a class="btn btn-outline" href="' + esc(url) + '" target="_blank" rel="noopener">Buka</a><button class="btn btn-primary grow" id="lkwa">' + icon('wa', 'ico-sm') + 'Bagikan ke WhatsApp</button>'
    });
    $('#lkcopy', m).onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link disalin'); } catch (e) { $('#lkurl', m).select(); document.execCommand('copy'); toast('Link disalin'); } };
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
