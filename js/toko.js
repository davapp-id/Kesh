/* =========================================================================
   Kesh — Toko Online (halaman untuk pembeli, tanpa login)
   Pilih menu → keranjang → isi nama & WhatsApp → ambil/diantar → bayar
   Pesanan masuk ke Kesh (menu Pesanan) dan diproses kasir.
   ========================================================================= */
'use strict';

// ---------------------------------------------------------------- utilitas
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const rp = (n) => 'Rp' + Math.round(num(n)).toLocaleString('id-ID');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byUrut = (a, b) => num(a.Urutan) - num(b.Urutan);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('toko:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('toko:' + k, JSON.stringify(v)); } catch (e) { /* penuh */ } }
};

const I = {
  bag: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  map: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  wa: '<path d="M20.5 3.5A11 11 0 0 0 3.2 17.3L2 22l4.8-1.2A11 11 0 1 0 20.5 3.5z"/><path d="M8.5 7.5c.3-.6.6-.6 1-.6h.7c.2 0 .5 0 .7.5l.9 2.1c.1.3 0 .6-.1.8l-.6.7c-.2.2-.2.4 0 .7a7.6 7.6 0 0 0 3.6 3.2c.3.1.5.1.7-.1l.8-1c.2-.3.5-.3.8-.2l2 1c.3.1.5.3.5.6 0 .9-.6 2-1.7 2.3-1 .3-2.5.2-4.6-.8a12 12 0 0 1-5.1-5c-.8-1.6-.6-3.3.4-4.2z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', store: '<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>',
  antar: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M3 6h9v8M12 9h4l3 4v4"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', back: '<path d="M15 18l-6-6 6-6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>', pin: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.5L21 8H6"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  layers: '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>', gps: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>'
};
const ic = (n, c = 'ic') => '<svg class="' + c + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[n] || '') + '</svg>';

function toast(msg, type = '', ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.setAttribute('role', type === 'bad' ? 'alert' : 'status'); el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}

// ---------------------------------------------------------------- server
async function call(action, data, opt = {}) {
  const url = window.KESH_CONFIG && window.KESH_CONFIG.GAS_URL;
  const tries = opt.tries || (opt.write ? 2 : 3);
  let last = { success: false, message: 'Koneksi terputus. Periksa internet lalu coba lagi.' };
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(1200 * i);
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), opt.timeout || (opt.write ? 60000 : 25000));
    try {
      const res = await fetch(url, { method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, reqId: opt.reqId || '', data: data || {} }) });
      const j = JSON.parse(await res.text());
      if (j.success || !(j.data && j.data.retry)) return j;
      last = j;
    } catch (e) { last = { success: false, net: true, message: e.name === 'AbortError' ? 'Server lama merespons. Coba lagi sebentar.' : 'Koneksi terputus. Periksa internet lalu coba lagi.' }; }
    finally { clearTimeout(t); }
  }
  return last;
}

// ---------------------------------------------------------------- data
const S = {
  menu: null, cart: LS.get('cart', []), me: LS.get('me', {}), orders: LS.get('orders', []), status: LS.get('status', {}), cat: '',
  get toko() { return (this.menu && this.menu.toko) || {}; },
  list(k) { return (this.menu && this.menu[k]) || []; },
  produk(id) { return this.list('produk').find((p) => p.ID === id); },
  paketOf(id) { return this.list('paket').filter((b) => b.ID_Produk === id).sort((a, b) => num(a.Isi) - num(b.Isi)); },
  varianOf(id) { return this.list('varian').filter((v) => v.ID_Produk === id).sort(byUrut); },
  toppings() { return this.list('topping').slice().sort(byUrut); },
  isiCandidates(p) { return this.list('produk').filter((x) => x.ID_Kategori === p.ID_Kategori && x.Tipe_Jual === 'Satuan' && x.ID !== p.ID).sort(byUrut); },
  opsiGroups() { const g = {}; this.list('opsi').forEach((o) => { (g[o.Grup] = g[o.Grup] || []).push(o); }); return g; },
  visible() { return this.list('produk').filter((p) => p.Tampil_Online !== 'N' && this.sellable(p)).sort(byUrut); },
  sellable(p) { return p.Tipe_Jual === 'Box' ? this.paketOf(p.ID).length > 0 : p.Tipe_Jual === 'Varian' ? this.varianOf(p.ID).length > 0 : true; },
  hargaMulai(p) {
    if (p.Tipe_Jual === 'Box') { const b = this.paketOf(p.ID); return b.length ? num(b[0].Harga_Jual) : 0; }
    if (p.Tipe_Jual === 'Varian') { const v = this.varianOf(p.ID); return v.length ? Math.min(...v.map((x) => num(x.Harga_Jual))) : 0; }
    return num(p.Harga_Jual);
  },
  open() { return this.toko.Online_Aktif !== 'N'; },
  saveCart() { LS.set('cart', this.cart); renderBar(); paintCounts(); },
  count() { return this.cart.reduce((s, x) => s + x.qty, 0); },
  sub() { return this.cart.reduce((s, x) => s + x.harga * x.qty, 0); }
};

