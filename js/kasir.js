/* =========================================================================
   Kesh — halaman Kasir (POS) & Riwayat
   Transaksi disimpan dulu di perangkat (IndexedDB), lalu dikirim otomatis.
   ========================================================================= */
'use strict';

// ---------------------------------------------------------------- keranjang
const Cart = {
  items: [], kode: '', manual: null,     // manual = {tipe:'Rp'|'%', nilai, oleh}
  key() { return 'kesh:cart:' + (App.user ? App.user.username : ''); },
  load() { try { const c = JSON.parse(localStorage.getItem(this.key()) || 'null'); if (c) { this.items = c.items || []; this.kode = c.kode || ''; this.manual = c.manual || null; } } catch (e) {} },
  save() { localStorage.setItem(this.key(), JSON.stringify({ items: this.items, kode: this.kode, manual: this.manual })); Kasir.renderCart(); },
  clear() { this.items = []; this.kode = ''; this.manual = null; this.save(); },
  add(it) {
    it.key = it.key || uuid();
    const same = this.items.find((x) => x.sig === it.sig && it.sig);
    if (same) { same.qty += it.qty; same.subtotal = same.qty * same.harga; } else this.items.push(it);
    this.save();
  },
  replace(key, it) { const i = this.items.findIndex((x) => x.key === key); if (i >= 0) { it.key = key; this.items[i] = it; } this.save(); },
  setQty(key, q) { const it = this.items.find((x) => x.key === key); if (!it) return; if (q <= 0) this.items = this.items.filter((x) => x.key !== key); else { it.qty = q; it.subtotal = q * it.harga; } this.save(); },
  count() { return this.items.reduce((s, x) => s + x.qty, 0); },
  subtotal() { return this.items.reduce((s, x) => s + x.subtotal, 0); },
  totals() {
    const sub = this.subtotal();
    const best = Promo.best(this.items, sub, this.kode);
    const after = sub - (best ? best.diskon : 0);
    let man = 0;
    if (this.manual) man = this.manual.tipe === '%' ? Math.round(after * Math.min(100, num(this.manual.nilai)) / 100) : Math.min(after, num(this.manual.nilai));
    const diskon = Math.round((best ? best.diskon : 0) + man);
    const nama = [best ? best.promo.Nama : '', man ? 'Diskon manual' : ''].filter(Boolean).join(' + ');
    return { sub, best, man, diskon, nama, total: Math.max(0, sub - diskon) };
  }
};

// ---------------------------------------------------------------- mesin promo
const Promo = {
  active(p, sub, kode) {
    if (String(p.Status) === 'Nonaktif') return false;
    if (p.Kode && String(p.Kode).trim().toUpperCase() !== String(kode || '').trim().toUpperCase()) return false;
    const now = new Date(), today = ymd(now), hm = fmtJam(now);
    const d = (v) => (v ? ymd(v) : '');
    if (p.Mulai && today < d(p.Mulai)) return false;
    if (p.Selesai && today > d(p.Selesai)) return false;
    const jm = String(p.Jam_Mulai || '').slice(0, 5), js = String(p.Jam_Selesai || '').slice(0, 5);
    if (jm && hm < jm) return false;
    if (js && hm > js) return false;
    if (num(p.Min_Belanja) > 0 && sub < num(p.Min_Belanja)) return false;
    if (num(p.Kuota) > 0 && num(p.Terpakai) >= num(p.Kuota)) return false;
    return true;
  },
  target(p, items) {
    const t = p.Target || 'Semua', id = String(p.ID_Target || '');
    return items.filter((it) => t === 'Semua' || (t === 'Kategori' && it.kategoriId === id) || (t === 'Produk' && it.produkId === id) || (t === 'Paket' && it.paketId === id));
  },
  discount(p, items) {
    const tg = this.target(p, items); if (!tg.length) return 0;
    const tsub = tg.reduce((s, x) => s + x.subtotal, 0);
    switch (p.Jenis) {
      case 'Persen': return Math.round(tsub * Math.min(100, num(p.Nilai)) / 100);
      case 'Nominal': return Math.min(tsub, num(p.Nilai));
      case 'BeliXGratisY': {
        const x = num(p.Beli_X), y = num(p.Gratis_Y); if (!(x > 0 && y > 0)) return 0;
        const units = tg.reduce((s, it) => s + it.qty, 0), free = Math.floor(units / (x + y)) * y;
        return free * Math.min(...tg.map((it) => it.harga));
      }
      case 'Harga_Paket': return tg.reduce((s, it) => s + Math.max(0, it.harga - num(p.Nilai)) * it.qty, 0);
      default: return 0;
    }
  },
  best(items, sub, kode) {
    let best = null;
    M.list('promo').forEach((p) => {
      if (!this.active(p, sub, kode)) return;
      const dsk = Math.min(sub, this.discount(p, items));
      if (dsk > 0 && (!best || dsk > best.diskon)) best = { promo: p, diskon: dsk };
    });
    return best;
  }
};

// ---------------------------------------------------------------- foto topping (cadangan: bulatan warna)
function topImg(t, cls = 'swatch') {
  if (t.Foto_URL) return '<span class="' + cls + ' has-img"><img src="' + esc(t.Foto_URL) + '" alt="" loading="lazy" onerror="this.parentNode.classList.remove(\'has-img\');this.parentNode.style.background=\'' + esc(t.Warna || '#C8924A') + '\';this.remove()"></span>';
  return '<span class="' + cls + '" style="background:' + esc(t.Warna || '#C8924A') + '"></span>';
}

// ---------------------------------------------------------------- foto produk
function prodImg(p) {
  if (p.Foto_URL) return '<img src="' + esc(p.Foto_URL) + '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ini\',textContent:\'' + esc((p.Nama || '?')[0]) + '\'}))">';
  return '<span class="ini">' + esc((p.Nama || '?')[0]) + '</span>';
}

