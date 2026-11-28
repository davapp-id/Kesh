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
  menu: null, cart: LS.get('cart', []), me: LS.get('me', {}), orders: LS.get('orders', []), status: {}, cat: '',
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

function img(src, alt, cls = '') {
  if (!src) return '<div class="noimg ' + cls + '"><span>' + esc((alt || '?')[0]) + '</span></div>';
  return '<img class="' + cls + '" src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async" onerror="this.outerHTML=\'<div class=&quot;noimg ' + cls + '&quot;><span>' + esc((alt || '?')[0]) + '</span></div>\'">';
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
  closeAll() { const n = this.stack.length; if (n) history.go(-n); }
};
window.addEventListener('popstate', () => { if (Sheet.stack.length) Sheet._pop(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') Sheet.close(); });

// ---------------------------------------------------------------- halaman utama
function render() {
  const t = S.toko, nama = t.Nama_Usaha || 'Teras Visena';
  document.title = 'Pesan Online — ' + nama;
  const cats = S.list('kategori').slice().sort(byUrut).filter((k) => S.visible().some((p) => p.ID_Kategori === k.ID));
  if (!cats.find((k) => k.ID === S.cat)) S.cat = cats[0] ? cats[0].ID : '';
  const myOrders = S.orders.length;
  $('#app').innerHTML =
    '<header class="hero"><div class="hero-in">' +
      '<div class="logo">' + (t.Logo ? '<img src="' + esc(t.Logo) + '" alt="">' : '<span>' + esc(nama[0]) + '</span>') + '</div>' +
      '<div class="hero-t"><h1>' + esc(nama) + '</h1>' + (t.Tagline ? '<p>' + esc(t.Tagline) + '</p>' : '') +
      '<div class="chips">' + (S.open() ? '<span class="chip ok">● Menerima pesanan</span>' : '<span class="chip bad">● Toko online tutup</span>') + (t.Jam_Buka ? '<span class="chip">' + ic('clock', 'ic-s') + esc(t.Jam_Buka) + '</span>' : '') + '</div></div>' +
      '<div class="hero-btns"><a class="hbtn" href="#lokasi" id="golok">' + ic('map') + '<span>Lokasi</span></a>' + (t.No_WA ? '<a class="hbtn" href="' + waHref('Halo ' + nama + ', saya mau tanya…') + '" target="_blank" rel="noopener">' + ic('wa') + '<span>WhatsApp</span></a>' : '') +
      (myOrders ? '<button class="hbtn hl" id="gomy">' + ic('list') + '<span>Pesanan saya</span><b>' + myOrders + '</b></button>' : '') + '</div>' +
    '</div></header>' +
    (!S.open() ? '<div class="wrapx"><div class="note bad">' + ic('info') + '<div><b>Maaf, toko online sedang tutup.</b><br>Silakan lihat menu dulu, atau hubungi kami lewat WhatsApp.</div></div></div>' : '') +
    (t.Online_Info ? '<div class="wrapx"><div class="note">' + ic('info') + '<div>' + esc(t.Online_Info).replace(/\n/g, '<br>') + '</div></div></div>' : '') +
    '<div class="howto wrapx"><div><b>1</b>Pilih menu</div><div><b>2</b>Isi nama & WA</div><div><b>3</b>Ambil / diantar</div></div>' +
    '<nav class="cats" id="cats" aria-label="Kategori"><div class="cats-in">' + cats.map((k) => '<button class="cat' + (k.ID === S.cat ? ' on' : '') + '" data-cat="' + esc(k.ID) + '">' + esc(k.Nama) + '</button>').join('') + '</div></nav>' +
    '<main class="wrapx" id="menu">' + cats.map((k) => '<section class="sec" id="sec-' + esc(k.ID) + '" data-sec="' + esc(k.ID) + '"><h2>' + esc(k.Nama) + '</h2><div class="grid">' +
      S.visible().filter((p) => p.ID_Kategori === k.ID).map(card).join('') + '</div></section>').join('') +
      (!cats.length ? '<div class="empty">Menu belum tersedia. Silakan hubungi kami lewat WhatsApp.</div>' : '') + '</main>' +
    lokasiHtml() +
    '<footer class="foot">' + esc(nama) + (t.Alamat ? ' · ' + esc(t.Alamat) : '') + '<br><span>Pesanan online diproses lewat aplikasi kasir Kesh</span></footer>' +
    '<div class="cartbar" id="cartbar" hidden></div>';
  bindMain();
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
  bar.innerHTML = '<button class="cb" id="cbopen"><span class="cb-ic">' + ic('bag') + '<b>' + n + '</b></span><span class="cb-t"><small>Keranjang</small>' + rp(S.sub()) + '</span><span class="cb-go">Lanjut pesan ›</span></button>';
  $('#cbopen').onclick = () => openCart();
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
    '<div class="sheet-b"><div class="ps-img">' + img(bigImg(p.Foto_URL), p.Nama) + '</div><h2>' + esc(p.Nama) + '</h2>' + (p.Deskripsi ? '<p class="ps-desc">' + esc(p.Deskripsi) + '</p>' : '') + '<div id="pcfg"></div></div>' +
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
    const b = $('#padd', ov); b.disabled = !(okBox && okUc && okVar);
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

// ---------------------------------------------------------------- keranjang
function itemLine(it) { return it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : ''); }
function openCart() {
  const ov = Sheet.open('<div class="sheet-h"><h2>Keranjang</h2><button class="xbtn plain" data-close aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="cbody"></div><div class="sheet-f" id="cfoot"></div>');
  const draw = () => {
    if (!S.cart.length) { $('#cbody', ov).innerHTML = '<div class="empty">' + ic('bag', 'ic-xl') + '<div>Keranjang masih kosong.</div></div>'; $('#cfoot', ov).innerHTML = '<button class="btn big" data-close>Pilih menu</button>'; return; }
    $('#cbody', ov).innerHTML = S.cart.map((it) => '<div class="ci"><div class="ci-img">' + img(it.foto, it.nama) + '</div><div class="ci-b"><b>' + esc(itemLine(it)) + '</b>' +
      (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + (it.opsiText ? '<small>' + esc(it.opsiText) + '</small>' : '') + (it.ucapan ? '<small class="uc">Tulisan: "' + esc(it.ucapan) + '" (' + it.keping + ' keping)</small>' : '') +
      '<div class="ci-f"><div class="step"><button data-dec="' + it.key + '" aria-label="Kurangi">' + ic('minus') + '</button><span>' + it.qty + '</span><button data-inc="' + it.key + '" aria-label="Tambah"' + (it.qty >= 50 ? ' disabled' : '') + '>' + ic('plus') + '</button></div><b class="ci-p">' + rp(it.harga * it.qty) + '</b></div>' +
      '<div class="ci-a">' + (it.paketId || it.varianId || it.opsi.length || it.ucapan ? '<button class="lnk" data-edit="' + it.key + '">' + ic('edit', 'ic-s') + 'Ubah</button>' : '') + '<button class="lnk bad" data-del="' + it.key + '">' + ic('trash', 'ic-s') + 'Hapus</button></div></div></div>').join('') +
      '<button class="btn add-more" data-close>' + ic('plus') + 'Tambah menu lain</button>';
    $('#cfoot', ov).innerHTML = '<div class="sum"><span>Subtotal (' + S.count() + ' item)</span><b>' + rp(S.sub()) + '</b></div><button class="btn pri big" id="cnext">Lanjut isi data pemesan ›</button>';
    $$('[data-inc]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.inc); it.qty = Math.min(50, it.qty + 1); S.saveCart(); draw(); });
    $$('[data-dec]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.dec); it.qty--; if (it.qty <= 0) S.cart = S.cart.filter((x) => x !== it); S.saveCart(); draw(); });
    $$('[data-del]', ov).forEach((b) => b.onclick = () => { S.cart = S.cart.filter((x) => x.key !== b.dataset.del); S.saveCart(); draw(); });
    $$('[data-edit]', ov).forEach((b) => b.onclick = () => { const it = S.cart.find((x) => x.key === b.dataset.edit); Sheet.close(); setTimeout(() => openProduct(S.produk(it.produkId), it), 260); });
    const nx = $('#cnext', ov); if (nx) nx.onclick = () => openCheckout();
  };
  draw();
}

// ---------------------------------------------------------------- isi data & kirim pesanan
function rekeningHtml(total, note) {
  const t = S.toko, rek = String(t.Rekening || '').trim();
  return '<div class="paybox">' + (total ? '<div class="pay-tot"><small>Jumlah yang ditransfer</small><b>' + rp(total) + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</div>' : (note ? '<p class="hint">' + note + '</p>' : '')) +
    (rek ? '<div class="rek"><div class="rek-t">' + esc(rek).replace(/\n/g, '<br>') + '</div><button class="btn sm" type="button" data-copy="' + esc((rek.match(/\d[\d\s-]{6,}\d/) || [rek])[0].replace(/[\s-]/g, '')) + '">' + ic('copy', 'ic-s') + 'Salin no. rekening</button></div>' : '') +
    (t.QRIS_URL ? '<div class="qris"><img src="' + esc(bigImg(t.QRIS_URL)) + '" alt="QRIS ' + esc(t.Nama_Usaha) + '"><a class="btn sm" href="' + esc(bigImg(t.QRIS_URL)) + '" target="_blank" rel="noopener" download>Buka / simpan QRIS</a></div>' : '') +
    (!rek && !t.QRIS_URL ? '<p class="hint">Nomor rekening/QRIS akan dikirim toko lewat WhatsApp.</p>' : '') + '</div>';
}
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
  const t = S.toko, me = S.me;
  const canAntar = t.Online_Antar !== 'N', canTempat = t.Online_Bayar_Tempat !== 'N', canTf = t.Online_Transfer !== 'N';
  const st = { cara: canAntar && me.cara === 'Antar' ? 'Antar' : 'Ambil', bayar: canTempat ? 'Di Tempat' : 'Transfer', bukti: '', sending: false, reqId: uuid() };
  const ov = Sheet.open('<div class="sheet-h"><button class="xbtn plain" data-close aria-label="Kembali">' + ic('back') + '</button><h2>Data pemesan</h2></div><form class="sheet-b" id="cof" novalidate></form><div class="sheet-f" id="cofoot"></div>');
  const draw = () => {
    const f = $('#cof', ov), keep = {};
    $$('input,textarea', f).forEach((el) => { if (el.id) keep[el.id] = el.value; });
    const antar = st.cara === 'Antar', tf = st.bayar !== 'Di Tempat';
    f.innerHTML =
      '<label class="fl" for="onama">Nama kamu</label><input class="in" id="onama" maxlength="40" autocomplete="name" placeholder="Contoh: Rina" value="' + esc(keep.onama ?? me.nama ?? '') + '">' +
      '<label class="fl" for="owa">Nomor WhatsApp</label><input class="in" id="owa" type="tel" inputmode="tel" autocomplete="tel" placeholder="Contoh: 0812 3456 7890" value="' + esc(keep.owa ?? me.wa ?? '') + '"><p class="hint">Toko akan mengabari pesananmu lewat nomor ini.</p>' +
      '<div class="fl">Mau diambil atau diantar?</div><div class="choice">' +
        '<button type="button" class="ch' + (!antar ? ' on' : '') + '" data-cara="Ambil">' + ic('store', 'ic-l') + '<b>Ambil di toko</b><small>Tanpa ongkir</small></button>' +
        (canAntar ? '<button type="button" class="ch' + (antar ? ' on' : '') + '" data-cara="Antar">' + ic('antar', 'ic-l') + '<b>Diantar</b><small>Ongkir dari toko</small></button>' : '') + '</div>' +
      (antar ? '<label class="fl" for="oalamat">Alamat lengkap</label><textarea class="in" id="oalamat" rows="3" placeholder="Nama jalan, nomor rumah, RT, patokan (mis. depan masjid)">' + esc(keep.oalamat ?? me.alamat ?? '') + '</textarea>' +
        '<button type="button" class="btn sm" id="ogeo">' + ic('pin', 'ic-s') + 'Tambahkan titik lokasi saya</button>' +
        '<div class="note sm">' + ic('info') + '<div>' + esc(t.Ongkir_Info || 'Ongkir dihitung toko sesuai jarak, lalu dikabari lewat WhatsApp sebelum pesanan dibuat.') + (t.Area_Antar ? '<br><b>Area antar:</b> ' + esc(t.Area_Antar) : '') + '</div></div>' : '') +
      '<div class="fl">Bayar pakai apa?</div><div class="choice">' +
        (canTempat ? '<button type="button" class="ch' + (!tf ? ' on' : '') + '" data-bayar="Di Tempat">' + ic('cash', 'ic-l') + '<b>' + (antar ? 'Bayar saat diterima' : 'Bayar di toko') + '</b><small>Tunai / QRIS di tempat</small></button>' : '') +
        (canTf ? '<button type="button" class="ch' + (tf ? ' on' : '') + '" data-bayar="Transfer">' + ic('qr', 'ic-l') + '<b>Transfer / QRIS</b><small>Bayar dulu, kirim bukti</small></button>' : '') + '</div>' +
      (tf ? rekeningHtml(antar ? 0 : S.sub(), antar ? 'Transfer setelah toko mengabari ongkir. Bukti bisa dikirim nanti dari halaman "Pesanan saya".' : '') +
        (!antar ? '<label class="upl">' + ic('upload') + '<span>' + (st.bukti ? '✓ Bukti terpilih — ketuk untuk ganti' : 'Unggah bukti transfer <small>(bisa juga nanti)</small>') + '</span><input type="file" accept="image/*" id="obukti" hidden></label>' + (st.bukti ? '<img class="bukti-pv" src="' + st.bukti + '" alt="Bukti transfer">' : '') : '') : '') +
      '<label class="fl" for="ocat">Catatan untuk toko <small>(opsional)</small></label><textarea class="in" id="ocat" rows="2" maxlength="300" placeholder="Contoh: diambil jam 4 sore, donat jangan ditumpuk">' + esc(keep.ocat ?? '') + '</textarea>' +
      '<input type="text" id="ohp" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">' +
      '<div class="review"><div class="fl">Ringkasan pesanan</div>' + S.cart.map((it) => '<div class="rv"><span>' + it.qty + '× ' + esc(itemLine(it)) + (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + '</span><b>' + rp(it.harga * it.qty) + '</b></div>').join('') +
      (antar ? '<div class="rv mut"><span>Ongkir</span><span>dikabari toko</span></div>' : '') + '<div class="rv tot"><span>Total' + (antar ? ' (belum ongkir)' : '') + '</span><b>' + rp(S.sub()) + '</b></div></div>';
    $('#cofoot', ov).innerHTML = '<button class="btn pri big" id="osend"' + (st.sending ? ' disabled' : '') + '>' + (st.sending ? '<span class="spin"></span>Mengirim pesanan…' : 'Kirim pesanan · ' + rp(S.sub())) + '</button><p class="hint c">Dengan menekan tombol ini, pesananmu dikirim ke ' + esc(t.Nama_Usaha || 'toko') + '.</p>';
    bindF();
  };
  const bindF = () => {
    $$('[data-cara]', ov).forEach((b) => b.onclick = () => { st.cara = b.dataset.cara; draw(); });
    $$('[data-bayar]', ov).forEach((b) => b.onclick = () => { st.bayar = b.dataset.bayar; draw(); });
    bindCopy(ov);
    const g = $('#ogeo', ov); if (g) g.onclick = () => {
      if (!navigator.geolocation) return toast('HP ini tidak bisa membagikan lokasi.', 'bad');
      g.disabled = true; g.innerHTML = '<span class="spin dark"></span>Mencari lokasi…';
      navigator.geolocation.getCurrentPosition((pos) => {
        const a = $('#oalamat', ov), link = 'https://maps.google.com/?q=' + pos.coords.latitude.toFixed(6) + ',' + pos.coords.longitude.toFixed(6);
        a.value = (a.value.replace(/\n?Titik lokasi: \S+/g, '').trim() + '\nTitik lokasi: ' + link).trim();
        g.disabled = false; g.innerHTML = ic('check', 'ic-s') + 'Titik lokasi ditambahkan'; toast('Titik lokasi ditambahkan ✓', 'ok');
      }, () => { g.disabled = false; g.innerHTML = ic('pin', 'ic-s') + 'Tambahkan titik lokasi saya'; toast('Lokasi tidak didapat. Izinkan akses lokasi, atau tulis alamat saja.', 'bad', 4000); }, { enableHighAccuracy: true, timeout: 15000 });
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
    if (st.cara === 'Antar' && alamat.length < 8) return err('oalamat', 'Tulis alamat pengantaran dengan lengkap.');
    S.me = { nama, wa, alamat: alamat || S.me.alamat || '', cara: st.cara }; LS.set('me', S.me);
    st.sending = true; draw();
    const r = await call('pesanOnline', {
      nama, wa, cara: st.cara, alamat, catatan, bayar: st.bayar === 'Di Tempat' ? 'Di Tempat' : 'Transfer', bukti: st.bayar !== 'Di Tempat' ? st.bukti : '', hp: ($('#ohp', ov) || {}).value || '',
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
    Sheet.closeAll();
    setTimeout(() => { render(); openOrders(r.data.id); }, 300);
  };
  draw();
}

// ---------------------------------------------------------------- pesanan saya (status)
const STEPS = [['Baru', 'Dikirim'], ['Diterima', 'Disiapkan'], ['Siap', 'Siap'], ['Selesai', 'Selesai']];
function statusText(o) {
  const antar = o.cara === 'Antar';
  return {
    Baru: ['Menunggu konfirmasi toko', 'Pesananmu sudah masuk. Toko akan mengecek dan mengabari lewat WhatsApp' + (antar ? ' beserta ongkirnya.' : '.')],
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
  const perluBayar = aktif && o.statusBayar === 'Belum' && tf && !(o.cara === 'Antar' && o.status === 'Baru');
  let pay = '';
  if (o.statusBayar === 'Lunas') pay = '<div class="note ok sm">' + ic('check') + '<div>Pembayaran sudah diterima toko.</div></div>';
  else if (o.statusBayar === 'Menunggu Cek') pay = '<div class="note sm">' + ic('info') + '<div>Bukti bayar terkirim, sedang dicek toko.</div></div>';
  else if (!tf) pay = aktif ? '<div class="note sm">' + ic('cash') + '<div>' + (o.cara === 'Antar' ? 'Bayar saat pesanan diterima' : 'Bayar di toko saat mengambil') + ': <b>' + rp(o.total) + '</b>' + (o.cara === 'Antar' && o.status === 'Baru' ? ' + ongkir' : '') + '</div></div>' + (S.toko.Online_Transfer !== 'N' && !(o.cara === 'Antar' && o.status === 'Baru') ? '<button class="lnk" data-paynow="' + esc(o.id) + '">Mau bayar transfer/QRIS sekarang?</button>' : '') : '';
  else if (aktif && o.cara === 'Antar' && o.status === 'Baru') pay = '<div class="note sm">' + ic('info') + '<div>Tunggu toko mengabari ongkir, lalu transfer total pesanan.</div></div>';
  return '<div class="oc' + (gagal ? ' fail' : '') + '"><div class="oc-h"><div><small>Kode pesanan</small><b>' + esc(o.id) + '</b></div><span class="oc-time">' + new Date(o.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
    (gagal ? '' : '<ol class="track">' + STEPS.map((s, i) => '<li class="' + (i < idx ? 'done' : i === idx ? 'now' : '') + '"><span>' + (i < idx ? ic('check', 'ic-s') : i + 1) + '</span>' + (s[0] === 'Siap' && o.cara === 'Antar' ? 'Diantar' : s[1]) + '</li>').join('') + '</ol>') +
    '<div class="oc-st"><b>' + judul + '</b><p>' + ket + '</p>' + (o.catatanToko ? '<p class="oc-msg">💬 ' + esc(o.catatanToko) + '</p>' : '') + '</div>' + pay +
    (perluBayar ? rekeningHtml(o.total) + '<label class="upl">' + ic('upload') + '<span>Kirim bukti transfer</span><input type="file" accept="image/*" data-bukti="' + esc(o.id) + '" hidden></label>' : '') +
    '<details class="oc-items"><summary>' + o.items.reduce((s, x) => s + num(x.qty), 0) + ' item · ' + (o.cara === 'Antar' ? 'Diantar' : 'Ambil di toko') + '</summary>' + o.items.map((it) => '<div class="rv"><span>' + it.qty + '× ' + esc(itemLine(it)) + (it.toppingText ? '<small>' + esc(it.toppingText) + '</small>' : '') + (it.ucapan ? '<small>Tulisan: "' + esc(it.ucapan) + '"</small>' : '') + '</span><b>' + rp(it.subtotal) + '</b></div>').join('') + '</details>' +
    '<div class="rv"><span>Subtotal</span><span>' + rp(o.subtotal) + '</span></div>' + (o.cara === 'Antar' ? '<div class="rv"><span>Ongkir</span><span>' + (o.status === 'Baru' ? 'menunggu toko' : rp(o.ongkir)) + '</span></div>' : '') + '<div class="rv tot"><span>Total</span><b>' + rp(o.total) + '</b></div>' +
    (S.toko.No_WA ? '<a class="btn wa" href="' + waHref('Halo ' + (S.toko.Nama_Usaha || '') + ', saya ' + (o.nama || '') + ' dengan pesanan ' + o.id + '. ') + '" target="_blank" rel="noopener">' + ic('wa') + 'Chat toko soal pesanan ini</a>' : '') + '</div>';
}
let pollT = null;
function openOrders(focusId) {
  const ov = Sheet.open('<div class="sheet-h"><h2>Pesanan saya</h2><button class="xbtn plain" data-close aria-label="Tutup">' + ic('x') + '</button></div><div class="sheet-b" id="obody"></div>', { cls: 'tall', onClose: () => clearTimeout(pollT) });
  const draw = () => {
    const list = S.orders.map((x) => S.status[x.id]).filter(Boolean);
    const body = $('#obody', ov); if (!body) return;
    const openD = {}; $$('details[open]', body).forEach((d) => { openD[d.closest('.oc').querySelector('.oc-h b').textContent] = 1; });
    body.innerHTML = (focusId ? '<div class="note ok">' + ic('check') + '<div><b>Pesanan terkirim!</b> Simpan kode pesananmu. Halaman ini otomatis menampilkan kabar terbaru dari toko.</div></div>' : '') +
      (list.length ? list.map((o) => orderCard(o)).join('') : '<div class="empty"><span class="spin dark"></span><div>Memuat pesanan…</div></div>');
    $$('details', body).forEach((d) => { if (openD[d.closest('.oc').querySelector('.oc-h b').textContent]) d.open = true; });
    bindCopy(body);
    $$('[data-bukti]', body).forEach((inp) => inp.onchange = () => kirimBukti(inp.dataset.bukti, inp.files[0], 'Transfer', draw));
    $$('[data-paynow]', body).forEach((b) => b.onclick = () => { const o = S.status[b.dataset.paynow]; S.status[o.id] = Object.assign({}, o, { bayar: 'Transfer' }); draw(); });
  };
  const poll = async () => {
    clearTimeout(pollT);
    if (!S.orders.length) return;
    if (document.visibilityState === 'visible') {
      const r = await call('cekPesanan', { list: S.orders.slice(0, 8).map((o) => ({ id: o.id, token: o.token })) }, { tries: 1 });
      if (r.success) {
        r.data.forEach((o) => { const old = S.status[o.id]; if (old && old.bayar === 'Transfer' && o.bayar === 'Di Tempat' && o.statusBayar === 'Belum') o.bayar = 'Transfer'; if (old && old.status !== o.status && !focusId) toast('Pesanan ' + o.id + ': ' + statusText(o)[0], 'ok', 4000); S.status[o.id] = o; });
        // pesanan lama yang sudah selesai > 3 hari dibuang dari daftar
        const keep = new Set(r.data.map((o) => o.id));
        S.orders = S.orders.filter((x) => keep.has(x.id) && !(['Selesai', 'Ditolak', 'Dibatalkan'].includes(S.status[x.id].status) && Date.now() - x.at > 3 * 864e5));
        LS.set('orders', S.orders); LS.set('status', S.status); focusId = null; draw();
      }
    }
    if (Sheet.stack.some((s) => s.ov === ov)) pollT = setTimeout(poll, 20000);
  };
  S.status = Object.assign(LS.get('status', {}), S.status);
  draw(); poll();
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
  const r = await call('tokoMenu', {});
  if (r.success) {
    const changed = !S.menu || JSON.stringify(S.menu) !== JSON.stringify(r.data);
    S.menu = r.data; LS.set('menu', r.data);
    // keranjang: buang item yang sudah tidak dijual
    const before = S.cart.length; S.cart = S.cart.filter((it) => { const p = S.produk(it.produkId); return p && (!it.paketId || S.paketOf(p.ID).some((b) => b.ID === it.paketId)) && (!it.varianId || S.varianOf(p.ID).some((v) => v.ID === it.varianId)); });
    if (S.cart.length !== before) { S.saveCart(); toast('Sebagian isi keranjang sudah tidak tersedia dan dihapus.', 'bad', 4500); }
    if (changed || force) { if (!Sheet.stack.length) render(); else renderBar(); }
  } else if (!S.menu) {
    $('#app').innerHTML = '<div class="boot"><div>' + esc(r.message || 'Menu gagal dimuat.') + '</div><button class="btn pri" onclick="location.reload()">Coba lagi</button></div>';
  }
}

(function start() {
  if (!window.KESH_CONFIG || !window.KESH_CONFIG.GAS_URL || window.KESH_CONFIG.GAS_URL.indexOf('GANTI_') >= 0) { $('#app').innerHTML = '<div class="boot">Alamat server belum diatur.</div>'; return; }
  loadMenu();
  if (location.hash === '#pesanan' && S.orders.length) setTimeout(() => openOrders(), 400);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.menu && Date.now() - (S._lastLoad || 0) > 300000) { S._lastLoad = Date.now(); loadMenu(); } });
  S._lastLoad = Date.now();
})();