// Foto Google Drive (lh3) diminta sesuai ukuran layar → lebih kecil & cepat.
// Beberapa foto pertama dimuat segera (prioritas tinggi), sisanya saat mendekati layar.
const LH = /^https:\/\/lh3\.googleusercontent\.com\/.+=w\d+$/;
const lhW = (u, w) => u.replace(/=w\d+$/, '=w' + w);
let EAGER = 0;
function img(src, alt, cls = '', w = 400, sizes = '(min-width:1000px) 260px, (min-width:700px) 31vw, 46vw') {
  if (!src) return '<div class="noimg ' + cls + '"><span>' + esc((alt || '?')[0]) + '</span></div>';
  const lh = LH.test(src), eager = EAGER > 0 && (EAGER--, true);
  const set = lh && w <= 480 && sizes ? ' srcset="' + esc(lhW(src, 300)) + ' 300w, ' + esc(lhW(src, 480)) + ' 480w" sizes="' + sizes + '"' : '';
  return '<img class="' + cls + '" src="' + esc(lh ? lhW(src, w) : src) + '"' + set + ' alt="' + esc(alt) + '" ' + (eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' decoding="async" onerror="this.outerHTML=\'<div class=&quot;noimg ' + cls + '&quot;><span>' + esc((alt || '?')[0]) + '</span></div>\'">';
}
const bigImg = (u) => String(u || '').replace(/=w\d+$/, '=w900');

// ---------------------------------------------------------------- lembar (bottom sheet) dengan tombol Kembali HP
const Sheet = {
  stack: [],
  open(html, { cls = '', onClose } = {}) {
    const ov = document.createElement('div');
    ov.className = 'sheet-ov';
    ov.innerHTML = '<div class="sheet ' + cls + '" role="dialog" aria-modal="true">' + html + '</div>';
    $('#sheets').appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('in'));
    const item = { ov, onClose };
    this.stack.push(item);
    history.pushState({ sheet: this.stack.length }, '');
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) this.close(); });
    document.body.classList.add('noscroll');
    return ov;
  },
  close() { if (this.stack.length) history.back(); },
  _pop() {
    const it = this.stack.pop(); if (!it) return;
    it.ov.classList.remove('in'); setTimeout(() => it.ov.remove(), 220);
    if (!this.stack.length) document.body.classList.remove('noscroll');
    it.onClose && it.onClose();
  },
  // Tutup semua lembar. history.go(-n) hanya memicu SATU popstate → semua lembar ditutup sekaligus di sana,
  // lalu cb dijalankan setelah riwayat benar-benar mundur (agar lembar baru tidak ikut tertutup).
  closeAll(cb) {
    const n = this.stack.length;
    if (!n) { if (cb) cb(); return; }
    this._semua = { cb, t: setTimeout(() => this._selesaiSemua(), 700) };
    history.go(-n);
  },
  _selesaiSemua() {
    const s = this._semua; if (!s) return;
    this._semua = null; clearTimeout(s.t);
    while (this.stack.length) this._pop();
    if (s.cb) setTimeout(s.cb, 60);
  }
};
window.addEventListener('popstate', () => { if (Sheet._semua) Sheet._selesaiSemua(); else if (Sheet.stack.length) Sheet._pop(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') Sheet.close(); });

// ---------------------------------------------------------------- halaman utama
function render() {
  EAGER = 6;
  const t = S.toko, nama = t.Nama_Usaha || 'Teras Visena';
  document.title = 'Pesan Online — ' + nama;
  const cats = S.list('kategori').slice().sort(byUrut).filter((k) => S.visible().some((p) => p.ID_Kategori === k.ID));
  if (!cats.find((k) => k.ID === S.cat)) S.cat = cats[0] ? cats[0].ID : '';
  const myOrders = S.orders.length, myAktif = Kabar.aktif().length;
  $('#app').innerHTML =
    '<header class="hero"><div class="hero-in">' +
      '<div class="logo">' + (t.Logo ? '<img src="' + esc(t.Logo) + '" alt="">' : '<span>' + esc(nama[0]) + '</span>') + '</div>' +
      '<div class="hero-t"><h1>' + esc(nama) + '</h1>' + (t.Tagline ? '<p>' + esc(t.Tagline) + '</p>' : '') +
      '<div class="chips">' + (S.open() ? '<span class="chip ok">● Menerima pesanan</span>' : '<span class="chip bad">● Toko online tutup</span>') + (t.Jam_Buka ? '<span class="chip">' + ic('clock', 'ic-s') + esc(t.Jam_Buka) + '</span>' : '') + '</div></div>' +
      '<div class="hero-btns"><a class="hbtn" href="#lokasi" id="golok">' + ic('map') + '<span>Lokasi</span></a>' + (t.No_WA ? '<a class="hbtn" href="' + waHref('Halo ' + nama + ', saya mau tanya…') + '" target="_blank" rel="noopener">' + ic('wa') + '<span>WhatsApp</span></a>' : '') +
      (myOrders ? '<button class="hbtn hl" id="gomy">' + ic('list') + '<span>Pesanan saya</span>' + (myAktif ? '<b>' + myAktif + '</b>' : '') + '</button>' : '') + '</div>' +
    '</div></header>' +
    (!S.open() ? '<div class="wrapx"><div class="note bad">' + ic('info') + '<div><b>Maaf, toko online sedang tutup.</b><br>Silakan lihat menu dulu, atau hubungi kami lewat WhatsApp.</div></div></div>' : '') +
    (t.Online_Info ? '<div class="wrapx"><div class="note">' + ic('info') + '<div>' + esc(t.Online_Info).replace(/\n/g, '<br>') + '</div></div></div>' : '') +
    '<div class="howto wrapx"><div><b>1</b>Pilih menu</div><div><b>2</b>Isi nama & WA</div><div><b>3</b>Ambil / diantar</div></div>' +
    '<nav class="cats" id="cats" aria-label="Kategori"><div class="cats-in">' + cats.map((k) => '<button class="cat' + (k.ID === S.cat ? ' on' : '') + '" data-cat="' + esc(k.ID) + '">' + esc(k.Nama) + '</button>').join('') + '</div></nav>' +
    '<main class="wrapx" id="menu">' + cats.map((k) => {
      const ps = S.visible().filter((p) => p.ID_Kategori === k.ID), panels = ps.filter(TBox.is), others = ps.filter((p) => !TBox.is(p));
      return '<section class="sec" id="sec-' + esc(k.ID) + '" data-sec="' + esc(k.ID) + '"><h2>' + esc(k.Nama) + '</h2>' + panels.map((p) => TBox.html(p)).join('') +
        (others.length ? (panels.length ? '<h3 class="sub-h">Lainnya</h3>' : '') + '<div class="grid">' + others.map(card).join('') + '</div>' : '') + '</section>';
    }).join('') +
      (!cats.length ? '<div class="empty">Menu belum tersedia. Silakan hubungi kami lewat WhatsApp.</div>' : '') + '</main>' +
    lokasiHtml() +
    '<footer class="foot">' + esc(nama) + (t.Alamat ? ' · ' + esc(t.Alamat) : '') + '<br><span>Pesanan online diproses lewat aplikasi kasir Kesh</span></footer>' +
    '<div class="cartbar" id="cartbar" hidden></div>';
  bindMain();
  TBox.bindAll();
  renderBar();
  paintCounts();
}
function card(p) {
  const mulai = p.Tipe_Jual === 'Box' || (p.Tipe_Jual === 'Varian' && S.varianOf(p.ID).length > 1);
  const tag = p.Tipe_Jual === 'Box' ? (p.Pakai_Topping === 'Y' ? 'Pilih rasa' : 'Isi campur') : p.Tipe_Jual === 'Varian' ? 'Pilih ukuran' : '';
  return '<article class="card" data-p="' + esc(p.ID) + '"><button class="card-img" data-open="' + esc(p.ID) + '" aria-label="Lihat ' + esc(p.Nama) + '">' + img(p.Foto_URL, p.Nama) + (tag ? '<span class="tag">' + tag + '</span>' : '') + '<span class="qbadge" data-q="' + esc(p.ID) + '" hidden></span></button>' +
    '<div class="card-b"><h3>' + esc(p.Nama) + '</h3>' + (p.Deskripsi ? '<p class="desc">' + esc(p.Deskripsi) + '</p>' : '') +
    '<div class="card-f"><div class="price">' + (mulai ? '<small>mulai</small>' : '') + rp(S.hargaMulai(p)) + '</div>' +
    (S.open() ? '<button class="addbtn" data-open="' + esc(p.ID) + '" aria-label="Pesan ' + esc(p.Nama) + '">' + ic('plus') + '<span>Pesan</span></button>' : '') + '</div></div></article>';
}
function paintCounts() {
  const c = {}; S.cart.forEach((x) => { c[x.produkId] = (c[x.produkId] || 0) + x.qty; });
  $$('[data-q]').forEach((b) => { const n = c[b.dataset.q] || 0; b.hidden = !n; b.textContent = n + ' di keranjang'; });
}
function bindMain() {
  $$('[data-open]').forEach((b) => b.onclick = () => openProduct(S.produk(b.dataset.open)));
  $$('[data-cat]').forEach((b) => b.onclick = () => {
    S.cat = b.dataset.cat; const sec = $('#sec-' + CSS.escape(S.cat));
    if (sec) window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - 64, behavior: 'smooth' });
  });
  const my = $('#gomy'); if (my) my.onclick = () => openOrders();
  const gl = $('#golok'); if (gl) gl.onclick = (e) => { e.preventDefault(); const l = $('#lokasi'); if (l) window.scrollTo({ top: l.getBoundingClientRect().top + window.scrollY - 10, behavior: 'smooth' }); };
  // tandai kategori aktif saat menggulir
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) { S.cat = en.target.dataset.sec; $$('.cat').forEach((c) => { const on = c.dataset.cat === S.cat; c.classList.toggle('on', on); if (on) c.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }); } });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('[data-sec]').forEach((s) => io.observe(s));
  }
}
function waHref(text) { let w = String(S.toko.No_WA || '').replace(/\D/g, ''); if (w.indexOf('0') === 0) w = '62' + w.slice(1); return 'https://wa.me/' + w + '?text=' + encodeURIComponent(text); }
function mapQ() { const t = S.toko; return t.Maps_Titik || (t.Maps_Lokasi && !/^https?:/i.test(t.Maps_Lokasi) ? t.Maps_Lokasi : '') || t.Alamat || ''; }
function dirHref() {
  const t = S.toko;
  if (t.Maps_Titik) return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(t.Maps_Titik);
  if (/^https?:/i.test(t.Maps_Lokasi || '')) return t.Maps_Lokasi;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQ());
}
function lokasiHtml() {
  const t = S.toko, q = mapQ();
  if (!q && !t.Alamat) return '';
  return '<section class="lokasi wrapx" id="lokasi"><h2>Lokasi toko</h2><div class="lok-card">' +
    (q ? '<div class="map"><iframe title="Peta lokasi ' + esc(t.Nama_Usaha) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=' + encodeURIComponent(q) + '&z=16&output=embed" allowfullscreen></iframe></div>' : '') +
    '<div class="lok-b">' + (t.Alamat ? '<div class="lok-row">' + ic('map') + '<div><b>' + esc(t.Nama_Usaha) + '</b><br>' + esc(t.Alamat) + '</div></div>' : '') +
    (t.Jam_Buka ? '<div class="lok-row">' + ic('clock') + '<div>' + esc(t.Jam_Buka) + '</div></div>' : '') +
    '<div class="lok-btns"><a class="btn pri" href="' + esc(dirHref()) + '" target="_blank" rel="noopener">' + ic('map') + 'Petunjuk arah</a>' + (t.No_WA ? '<a class="btn" href="' + waHref('Halo, saya mau tanya lokasi toko.') + '" target="_blank" rel="noopener">' + ic('wa') + 'Chat</a>' : '') + '</div></div></div></section>';
}
function renderBar() {
  const bar = $('#cartbar'); if (!bar) return;
  const n = S.count();
  bar.hidden = !n || !S.open();
  bar.innerHTML = '<div class="cb"><button type="button" class="cb-info" id="cbcart" aria-label="Lihat keranjang"><span class="cb-ic">' + ic('bag') + '<b>' + n + '</b></span><span class="cb-t"><small>Keranjang</small>' + rp(S.sub()) + '</span></button>' +
    '<button type="button" class="cb-ubah" id="cbedit">Ubah</button><button type="button" class="cb-go" id="cbopen">Lanjut pesan ›</button></div>';
  $('#cbopen').onclick = () => openCheckout();
  $('#cbedit').onclick = () => openCart();
  $('#cbcart').onclick = () => openCart();
}

// ---------------------------------------------------------------- pilih produk
function openProduct(p, edit) {
  if (!p) return;
  if (!S.open()) return toast('Toko online sedang tutup.', 'bad');
  const isBox = p.Tipe_Jual === 'Box', pakeTop = p.Pakai_Topping === 'Y', add = S.menu.addon;
  const pakets = S.paketOf(p.ID), vars = S.varianOf(p.ID), groups = p.Pakai_Opsi === 'Y' && !isBox ? S.opsiGroups() : {};
  const fills = isBox ? (pakeTop ? S.toppings().map((t) => ({ ID: t.ID, Nama: t.Nama, Foto: t.Foto_URL, Warna: t.Warna })) : S.isiCandidates(p).map((x) => ({ ID: x.ID, Nama: x.Nama, Foto: x.Foto_URL }))) : [];
  const st = {
    paket: edit ? pakets.find((b) => b.ID === edit.paketId) : (pakets.length === 1 ? pakets[0] : null),
    fill: edit ? Object.assign({}, pakeTop ? edit.topping : edit.isiProduk) : {},
    varian: edit ? vars.find((v) => v.ID === edit.varianId) : vars[0], opsi: edit ? (edit.opsi || []).slice() : [],
    ucOn: !!(edit && edit.ucapan), uc: edit ? edit.ucapan || '' : '', keping: edit ? edit.keping || 1 : 1, kepManual: !!edit, qty: edit ? edit.qty : 1
  };
  // pilih default satu per grup opsi (bukan Ekstra)
  if (!edit) Object.keys(groups).forEach((g) => { if (g !== 'Ekstra' && groups[g][0]) st.opsi.push(groups[g][0].ID); });
  const isi = () => num(st.paket && st.paket.Isi);
  const filled = () => Object.values(st.fill).reduce((s, n) => s + n, 0);
  const maxC = () => num(add && add.Maks_Karakter) || 15;
  const ucapanAktif = () => p.Pakai_Ucapan === 'Y' && add && st.ucOn && st.uc.trim();
  const price = () => {
    let h = isBox ? num(st.paket && st.paket.Harga_Jual) : p.Tipe_Jual === 'Varian' ? num(st.varian && st.varian.Harga_Jual) : num(p.Harga_Jual);
    if (!isBox) h += S.list('opsi').filter((o) => st.opsi.includes(o.ID)).reduce((s, o) => s + num(o.Tambah_Harga), 0);
    if (ucapanAktif()) h += st.keping * num(add.Harga_per_Keping);
    return h;
  };
  const ov = Sheet.open('<button class="xbtn float" data-close aria-label="Tutup">' + ic('x') + '</button>' +
    '<div class="sheet-b"><div class="ps-img">' + img(p.Foto_URL, p.Nama, '', 600, '') + '</div><h2>' + esc(p.Nama) + '</h2>' + (p.Deskripsi ? '<p class="ps-desc">' + esc(p.Deskripsi) + '</p>' : '') + '<div id="pcfg"></div></div>' +
    '<div class="sheet-f"><button class="btn pri big" id="padd"></button><div class="hint" id="phint"></div></div>', { cls: 'ps' });
  const step = (k, val, lbl, dis, id = '') => '<div class="step"><button type="button" data-st="' + k + '" data-id="' + esc(id) + '" data-d="-1" aria-label="Kurangi ' + esc(lbl) + '"' + (val > (k === 'f' ? 0 : 1) ? '' : ' disabled') + '>' + ic('minus') + '</button><span>' + val + '</span><button type="button" data-st="' + k + '" data-id="' + esc(id) + '" data-d="1" aria-label="Tambah ' + esc(lbl) + '"' + (dis ? ' disabled' : '') + '>' + ic('plus') + '</button></div>';
  const draw = () => {
    let h = '', no = 1;
    if (isBox) {
      h += '<div class="lbl"><b>' + (no++) + '</b> Pilih ukuran box</div><div class="tiles">' + pakets.map((b) => '<button class="tile' + (st.paket && st.paket.ID === b.ID ? ' on' : '') + '" data-pk="' + esc(b.ID) + '"><b>Isi ' + esc(b.Isi) + '</b><span>' + rp(b.Harga_Jual) + '</span></button>').join('') + '</div>';
      if (st.paket) {
        const n = isi(), f = filled(), full = f === n;
        h += '<div class="lbl"><b>' + (no++) + '</b> ' + (pakeTop ? 'Pilih rasa topping' : 'Pilih isi box') + '<span class="lbl-r ' + (full ? 'ok' : '') + '">' + f + ' / ' + n + (full ? ' ✓' : '') + '</span></div>' +
          '<div class="prog"><i style="width:' + Math.min(100, f / n * 100) + '%"></i></div>' +
          '<p class="hint">' + (full ? 'Sudah pas! Lanjut ke bawah.' : 'Boleh satu rasa semua atau campur. Tambah ' + (n - f) + ' lagi.') + '</p>' +
          (fills.length ? '<div class="fills">' + fills.map((t) => { const c = st.fill[t.ID] || 0; return '<div class="fill' + (c ? ' on' : '') + '"><div class="fill-img"' + (!t.Foto && t.Warna ? ' style="background:' + esc(t.Warna) + '"' : '') + '>' + (t.Foto ? img(t.Foto, t.Nama) : '') + (c ? '<span class="fill-n">' + c + '</span>' : '') + '</div><div class="fill-nm">' + esc(t.Nama) + '</div>' + step('f', c, t.Nama, f >= n, t.ID) + '</div>'; }).join('') + '</div>' : '<div class="note">Isi box belum tersedia.</div>');
      }
    }
    if (p.Tipe_Jual === 'Varian') h += '<div class="lbl"><b>' + (no++) + '</b> Pilih ukuran</div><div class="tiles">' + vars.map((v) => '<button class="tile' + (st.varian && st.varian.ID === v.ID ? ' on' : '') + '" data-v="' + esc(v.ID) + '"><b>' + esc(v.Nama_Varian) + '</b><span>' + rp(v.Harga_Jual) + '</span></button>').join('') + '</div>';
    Object.keys(groups).forEach((g) => { h += '<div class="lbl"><b>' + (no++) + '</b> ' + esc(g) + (g === 'Ekstra' ? ' <small>(boleh lebih dari satu)</small>' : '') + '</div><div class="opts">' + groups[g].map((o) => '<button class="opt' + (st.opsi.includes(o.ID) ? ' on' : '') + '" data-o="' + esc(o.ID) + '" data-g="' + esc(g) + '">' + esc(o.Nama) + (num(o.Tambah_Harga) ? ' <small>+' + rp(o.Tambah_Harga) + '</small>' : '') + '</button>').join('') + '</div>'; });
    if (p.Pakai_Ucapan === 'Y' && add && (!isBox || st.paket)) {
      h += '<label class="toggle"><input type="checkbox" id="ucon"' + (st.ucOn ? ' checked' : '') + '><span class="tg"></span><span><b>Tambah tulisan di coklat</b><br><small>' + rp(add.Harga_per_Keping) + ' per keping · cocok untuk ulang tahun</small></span></label>';
      if (st.ucOn) h += '<input class="in" id="uctx" maxlength="60" placeholder="Contoh: HBD Sinta" value="' + esc(st.uc) + '"><div class="row-b"><span class="hint">Maks ' + maxC() + ' huruf per keping</span><span class="kep"><small>Keping</small>' + step('k', st.keping, 'keping', st.keping >= 20) + '</span></div>' + (st.uc.trim() ? '<div class="plaque">' + esc(st.uc) + '</div>' : '');
    }
    if (!isBox || st.paket) h += '<div class="row-b qty"><b>Jumlah' + (isBox ? ' box' : '') + '</b>' + step('q', st.qty, 'jumlah', st.qty >= 50) + '</div>';
    $('#pcfg', ov).innerHTML = h;
    const okBox = !isBox || (st.paket && filled() === isi() && fills.length);
    const okUc = !(p.Pakai_Ucapan === 'Y' && st.ucOn) || st.uc.trim();
    const okVar = p.Tipe_Jual !== 'Varian' || st.varian;
    const b = $('#padd', ov); b.disabled = !(okBox && okUc && okVar); b.classList.toggle('go', !b.disabled);
    b.innerHTML = (isBox && !st.paket ? 'Pilih ukuran box dulu' : (edit ? 'Simpan perubahan · ' : 'Masukkan keranjang · ') + rp(price() * st.qty));
    $('#phint', ov).textContent = isBox && st.paket && filled() < isi() ? 'Pilih ' + (isi() - filled()) + ' ' + (pakeTop ? 'rasa' : 'isi') + ' lagi' : !okUc ? 'Ketik tulisannya, atau matikan pilihan tulisan' : '';
    bind();
  };
  const bind = () => {
    $$('[data-pk]', ov).forEach((x) => x.onclick = () => { st.paket = pakets.find((b) => b.ID === x.dataset.pk); let f = filled(); const n = isi(); for (const t of fills.slice().reverse()) while (f > n && st.fill[t.ID] > 0) { st.fill[t.ID]--; f--; } draw(); });
    $$('[data-v]', ov).forEach((x) => x.onclick = () => { st.varian = vars.find((v) => v.ID === x.dataset.v); draw(); });
    $$('[data-o]', ov).forEach((x) => x.onclick = () => { const id = x.dataset.o, g = x.dataset.g; if (st.opsi.includes(id)) { if (g === 'Ekstra') st.opsi = st.opsi.filter((y) => y !== id); } else { if (g !== 'Ekstra') st.opsi = st.opsi.filter((y) => !groups[g].some((o) => o.ID === y)); st.opsi.push(id); } draw(); });
    $$('[data-st]', ov).forEach((x) => x.onclick = () => {
      const k = x.dataset.st, d = num(x.dataset.d);
      if (k === 'q') st.qty = Math.max(1, Math.min(50, st.qty + d));
      else if (k === 'k') { st.keping = Math.max(1, Math.min(20, st.keping + d)); st.kepManual = true; }
      else { const id = x.dataset.id; if (d > 0 && filled() >= isi()) return; st.fill[id] = Math.max(0, (st.fill[id] || 0) + d); }
      draw();
    });
    const on = $('#ucon', ov); if (on) on.onchange = () => { st.ucOn = on.checked; draw(); if (on.checked) setTimeout(() => $('#uctx', ov) && $('#uctx', ov).focus(), 40); };
    const tx = $('#uctx', ov); if (tx) tx.oninput = () => { st.uc = tx.value; if (!st.kepManual) st.keping = Math.max(1, Math.ceil(st.uc.trim().length / maxC())); const pos = tx.selectionStart; draw(); const t2 = $('#uctx', ov); t2.focus(); t2.setSelectionRange(pos, pos); };
  };
  $('#padd', ov).onclick = () => {
    const parts = fills.filter((t) => st.fill[t.ID]).map((t) => t.Nama + ' ×' + st.fill[t.ID]);
    const fill = Object.fromEntries(Object.entries(st.fill).filter(([, v]) => v > 0));
    const ops = isBox ? [] : S.list('opsi').filter((o) => st.opsi.includes(o.ID));
    const uc = ucapanAktif() ? st.uc.trim() : '';
    const it = {
      key: edit ? edit.key : uuid(), produkId: p.ID, nama: p.Nama, foto: p.Foto_URL || '',
      paketId: isBox ? st.paket.ID : '', isi: isBox ? num(st.paket.Isi) : '', topping: isBox && pakeTop ? fill : {}, isiProduk: isBox && !pakeTop ? fill : {}, toppingText: parts.join(', '),
      varianId: p.Tipe_Jual === 'Varian' ? st.varian.ID : '', varianNama: p.Tipe_Jual === 'Varian' ? st.varian.Nama_Varian : '',
      opsi: ops.map((o) => o.ID), opsiText: ops.map((o) => o.Nama).join(', '), ucapan: uc, keping: uc ? st.keping : 0, harga: price(), qty: st.qty
    };
    const sig = [it.produkId, it.paketId, it.varianId, JSON.stringify(it.topping), JSON.stringify(it.isiProduk), it.opsi.join(','), it.ucapan, it.keping].join('|');
    if (edit) { const i = S.cart.findIndex((x) => x.key === edit.key); if (i >= 0) S.cart[i] = Object.assign(it, { sig }); }
    else { const same = S.cart.find((x) => x.sig === sig); if (same) same.qty = Math.min(50, same.qty + it.qty); else S.cart.push(Object.assign(it, { sig })); }
    S.saveCart();
    Sheet.close();
    toast(edit ? 'Pesanan diubah' : p.Nama + ' masuk keranjang ✓', 'ok', 1600);
    if (edit) setTimeout(() => openCart(), 260);
  };
  draw();
}

// ---------------------------------------------------------------- donat box langsung di halaman (tanpa jendela pilih)
// Ukuran box di atas (ikut menempel saat digulir) → ketuk foto donat untuk memilih rasa.
const TBox = {
  st: {},
  is(p) { return !!p && p.Tipe_Jual === 'Box' && p.Pakai_Topping === 'Y' && S.paketOf(p.ID).length > 0; },
  fresh(pid) { const pk = S.paketOf(pid); return { paket: pk.length === 1 ? pk[0].ID : '', top: {}, ucOn: false, uc: '', keping: 1, kepManual: false, qty: 1, one: false, edit: null, seq: [] }; },
  get(pid) { return this.st[pid] || (this.st[pid] = this.fresh(pid)); },
  paket(pid) { return S.paketOf(pid).find((b) => b.ID === this.get(pid).paket) || null; },
  isi(pid) { const b = this.paket(pid); return b ? num(b.Isi) : 0; },
  filled(pid) { return Object.values(this.get(pid).top).reduce((a, n) => a + n, 0); },
  maxC() { return num(S.menu.addon && S.menu.addon.Maks_Karakter) || 15; },
  ucAktif(p) { const st = this.get(p.ID); return !!(p.Pakai_Ucapan === 'Y' && S.menu.addon && st.ucOn && st.uc.trim()); },
  price(p) { const st = this.get(p.ID), b = this.paket(p.ID); return num(b && b.Harga_Jual) + (this.ucAktif(p) ? st.keping * num(S.menu.addon.Harga_per_Keping) : 0); },
  html(p) {
    const tops = S.toppings();
    return '<div class="tbx" data-tbx="' + esc(p.ID) + '" id="tbx-' + esc(p.ID) + '">' +
      '<div class="tbx-head"><div class="tbx-t"><b>' + esc(p.Nama) + '</b><span>Pilih ukuran box, lalu ketuk foto donat</span><em class="tbx-need">👇 Pilih ukuran box dulu</em></div>' +
        '<div class="tbx-sizes" style="--n:' + Math.min(4, S.paketOf(p.ID).length) + '">' + S.paketOf(p.ID).map((b) => '<button class="tbx-size" data-k="' + esc(b.ID) + '"><b>Isi ' + esc(b.Isi) + '</b><span>' + rp(b.Harga_Jual) + '</span></button>').join('') + '</div>' +
        '<div class="tbx-bar"><div class="tbx-prog"><div class="tbx-pt"><b data-r="count"></b><small data-r="hint"></small></div></div>' +
        (S.open() ? '<button class="btn pri" data-r="add"></button>' : '') + '</div><div class="tray" data-r="tray" aria-label="Donat yang dipilih"></div></div>' +
      (p.Deskripsi ? '<p class="tbx-desc">' + esc(p.Deskripsi) + '</p>' : '') +
      '<div class="tbx-tools"><button class="lnk" data-r="one"></button><button class="lnk" data-r="reset">Ulangi</button></div>' +
      '<div class="fills tbx-grid" data-r="grid">' + (tops.length ? tops.map((t) => '<div class="fill" data-c="' + esc(t.ID) + '"><button type="button" class="fill-img" data-t="' + esc(t.ID) + '" aria-label="Tambah ' + esc(t.Nama) + '"' + (!t.Foto_URL && t.Warna ? ' style="background:' + esc(t.Warna) + '"' : '') + '>' + (t.Foto_URL ? img(t.Foto_URL, t.Nama) : '') + '<span class="fill-n" hidden></span></button><div class="fill-nm">' + esc(t.Nama) + '</div>' +
        '<div class="step"><button type="button" data-m="' + esc(t.ID) + '" aria-label="Kurangi ' + esc(t.Nama) + '">' + ic('minus') + '</button><span>0</span><button type="button" data-t="' + esc(t.ID) + '" aria-label="Tambah ' + esc(t.Nama) + '">' + ic('plus') + '</button></div></div>').join('') : '<div class="note">Rasa topping belum tersedia.</div>') + '</div>' +
      '<div data-r="extra"></div></div>';
  },
  bindAll() { $$('[data-tbx]').forEach((root) => { const p = S.produk(root.dataset.tbx); if (p) { this.bind(root, p); this.refresh(root, p); this.extra(root, p); } }); setCatsH(); },
  bind(root, p) {
    const st = () => this.get(p.ID);
    $$('[data-k]', root).forEach((b) => b.onclick = () => {
      const s = st(); s.paket = b.dataset.k; const n = this.isi(p.ID);
      warmTops(root);
      while (s.seq.length > n) { const id = s.seq.pop(); s.top[id] = Math.max(0, (s.top[id] || 0) - 1); }
      this.refresh(root, p); this.extra(root, p);
    });
    $$('[data-t]', root).forEach((b) => b.onclick = () => {
      const s = st(), n = this.isi(p.ID), id = b.dataset.t;
      if (!S.open()) return toast('Toko online sedang tutup.', 'bad');
      if (!n) return toast('Pilih ukuran box dulu (di atas)', 'bad', 1800);
      if (s.one) { s.top = { [id]: n }; s.seq = Array(n).fill(id); s.one = false; }
      else if (this.filled(p.ID) < n) { s.top[id] = (s.top[id] || 0) + 1; s.seq.push(id); }
      else return toast('Box sudah penuh (' + n + ' donat)', 'bad', 1500);
      this.refresh(root, p);
    });
    $$('[data-m]', root).forEach((b) => b.onclick = () => { const s = st(), id = b.dataset.m; if (!s.top[id]) return; s.top[id]--; const i = s.seq.lastIndexOf(id); if (i >= 0) s.seq.splice(i, 1); this.refresh(root, p); });
    // ketuk donat di baris pilihan (atas) untuk mengeluarkannya
    $('[data-r="tray"]', root).onclick = (e) => { const b = e.target.closest('[data-slot]'); if (!b) return; const s = st(), i = num(b.dataset.slot), id = s.seq[i]; if (!id) return; s.seq.splice(i, 1); s.top[id] = Math.max(0, (s.top[id] || 0) - 1); this.refresh(root, p); };
    $('[data-r="one"]', root).onclick = () => { if (!this.isi(p.ID)) return toast('Pilih ukuran box dulu', 'bad', 1500); st().one = !st().one; this.refresh(root, p); };
    $('[data-r="reset"]', root).onclick = () => { this.st[p.ID] = this.fresh(p.ID); this.refresh(root, p); this.extra(root, p); };
    const add = $('[data-r="add"]', root); if (add) add.onclick = () => this.add(root, p);
  },
  refresh(root, p) {
    const s = this.get(p.ID), n = this.isi(p.ID), f = this.filled(p.ID), full = n > 0 && f === n;
    $$('[data-k]', root).forEach((b) => b.classList.toggle('on', b.dataset.k === s.paket));
    const grid = $('[data-r="grid"]', root); grid.classList.toggle('locked', !n); grid.classList.toggle('one', s.one);
    $$('[data-c]', root).forEach((c) => {
      const k = s.top[c.dataset.c] || 0, badge = $('.fill-n', c);
      c.classList.toggle('on', k > 0); badge.hidden = !k; badge.textContent = k; $('.step span', c).textContent = k;
      $('[data-m]', c).disabled = !k; $('.step [data-t]', c).disabled = !n || f >= n;
    });
    const cnt = $('[data-r="count"]', root); cnt.textContent = n ? f + ' / ' + n + ' dipilih' + (full ? ' ✓' : '') : 'Pilih ukuran box'; cnt.classList.toggle('ok', full);
    $('[data-r="hint"]', root).textContent = !n ? 'lalu ketuk foto donat' : s.one ? 'Ketuk 1 rasa untuk semua' : f < n ? 'tambah ' + (n - f) + ' lagi' : 'Sudah pas!';
    const tray = $('[data-r="tray"]', root); tray.hidden = !n; tray.style.setProperty('--n', Math.max(n, 6));
    if (n) paintTray(tray, n, s.seq);
    const one = $('[data-r="one"]', root); one.hidden = !n; one.textContent = s.one ? 'Batal pilih satu rasa' : 'Satu rasa untuk semua';
    $('[data-r="reset"]', root).textContent = s.edit ? 'Batal ubah' : 'Ulangi';
    root.classList.toggle('need', !n);
    const add = $('[data-r="add"]', root);
    if (add) { add.disabled = !(full && !(s.ucOn && !s.uc.trim())); add.classList.toggle('go', !add.disabled); add.innerHTML = (s.edit ? '' : ic('plus', 'ic-s')) + '<span>' + (s.edit ? 'Simpan' : 'Keranjang') + (n ? ' · ' + rp(this.price(p) * s.qty) : '') + '</span>'; }
  },
  extra(root, p) {
    const el = $('[data-r="extra"]', root), s = this.get(p.ID), add = S.menu.addon;
    if (!this.isi(p.ID)) { el.innerHTML = ''; return; }
    const step = (k, v, min, lbl) => '<div class="step"><button type="button" data-x="' + k + '" data-d="-1" aria-label="Kurangi ' + lbl + '"' + (v > min ? '' : ' disabled') + '>' + ic('minus') + '</button><span data-v="' + k + '">' + v + '</span><button type="button" data-x="' + k + '" data-d="1" aria-label="Tambah ' + lbl + '">' + ic('plus') + '</button></div>';
    el.innerHTML = (p.Pakai_Ucapan === 'Y' && add ? '<label class="toggle"><input type="checkbox" data-x="ucon"' + (s.ucOn ? ' checked' : '') + '><span class="tg"></span><span><b>Tambah tulisan di coklat</b><br><small>' + rp(add.Harga_per_Keping) + ' per keping · cocok untuk ulang tahun</small></span></label>' +
      (s.ucOn ? '<input class="in" data-x="uc" maxlength="60" placeholder="Contoh: HBD Sinta" value="' + esc(s.uc) + '"><div class="row-b"><span class="hint">Maks ' + this.maxC() + ' huruf per keping</span><span class="kep"><small>Keping</small>' + step('kep', s.keping, 1, 'keping') + '</span></div><div class="plaque" data-x="plq"' + (s.uc.trim() ? '' : ' hidden') + '>' + esc(s.uc) + '</div>' : '') : '') +
      '<div class="row-b qty"><b>Jumlah box</b>' + step('qty', s.qty, 1, 'jumlah box') + '</div>';
    const on = $('[data-x="ucon"]', el); if (on) on.onchange = () => { s.ucOn = on.checked; this.extra(root, p); this.refresh(root, p); if (on.checked) setTimeout(() => { const i = $('[data-x="uc"]', root); if (i) i.focus(); }, 40); };
    const uc = $('[data-x="uc"]', el); if (uc) uc.oninput = () => {
      s.uc = uc.value; if (!s.kepManual) s.keping = Math.max(1, Math.ceil(s.uc.trim().length / this.maxC()));
      $('[data-v="kep"]', el).textContent = s.keping; const pl = $('[data-x="plq"]', el); pl.hidden = !s.uc.trim(); pl.textContent = s.uc; this.refresh(root, p);
    };
    $$('button[data-x]', el).forEach((b) => b.onclick = () => {
      const d = num(b.dataset.d);
      if (b.dataset.x === 'kep') { s.keping = Math.max(1, Math.min(20, s.keping + d)); s.kepManual = true; }
      else s.qty = Math.max(1, Math.min(50, s.qty + d));
      this.extra(root, p); this.refresh(root, p);
    });
  },
  edit(p, it) {
    this.st[p.ID] = Object.assign(this.fresh(p.ID), { paket: it.paketId, top: Object.assign({}, it.topping), seq: [].concat(...Object.entries(it.topping).map(([k, v]) => Array(num(v)).fill(k))), ucOn: !!it.ucapan, uc: it.ucapan || '', keping: it.keping || 1, kepManual: true, qty: it.qty, edit: it.key });
    const root = $('#tbx-' + CSS.escape(p.ID)); if (!root) return;
    this.refresh(root, p); this.extra(root, p);
    window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY - (($('#cats') || {}).offsetHeight || 0) - 8, behavior: 'smooth' });
    toast('Ubah pilihan, lalu tekan Simpan', 'ok', 2200);
  },
  add(root, p) {
    const s = this.get(p.ID), b = this.paket(p.ID);
    if (!S.open()) return toast('Toko online sedang tutup.', 'bad');
    if (!b || this.filled(p.ID) !== this.isi(p.ID)) return;
    const top = Object.fromEntries(Object.entries(s.top).filter(([, v]) => v > 0));
    const text = S.toppings().filter((t) => top[t.ID]).map((t) => t.Nama + ' ×' + top[t.ID]).join(', ');
    const uc = this.ucAktif(p) ? s.uc.trim() : '';
    const it = { key: s.edit || uuid(), produkId: p.ID, nama: p.Nama, foto: p.Foto_URL || '', paketId: b.ID, isi: num(b.Isi), topping: top, isiProduk: {}, toppingText: text, varianId: '', varianNama: '', opsi: [], opsiText: '', ucapan: uc, keping: uc ? s.keping : 0, harga: this.price(p), qty: s.qty };
    it.sig = [it.produkId, it.paketId, '', JSON.stringify(top), '{}', '', uc, it.keping].join('|');
    const i = s.edit ? S.cart.findIndex((x) => x.key === s.edit) : -1;
    if (i >= 0) S.cart[i] = it;
    else { const same = S.cart.find((x) => x.sig === it.sig); if (same) same.qty = Math.min(50, same.qty + it.qty); else S.cart.push(it); }
    S.saveCart();
    const wasEdit = !!s.edit, seq = s.seq.slice();
    this.st[p.ID] = this.fresh(p.ID);
    this.refresh(root, p); this.extra(root, p);
    const toTop = () => { const y = root.getBoundingClientRect().top + window.scrollY - (($('#cats') || {}).offsetHeight || 0) - 8; if (window.scrollY > y) window.scrollTo({ top: y, behavior: 'smooth' }); };
    if (wasEdit) { toast('Pesanan diubah ✓', 'ok', 1600); openCart(); return; }
    // jendela pilihan: tambah kotak lagi atau lanjut pesan
    const ov = Sheet.open('<div class="pop-b"><div class="pop-dn">' + seq.map((id) => '<span class="slot on">' + slotImg(id) + '</span>').join('') + '</div>' +
      '<h2>Kotak masuk keranjang</h2><p>Box isi ' + esc(b.Isi) + (it.qty > 1 ? ' × ' + it.qty : '') + ' · ' + rp(it.harga * it.qty) + '<br>Mau tambah kotak lagi? Pilih kotak lagi. Atau lanjut untuk buat pesanan.</p>' +
      '<button class="btn big" data-pop="lagi">Pilih kotak lagi</button><button class="btn pri big" data-pop="lanjut">Lanjut pesan</button></div>', { cls: 'pop' });
    $('[data-pop="lagi"]', ov).onclick = () => { Sheet.close(); setTimeout(toTop, 250); };
    $('[data-pop="lanjut"]', ov).onclick = () => { Sheet.close(); setTimeout(() => openCheckout(), 260); };
  }
};
// foto kecil bulat untuk baris donat terpilih.
// Memakai foto yang SAMA dengan kartu donat di bawahnya (sudah diunduh) → muncul seketika tanpa unduhan baru.
function thumbSrc(t) {
  const g = document.querySelector('.fill[data-c="' + CSS.escape(t.ID) + '"] img');
  if (g && g.currentSrc) return g.currentSrc;
  return LH.test(t.Foto_URL) ? lhW(t.Foto_URL, 300) : t.Foto_URL;
}
function slotImg(id) {
  const t = S.toppings().find((x) => x.ID === id) || {};
  const bg = esc(t.Warna || '#E9D9BD');                       // warna topping tampil dulu selama foto dimuat
  return t.Foto_URL ? '<img src="' + esc(thumbSrc(t)) + '" alt="' + esc(t.Nama || '') + '" style="background:' + bg + '">' : '<i style="background:' + esc(t.Warna || '#C8924A') + '"></i>';
}
// Baris donat terpilih: hanya slot yang berubah yang digambar ulang (foto lama tidak dimuat ulang)
function paintTray(tray, n, seq) {
  const html = (id, i) => id ? '<button type="button" class="slot on" data-slot="' + i + '" data-id="' + esc(id) + '" title="Ketuk untuk keluarkan">' + slotImg(id) + '</button>' : '<span class="slot" data-id=""></span>';
  if (tray.children.length !== n) { tray.innerHTML = Array.from({ length: n }, (_, i) => html(seq[i] || '', i)).join(''); return; }
  for (let i = 0; i < n; i++) { const id = seq[i] || '', k = tray.children[i]; if ((k.dataset.id || '') !== id) k.outerHTML = html(id, i); }
}
// Setelah ukuran box dipilih: semua foto rasa di kotak itu langsung diunduh (tidak menunggu digulir)
function warmTops(root) { $$('.tbx-grid img[loading="lazy"]', root).forEach((im) => { im.loading = 'eager'; }); }
function setCatsH() { const c = $('#cats'); if (c) document.documentElement.style.setProperty('--cats', c.offsetHeight + 'px'); }
window.addEventListener('resize', setCatsH);