// ---------------------------------------------------------------- halaman Kasir
const Kasir = {
  cat: '', q: '',
  template() {
    return '<div class="pos"><div>' +
      '<div class="pos-tools"><label class="search">' + icon('search') + '<input class="input" id="kq" type="search" placeholder="Cari produk…" aria-label="Cari produk"></label><span class="hide-m muted small" id="kdate"></span></div>' +
      '<div class="pills" id="kcats" role="tablist"></div>' +
      '<div id="kmenuwarn"></div>' +
      '<div class="prod-grid" id="kgrid"></div></div>' +
      '<aside class="card cart-panel" id="kcart" aria-label="Pesanan"></aside></div>' +
      '<div class="cartbar" id="kbar" hidden><div class="grow" id="kbarinfo"></div><button class="btn btn-sm" id="kbarlihat">Lihat</button><button class="btn" id="kbarpay">Bayar</button></div>';
  },
  init(el) {
    $('#kq', el).addEventListener('input', debounce((e) => { this.q = e.target.value.trim().toLowerCase(); this.renderGrid(); }, 200));
    $('#kbarpay', el).onclick = () => this.pay();
    $('#kbarlihat', el).onclick = () => this.openCartSheet();
    $('#kbarinfo', el).onclick = () => this.openCartSheet();
    Cart.load();
  },
  show() { $('#kdate').textContent = fmtTglPanjang(new Date()); this.renderCats(); this.renderGrid(); this.renderCart(); this.renderMenuWarn(); },
  renderMenuWarn() {
    const el = $('#kmenuwarn'); if (!el) return;
    const age = App.menuAt ? (Date.now() - App.menuAt) / 864e5 : 0;
    el.innerHTML = age > 3 ? '<div class="notice" style="margin-top:10px">' + icon('warn') + '<div>Data menu terakhir diperbarui ' + Math.floor(age) + ' hari lalu. Sambungkan ke internet agar harga & promo terbaru masuk.</div></div>' : '';
  },
  renderCats() {
    const cats = M.kategori().filter((k) => M.list('produk').some((p) => p.ID_Kategori === k.ID));
    if (!cats.find((k) => k.ID === this.cat)) this.cat = cats[0] ? cats[0].ID : '';
    $('#kcats').innerHTML = cats.map((k) => '<button class="pill' + (k.ID === this.cat ? ' active' : '') + '" role="tab" aria-selected="' + (k.ID === this.cat) + '" data-cat="' + esc(k.ID) + '">' + esc(k.Nama) + '</button>').join('');
    $$('#kcats [data-cat]').forEach((b) => b.onclick = () => { this.cat = b.dataset.cat; $('#kq').value = ''; this.q = ''; this.renderCats(); this.renderGrid(); });
  },
  renderGrid() {
    const g = $('#kgrid'); if (!g) return;
    if (!App.menu) { g.innerHTML = Array(8).fill('<div class="prod"><div class="ph skel"></div><div class="skel" style="height:14px;margin:4px"></div><div class="skel" style="height:14px;width:50%;margin:4px"></div></div>').join(''); return; }
    let list = M.list('produk').slice().sort((a, b) => num(a.Urutan) - num(b.Urutan));
    list = this.q ? list.filter((p) => String(p.Nama).toLowerCase().includes(this.q)) : list.filter((p) => p.ID_Kategori === this.cat);
    if (!list.length) { g.innerHTML = '<div class="empty" style="grid-column:1/-1">' + icon('search') + '<div>Produk tidak ditemukan.</div></div>'; return; }
    g.innerHTML = list.map((p) => {
      const harga = M.hargaMulai(p), mulai = p.Tipe_Jual === 'Box' || (p.Tipe_Jual === 'Varian' && M.varianOf(p.ID).length > 1);
      const tag = p.Tipe_Jual === 'Box' ? '<span class="tag">' + (p.Pakai_Topping === 'Y' ? 'Pilih topping' : 'Pilih isi') + '</span>' : (p.Tipe_Jual === 'Varian' ? '<span class="tag">Pilih varian</span>' : '');
      const habis = (p.Tipe_Jual === 'Box' && !M.paketOf(p.ID).length) || (p.Tipe_Jual === 'Varian' && !M.varianOf(p.ID).length);
      return '<button class="prod' + (habis ? ' off' : '') + '" data-p="' + esc(p.ID) + '"><div class="ph">' + prodImg(p) + '</div>' + tag + '<div class="nm">' + esc(p.Nama) + '</div><div class="pr">' + (mulai ? '<span class="muted small" style="font-weight:500">mulai </span>' : '') + rp(harga) + '</div></button>';
    }).join('');
    $$('[data-p]', g).forEach((b) => b.onclick = () => this.pick(M.produk(b.dataset.p)));
  },
  pick(p) {
    if (!p) return;
    if (p.Tipe_Jual === 'Box') return BoxDialog.open(p);
    if (p.Tipe_Jual === 'Varian' || p.Pakai_Opsi === 'Y' || p.Pakai_Ucapan === 'Y') return ItemDialog.open(p);
    Cart.add({ sig: 'S|' + p.ID, produkId: p.ID, nama: p.Nama, kategoriId: p.ID_Kategori, tipe: 'Satuan', harga: num(p.Harga_Jual), qty: 1, subtotal: num(p.Harga_Jual) });
    toast(p.Nama + ' ditambahkan', 'ok', 1200);
  },
  cartBody() {
    if (!Cart.items.length) return '<div class="empty">' + icon('kasir') + '<div>Belum ada pesanan.<br><span class="small">Ketuk produk untuk menambahkan.</span></div></div>';
    return Cart.items.map((it) => {
      const title = it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : '');
      const editable = it.tipe !== 'Satuan';
      return '<div class="cart-item"><div class="ln"><div class="grow"><b>' + esc(title) + '</b>' +
        (it.toppingText ? '<div class="sub">' + esc(it.toppingText) + '</div>' : '') + (it.opsiText ? '<div class="sub">' + esc(it.opsiText) + '</div>' : '') +
        (it.ucapan ? '<span class="ucap">Ucapan: ' + esc(it.ucapan) + ' (' + it.keping + ' keping)</span>' : '') + '</div><b class="num">' + rp(it.subtotal) + '</b></div>' +
        '<div class="row between" style="margin-top:8px"><div class="step" role="group" aria-label="Jumlah"><button data-dec="' + it.key + '" aria-label="Kurangi">' + icon('minus', 'ico-sm') + '</button><span>' + it.qty + '</span><button data-inc="' + it.key + '" aria-label="Tambah">' + icon('plus', 'ico-sm') + '</button></div>' +
        '<div>' + (editable ? '<button class="icon-btn" data-edit="' + it.key + '" aria-label="Ubah">' + icon('edit', 'ico-sm') + '</button>' : '') + '<button class="icon-btn" data-del="' + it.key + '" aria-label="Hapus">' + icon('trash', 'ico-sm') + '</button></div></div></div>';
    }).join('');
  },
  cartFoot() {
    const t = Cart.totals();
    return (t.best ? '<div class="promo-row">' + icon('promo', 'ico-sm') + '<span class="grow">' + esc(t.best.promo.Nama) + '</span><span>−' + rp(t.best.diskon) + '</span></div>' : '') +
      '<div class="row between" style="margin-top:6px"><button class="linkbtn" data-kode>' + (Cart.kode ? 'Kode: ' + esc(Cart.kode) + ' (ubah)' : 'Masukkan kode promo') + '</button>' +
      '<button class="linkbtn" data-manual>' + (Cart.manual ? 'Diskon manual: ' + (Cart.manual.tipe === '%' ? Cart.manual.nilai + '%' : rp(Cart.manual.nilai)) + ' ✕' : 'Diskon manual') + '</button></div>' +
      '<div class="sumline"><span>Subtotal</span><span class="num">' + rp(t.sub) + '</span></div>' +
      (t.diskon ? '<div class="sumline" style="color:var(--ok)"><span>Diskon</span><span class="num">−' + rp(t.diskon) + '</span></div>' : '') +
      '<div class="totline"><span class="l">TOTAL</span><span class="v num">' + rp(t.total) + '</span></div>' +
      '<button class="btn btn-primary btn-lg btn-block" data-pay ' + (Cart.items.length ? '' : 'disabled') + '>Bayar ' + rp(t.total) + '</button>';
  },
  bindCart(root) {
    $$('[data-inc]', root).forEach((b) => b.onclick = () => { const it = Cart.items.find((x) => x.key === b.dataset.inc); Cart.setQty(it.key, it.qty + 1); });
    $$('[data-dec]', root).forEach((b) => b.onclick = () => { const it = Cart.items.find((x) => x.key === b.dataset.dec); Cart.setQty(it.key, it.qty - 1); });
    $$('[data-del]', root).forEach((b) => b.onclick = () => Cart.setQty(b.dataset.del, 0));
    $$('[data-edit]', root).forEach((b) => b.onclick = () => { const it = Cart.items.find((x) => x.key === b.dataset.edit); const p = M.produk(it.produkId); if (!p) return toast('Produk sudah tidak ada di menu.', 'warn'); if (it.tipe === 'Box') BoxDialog.open(p, it); else ItemDialog.open(p, it); });
    $$('[data-kode]', root).forEach((b) => b.onclick = async () => { const v = await Modal.prompt('Kode promo', 'Ketik kode promo', { value: Cart.kode, ok: 'Pakai' }); if (v === null) return; Cart.kode = v.toUpperCase(); Cart.save(); if (v && !Cart.totals().best) toast('Kode promo tidak berlaku untuk pesanan ini.', 'warn'); });
    $$('[data-manual]', root).forEach((b) => b.onclick = () => this.manualDiscount());
    $$('[data-pay]', root).forEach((b) => b.onclick = () => this.pay());
    $$('[data-clear]', root).forEach((b) => b.onclick = async () => { if (Cart.items.length && await Modal.confirm('Kosongkan pesanan?', 'Semua item di keranjang akan dihapus.', { ok: 'Kosongkan', danger: true })) Cart.clear(); });
  },
  renderCart() {
    const el = $('#kcart'); if (!el) return;
    el.innerHTML = '<div class="cart-head"><div><h3>Pesanan</h3><div class="muted small">' + Cart.count() + ' item</div></div><button class="linkbtn" data-clear style="color:var(--bad)">Kosongkan</button></div>' +
      '<div class="cart-list">' + this.cartBody() + '</div><div class="cart-foot">' + this.cartFoot() + '</div>';
    this.bindCart(el);
    const t = Cart.totals(), bar = $('#kbar');
    bar.hidden = !Cart.items.length;
    $('#kbarinfo').innerHTML = '<b>' + Cart.count() + ' item</b> · ' + rp(t.total);
    if (this._sheet && this._sheet.isConnected) { $('.modal-body', this._sheet).innerHTML = this.cartBody(); $('.modal-foot', this._sheet).innerHTML = '<div style="width:100%">' + this.cartFoot() + '</div>'; this.bindCart(this._sheet); if (!Cart.items.length) this._sheet.close(); }
  },
  openCartSheet() {
    this._sheet = Modal.open({ title: 'Pesanan', body: this.cartBody(), foot: '<div style="width:100%">' + this.cartFoot() + '</div>' });
    this.bindCart(this._sheet);
  },
  async manualDiscount() {
    if (Cart.manual) { Cart.manual = null; Cart.save(); return; }
    const oleh = App.isOwner ? App.user.username : await ownerPinCheck();
    if (!oleh) return;
    const m = Modal.open({ title: 'Diskon manual', body: '<div class="seg" id="mt" style="grid-template-columns:1fr 1fr"><button class="on" data-t="Rp">Rupiah</button><button data-t="%">Persen</button></div><div class="field" style="margin-top:12px"><label for="mv">Nilai diskon</label><input class="input" id="mv" type="number" inputmode="numeric" min="0" autofocus></div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" id="mok">Pakai diskon</button>' });
    let tipe = 'Rp';
    $$('#mt button', m).forEach((b) => b.onclick = () => { tipe = b.dataset.t; $$('#mt button', m).forEach((x) => x.classList.toggle('on', x === b)); });
    $('#mok', m).onclick = () => { const v = num($('#mv', m).value); if (v <= 0) return toast('Isi nilai diskon.', 'warn'); Cart.manual = { tipe, nilai: v, oleh }; Cart.save(); m.close(); };
  },
  pay() { if (!Cart.items.length) return; if (this._sheet && this._sheet.isConnected) this._sheet.close(); PayDialog.open(); }
};

// PIN Owner: dicek di perangkat bila Owner pernah masuk di sini, selain itu ke server
async function ownerPinCheck() {
  const pin = await Modal.pin('PIN Owner', 'Diskon manual butuh persetujuan Owner.', async (p) => {
    const accts = (await DB.get('accounts')) || {};
    for (const u of Object.values(accts)) if (u.role === 'owner' && u.verifier === await sha256(u.salt + ':' + p)) return true;
    if (navigator.onLine === false) return 'PIN tidak cocok dengan Owner yang pernah masuk di perangkat ini.';
    const r = await api('cekPinOwner', { pin: p });
    return r.success ? true : (r.message || 'PIN salah.');
  });
  return pin ? 'owner' : null;
}

// ---------------------------------------------------------------- dialog Box + topping + ucapan
const BoxDialog = {
  open(p, edit) {
    const pakets = M.paketOf(p.ID), add = M.addonUcapan();
    // Isi box: topping (donat) ATAU produk satuan di kategori yang sama (mis. roti box isi sama/campur)
    const pakeTopping = p.Pakai_Topping === 'Y';
    const tops = pakeTopping
      ? M.toppings().map((t) => ({ ID: t.ID, Nama: t.Nama, img: topImg(t) }))
      : M.list('produk').filter((x) => x.ID_Kategori === p.ID_Kategori && x.Tipe_Jual === 'Satuan' && x.ID !== p.ID).sort((a, b) => num(a.Urutan) - num(b.Urutan))
        .map((x) => ({ ID: x.ID, Nama: x.Nama, img: '<span class="swatch has-img">' + prodImg(x) + '</span>' }));
    const labelIsi = pakeTopping ? 'topping' : 'isi';
    const st = {
      paket: edit ? pakets.find((b) => b.ID === edit.paketId) || pakets[0] : (pakets.length === 1 ? pakets[0] : null),   // pilih isi box dulu
      top: edit ? Object.assign({}, pakeTopping ? edit.topping : edit.isiProduk) : {},
      ucapanOn: !!(edit && edit.ucapan), ucapan: edit ? edit.ucapan || '' : '', keping: edit ? edit.keping || 1 : 1, kepingManual: !!edit, qty: edit ? edit.qty : 1
    };
    const isi = () => num(st.paket ? st.paket.Isi : 0);
    const filled = () => Object.values(st.top).reduce((s, n) => s + n, 0);
    const maxC = () => num(add && add.Maks_Karakter) || 15;
    const autoKeping = () => Math.max(1, Math.ceil(st.ucapan.trim().length / maxC()));
    const price = () => num(st.paket && st.paket.Harga_Jual) + (st.ucapanOn && st.ucapan.trim() && add ? st.keping * num(add.Harga_per_Keping) : 0);
    const m = Modal.open({
      cls: 'wide', head: '<div class="modal-head"><div class="ph" style="width:52px;height:52px;border-radius:50%;overflow:hidden;background:var(--paper);display:grid;place-items:center;flex:none">' + prodImg(p) + '</div><div class="grow"><h3>' + esc(p.Nama) + '</h3><div class="muted small">' + (pakeTopping ? 'Atur isi box dan topping' : 'Pilih isi box — boleh sama atau campur') + '</div></div><button class="icon-btn" data-close aria-label="Tutup">' + icon('x') + '</button></div>',
      body: '<div id="bx"></div>', foot: '<div style="width:100%"><div class="row" style="gap:10px"><button class="btn btn-outline" data-close style="flex:0 0 auto">Batal</button><button class="btn btn-primary grow" id="badd"></button></div><div id="bhint" class="hint" style="text-align:right;margin-top:6px"></div></div>'
    });
    const render = () => {
      const n = isi(), f = filled(), full = n > 0 && f === n;
      $('#bx', m).innerHTML =
        '<div class="sec-label">1 • Pilih isi box</div><div class="tiles">' + pakets.map((b) => '<button class="tile' + (st.paket && b.ID === st.paket.ID ? ' on' : '') + '" data-pk="' + b.ID + '"><b>Isi ' + esc(b.Isi) + '</b><span>' + rp(b.Harga_Jual) + '</span></button>').join('') + '</div>' +
        (!st.paket ? '<div class="notice" style="margin-top:16px;background:var(--paper);color:var(--text)">' + icon('box') + '<div>Pilih <b>isi box</b> dulu, lalu pilih ' + (pakeTopping ? 'topping' : 'isi roti') + '-nya.</div></div>' : ('' +
        (!tops.length && !pakeTopping ? '<div class="notice" style="margin-top:14px">' + icon('info') + '<div>Belum ada produk <b>satuan</b> aktif di kategori ini untuk mengisi box. Tambahkan di Kelola Menu.</div></div>' : '') +
        (tops.length ? '<div class="sec-label">2 • Pilih ' + (pakeTopping ? 'topping' : 'isi box') + ' <button class="pill" style="min-height:34px;text-transform:none;letter-spacing:0" id="bsatu">' + (pakeTopping ? 'Satu rasa untuk semua' : 'Semua isi sama') + '</button></div>' +
          '<div class="row between small" style="margin-bottom:6px"><b style="color:' + (full ? 'var(--ok)' : 'var(--maroon)') + '">' + f + ' / ' + n + ' terisi' + (full ? ' ✓' : '') + '</b><span class="muted">' + (f < n ? 'Tambah ' + (n - f) + ' lagi' : f > n ? 'Kelebihan ' + (f - n) : '') + '</span></div>' +
          '<div class="progress' + (full ? ' full' : '') + '" style="margin-bottom:12px"><i style="width:' + (n ? Math.min(100, f / n * 100) : 0) + '%"></i></div>' +
          '<div class="tops">' + tops.map((t) => { const c = st.top[t.ID] || 0; return '<div class="top' + (c ? ' on' : '') + '">' + t.img + '<span class="nm">' + esc(t.Nama) + '</span><div class="step"><button data-tm="' + t.ID + '" aria-label="Kurangi ' + esc(t.Nama) + '"' + (c ? '' : ' disabled style="opacity:.35"') + '>' + icon('minus', 'ico-sm') + '</button><span>' + c + '</span><button data-tp="' + t.ID + '" aria-label="Tambah ' + esc(t.Nama) + '"' + (f >= n ? ' disabled style="opacity:.35"' : '') + '>' + icon('plus', 'ico-sm') + '</button></div></div>'; }).join('') + '</div>' : '') +
        (p.Pakai_Ucapan === 'Y' && add ? '<div class="sec-label">3 • Tulisan ucapan <label class="switch"><input type="checkbox" id="bucon"' + (st.ucapanOn ? ' checked' : '') + ' aria-label="Tambah tulisan ucapan"><span></span></label></div>' +
          (st.ucapanOn ? '<div class="field"><input class="input" id="buc" maxlength="60" placeholder="Contoh: HBD Sinta" value="' + esc(st.ucapan) + '"><div class="row between hint"><span>Maks ' + maxC() + ' karakter per keping coklat</span><span id="bucn">' + st.ucapan.length + '/60</span></div></div>' +
            '<div class="row between" style="margin-top:10px"><div><div class="flabel">Jumlah keping coklat</div><div class="hint">' + rp(add.Harga_per_Keping) + '/keping</div></div><div class="step"><button id="bkm" aria-label="Kurangi keping">' + icon('minus', 'ico-sm') + '</button><span id="bkn">' + st.keping + '</span><button id="bkp" aria-label="Tambah keping">' + icon('plus', 'ico-sm') + '</button></div></div>' +
            (st.ucapan.trim() ? '<div style="margin-top:10px"><span class="plaque">' + esc(st.ucapan) + '</span></div>' : '') : '') : '') +
        '<div class="row between" style="margin-top:16px"><span class="flabel">Jumlah box</span><div class="step"><button id="bqm" aria-label="Kurangi">' + icon('minus', 'ico-sm') + '</button><span>' + st.qty + '</span><button id="bqp" aria-label="Tambah">' + icon('plus', 'ico-sm') + '</button></div></div>' +
        '<div class="summary"><div class="sumline"><span>Box isi ' + n + '</span><span>' + rp(st.paket && st.paket.Harga_Jual) + '</span></div>' +
        (st.ucapanOn && st.ucapan.trim() ? '<div class="sumline"><span>Tulisan ucapan × ' + st.keping + '</span><span>' + rp(st.keping * num(add.Harga_per_Keping)) + '</span></div>' : '') +
        '<div class="tot"><span>Total item' + (st.qty > 1 ? ' (' + st.qty + ' box)' : '') + '</span><b>' + rp(price() * st.qty) + '</b></div></div>'));
      const ok = tops.length > 0 && full;
      const ucOk = !st.ucapanOn || st.ucapan.trim();
      const b = $('#badd', m); b.disabled = !(ok && ucOk && st.paket);
      b.textContent = !st.paket ? 'Pilih isi box dulu' : (edit ? 'Simpan perubahan — ' : 'Tambah ke pesanan — ') + rp(price() * st.qty);
      $('#bhint', m).textContent = !st.paket ? '' : !ok ? 'Lengkapi ' + n + ' ' + labelIsi + ' dulu' : !ucOk ? 'Ketik tulisan ucapan atau matikan pilihan ucapan' : '';
      bind();
    };
    const bind = () => {
      $$('[data-pk]', m).forEach((b) => b.onclick = () => { st.paket = pakets.find((x) => x.ID === b.dataset.pk); let f = filled(); const n = isi(); if (f > n) { for (const t of tops.slice().reverse()) { while (f > n && st.top[t.ID] > 0) { st.top[t.ID]--; f--; } } } render(); });
      $$('[data-tp]', m).forEach((b) => b.onclick = () => { if (filled() < isi()) { st.top[b.dataset.tp] = (st.top[b.dataset.tp] || 0) + 1; render(); } });
      $$('[data-tm]', m).forEach((b) => b.onclick = () => { st.top[b.dataset.tm] = Math.max(0, (st.top[b.dataset.tm] || 0) - 1); render(); });
      const satu = $('#bsatu', m); if (satu) satu.onclick = async () => {
        const pm = Modal.open({ title: pakeTopping ? 'Satu rasa untuk semua' : 'Semua isi sama', body: '<div class="tops">' + tops.map((t) => '<button class="top" data-one="' + t.ID + '" style="cursor:pointer">' + t.img + '<span class="nm">' + esc(t.Nama) + '</span></button>').join('') + '</div>' });
        $$('[data-one]', pm).forEach((b) => b.onclick = () => { st.top = {}; st.top[b.dataset.one] = isi(); pm.close(); render(); });
      };
      const on = $('#bucon', m); if (on) on.onchange = () => { st.ucapanOn = on.checked; render(); if (on.checked) setTimeout(() => $('#buc', m) && $('#buc', m).focus(), 30); };
      const uc = $('#buc', m); if (uc) uc.oninput = () => { st.ucapan = uc.value; if (!st.kepingManual) st.keping = autoKeping(); const pos = uc.selectionStart; render(); const u2 = $('#buc', m); u2.focus(); u2.setSelectionRange(pos, pos); };
      const km = $('#bkm', m), kp = $('#bkp', m);
      if (km) km.onclick = () => { st.keping = Math.max(1, st.keping - 1); st.kepingManual = true; render(); };
      if (kp) kp.onclick = () => { st.keping = Math.min(20, st.keping + 1); st.kepingManual = true; render(); };
      if ($('#bqm', m)) $('#bqm', m).onclick = () => { st.qty = Math.max(1, st.qty - 1); render(); };
      if ($('#bqp', m)) $('#bqp', m).onclick = () => { st.qty++; render(); };
    };
    $('#badd', m).onclick = () => {
      const topText = tops.filter((t) => st.top[t.ID]).map((t) => t.Nama + ' ×' + st.top[t.ID]).join(', ');
      const uc = st.ucapanOn ? st.ucapan.trim() : '';
      const harga = price();
      const it = {
        produkId: p.ID, nama: p.Nama, kategoriId: p.ID_Kategori, tipe: 'Box', paketId: st.paket.ID, isi: num(st.paket.Isi),
        topping: pakeTopping ? Object.fromEntries(Object.entries(st.top).filter(([, v]) => v > 0)) : {}, toppingText: topText,
        isiProduk: pakeTopping ? {} : Object.fromEntries(Object.entries(st.top).filter(([, v]) => v > 0)),
        isiNama: pakeTopping ? {} : Object.fromEntries(tops.filter((t) => st.top[t.ID]).map((t) => [t.Nama, st.top[t.ID]])),
        addonId: uc && add ? add.ID : '', addonNama: uc && add ? add.Nama : '', ucapan: uc, keping: uc ? st.keping : 0,
        harga, qty: st.qty, subtotal: harga * st.qty
      };
      it.sig = uc ? '' : 'B|' + st.paket.ID + '|' + topText;
      if (edit) Cart.replace(edit.key, it); else Cart.add(it);
      m.close();
      toast(edit ? 'Pesanan diperbarui' : 'Box ditambahkan', 'ok', 1200);
    };
    render();
  }
};