// ---------------------------------------------------------------- keranjang
function itemLine(it) { return it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : ''); }
// dariCheckout: dibuka dari tombol "Ubah pesanan" di Data pemesan → tombol bawah kembali ke Data pemesan
function openCart(o = {}) {
  const ov = Sheet.open('<div class="sheet-h"><h2>Keranjang</h2><button class="xbtn plain" data-close aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="cbody"></div><div class="sheet-f" id="cfoot"></div>', { onClose: o.onClose });
  const draw = () => {
    if (!S.cart.length) { $('#cbody', ov).innerHTML = '<div class="empty">' + ic('bag', 'ic-xl') + '<div>Keranjang masih kosong.</div></div>'; $('#cfoot', ov).innerHTML = '<button class="btn big" data-close>Pilih menu</button>'; return; }
    $('#cbody', ov).innerHTML = S.cart.map((it) => '<div class="ci"><div class="ci-img">' + img(it.foto, it.nama, '', 200, '') + '</div><div class="ci-b"><b>' + esc(itemLine(it)) + '</b>' +
      (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + (it.opsiText ? '<small>' + esc(it.opsiText) + '</small>' : '') + (it.ucapan ? '<small class="uc">Tulisan: "' + esc(it.ucapan) + '" (' + it.keping + ' keping)</small>' : '') +
      '<div class="ci-f"><div class="step"><button data-dec="' + it.key + '" aria-label="Kurangi">' + ic('minus') + '</button><span>' + it.qty + '</span><button data-inc="' + it.key + '" aria-label="Tambah"' + (it.qty >= 50 ? ' disabled' : '') + '>' + ic('plus') + '</button></div><b class="ci-p">' + rp(it.harga * it.qty) + '</b></div>' +
      '<div class="ci-a">' + (it.paketId || it.varianId || it.opsi.length || it.ucapan ? '<button class="lnk" data-edit="' + it.key + '">' + ic('edit', 'ic-s') + 'Ubah</button>' : '') + '<button class="lnk bad" data-del="' + it.key + '">' + ic('trash', 'ic-s') + 'Hapus</button></div></div></div>').join('') +
      '<button class="btn add-more"' + (o.dariCheckout ? ' id="cmore"' : ' data-close') + '>' + ic('plus') + 'Tambah menu lain</button>';
    $('#cfoot', ov).innerHTML = '<div class="sum"><span>Subtotal (' + S.count() + ' item)</span><b>' + rp(S.sub()) + '</b></div><button class="btn pri big" id="cnext">' + (o.dariCheckout ? 'Simpan & kembali ke data pemesan ›' : 'Lanjut isi data pemesan ›') + '</button>';
    const cm = $('#cmore', ov); if (cm) cm.onclick = () => Sheet.closeAll();
    $$('[data-inc]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.inc); it.qty = Math.min(50, it.qty + 1); S.saveCart(); draw(); });
    $$('[data-dec]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.dec); it.qty--; if (it.qty <= 0) S.cart = S.cart.filter((x) => x !== it); S.saveCart(); draw(); });
    $$('[data-del]', ov).forEach((b) => b.onclick = () => { S.cart = S.cart.filter((x) => x.key !== b.dataset.del); S.saveCart(); draw(); });
    $$('[data-edit]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.edit), p = S.produk(it.produkId); Sheet.close(); setTimeout(() => (TBox.is(p) ? TBox.edit(p, it) : openProduct(p, it)), 260); });
    const nx = $('#cnext', ov); if (nx) nx.onclick = () => (o.dariCheckout ? Sheet.close() : openCheckout());
  };
  draw();
}

// ---------------------------------------------------------------- jarak & gratis ongkir (rumus sama dengan server)
function titikArr(v) { const m = String(v || '').match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/); return m ? [Number(m[1]), Number(m[2])] : null; }
function jarakKm(titik) {
  const p = titikArr(S.toko.Maps_Titik), q = titikArr(titik); if (!p || !q) return '';
  const r = Math.PI / 180, a = Math.sin((q[0] - p[0]) * r / 2) ** 2 + Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin((q[1] - p[1]) * r / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}
const kmTxt = (v) => (v === '' || v === undefined ? '' : '±' + num(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km');
const gratisKm = () => (titikArr(S.toko.Maps_Titik) ? num(S.toko.Gratis_Ongkir_Km) : 0);
function gratisOk(titik) { const km = gratisKm(), j = jarakKm(titik); return km > 0 && j !== '' && j <= km && S.sub() >= num(S.toko.Gratis_Ongkir_Min); }

// ---------------------------------------------------------------- pilih titik lokasi di peta (geser peta, pin di tengah)
const Peta = {
  async lib() {
    if (window.L) return;
    const v = '?v=' + ((window.KESH_CONFIG || {}).APP_VERSION || '1');
    await Promise.all([
      new Promise((res) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/leaflet/leaflet.css' + v; l.onload = res; l.onerror = res; document.head.appendChild(l); }),
      new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/leaflet/leaflet.js' + v; sc.onload = res; sc.onerror = () => rej(new Error('Peta gagal dimuat. Periksa internet lalu coba lagi.')); document.head.appendChild(sc); })
    ]);
  },
  pick(awal) {
    return new Promise((done) => {
      let hasil = null, map = null, moved = false;
      const toko = titikArr(S.toko.Maps_Titik), start = titikArr(awal) || toko || [0.5, 117.55];
      const ov = Sheet.open('<div class="sheet-h"><button class="xbtn plain" data-close aria-label="Kembali">' + ic('back') + '</button><h2>Tandai titik lokasi</h2></div>' +
        '<div class="map-wrap"><div id="pmap" class="pmap"><div class="map-load"><span class="spin dark"></span>Memuat peta…</div></div>' +
        '<div class="map-pin" aria-hidden="true"><svg viewBox="0 0 40 52"><path d="M20 51s17-17.6 17-30A17 17 0 0 0 3 21c0 12.4 17 30 17 30z" fill="#C0392B" stroke="#fff" stroke-width="3"/><circle cx="20" cy="21" r="6.5" fill="#fff"/></svg><i></i></div>' +
        '<div class="map-tip">Geser peta sampai pin tepat di rumahmu</div>' +
        '<button type="button" class="map-fab" id="pmlayer" aria-label="Ganti tampilan peta">' + ic('layers') + '<span>Satelit</span></button>' +
        '<button type="button" class="map-fab me" id="pmme" aria-label="Ke lokasi saya">' + ic('gps') + '<span>Lokasi saya</span></button></div>' +
        '<div class="sheet-f"><div class="map-info" id="pminfo">&nbsp;</div><button class="btn pri big go" id="pmok" disabled>' + ic('check') + 'Pakai titik ini</button></div>',
        { cls: 'mapsheet', onClose: () => { try { map && map.remove(); } catch (e) { /* abaikan */ } done(hasil); } });
      const info = () => {
        if (!map) return; const c = map.getCenter(), t = c.lat.toFixed(6) + ',' + c.lng.toFixed(6), j = jarakKm(t), km = gratisKm();
        $('#pminfo', ov).innerHTML = j === '' ? 'Titik: ' + t : '<b>' + kmTxt(j) + '</b> dari toko' + (km ? (j <= km ? ' · <span class="ok">masuk area GRATIS ongkir 🎉</span>' : ' · gratis ongkir sampai ' + kmTxt(km).replace('±', '')) : '');
      };
      const gps = (auto) => {
        if (!navigator.geolocation) { if (!auto) toast('HP ini tidak bisa membagikan lokasi.', 'bad'); return; }
        const b = $('#pmme', ov); if (b && !auto) b.classList.add('busy');
        navigator.geolocation.getCurrentPosition((pos) => {
          if (b) b.classList.remove('busy');
          if (map && (!auto || !moved)) map.setView([pos.coords.latitude, pos.coords.longitude], 18);
        }, () => { if (b) b.classList.remove('busy'); if (!auto) toast('Lokasi tidak didapat. Izinkan akses lokasi, atau geser peta secara manual.', 'bad', 4000); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
      };
      this.lib().then(() => {
        if (!ov.isConnected) return;
        const L = window.L, ld = $('.map-load', ov); if (ld) ld.remove();
        map = L.map($('#pmap', ov), { zoomControl: false, attributionControl: true }).setView(start, toko && !titikArr(awal) ? 16 : 18);
        const peta = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
        const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Citra © Esri' });
        let isSat = false; peta.addTo(map); L.control.zoom({ position: 'bottomleft' }).addTo(map);
        if (toko) {
          L.circleMarker(toko, { radius: 9, color: '#fff', weight: 3, fillColor: '#4A1820', fillOpacity: 1 }).addTo(map).bindTooltip(S.toko.Nama_Usaha || 'Toko', { permanent: true, direction: 'top', offset: [0, -8], className: 'map-lbl' });
          if (gratisKm()) L.circle(toko, { radius: gratisKm() * 1000, color: '#2E9E4F', weight: 2, dashArray: '6 6', fillColor: '#2E9E4F', fillOpacity: 0.07, interactive: false }).addTo(map);
        }
        map.on('move', info); map.on('dragstart zoomstart', () => { moved = true; });
        $('#pmlayer', ov).onclick = () => { isSat = !isSat; if (isSat) { map.removeLayer(peta); sat.addTo(map); } else { map.removeLayer(sat); peta.addTo(map); } $('#pmlayer span', ov).textContent = isSat ? 'Peta' : 'Satelit'; };
        $('#pmme', ov).onclick = () => { moved = true; gps(false); };
        $('#pmok', ov).disabled = false;
        $('#pmok', ov).onclick = () => { const c = map.getCenter(); hasil = c.lat.toFixed(6) + ',' + c.lng.toFixed(6); Sheet.close(); };
        setTimeout(() => { if (map) { map.invalidateSize(); info(); } }, 260);
        if (!titikArr(awal)) gps(true);                     // pertama kali: langsung coba ke lokasi HP
      }).catch((e) => { const el = $('#pmap', ov); if (el) el.innerHTML = '<div class="map-load">' + esc(e.message) + '</div>'; });
    });
  }
};

// ---------------------------------------------------------------- kabar pesanan: bunyi + notifikasi saat status berubah
const Kabar = {
  t: null,
  aktif() { return S.orders.filter((x) => { const o = S.status[x.id]; return !o || ['Baru', 'Diterima', 'Siap'].includes(o.status); }); },
  bisa() { return 'Notification' in window && Notification.permission === 'default'; },
  async izin() {
    Nada.play('dingdong', 1);
    try { if (this.bisa()) await Notification.requestPermission(); } catch (e) { /* abaikan */ }
    document.dispatchEvent(new Event('toko:status'));
    this.push();
  },
  // ---- notifikasi latar belakang (Web Push): tetap berbunyi walau Chrome di belakang / layar mati
  b64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const r = atob(s); return Uint8Array.from(r, (c) => c.charCodeAt(0)); },
  // data untuk Service Worker (Cache Storage bisa dibaca SW, localStorage tidak)
  async simpan() {
    try {
      const list = this.aktif().map((x) => ({ id: x.id, token: x.token })), st = {};
      list.forEach((x) => { const o = S.status[x.id]; st[x.id] = o ? o.status + '|' + o.statusBayar : ''; });
      const c = await caches.open('push-data');
      await c.put(new URL('__kabar', location.href).href, new Response(JSON.stringify({ gas: window.KESH_CONFIG.GAS_URL, toko: S.toko.Nama_Usaha || '', list, st })));
    } catch (e) { /* tidak didukung */ }
  },
  async push() {
    await this.simpan();
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || Notification.permission !== 'granted') return false;
    const list = this.aktif(); if (!list.length || !S.menu || !S.menu.pushKunci) return false;
    try {
      const reg = (await navigator.serviceWorker.getRegistration('./toko')) || (await navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (sub && LS.get('pushKey', '') !== S.menu.pushKunci) { try { await sub.unsubscribe(); } catch (e) { /* abaikan */ } sub = null; }
      if (!sub) { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.b64(S.menu.pushKunci) }); LS.set('pushKey', S.menu.pushKunci); }
      const ids = list.map((x) => x.id).sort().join(','), sudah = LS.get('pushIds', '');
      if (sudah === sub.endpoint + '#' + ids) return true;
      const r = await call('pushPembeli', { endpoint: sub.endpoint, list: list.map((x) => ({ id: x.id, token: x.token })) }, { write: true, reqId: 'pp-' + uuid() });
      if (r.success) LS.set('pushIds', sub.endpoint + '#' + ids);
      return r.success;
    } catch (e) { console.warn('push', e); return false; }
  },
  jadwal() {
    clearTimeout(this.t);
    if (!this.aktif().length) return;
    this.t = setTimeout(() => this.cek(), document.visibilityState === 'visible' ? 20000 : 45000);
  },
  async cek() {
    clearTimeout(this.t);
    const list = this.aktif().slice(0, 8);
    if (!list.length) return paintMy();
    const r = await call('cekPesanan', { list: list.map((o) => ({ id: o.id, token: o.token })) }, { tries: 1 });
    if (r.success) {
      r.data.forEach((o) => {
        const old = S.status[o.id];
        if (old && old.bayar === 'Transfer' && o.bayar === 'Di Tempat' && o.statusBayar === 'Belum') o.bayar = 'Transfer';
        if (old && (old.status !== o.status || (o.statusBayar === 'Lunas' && old.statusBayar !== 'Lunas'))) this.kabari(o, old);
        S.status[o.id] = o;
      });
      LS.set('status', S.status); paintMy(); this.simpan();
      document.dispatchEvent(new Event('toko:status'));
    }
    this.jadwal();
  },
  _sudah: new Set(),
  kabari(o, old) {
    const key = o.id + '|' + o.status + '|' + o.statusBayar; if (this._sudah.has(key)) return; this._sudah.add(key);
    const antar = o.cara === 'Antar', tf = o.bayar !== 'Di Tempat' && o.statusBayar === 'Belum';
    const isi = o.status !== old.status ? ({
      Diterima: ['Pesanan sedang disiapkan 👩‍🍳', tf ? 'Silakan transfer ' + rp(o.total) + (antar ? ' (sudah termasuk ongkir)' : '') + ', lalu kirim bukti.' : 'Kami kabari lagi saat sudah siap.'],
      Siap: [antar ? 'Pesanan sedang diantar 🛵' : 'Pesanan siap diambil 😊', antar ? 'Kurir menuju alamatmu.' : 'Silakan datang ke toko.'],
      Selesai: ['Pesanan selesai ✅', 'Terima kasih sudah memesan!'],
      Ditolak: ['Pesanan ditolak', o.catatanToko || 'Maaf, pesanan belum bisa diproses.'],
      Dibatalkan: ['Pesanan dibatalkan', o.catatanToko || 'Pesanan dibatalkan oleh toko.']
    }[o.status] || [statusText(o)[0], '']) : ['Pembayaran diterima ✅', 'Terima kasih, pembayaranmu sudah dicek toko.'];
    Nada.play('dingdong', 2);
    if (navigator.vibrate) navigator.vibrate([250, 100, 250, 100, 250]);
    toast(isi[0] + ' — ' + o.id, 'ok', 5000);
    if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      const opt = { body: isi[1] + '\nKode: ' + o.id, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', tag: 'toko-' + o.id, renotify: !LS.get('pushIds', ''), vibrate: [250, 100, 250], data: { url: 'toko.html#pesanan' } };
      (navigator.serviceWorker ? navigator.serviceWorker.getRegistration('./toko').then((g) => { if (!g) throw 0; return g.showNotification(isi[0], opt); }) : Promise.reject()).catch(() => { try { new Notification(isi[0], opt); } catch (e) { /* tidak didukung */ } });
    }
  }
};
// tombol "Pesanan saya": angka kecil = pesanan yang masih berjalan (hilang setelah selesai)
function paintMy() {
  const b = $('#gomy'); if (!b) return;
  const n = Kabar.aktif().length; let el = $('b', b);
  if (!n) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('b'); b.appendChild(el); }
  el.textContent = n;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Kabar.aktif().length) Kabar.cek(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'toko-push') Kabar.cek(); });

// ---------------------------------------------------------------- isi data & kirim pesanan
function rekeningHtml(total, note) {
  const t = S.toko, rek = String(t.Rekening || '').trim();
  return '<div class="paybox" data-tot="' + (num(total) || 0) + '" data-note="' + esc(note || '') + '">' + (total ? '<div class="pay-tot"><small>Jumlah yang ditransfer</small><b>' + rp(total) + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</div>' : (note ? '<p class="hint">' + note + '</p>' : '')) +
    (rek ? '<div class="rek"><div class="rek-t">' + esc(rek).replace(/\n/g, '<br>') + '</div><button class="btn sm" type="button" data-copy="' + esc((rek.match(/\d[\d\s-]{6,}\d/) || [rek])[0].replace(/[\s-]/g, '')) + '">' + ic('copy', 'ic-s') + 'Salin no. rekening</button></div>' : '') +
    (t.QRIS_URL ? '<div class="qris"><img src="' + esc(bigImg(t.QRIS_URL)) + '" alt="QRIS ' + esc(t.Nama_Usaha) + '"><a class="btn sm" href="' + esc(bigImg(t.QRIS_URL)) + '" target="_blank" rel="noopener" download>Buka / simpan QRIS</a></div>' : '') +
    (!rek && !t.QRIS_URL ? '<p class="hint">Nomor rekening/QRIS akan dikirim toko lewat WhatsApp.</p>' : '') + '</div>';
}
// Pengaturan toko (rekening/QRIS) berubah saat halaman terbuka → kotak bayar yang sedang tampil ikut diganti
function syncPay() { $$('.paybox').forEach((box) => { const host = box.parentNode; box.outerHTML = rekeningHtml(num(box.dataset.tot), box.dataset.note); if (host) bindCopy(host); }); }
// Ambil ulang menu & pengaturan toko bila data di HP sudah lebih dari 1 menit (ringan: server memakai cache)
function freshMenu(ms = 60000) { if (S.menu && Date.now() - (S._lastLoad || 0) > ms) { S._lastLoad = Date.now(); loadMenu(); } }
function bindCopy(root) { $$('[data-copy]', root).forEach((b) => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Nomor rekening disalin', 'ok'); } catch (e) { toast(b.dataset.copy); } }); }
async function compressImage(file) {
  if (!/^image\//.test(file.type)) throw new Error('Pilih foto/gambar bukti transfer.');
  const url = URL.createObjectURL(file);
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Gambar tidak bisa dibaca.')); i.src = url; });
  const k = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', 0.78);
}
function openCheckout() {
  freshMenu();
  const t = S.toko, me = S.me;
  const canAntar = t.Online_Antar !== 'N', canTempat = t.Online_Bayar_Tempat !== 'N', canTf = t.Online_Transfer !== 'N';
  const st = { cara: canAntar && me.cara === 'Antar' ? 'Antar' : 'Ambil', bayar: canTempat ? 'Di Tempat' : 'Transfer', bukti: '', sending: false, reqId: uuid(), titik: me.titik || '' };
  const ov = Sheet.open('<div class="sheet-h"><button class="xbtn plain" data-close aria-label="Kembali">' + ic('back') + '</button><h2>Data pemesan</h2></div><form class="sheet-b" id="cof" novalidate></form><div class="sheet-f" id="cofoot"></div>');
  const draw = () => {
    const f = $('#cof', ov), keep = {};
    $$('input,textarea', f).forEach((el) => { if (el.id) keep[el.id] = el.value; });
    const antar = st.cara === 'Antar', tf = st.bayar !== 'Di Tempat', gratis = antar && gratisOk(st.titik);
    f.innerHTML =
      '<label class="fl" for="onama">Nama kamu</label><input class="in" id="onama" maxlength="40" autocomplete="name" placeholder="Contoh: Rina" value="' + esc(keep.onama ?? me.nama ?? '') + '">' +
      '<label class="fl" for="owa">Nomor WhatsApp</label><input class="in" id="owa" type="tel" inputmode="tel" autocomplete="tel" placeholder="Contoh: 0812 3456 7890" value="' + esc(keep.owa ?? me.wa ?? '') + '"><p class="hint">Toko akan mengabari pesananmu lewat nomor ini.</p>' +
      '<div class="fl">Mau diambil atau diantar?</div><div class="choice">' +
        '<button type="button" class="ch' + (!antar ? ' on' : '') + '" data-cara="Ambil">' + ic('store', 'ic-l') + '<b>Ambil di toko</b><small>Tanpa ongkir</small></button>' +
        (canAntar ? '<button type="button" class="ch' + (antar ? ' on' : '') + '" data-cara="Antar">' + ic('antar', 'ic-l') + '<b>Diantar</b><small>Ongkir dari toko</small></button>' : '') + '</div>' +
      (antar ? (st.titik ? '<div class="titik-ok">' + ic('map') + '<div class="grow"><b>Titik lokasi sudah ditandai ✓</b><small>' + (jarakKm(st.titik) !== '' ? kmTxt(jarakKm(st.titik)) + ' dari toko' : esc(st.titik)) + '</small></div><button type="button" class="btn sm" id="ogeo">Ubah</button></div>'
          : '<button type="button" class="titik-btn" id="ogeo"><span class="tb-ic">' + ic('map', 'ic-l') + '</span><span class="tb-t"><b>Tandai titik lokasi rumahmu</b><small>Paling akurat · alamat jadi opsional' + (gratisKm() ? ' · cek gratis ongkir' : '') + '</small></span><span class="tb-go">›</span></button>') +
        '<label class="fl" for="oalamat">Alamat lengkap' + (st.titik ? ' <small class="fl-opt">(opsional — titik sudah ditandai)</small>' : '') + '</label><textarea class="in" id="oalamat" rows="' + (st.titik ? 2 : 3) + '" placeholder="' + (st.titik ? 'Boleh dikosongkan. Tambahkan patokan bila perlu (mis. pagar hijau)' : 'Nama jalan, nomor rumah, RT, patokan (mis. depan masjid) — atau tandai titik di atas') + '">' + esc(keep.oalamat ?? me.alamat ?? '') + '</textarea>' +
        (gratisKm() ? '<div class="note ' + (gratisOk(st.titik) ? 'ok' : '') + ' sm">' + ic(gratisOk(st.titik) ? 'check' : 'antar') + '<div>' + (gratisOk(st.titik) ? '<b>Kamu dapat GRATIS ongkir!</b> Titikmu masih dalam ' + kmTxt(gratisKm()).replace('±', '') + ' dari toko.' : '<b>Gratis ongkir</b> untuk alamat sampai ' + kmTxt(gratisKm()).replace('±', '') + ' dari toko' + (num(t.Gratis_Ongkir_Min) ? ' (min. belanja ' + rp(t.Gratis_Ongkir_Min) + ')' : '') + '.' + (st.titik ? (jarakKm(st.titik) !== '' && jarakKm(st.titik) > gratisKm() ? ' Titikmu ' + kmTxt(jarakKm(st.titik)) + '.' : num(t.Gratis_Ongkir_Min) > S.sub() ? ' Tambah belanja ' + rp(num(t.Gratis_Ongkir_Min) - S.sub()) + ' lagi.' : '') : ' Tandai titik lokasi untuk cek.')) + '</div></div>' : '') +
        (gratisOk(st.titik) ? '' : '<div class="note sm">' + ic('info') + '<div>' + esc(t.Ongkir_Info || 'Ongkir dihitung toko sesuai jarak, lalu dikabari lewat WhatsApp sebelum pesanan dibuat.') + (t.Area_Antar ? '<br><b>Area antar:</b> ' + esc(t.Area_Antar) : '') + '</div></div>') : '') +
      '<div class="fl">Bayar pakai apa?</div><div class="choice">' +
        (canTempat ? '<button type="button" class="ch' + (!tf ? ' on' : '') + '" data-bayar="Di Tempat">' + ic('cash', 'ic-l') + '<b>' + (antar ? 'Bayar saat diterima' : 'Bayar di toko') + '</b><small>Tunai / QRIS di tempat</small></button>' : '') +
        (canTf ? '<button type="button" class="ch' + (tf ? ' on' : '') + '" data-bayar="Transfer">' + ic('qr', 'ic-l') + '<b>Transfer / QRIS</b><small>' + (antar && !gratis ? 'QRIS muncul setelah kirim pesanan' : 'Bayar dulu, kirim bukti') + '</small></button>' : '') + '</div>' +
      (tf && antar && !gratis ? '<div class="note qris-info">' + ic('qr') + '<div><b>Gambar QRIS & no. rekening muncul setelah kamu klik "Kirim pesanan".</b><br>Toko menghitung ongkir dulu, lalu jumlah yang harus ditransfer tampil di halaman <b>Pesanan saya</b> (HP juga berbunyi).</div></div>' : '') +
      (tf && !(antar && !gratis) ? rekeningHtml(S.sub(), '') +
        '<label class="upl">' + ic('upload') + '<span>' + (st.bukti ? '✓ Bukti terpilih — ketuk untuk ganti' : 'Unggah bukti transfer <small>(bisa juga nanti)</small>') + '</span><input type="file" accept="image/*" id="obukti" hidden></label>' + (st.bukti ? '<img class="bukti-pv" src="' + st.bukti + '" alt="Bukti transfer">' : '') : '') +
      '<label class="fl" for="ocat">Catatan untuk toko <small>(opsional)</small></label><textarea class="in" id="ocat" rows="2" maxlength="300" placeholder="Contoh: diambil jam 4 sore, donat jangan ditumpuk">' + esc(keep.ocat ?? '') + '</textarea>' +
      '<input type="text" id="ohp" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">' +
      '<div class="review"><div class="fl rv-h"><span>Ringkasan pesanan</span><button type="button" class="lnk" id="oedit">' + ic('edit', 'ic-s') + 'Ubah pesanan</button></div>' + S.cart.map((it) => '<div class="rv"><span>' + it.qty + '× ' + esc(itemLine(it)) + (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + '</span><b>' + rp(it.harga * it.qty) + '</b></div>').join('') +
      (antar ? '<div class="rv ' + (gratis ? 'free' : 'mut') + '"><span>Ongkir</span><span>' + (gratis ? 'GRATIS' : 'dikabari toko') + '</span></div>' : '') + '<div class="rv tot"><span>Total' + (antar && !gratis ? ' (belum ongkir)' : '') + '</span><b>' + rp(S.sub()) + '</b></div></div>';
    $('#cofoot', ov).innerHTML = '<button class="btn pri big send-btn" id="osend"' + (st.sending ? ' disabled' : '') + '>' + (st.sending ? '<span class="spin"></span><span>Mengirim pesanan…</span>' : '<span class="sb-l">' + ic('send', 'ic-s') + 'Kirim pesanan</span><span class="sb-r">' + rp(S.sub()) + '</span>') + '</button><p class="hint c">Pesananmu dikirim ke ' + esc(t.Nama_Usaha || 'toko') + '.</p>';
    bindF();
  };
  const bindF = () => {
    $$('[data-cara]', ov).forEach((b) => b.onclick = () => { st.cara = b.dataset.cara; draw(); });
    const ed = $('#oedit', ov); if (ed) ed.onclick = () => openCart({ dariCheckout: true, onClose: () => { renderBar(); if (!S.cart.length) setTimeout(() => Sheet.close(), 30); else draw(); } });
    $$('[data-bayar]', ov).forEach((b) => b.onclick = () => { st.bayar = b.dataset.bayar; draw(); });
    bindCopy(ov);
    const g = $('#ogeo', ov); if (g) g.onclick = async () => {
      const r = await Peta.pick(st.titik);
      if (r) { st.titik = r; S.me = Object.assign({}, S.me, { titik: r }); LS.set('me', S.me); draw(); toast('Titik lokasi ditandai ✓', 'ok'); }
    };
    const fb = $('#obukti', ov); if (fb) fb.onchange = async () => { const file = fb.files[0]; if (!file) return; try { st.bukti = await compressImage(file); draw(); } catch (e) { toast(e.message, 'bad'); } };
    $('#osend', ov).onclick = () => send();
    $('#cof', ov).onsubmit = (e) => { e.preventDefault(); send(); };
  };
  const err = (id, msg) => { const el = $('#' + id, ov); if (el) { el.classList.add('bad'); el.focus(); el.addEventListener('input', () => el.classList.remove('bad'), { once: true }); } toast(msg, 'bad', 3500); };
  const send = async () => {
    if (st.sending) return;
    const nama = $('#onama', ov).value.trim(), wa = $('#owa', ov).value.trim(), alamat = st.cara === 'Antar' ? $('#oalamat', ov).value.trim() : '', catatan = $('#ocat', ov).value.trim();
    const waD = wa.replace(/\D/g, '');
    if (nama.length < 2) return err('onama', 'Isi nama kamu dulu ya.');
    if (waD.length < 9 || waD.length > 15) return err('owa', 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890');
    if (st.cara === 'Antar' && alamat.length < 8 && !st.titik) return err('oalamat', 'Tandai titik lokasi di peta, atau tulis alamat pengantaran dengan lengkap.');
    S.me = { nama, wa, alamat: alamat || S.me.alamat || '', cara: st.cara, titik: st.titik || S.me.titik || '' }; LS.set('me', S.me);
    st.sending = true; draw();
    const r = await call('pesanOnline', {
      nama, wa, cara: st.cara, alamat, catatan, titik: st.cara === 'Antar' ? st.titik : '', bayar: st.bayar === 'Di Tempat' ? 'Di Tempat' : 'Transfer', bukti: st.bayar !== 'Di Tempat' ? st.bukti : '', hp: ($('#ohp', ov) || {}).value || '',
      items: S.cart.map((it) => ({ produkId: it.produkId, paketId: it.paketId, topping: it.topping, isiProduk: it.isiProduk, varianId: it.varianId, opsi: it.opsi, ucapan: it.ucapan, keping: it.keping, qty: it.qty }))
    }, { write: true, reqId: 'po-' + st.reqId });
    st.sending = false;
    if (!r.success) {
      draw();
      if (r.data && r.data.code === 'MENU') { toast(r.message, 'bad', 5000); loadMenu(true); return; }
      return toast(r.message || 'Pesanan gagal dikirim. Coba lagi.', 'bad', 5000);
    }
    S.orders.unshift({ id: r.data.id, token: r.data.token, at: Date.now() }); S.orders = S.orders.slice(0, 20); LS.set('orders', S.orders);
    S.status[r.data.id] = r.data.pesanan; LS.set('status', S.status);
    S.cart = []; S.saveCart();
    Kabar.izin();                                         // sentuhan tombol kirim = izin bunyi & notifikasi
    Sheet.closeAll(() => { render(); openOrders(r.data.id); });
  };
  draw();
}

// ---------------------------------------------------------------- pesanan saya (status)
const STEPS = [['Baru', 'Dikirim'], ['Diterima', 'Disiapkan'], ['Siap', 'Siap'], ['Selesai', 'Selesai']];
function statusText(o) {
  const antar = o.cara === 'Antar';
  return {
    Baru: ['Menunggu konfirmasi toko', antar && o.gratisOngkir ? 'Pesananmu sudah masuk dan kamu dapat GRATIS ongkir 🎉' + (o.bayar !== 'Di Tempat' && o.statusBayar === 'Belum' ? ' Tidak perlu menunggu kabar ongkir — silakan transfer sekarang.' : '') : 'Pesananmu sudah masuk. Toko akan mengecek dan mengabari lewat WhatsApp' + (antar ? ' beserta ongkirnya.' : '.')],
    Diterima: ['Pesanan sedang disiapkan', antar ? 'Ongkir sudah ditentukan. Pesanan akan diantar setelah siap.' : 'Kami kabari lagi saat sudah siap diambil.'],
    Siap: [antar ? 'Pesanan sedang diantar' : 'Siap diambil di toko', antar ? 'Mohon siapkan pembayaran bila belum bayar.' : 'Silakan datang ke toko. Sebutkan nama atau kode pesanan.'],
    Selesai: ['Pesanan selesai', 'Terima kasih sudah memesan! 🙏'],
    Ditolak: ['Pesanan ditolak', 'Maaf, pesanan belum bisa kami proses.'],
    Dibatalkan: ['Pesanan dibatalkan', 'Pesanan ini dibatalkan oleh toko.']
  }[o.status] || [o.status, ''];
}
function orderCard(o, ref) {
  const [judul, ket] = statusText(o), gagal = o.status === 'Ditolak' || o.status === 'Dibatalkan';
  const idx = STEPS.findIndex((s) => s[0] === o.status), tf = o.bayar !== 'Di Tempat', aktif = ['Baru', 'Diterima', 'Siap'].includes(o.status);
  const tungguOngkir = o.cara === 'Antar' && o.status === 'Baru' && !o.gratisOngkir;
  const perluBayar = aktif && o.statusBayar === 'Belum' && tf && !tungguOngkir;
  let pay = '';
  if (o.statusBayar === 'Lunas') pay = '<div class="note ok sm">' + ic('check') + '<div>Pembayaran sudah diterima toko.</div></div>';
  else if (o.statusBayar === 'Menunggu Cek') pay = '<div class="note sm">' + ic('info') + '<div>Bukti bayar terkirim, sedang dicek toko.</div></div>';
  else if (!tf) pay = aktif ? '<div class="note sm">' + ic('cash') + '<div>' + (o.cara === 'Antar' ? 'Bayar saat pesanan diterima' : 'Bayar di toko saat mengambil') + ': <b>' + rp(o.total) + '</b>' + (tungguOngkir ? ' + ongkir' : '') + '</div></div>' + (S.toko.Online_Transfer !== 'N' && !tungguOngkir ? '<button class="lnk" data-paynow="' + esc(o.id) + '">Mau bayar transfer/QRIS sekarang?</button>' : '') : '';
  else if (aktif && tungguOngkir) pay = '<div class="note sm">' + ic('info') + '<div>Tunggu toko mengabari ongkir, lalu transfer total pesanan. Kami bunyikan notifikasi saat ongkir sudah ada.</div></div>';
  return '<div class="oc' + (gagal ? ' fail' : '') + '"><div class="oc-h"><div><small>Kode pesanan</small><b>' + esc(o.id) + '</b></div><span class="oc-time">' + new Date(o.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
    (gagal ? '' : '<ol class="track">' + STEPS.map((s, i) => '<li class="' + (i < idx ? 'done' : i === idx ? 'now' : '') + '"><span>' + (i < idx ? ic('check', 'ic-s') : i + 1) + '</span>' + (s[0] === 'Siap' && o.cara === 'Antar' ? 'Diantar' : s[1]) + '</li>').join('') + '</ol>') +
    '<div class="oc-st"><b>' + judul + '</b><p>' + ket + '</p>' + (o.catatanToko ? '<p class="oc-msg">💬 ' + esc(o.catatanToko) + '</p>' : '') + '</div>' + pay +
    (perluBayar ? '<div class="paynow"><div class="pn-h">' + ic('bell') + '<b>' + (o.cara === 'Antar' && o.gratisOngkir && !num(o.ongkir) ? 'GRATIS ongkir — silakan transfer sekarang' : o.cara === 'Antar' && o.status !== 'Baru' ? 'Ongkir sudah dikabari — silakan transfer sekarang' : 'Silakan transfer sekarang') + '</b></div>' +
        '<div class="pn-amt"><small>Jumlah yang ditransfer</small><b>' + rp(o.total) + '</b>' + (o.cara === 'Antar' ? '<small>' + rp(o.subtotal) + ' + ' + (num(o.ongkir) ? 'ongkir ' + rp(o.ongkir) : 'GRATIS ongkir') + '</small>' : '') + '</div>' +
        rekeningHtml(0) + '<label class="upl hot">' + ic('upload') + '<span>Sudah transfer? Kirim bukti di sini</span><input type="file" accept="image/*" data-bukti="' + esc(o.id) + '" hidden></label></div>' : '') +
    '<details class="oc-items"' + (S.closedD && S.closedD[o.id] ? '' : ' open') + ' data-oid="' + esc(o.id) + '"><summary>' + o.items.reduce((s, x) => s + num(x.qty), 0) + ' item · ' + (o.cara === 'Antar' ? 'Diantar' + (o.jarak !== '' && o.jarak !== undefined ? ' ' + kmTxt(o.jarak) : '') : 'Ambil di toko') + '</summary>' + o.items.map((it) => orderItem(it)).join('') + '</details>' +
    '<div class="rv"><span>Subtotal</span><span>' + rp(o.subtotal) + '</span></div>' + (o.cara === 'Antar' ? '<div class="rv' + (o.gratisOngkir ? ' free' : '') + '"><span>Ongkir</span><span>' + (o.gratisOngkir && !num(o.ongkir) ? 'GRATIS' : o.status === 'Baru' ? 'menunggu toko' : rp(o.ongkir)) + '</span></div>' : '') + '<div class="rv tot"><span>Total</span><b>' + rp(o.total) + '</b></div>' +
    (S.toko.No_WA ? '<a class="btn wa" href="' + waHref('Halo ' + (S.toko.Nama_Usaha || '') + ', saya ' + (o.nama || '') + ' dengan pesanan ' + o.id + '. ') + '" target="_blank" rel="noopener">' + ic('wa') + '<span>Chat toko</span></a>' : '') + '</div>';
}
// satu baris rincian pesanan: foto produk + foto kecil donat di dalam box
function orderItem(it) {
  const p = S.produk(it.produkId) || {}, tops = S.toppings(), dots = [];
  Object.keys(it.topping || {}).forEach((id) => { const t = tops.find((x) => x.ID === id) || { ID: id }; for (let i = 0; i < Math.min(24, num(it.topping[id])); i++) dots.push('<span class="slot on">' + slotImg(t.ID) + '</span>'); });
  return '<div class="oi"><div class="oi-img">' + img(p.Foto_URL, it.nama, '', 120, '') + '</div><div class="oi-b"><div class="oi-t"><span>' + it.qty + '× ' + esc(itemLine(it)) + '</span><b>' + rp(it.subtotal) + '</b></div>' +
    (dots.length ? '<div class="oi-dots">' + dots.join('') + '</div>' : '') + (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + (it.opsiText ? '<small>' + esc(it.opsiText) + '</small>' : '') + (it.ucapan ? '<small>Tulisan: "' + esc(it.ucapan) + '"</small>' : '') + '</div></div>';
}
function openOrders(focusId) {
  freshMenu();
  const onUpd = () => draw();
  const ov = Sheet.open('<div class="sheet-h"><h2>Pesanan saya</h2><button class="xbtn plain" data-close aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="obody"></div>', { cls: 'tall', onClose: () => document.removeEventListener('toko:status', onUpd) });
  const draw = () => {
    const list = S.orders.map((x) => S.status[x.id]).filter(Boolean);
    const body = $('#obody', ov); if (!body) return;
    const ask = Kabar.bisa() && Kabar.aktif().length;
    const fo = focusId && S.status[focusId], bayarSkrg = fo && fo.bayar !== 'Di Tempat' && fo.statusBayar === 'Belum' && !(fo.cara === 'Antar' && !fo.gratisOngkir);
    body.innerHTML = (focusId ? '<div class="note ok">' + ic('check') + '<div><b>Pesanan terkirim!</b> ' + (bayarSkrg ? 'Silakan <b>transfer sekarang</b> — rekening & QRIS ada di bawah.' : 'Simpan kode pesananmu.') + ' Halaman ini otomatis menampilkan kabar terbaru dari toko.</div></div>' : '') +
      (ask ? '<div class="note bell">' + ic('bell') + '<div class="grow"><b>Nyalakan notifikasi pesanan</b><br>HP berbunyi saat pesananmu disiapkan, diantar, dan selesai.</div><button class="btn sm pri" id="onotif">Nyalakan</button></div>' : '') +
      (list.length ? list.map((o) => orderCard(o)).join('') : '<div class="empty"><span class="spin dark"></span><div>Memuat pesanan…</div></div>');
    $$('details[data-oid]', body).forEach((d) => d.addEventListener('toggle', () => { S.closedD = S.closedD || {}; S.closedD[d.dataset.oid] = !d.open; }));
    const nb = $('#onotif', body); if (nb) nb.onclick = () => Kabar.izin();
    bindCopy(body);
    $$('[data-bukti]', body).forEach((inp) => inp.onchange = () => kirimBukti(inp.dataset.bukti, inp.files[0], 'Transfer', draw));
    $$('[data-paynow]', body).forEach((b) => b.onclick = () => { const o = S.status[b.dataset.paynow]; S.status[o.id] = Object.assign({}, o, { bayar: 'Transfer' }); draw(); });
  };
  // daftar lengkap (termasuk yang sudah selesai) dimuat sekali saat dibuka; selanjutnya Kabar memantau yang masih berjalan
  const muat = async () => {
    if (!S.orders.length) return;
    const r = await call('cekPesanan', { list: S.orders.slice(0, 8).map((o) => ({ id: o.id, token: o.token })) }, { tries: 1 });
    if (!r.success) return;
    r.data.forEach((o) => { const old = S.status[o.id]; if (old && old.bayar === 'Transfer' && o.bayar === 'Di Tempat' && o.statusBayar === 'Belum') o.bayar = 'Transfer'; if (old && old.status !== o.status) Kabar.kabari(o, old); S.status[o.id] = o; });
    // pesanan lama yang sudah selesai > 3 hari dibuang dari daftar
    const keep = new Set(r.data.map((o) => o.id));
    S.orders = S.orders.filter((x) => keep.has(x.id) && !(['Selesai', 'Ditolak', 'Dibatalkan'].includes(S.status[x.id].status) && Date.now() - x.at > 3 * 864e5));
    LS.set('orders', S.orders); LS.set('status', S.status); paintMy(); draw(); Kabar.jadwal(); Kabar.simpan();
  };
  document.addEventListener('toko:status', onUpd);
  S.status = Object.assign(LS.get('status', {}), S.status);
  draw(); muat();
}
async function kirimBukti(id, file, metode, done) {
  if (!file) return;
  const o = S.orders.find((x) => x.id === id); if (!o) return;
  toast('Mengirim bukti…', '', 1500);
  let data; try { data = await compressImage(file); } catch (e) { return toast(e.message, 'bad'); }
  const r = await call('kirimBukti', { id, token: o.token, bukti: data, metode }, { write: true, reqId: 'bk-' + id + '-' + file.size });
  if (!r.success) return toast(r.message || 'Gagal mengirim bukti.', 'bad', 4500);
  S.status[id] = r.data; LS.set('status', S.status);
  toast('Bukti terkirim ✓ Toko akan mengecek.', 'ok', 3500);
  done && done();
}

// ---------------------------------------------------------------- muat menu (tampil dari cache dulu → cepat)
async function loadMenu(force) {
  const cached = LS.get('menu', null);
  if (cached && !S.menu) { S.menu = cached; render(); }
  // pakai permintaan menu yang sudah dimulai sejak awal halaman (lihat toko.html), bila ada
  const early = window.__tokoMenu; window.__tokoMenu = null;
  let r = early ? await Promise.race([early, sleep(25000).then(() => null)]) : null;
  if (!r || !r.success) r = await call('tokoMenu', {});
  if (r.success) {
    const changed = !S.menu || JSON.stringify(S.menu) !== JSON.stringify(r.data);
    S.menu = r.data; LS.set('menu', r.data);
    // keranjang: buang item yang sudah tidak dijual
    const before = S.cart.length; S.cart = S.cart.filter((it) => { const p = S.produk(it.produkId); return p && (!it.paketId || S.paketOf(p.ID).some((b) => b.ID === it.paketId)) && (!it.varianId || S.varianOf(p.ID).some((v) => v.ID === it.varianId)); });
    if (S.cart.length !== before) { S.saveCart(); toast('Sebagian isi keranjang sudah tidak tersedia dan dihapus.', 'bad', 4500); }
    if (changed || force) { if (!Sheet.stack.length) render(); else { renderBar(); syncPay(); } }
  } else if (!S.menu) {
    $('#app').innerHTML = '<div class="boot"><div>' + esc(r.message || 'Menu gagal dimuat.') + '</div><button class="btn pri" onclick="location.reload()">Coba lagi</button></div>';
  }
}

// Simpan tampilan & foto di HP pembeli → kunjungan berikutnya tampil seketika
if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => { navigator.serviceWorker.register('toko-sw.js', { scope: './toko' }).catch(() => {}); });

(function start() {
  if (!window.KESH_CONFIG || !window.KESH_CONFIG.GAS_URL || window.KESH_CONFIG.GAS_URL.indexOf('GANTI_') >= 0) { $('#app').innerHTML = '<div class="boot">Alamat server belum diatur.</div>'; return; }
  loadMenu();
  S.status = Object.assign(LS.get('status', {}), S.status);
  if (Kabar.aktif().length) setTimeout(() => { Kabar.cek(); Kabar.push(); }, 1500);   // pantau pesanan berjalan + daftar notifikasi latar belakang
  if (location.hash === '#pesanan' && S.orders.length) setTimeout(() => openOrders(), 400);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.menu && Date.now() - (S._lastLoad || 0) > 60000) { S._lastLoad = Date.now(); loadMenu(); } });
  S._lastLoad = Date.now();
})();