// ---------------------------------------------------------------- dialog varian / opsi / ucapan
const ItemDialog = {
  open(p, edit) {
    const vars = M.varianOf(p.ID), groups = p.Pakai_Opsi === 'Y' ? M.opsiGroups() : {}, add = M.addonUcapan();
    const st = {
      varian: edit ? vars.find((v) => v.ID === edit.varianId) || vars[0] : vars[0],
      opsi: edit ? (edit.opsi || []).slice() : [], qty: edit ? edit.qty : 1,
      ucapanOn: !!(edit && edit.ucapan), ucapan: edit ? edit.ucapan || '' : '', keping: edit ? edit.keping || 1 : 1
    };
    const opsiObjs = () => M.list('opsi').filter((o) => st.opsi.includes(o.ID));
    const base = () => (p.Tipe_Jual === 'Varian' ? num(st.varian && st.varian.Harga_Jual) : num(p.Harga_Jual));
    const price = () => base() + opsiObjs().reduce((s, o) => s + num(o.Tambah_Harga), 0) + (st.ucapanOn && st.ucapan.trim() && add ? st.keping * num(add.Harga_per_Keping) : 0);
    const m = Modal.open({ title: p.Nama, body: '<div id="ix"></div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" id="iadd"></button>' });
    const render = () => {
      $('#ix', m).innerHTML =
        (p.Tipe_Jual === 'Varian' ? '<div class="sec-label">Pilih varian</div><div class="tiles">' + vars.map((v) => '<button class="tile' + (st.varian && v.ID === st.varian.ID ? ' on' : '') + '" data-v="' + v.ID + '"><b>' + esc(v.Nama_Varian) + '</b><span>' + rp(v.Harga_Jual) + '</span></button>').join('') + '</div>' : '') +
        Object.keys(groups).map((g) => '<div class="sec-label">' + esc(g) + (g === 'Ekstra' ? ' (boleh lebih dari satu)' : '') + '</div><div class="pills wrap">' + groups[g].map((o) => '<button class="pill' + (st.opsi.includes(o.ID) ? ' active' : '') + '" data-o="' + o.ID + '" data-g="' + esc(g) + '">' + esc(o.Nama) + (num(o.Tambah_Harga) ? ' +' + rpShort(o.Tambah_Harga) : '') + '</button>').join('') + '</div>').join('') +
        (p.Pakai_Ucapan === 'Y' && add ? '<div class="sec-label">Tulisan ucapan <label class="switch"><input type="checkbox" id="iucon"' + (st.ucapanOn ? ' checked' : '') + '><span></span></label></div>' + (st.ucapanOn ? '<input class="input" id="iuc" maxlength="60" placeholder="Contoh: Selamat Ulang Tahun" value="' + esc(st.ucapan) + '"><div class="row between" style="margin-top:10px"><span class="flabel">Keping coklat (' + rp(add.Harga_per_Keping) + ')</span><div class="step"><button id="ikm">' + icon('minus', 'ico-sm') + '</button><span>' + st.keping + '</span><button id="ikp">' + icon('plus', 'ico-sm') + '</button></div></div>' : '') : '') +
        '<div class="row between" style="margin-top:16px"><span class="flabel">Jumlah</span><div class="step step-lg"><button id="iqm" aria-label="Kurangi">' + icon('minus') + '</button><span>' + st.qty + '</span><button id="iqp" aria-label="Tambah">' + icon('plus') + '</button></div></div>';
      $('#iadd', m).textContent = (edit ? 'Simpan — ' : 'Tambah — ') + rp(price() * st.qty);
      $('#iadd', m).disabled = (p.Tipe_Jual === 'Varian' && !st.varian) || (st.ucapanOn && !st.ucapan.trim());
      $$('[data-v]', m).forEach((b) => b.onclick = () => { st.varian = vars.find((v) => v.ID === b.dataset.v); render(); });
      $$('[data-o]', m).forEach((b) => b.onclick = () => {
        const id = b.dataset.o, g = b.dataset.g;
        if (st.opsi.includes(id)) st.opsi = st.opsi.filter((x) => x !== id);
        else { if (g !== 'Ekstra') st.opsi = st.opsi.filter((x) => !groups[g].some((o) => o.ID === x)); st.opsi.push(id); }
        render();
      });
      const on = $('#iucon', m); if (on) on.onchange = () => { st.ucapanOn = on.checked; render(); };
      const uc = $('#iuc', m); if (uc) uc.oninput = () => { st.ucapan = uc.value; st.keping = Math.max(1, Math.ceil(uc.value.trim().length / (num(add.Maks_Karakter) || 15))); $('#iadd', m).textContent = (edit ? 'Simpan — ' : 'Tambah — ') + rp(price() * st.qty); $('#iadd', m).disabled = !uc.value.trim(); const k = m.querySelector('#ikm + span'); if (k) k.textContent = st.keping; };
      const km = $('#ikm', m), kp = $('#ikp', m);
      if (km) km.onclick = () => { st.keping = Math.max(1, st.keping - 1); render(); };
      if (kp) kp.onclick = () => { st.keping++; render(); };
      $('#iqm', m).onclick = () => { st.qty = Math.max(1, st.qty - 1); render(); };
      $('#iqp', m).onclick = () => { st.qty++; render(); };
    };
    $('#iadd', m).onclick = () => {
      const op = opsiObjs(), uc = st.ucapanOn ? st.ucapan.trim() : '', harga = price();
      const it = {
        produkId: p.ID, nama: p.Nama, kategoriId: p.ID_Kategori, tipe: p.Tipe_Jual === 'Varian' ? 'Varian' : 'Satuan',
        varianId: st.varian ? st.varian.ID : '', varianNama: st.varian ? st.varian.Nama_Varian : '',
        opsi: op.map((o) => o.ID), opsiText: op.map((o) => o.Nama).join(', '),
        addonId: uc && add ? add.ID : '', addonNama: uc && add ? add.Nama : '', ucapan: uc, keping: uc ? st.keping : 0,
        harga, qty: st.qty, subtotal: harga * st.qty
      };
      it.sig = uc ? '' : 'V|' + p.ID + '|' + it.varianId + '|' + it.opsi.join(',');
      if (edit) Cart.replace(edit.key, it); else Cart.add(it);
      m.close();
    };
    render();
  }
};

// ---------------------------------------------------------------- pembayaran
const PayDialog = {
  // order (opsional) = pesanan online yang sedang dibayar: {id, nama, items, subtotal, ongkir, total, bayar, statusBayar}
  async open(order) {
    const t = order ? { sub: num(order.subtotal), diskon: 0, total: num(order.total), nama: '', best: null } : Cart.totals();
    const lunas = !!(order && order.statusBayar === 'Lunas');
    const st = { metode: lunas ? (order.bayar === 'QRIS' ? 'QRIS' : 'Transfer') : 'Tunai', cash: '', nama: order ? order.nama || '' : '' };
    const ph = await Pembeli.preview();
    const quicks = () => { const T = t.total, set = new Set([T]); [20000, 50000, 100000].forEach((v) => { if (v >= T) set.add(v); }); set.add(Math.ceil(T / 50000) * 50000); set.add(Math.ceil(T / 100000) * 100000); return Array.from(set).filter((v) => v >= T).sort((a, b) => a - b).slice(0, 4); };
    const m = Modal.open({
      cls: 'wide', title: order ? 'Pembayaran pesanan ' + order.id : 'Pembayaran',
      body: '<div class="paytotal res-card"><div class="label-up">Total</div><div class="v num">' + rp(t.total) + '</div>' + (t.diskon ? '<div class="small muted">Sudah termasuk diskon ' + rp(t.diskon) + '</div>' : '') + (order && num(order.ongkir) ? '<div class="small muted">Termasuk ongkir ' + rp(order.ongkir) + '</div>' : '') + '</div>' +
        '<div class="field pname"><label for="pnama">' + icon('user', 'ico-sm') + ' Atas nama pembeli</label><input class="input" id="pnama" maxlength="40" placeholder="' + esc(ph) + '" value="' + esc(st.nama) + '" autocomplete="off" enterkeyhint="done"><div class="hint">Boleh dikosongkan — otomatis tercatat <b>' + esc(ph) + '</b></div></div>' +
        (lunas ? '<div class="notice" style="background:var(--paper);color:var(--text)">' + icon('check') + '<div>Pesanan ini <b>sudah dibayar</b> lewat ' + esc(order.bayar) + ' (bukti sudah dicek). Tekan <b>Selesaikan transaksi</b>.</div></div>' : '') +
        '<div class="seg" id="pm"><button class="' + (st.metode === 'Tunai' ? 'on' : '') + '" data-m="Tunai">Tunai</button><button class="' + (st.metode === 'QRIS' ? 'on' : '') + '" data-m="QRIS">QRIS</button><button class="' + (st.metode === 'Transfer' ? 'on' : '') + '" data-m="Transfer">Transfer</button></div><div id="pbody"></div>',
      foot: '<button class="btn btn-outline" data-close style="flex:0 0 auto">Kembali</button><button class="btn btn-primary btn-lg grow" id="pok">Selesaikan transaksi</button>'
    });
    $('#pnama', m).oninput = (e) => { st.nama = e.target.value; };
    const render = () => {
      const cash = num(st.cash), kemb = cash - t.total;
      $('#pbody', m).innerHTML = st.metode === 'Tunai' ?
        '<div class="paygrid"><div><label class="flabel" for="pcash">Uang diterima</label><input class="input cashin num" id="pcash" inputmode="numeric" value="' + (st.cash ? Number(st.cash).toLocaleString('id-ID') : '') + '" placeholder="Rp0" autocomplete="off">' +
        '<div class="quick">' + quicks().map((v) => '<button data-q="' + v + '">' + (v === t.total ? 'Uang pas' : rp(v)) + '</button>').join('') + '</div>' +
        '<div class="change' + (st.cash && kemb < 0 ? ' neg' : '') + '"><span>' + (st.cash && kemb < 0 ? 'Kurang' : 'Kembalian') + '</span><b class="num">' + rp(Math.abs(st.cash ? kemb : 0)) + '</b></div></div>' +
        '<div class="keypad pay hide-m">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'b'].map((k) => '<button type="button" data-k="' + k + '">' + (k === 'b' ? icon('backspace') : k) + '</button>').join('') + '</div></div>'
        : '<div class="notice" style="margin-top:16px;background:var(--paper);color:var(--text)">' + icon('info') + '<div>Pastikan pembayaran <b>' + st.metode + '</b> sebesar <b>' + rp(t.total) + '</b> sudah diterima, lalu tekan <b>Selesaikan transaksi</b>.</div></div>';
      const inp = $('#pcash', m);
      if (inp) inp.oninput = () => { st.cash = inp.value.replace(/\D/g, '').slice(0, 10); render(); const i2 = $('#pcash', m); i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); };
      $$('[data-q]', m).forEach((b) => b.onclick = () => { st.cash = b.dataset.q; render(); });
      $$('[data-k]', m).forEach((b) => b.onclick = () => { const k = b.dataset.k; st.cash = k === 'b' ? st.cash.slice(0, -1) : (st.cash + k).replace(/^0+/, '').slice(0, 10); render(); });
      $('#pok', m).disabled = st.metode === 'Tunai' && num(st.cash) < t.total;
    };
    $$('#pm button', m).forEach((b) => b.onclick = () => { st.metode = b.dataset.m; $$('#pm button', m).forEach((x) => x.classList.toggle('on', x === b)); render(); });
    $('#pok', m).onclick = () => busy($('#pok', m), async () => {
      const trx = await this.commit(st.metode, st.metode === 'Tunai' ? num(st.cash) : t.total, { nama: st.nama, order });
      m.close();
      SuccessDialog.open(trx);
    });
    render();
    if (window.innerWidth >= 600 && !order) setTimeout(() => $('#pcash', m) && $('#pcash', m).focus(), 60);
  },
  async commit(metode, diterima, opt = {}) {
    const order = opt.order || null, now = new Date();
    const t = order ? { sub: num(order.subtotal), diskon: 0, total: num(order.total), nama: '', best: null } : Cart.totals();
    const urut = await Pembeli.take();                       // urutan pembeli hari ini (tetap dihitung walau nama diisi)
    const src = order ? order.items : Cart.items;
    const trx = {
      clientId: uuid(), nota: await nextNota(), waktu: now.toISOString(), tgl: ymd(now),
      kasir: App.user.username, kasirNama: App.user.nama, perangkat: (App.session.device && App.session.device.kode) || '',
      namaPembeli: String(opt.nama || '').trim().replace(/\s+/g, ' ').slice(0, 40) || urut,
      items: src.map((it) => ({ produkId: it.produkId, nama: it.nama, kategoriId: it.kategoriId, tipe: it.tipe, paketId: it.paketId || '', isi: it.isi || '', topping: it.topping || {}, isiProduk: it.isiProduk || {}, isiNama: it.isiNama || {}, toppingText: it.toppingText || '', varianId: it.varianId || '', varianNama: it.varianNama || '', opsi: it.opsi || [], opsiText: it.opsiText || '', addonId: it.addonId || '', addonNama: it.addonNama || '', ucapan: it.ucapan || '', keping: it.keping || 0, qty: it.qty, harga: it.harga, subtotal: it.subtotal })),
      subtotal: t.sub, promoId: t.best ? t.best.promo.ID : '', promoNama: t.nama, diskon: t.diskon, total: t.total,
      ongkir: order ? num(order.ongkir) : 0, pesananId: order ? order.id : '', cara: order ? order.cara : '',
      metode, diterima, kembalian: metode === 'Tunai' ? diterima - t.total : 0, status: 'Selesai', sync: 'Lokal'
    };
    await DB.put('trx', trx);                       // 1) simpan di perangkat dulu (instan, aman offline)
    await Sync.enqueue('trx', trx);                 // 2) masuk antrean → dikirim otomatis
    if (order) document.dispatchEvent(new CustomEvent('kesh:pesananDibayar', { detail: { id: order.id, nota: trx.nota } }));
    else {
      if (t.best && num(t.best.promo.Kuota) > 0) t.best.promo.Terpakai = num(t.best.promo.Terpakai) + 1;
      Cart.clear();
    }
    document.dispatchEvent(new CustomEvent('kesh:trx'));
    return trx;
  }
};

const SuccessDialog = {
  open(trx) {
    const hasDapur = trx.items.some((it) => it.ucapan || (it.toppingText && it.toppingText.includes(',')) || it.opsiText);
    const m = Modal.open({
      head: '<div class="modal-head"><span class="grow"></span><button class="icon-btn" data-close aria-label="Tutup">' + icon('x') + '</button></div>',
      body: '<div class="success"><div class="check">' + icon('check') + '</div><h3>Transaksi berhasil</h3>' +
        '<div class="res-card" style="text-align:left;margin:0 4px 16px"><div class="row between"><b>' + esc(trx.nota) + '</b><span class="badge b-info">' + esc(trx.metode) + '</span></div>' +
        '<div class="small" style="margin-top:4px">' + icon('user', 'ico-sm') + ' a.n. <b>' + esc(trx.namaPembeli || '-') + '</b>' + (trx.pesananId ? ' · <span class="badge b-ok">Online ' + esc(trx.pesananId) + '</span>' : '') + '</div>' +
        '<div class="sumline" style="margin-top:8px"><span>Total</span><b>' + rp(trx.total) + '</b></div>' + (trx.metode === 'Tunai' ? '<div class="sumline" style="color:var(--ok)"><span>Kembalian</span><b>' + rp(trx.kembalian) + '</b></div>' : '') + '</div>' +
        '<div class="stack"><button class="btn btn-primary btn-lg" id="sprint">' + icon('printer') + 'Cetak struk</button>' +
        '<button class="btn btn-outline" id="sdapur">Cetak Catatan Dapur' + (hasDapur ? '' : ' (opsional)') + '</button>' +
        '<button class="btn btn-outline" id="swa">' + icon('wa') + 'Kirim struk ke WhatsApp</button>' +
        '<button class="btn btn-ghost" data-close>Transaksi baru</button></div>' +
        '<div class="small muted" style="margin-top:12px" id="sstat"></div></div>'
    });
    const stat = () => { const el = $('#sstat', m); if (!el) return; el.innerHTML = navigator.onLine === false ? '<span class="badge b-warn">' + icon('wifioff', 'ico-sm') + ' Offline — transaksi disimpan & akan dikirim otomatis</span>' : (Printer.connected ? '<span class="badge b-ok">● Printer ' + esc(Printer.name) + ' terhubung</span>' : ''); };
    stat();
    $('#sprint', m).onclick = () => busy($('#sprint', m), () => Printer.print(Receipt.struk(trx)).then(stat));
    $('#sdapur', m).onclick = () => busy($('#sdapur', m), () => Printer.print(Receipt.dapur(trx), { logo: false }));
    $('#swa', m).onclick = () => { if (navigator.onLine === false) return toast('Butuh internet untuk WhatsApp.', 'warn'); shareWhatsApp(trx); };
  }
};

// ---------------------------------------------------------------- halaman Riwayat
const Riwayat = {
  tgl: ymd(), server: [], loading: false,
  template() {
    return '<div class="page-head"><h2>Riwayat</h2><span class="grow"></span>' +
      '<input type="date" class="input" id="rtgl" style="width:auto" aria-label="Tanggal">' +
      '<button class="btn btn-outline btn-sm" id="rsync">' + icon('refresh', 'ico-sm') + 'Sinkronkan</button></div>' +
      '<div id="rfail"></div><div id="rlist" class="list"></div>';
  },
  init(el) {
    const d = $('#rtgl', el); d.value = this.tgl; d.max = ymd();
    d.onchange = () => { this.tgl = d.value || ymd(); this.load(); };
    $('#rsync', el).onclick = () => busy($('#rsync', el), async () => { await Sync.retryFailed(); await Sync.run(); await this.load(); });
    document.addEventListener('kesh:synced', () => { if (App.currentPage === 'riwayat') this.load(); });
    document.addEventListener('kesh:trx', () => { if (App.currentPage === 'riwayat') this.load(); });
  },
  show(el) { $('#rtgl', el).disabled = !App.isOwner; if (!App.isOwner) { this.tgl = ymd(); $('#rtgl', el).value = this.tgl; } this.load(); },
  async load() {
    const local = (await DB.byIndex('trx', 'tgl', this.tgl)).filter((t) => App.isOwner || t.kasir === App.user.username);
    this.render(local);
    if (navigator.onLine === false) return;
    const res = await api('riwayat', { tanggal: this.tgl });
    if (res.success && res.data.tanggal === this.tgl) { this.server = res.data.list; this.render(local); }
  },
  async render(local) {
    const fail = (await DB.all('outbox')).filter((x) => x.failed);
    $('#rfail').innerHTML = fail.length ? '<div class="notice">' + icon('warn') + '<div class="grow"><b>' + fail.length + ' data gagal dikirim.</b><br>' + fail.map((x) => esc((x.payload.nota || x.payload.type) + ': ' + x.error)).join('<br>') + '</div><button class="btn btn-sm btn-outline" id="rretry">Coba lagi</button></div>' : '';
    const r = $('#rretry'); if (r) r.onclick = () => Sync.retryFailed();
    const byNota = {};
    (this.server || []).forEach((s) => { byNota[s.No_Nota] = { nota: s.No_Nota, waktu: s.Waktu, total: s.Total, metode: s.Metode, kasir: s.Kasir, status: s.Status, catatan: s.Catatan, laba: s.Laba_Kotor, nama: s.Nama_Pembeli, online: s.Sumber === 'Online', server: true, sync: 'Terkirim' }; });
    local.forEach((t) => { const s = byNota[t.nota]; byNota[t.nota] = Object.assign({ nota: t.nota, waktu: t.waktu, total: t.total, metode: t.metode, kasir: t.kasirNama || t.kasir, status: t.status, nama: t.namaPembeli, online: !!t.pesananId, local: t }, s ? { status: s.status, catatan: s.catatan, laba: s.laba, server: true } : {}, { sync: s ? 'Terkirim' : t.sync }); });
    const list = Object.values(byNota).sort((a, b) => (a.waktu < b.waktu ? 1 : -1));
    const el = $('#rlist');
    if (!list.length) { el.innerHTML = '<div class="empty">' + icon('riwayat') + '<div>Belum ada transaksi pada ' + fmtTglPanjang(this.tgl) + '.</div></div>'; return; }
    const omzet = list.filter((x) => x.status !== 'Dibatalkan').reduce((s, x) => s + num(x.total), 0);
    el.innerHTML = '<div class="row between small muted" style="padding:0 4px">' + list.length + ' nota · ' + rp(omzet) + '</div>' + list.map((x) => {
      const sb = x.sync === 'Lokal' ? '<span class="badge b-warn">' + icon('device', 'ico-sm') + 'Tersimpan di perangkat</span>' : x.sync === 'Gagal' ? '<span class="badge b-bad">Gagal kirim</span>' : '<span class="badge b-ok">' + icon('cloud', 'ico-sm') + 'Terkirim</span>';
      const st = x.status === 'Dibatalkan' ? '<span class="badge b-bad">Dibatalkan</span>' : x.status === 'Menunggu Batal' ? '<span class="badge b-warn">Menunggu persetujuan batal</span>' : x.status === 'Perlu Dicek' ? '<span class="badge b-warn">Perlu dicek</span>' : '';
      return '<div class="li"><div class="grow"><div class="row wrap"><span class="t">' + esc(x.nama || x.nota) + '</span>' + (x.online ? '<span class="badge b-info">Online</span>' : '') + st + '</div><div class="s">' + (x.nama ? esc(x.nota) + ' · ' : '') + fmtJam(x.waktu) + ' · ' + esc(x.kasir) + ' · ' + esc(x.metode) + (App.isOwner && x.laba !== undefined && x.laba !== '' ? ' · laba ' + rp(x.laba) : '') + '</div><div style="margin-top:6px">' + sb + '</div></div>' +
        '<b class="num">' + rp(x.total) + '</b><button class="icon-btn" data-open="' + esc(x.nota) + '" aria-label="Detail nota">' + icon('chevron') + '</button></div>';
    }).join('');
    $$('[data-open]', el).forEach((b) => b.onclick = () => this.detail(byNota[b.dataset.open]));
  },
  async getTrx(x) {
    if (x.local) return x.local;
    const r = await api('detailNota', { nota: x.nota });
    if (!r.success) { toast(r.message || 'Gagal memuat nota', 'error'); return null; }
    const t = r.data.trx;
    return {
      nota: t.No_Nota, waktu: t.Waktu, kasir: t.Kasir, kasirNama: t.Kasir, namaPembeli: t.Nama_Pembeli, ongkir: t.Ongkir, pesananId: t.ID_Pesanan, subtotal: t.Subtotal, diskon: t.Diskon, promoNama: t.Nama_Promo, total: t.Total, metode: t.Metode, diterima: t.Diterima, kembalian: t.Kembalian, status: t.Status,
      items: r.data.items.map((i) => ({ nama: i.Nama, isi: i.Isi_Box, varianNama: i.Varian, toppingText: i.Komposisi_Topping, opsiText: i.Opsi, ucapan: i.Teks_Ucapan, keping: i.Jml_Keping, qty: i.Qty, harga: i.Harga_Satuan, subtotal: i.Subtotal, hpp: i.HPP }))
    };
  },
  async detail(x) {
    const trx = await this.getTrx(x); if (!trx) return;
    const canCancel = x.status !== 'Dibatalkan' && x.status !== 'Menunggu Batal' && (App.isOwner || (trx.kasir === App.user.username && x.tgl !== '' && ymd(trx.waktu) === ymd()));
    const m = Modal.open({
      title: trx.nota, cls: 'wide',
      body: '<div class="muted small" style="margin-bottom:10px">' + (trx.namaPembeli ? icon('user', 'ico-sm') + ' a.n. <b style="color:var(--text)">' + esc(trx.namaPembeli) + '</b> · ' : '') + fmtTglPanjang(trx.waktu) + ' ' + fmtJam(trx.waktu) + ' · ' + esc(trx.kasirNama || trx.kasir) + ' · ' + esc(trx.metode) + (trx.pesananId ? ' · Online ' + esc(trx.pesananId) : '') + '</div>' +
        trx.items.map((it) => '<div class="cart-item"><div class="ln"><div class="grow"><b>' + it.qty + '× ' + esc(it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' — ' + it.varianNama : '')) + '</b>' + (it.toppingText ? '<div class="sub">' + esc(it.toppingText) + '</div>' : '') + (it.opsiText ? '<div class="sub">' + esc(it.opsiText) + '</div>' : '') + (it.ucapan ? '<span class="ucap">Ucapan: ' + esc(it.ucapan) + '</span>' : '') + (App.isOwner && it.hpp !== undefined ? '<div class="sub">HPP ' + rp(it.hpp) + '</div>' : '') + '</div><b>' + rp(it.subtotal) + '</b></div></div>').join('') +
        '<div class="summary"><div class="sumline"><span>Subtotal</span><span>' + rp(trx.subtotal) + '</span></div>' + (num(trx.diskon) ? '<div class="sumline"><span>' + esc(trx.promoNama || 'Diskon') + '</span><span>−' + rp(trx.diskon) + '</span></div>' : '') + (num(trx.ongkir) ? '<div class="sumline"><span>Ongkir</span><span>' + rp(trx.ongkir) + '</span></div>' : '') + '<div class="tot"><span>Total</span><b>' + rp(trx.total) + '</b></div></div>' +
        (x.catatan ? '<div class="notice" style="margin-top:14px">' + icon('info') + '<div>' + esc(x.catatan) + '</div></div>' : ''),
      foot: '<button class="btn btn-outline" id="dprint">' + icon('printer', 'ico-sm') + 'Cetak ulang</button>' +
        (App.isOwner && x.status === 'Menunggu Batal' ? '<button class="btn btn-outline" id="dtolak">Tolak batal</button><button class="btn btn-danger" id="dsetuju">Setujui batal</button>' : '') +
        (App.isOwner && x.status === 'Perlu Dicek' ? '<button class="btn btn-ok" id="dcek">Tandai sudah dicek</button>' : '') +
        (canCancel ? '<button class="btn btn-danger" id="dbatal">' + (App.isOwner ? 'Batalkan nota' : 'Ajukan batal') + '</button>' : '')
    });
    $('#dprint', m).onclick = () => busy($('#dprint', m), () => Printer.print(Receipt.struk(trx)));
    const b = $('#dbatal', m);
    if (b) b.onclick = async () => {
      const alasan = await Modal.prompt(App.isOwner ? 'Batalkan nota' : 'Ajukan pembatalan', 'Alasan pembatalan', { placeholder: 'Contoh: salah input topping', ok: App.isOwner ? 'Batalkan' : 'Ajukan', textarea: true });
      if (!alasan) return;
      await Sync.enqueue('aksi', { type: 'batal', nota: trx.nota, alasan });
      if (x.local) { x.local.status = App.isOwner ? 'Dibatalkan' : 'Menunggu Batal'; await DB.put('trx', x.local); }
      m.close(); toast(App.isOwner ? 'Nota dibatalkan.' : 'Pengajuan batal dikirim ke Owner.', 'ok'); this.load();
    };
    const decide = (setuju) => async () => { const r = await api('putuskanBatal', { nota: trx.nota, setuju }); if (!r.success) return toast(r.message, 'error'); m.close(); toast(setuju ? 'Pembatalan disetujui.' : 'Pembatalan ditolak.'); this.load(); App.hooks.pendingChanged && App.hooks.pendingChanged(); };
    if ($('#dsetuju', m)) { $('#dsetuju', m).onclick = decide(true); $('#dtolak', m).onclick = decide(false); }
    if ($('#dcek', m)) $('#dcek', m).onclick = async () => { const r = await api('tandaiDicek', { nota: trx.nota }); if (!r.success) return toast(r.message, 'error'); m.close(); toast('Ditandai sudah dicek.'); this.load(); };
  }
};

registerPage('kasir', { title: 'Kasir', template: () => Kasir.template(), init: (el) => Kasir.init(el), show: (el) => Kasir.show(el) });
registerPage('riwayat', { title: 'Riwayat', template: () => Riwayat.template(), init: (el) => Riwayat.init(el), show: (el) => Riwayat.show(el) });
