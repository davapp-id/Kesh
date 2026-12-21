/* =========================================================================
   Kesh — cetak struk & Catatan Dapur
   • Bluetooth langsung (Web Bluetooth, Chrome Android/desktop) — ESC/POS
   • RawBT (aplikasi Android) — cadangan bila Bluetooth browser tidak bisa
   • Dialog cetak browser — cadangan terakhir
   ========================================================================= */
'use strict';

const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb'
];

// ---------------------------------------------------------------- format struk (diatur Owner di Akun → Format struk)
// Ukuran: kecil (Font B) · normal · tinggi (2× tinggi) · besar (2× lebar & tinggi)
const STRUK_DEF = {
  struk: {
    logo: true, logoUkuran: 'sedang', ukNama: 'besar', ukInfo: 'normal', ukIsi: 'normal', ukTotal: 'normal',
    rataKepala: 'c', garis: '-', formatItem: 'dua',
    tTagline: true, tAlamat: true, tWa: true, tNota: true, tTanggal: true, tKasir: true, tPembeli: true, tOnline: true,
    tTopping: true, tOpsi: true, tUcapan: true, tBayar: true, tKembali: true, tCatatan: true,
    teksAtas: '', teksBawah: '', jarak: 3, rangkap: 1, potong: true
  },
  dapur: {
    ukJudul: 'besar', ukPembeli: 'besar', ukItem: 'normal', ukUcapan: 'besar', garis: '-',
    tJudul: true, tNota: true, tTanggal: true, tPembeli: true, tCara: true, tTopping: true, tOpsi: true, tUcapan: true,
    jarak: 3, rangkap: 1, potong: true
  }
};
const UKURAN = [['kecil', 'Kecil'], ['normal', 'Normal'], ['tinggi', 'Tinggi'], ['besar', 'Besar']];

// ---------------------------------------------------------------- penyusun baris struk
const Receipt = {
  lebar80() { return String(App.setting('Lebar_Kertas', '58')) === '80'; },
  // jumlah huruf per baris untuk ukuran tertentu
  cols(sz) {
    const n = this.lebar80() ? 48 : 32;
    if (sz === 'kecil') return this.lebar80() ? 64 : 42;
    if (sz === 'besar') return Math.floor(n / 2);
    return n;
  },
  dots() { return this.lebar80() ? 576 : 384; },
  cfg(over) {
    let simpan = {}; try { simpan = JSON.parse(App.setting('Struk_Format', '{}')) || {}; } catch (e) { simpan = {}; }
    const src = over || simpan, out = {};
    Object.keys(STRUK_DEF).forEach((k) => { out[k] = Object.assign({}, STRUK_DEF[k], (src && src[k]) || {}); });
    ['struk', 'dapur'].forEach((k) => {
      const c = out[k];
      c.jarak = Math.max(0, Math.min(8, parseInt(c.jarak, 10) || 0));
      c.rangkap = Math.max(1, Math.min(3, parseInt(c.rangkap, 10) || 1));
    });
    return out;
  },
  ascii(s) {
    return String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/×/g, 'x').replace(/[–—]/g, '-')
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[•·]/g, '-').replace(/[^\x20-\x7E\n]/g, '');
  },
  wrap(s, w) {
    const out = [];
    this.ascii(s).split('\n').forEach((para) => {
      const words = para.split(/\s+/); let cur = '';
      words.forEach((wd) => {
        while (wd.length > w) { if (cur) { out.push(cur); cur = ''; } out.push(wd.slice(0, w)); wd = wd.slice(w); }
        if (!cur) cur = wd; else if ((cur + ' ' + wd).length <= w) cur += ' ' + wd; else { out.push(cur); cur = wd; }
      });
      out.push(cur);
    });
    return out.length ? out : [''];
  },
  lr(l, r, w) { l = this.ascii(l); r = this.ascii(r); const space = w - r.length - 1; if (l.length > space) l = l.slice(0, Math.max(0, space)); return l + ' '.repeat(Math.max(1, w - l.length - r.length)) + r; },
  money(n) { return Math.round(num(n)).toLocaleString('id-ID'); },
  // penyusun baris: L.push({ a: 'c'|'l', t, b(tebal), s(ukuran) })
  _kit(L) {
    const self = this;
    return {
      teks(t, o = {}) {
        const sz = o.s || 'normal', ind = (String(t).match(/^ +/) || [''])[0];      // indentasi (mis. rincian topping) dipertahankan
        self.wrap(String(t).slice(ind.length), self.cols(sz) - ind.length).forEach((x) => L.push(Object.assign({ a: 'l', s: sz, t: ind + x }, o)));
      },
      baris(t, o = {}) { L.push(Object.assign({ a: 'l', s: 'normal', t }, o)); },
      garis(g, sz) {
        if (g === 'tidak') return;
        if (g === 'kosong') return L.push({ a: 'l', s: 'normal', t: '' });
        L.push({ a: 'l', s: sz, t: String(g || '-').repeat(self.cols(sz)) });
      },
      lr(l, r, o = {}) { const sz = o.s || 'normal', w = self.cols(sz); L.push(Object.assign({ a: 'l', s: sz, t: self.lr(l, r, w) }, o)); }
    };
  },
  // Struk pembeli
  struk(trx, over) {
    const c = this.cfg(over).struk, L = [], K = this._kit(L), isi = c.ukIsi, A = c.rataKepala === 'l' ? 'l' : 'c';
    const nama = App.setting('Nama_Usaha', 'Teras Visena');
    let ukNama = c.ukNama; if (ukNama === 'besar' && this.ascii(nama).length > this.cols('besar')) ukNama = 'tinggi';
    K.teks(nama.toUpperCase(), { a: A, b: true, s: ukNama });
    const info = { a: A, s: c.ukInfo };
    const tag = App.setting('Tagline', ''); if (tag && c.tTagline) K.teks(tag, info);
    const alamat = App.setting('Alamat', ''); if (alamat && c.tAlamat) K.teks(alamat, info);
    const wa = App.setting('No_WA', ''); if (wa && c.tWa) K.teks('WA ' + wa, info);
    if (String(c.teksAtas || '').trim()) K.teks(c.teksAtas, info);
    K.garis(c.garis, isi);
    if (c.tNota) K.teks('No   : ' + trx.nota, { s: isi });
    if (c.tTanggal) K.teks('Tgl  : ' + fmtTgl(trx.waktu) + ' ' + fmtJam(trx.waktu), { s: isi });
    if (c.tKasir) K.teks('Kasir: ' + (trx.kasirNama || trx.kasir || ''), { s: isi });
    if (trx.namaPembeli && c.tPembeli) K.teks('a.n. : ' + trx.namaPembeli, { b: true, s: isi });
    if (trx.pesananId && c.tOnline) K.teks('Pesanan online ' + trx.pesananId + (trx.cara === 'Antar' ? ' (diantar)' : ''), { s: isi });
    if (c.tNota || c.tTanggal || c.tKasir || (trx.namaPembeli && c.tPembeli) || (trx.pesananId && c.tOnline)) K.garis(c.garis, isi);
    const W = this.cols(isi);
    (trx.items || []).forEach((it) => {
      const title = it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' - ' + it.varianNama : '');
      if (c.formatItem === 'satu') {
        const kiri = it.qty + 'x ' + title, kanan = this.money(it.subtotal);
        if (this.ascii(kiri).length + kanan.length + 1 <= W) K.lr(kiri, kanan, { s: isi });
        else { const ws = this.wrap(kiri, W), last = ws.pop(); ws.forEach((t) => K.baris(t, { s: isi })); if (last.length + kanan.length + 1 <= W) K.lr(last, kanan, { s: isi }); else { K.baris(last, { s: isi }); K.lr('', kanan, { s: isi }); } }
      } else {
        K.teks(title, { s: isi });
        K.lr('  ' + it.qty + ' x ' + this.money(it.harga), this.money(it.subtotal), { s: isi });
      }
      if (it.toppingText && c.tTopping) K.teks('  ' + it.toppingText, { s: isi });
      if (it.opsiText && c.tOpsi) K.teks('  ' + it.opsiText, { s: isi });
      if (it.ucapan && c.tUcapan) K.teks('  Ucapan: ' + it.ucapan + ' (' + it.keping + ' kpg)', { s: isi });
    });
    K.garis(c.garis, isi);
    K.lr('Subtotal', this.money(trx.subtotal), { s: isi });
    if (num(trx.diskon) > 0) K.lr(trx.promoNama || 'Diskon', '-' + this.money(trx.diskon), { s: isi });
    if (num(trx.ongkir) > 0) K.lr('Ongkir', this.money(trx.ongkir), { s: isi });
    K.lr('TOTAL', this.money(trx.total), { b: true, s: c.ukTotal });
    if (c.tBayar) K.lr(trx.metode || '', this.money(trx.metode === 'Tunai' ? trx.diterima : trx.total), { s: isi });
    if (trx.metode === 'Tunai' && c.tKembali) K.lr('Kembali', this.money(trx.kembalian), { s: isi });
    const kaki = c.tCatatan ? App.setting('Catatan_Struk', 'Terima kasih') : '', bawah = String(c.teksBawah || '').trim();
    if (kaki || bawah) K.garis(c.garis, isi);
    if (kaki) K.teks(kaki, { a: 'c', s: c.ukInfo });
    if (bawah) K.teks(bawah, { a: 'c', s: c.ukInfo });
    return L;
  },
  // Catatan Dapur → isi box, topping, tulisan ucapan
  dapur(trx, over) {
    const c = this.cfg(over).dapur, L = [], K = this._kit(L), item = c.ukItem;
    if (c.tJudul) K.teks('CATATAN DAPUR', { a: 'c', b: true, s: c.ukJudul });
    if (c.tNota) K.teks(trx.nota, { a: 'c', s: item });
    if (c.tTanggal) K.teks(fmtTgl(trx.waktu) + ' ' + fmtJam(trx.waktu), { a: 'c', s: item });
    if (trx.namaPembeli && c.tPembeli) K.teks(String(trx.namaPembeli).toUpperCase(), { a: 'c', b: true, s: c.ukPembeli });
    if ((trx.pesananId || trx.cara) && c.tCara) K.teks(trx.cara === 'Antar' ? 'ONLINE - DIANTAR' : 'ONLINE - DIAMBIL', { a: 'c', b: true, s: item });
    K.garis(c.garis, item);
    (trx.items || []).forEach((it) => {
      K.teks(it.qty + 'x ' + it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' - ' + it.varianNama : ''), { b: true, s: item });
      if (it.toppingText && c.tTopping) K.teks('  ' + it.toppingText, { s: item });
      if (it.opsiText && c.tOpsi) K.teks('  ' + it.opsiText, { s: item });
      if (it.ucapan && c.tUcapan) { K.teks('UCAPAN (' + it.keping + ' keping):', { b: true, s: item }); K.teks(it.ucapan.toUpperCase(), { a: 'c', b: true, s: c.ukUcapan }); }
      K.baris('');
    });
    return L;
  },
  // contoh transaksi untuk pratinjau & tes cetak format
  contoh() {
    return {
      nota: 'KSH-' + ymd().replace(/-/g, '').slice(2) + '-A-0012', waktu: new Date().toISOString(), kasirNama: (App.user && App.user.nama) || 'Kasir',
      namaPembeli: 'Budi', pesananId: 'PO-' + ymd().replace(/-/g, '').slice(2) + '-003', cara: 'Ambil',
      items: [
        { nama: 'Donat Box', isi: 6, qty: 1, harga: 20000, subtotal: 20000, toppingText: '2 Coklat, 2 Keju, 2 Matcha', ucapan: 'Happy Birthday Sinta', keping: 6 },
        { nama: 'Roti Keju', qty: 2, harga: 10000, subtotal: 20000 },
        { nama: 'Es Kopi Susu', qty: 1, harga: 15000, subtotal: 15000, opsiText: 'Less sugar, Large' }
      ],
      subtotal: 55000, diskon: 5000, promoNama: 'Promo Akhir Pekan', ongkir: 0, total: 50000, metode: 'Tunai', diterima: 100000, kembalian: 50000
    };
  },
  toText(lines) {
    return lines.map((l) => { const W = this.cols(l.s === 'besar' ? 'besar' : l.s === 'kecil' ? 'kecil' : 'normal'); return l.a === 'c' ? ' '.repeat(Math.max(0, Math.floor((W - (l.t || '').length) / 2))) + l.t : l.t; }).join('\n');
  },
  // HTML (dialog cetak browser & pratinjau): lebar mengikuti jumlah huruf per baris yang asli
  toHtml(lines, o = {}) {
    const n = this.cols('normal'), base = 12, kecil = (base * n / this.cols('kecil')).toFixed(2);
    const logo = o.logo !== false && App.setting('Logo_Struk') ? '<div style="text-align:center;margin-bottom:4px"><img alt="" src="' + App.setting('Logo_Struk') + '" style="width:' + ({ kecil: 35, sedang: 55, besar: 80 }[o.logoUkuran] || 55) + '%"></div>' : '';
    const baris = lines.map((l) => {
      const sz = l.s || (l.big ? 'besar' : 'normal'), al = l.a === 'c' ? 'center' : 'left', fw = l.b ? 'font-weight:700;' : '', t = esc(l.t || '') || '&nbsp;';
      if (sz === 'tinggi') return '<div style="text-align:' + al + ';height:' + (base * 1.35 * 2) + 'px;' + fw + '"><span style="display:inline-block;white-space:pre;transform:scaleY(2);transform-origin:0 0">' + t + '</span></div>';
      const fs = sz === 'kecil' ? kecil : sz === 'besar' ? base * 2 : base;
      return '<div style="white-space:pre;text-align:' + al + ';font-size:' + fs + 'px;' + fw + '">' + t + '</div>';
    }).join('');
    const satu = '<div class="struk-kertas" style="width:' + n + 'ch;font:' + base + 'px/1.35 \'Courier New\',monospace;color:#000;font-size:' + base + 'px">' + logo + baris + '</div>';
    if (o.pratinjau) return satu;
    const w = this.lebar80() ? '80mm' : '58mm';
    return Array.from({ length: o.rangkap || 1 }, () => '<div style="width:' + w + ';padding:3mm;page-break-after:always">' + satu + '</div>').join('');
  }
};

// ---------------------------------------------------------------- ESC/POS
function escpos(lines, logoCanvas, o = {}) {
  const b = [];
  const raw = (...a) => a.forEach((x) => b.push(x & 255));
  const txt = (s) => { for (const ch of s) b.push(ch.charCodeAt(0) & 255); };
  raw(0x1B, 0x40);                                              // init
  for (let k = 0; k < (o.rangkap || 1); k++) {
    if (logoCanvas) { raw(0x1B, 0x61, 1); rasterImage(b, logoCanvas); raw(0x0A); }
    lines.forEach((l) => {
      const sz = l.s || (l.big ? 'besar' : 'normal');
      raw(0x1B, 0x61, l.a === 'c' ? 1 : 0);
      raw(0x1B, 0x45, l.b ? 1 : 0);
      raw(0x1B, 0x4D, sz === 'kecil' ? 1 : 0);                  // Font B = huruf kecil
      raw(0x1D, 0x21, sz === 'besar' ? 0x11 : sz === 'tinggi' ? 0x01 : 0x00);
      txt(Receipt.ascii(l.t)); raw(0x0A);
    });
    raw(0x1D, 0x21, 0, 0x1B, 0x4D, 0, 0x1B, 0x45, 0, 0x1B, 0x61, 0);
    for (let i = 0; i < (o.jarak === undefined ? 3 : o.jarak); i++) raw(0x0A);
    if (o.potong !== false) raw(0x1D, 0x56, 0x42, 0x00);       // potong (diabaikan printer tanpa pisau)
  }
  return new Uint8Array(b);
}
function rasterImage(b, cv) {
  const w = cv.width, h = cv.height, bw = Math.ceil(w / 8);
  const px = cv.getContext('2d').getImageData(0, 0, w, h).data;
  for (let y0 = 0; y0 < h; y0 += 128) {
    const hh = Math.min(128, h - y0);
    b.push(0x1D, 0x76, 0x30, 0x00, bw & 255, (bw >> 8) & 255, hh & 255, (hh >> 8) & 255);
    for (let y = y0; y < y0 + hh; y++) for (let x8 = 0; x8 < bw; x8++) {
      let v = 0;
      for (let bit = 0; bit < 8; bit++) { const x = x8 * 8 + bit; if (x < w && px[(y * w + x) * 4] < 128) v |= 0x80 >> bit; }
      b.push(v);
    }
  }
}
async function logoForPrint(ukuran) {
  const src = App.setting('Logo_Struk'); if (!src) return null;
  try {
    const img = await dataUrlToImage(src), W = Receipt.dots();
    const target = Math.min(W, Math.round(W * ({ kecil: 0.35, sedang: 0.55, besar: 0.8 }[ukuran] || 0.55))), k = target / img.naturalWidth, h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas'); c.width = W; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, h); g.drawImage(img, Math.round((W - target) / 2), 0, target, h);
    return toMonoCanvas(c, W);
  } catch (e) { return null; }
}

// ---------------------------------------------------------------- Bluetooth
const Printer = {
  device: null, char: null,
  get mode() { return localStorage.getItem('kesh:printMode') || 'bt'; },
  set mode(v) { localStorage.setItem('kesh:printMode', v); },
  get name() { return localStorage.getItem('kesh:printerName') || ''; },
  get connected() { return !!(this.char && this.device && this.device.gatt && this.device.gatt.connected); },
  supported() { return !!navigator.bluetooth; },
  async connect(pick) {
    if (!navigator.bluetooth) throw new Error(window.KApk && KApk.aktif() ? 'Di aplikasi Android, pakai metode cetak RawBT (menu Akun → Printer struk).' : 'Browser ini tidak mendukung Bluetooth. Pakai Chrome di Android, atau ganti metode cetak di menu Akun.');
    if (this.connected) return true;
    let dev = this.device;
    if (!dev && navigator.bluetooth.getDevices) {
      try { const saved = localStorage.getItem('kesh:printerId'); dev = (await navigator.bluetooth.getDevices()).find((d) => d.id === saved) || null; } catch (e) { dev = null; }
    }
    if (!dev) {
      if (!pick) throw new Error('NEED_PICK');
      dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
    }
    if (dev !== this.device) dev.addEventListener('gattserverdisconnected', () => { this.char = null; App.hooks.status(); });
    this.device = dev;
    localStorage.setItem('kesh:printerId', dev.id); localStorage.setItem('kesh:printerName', dev.name || 'Printer Bluetooth');
    const server = await dev.gatt.connect();
    const services = await server.getPrimaryServices();
    this.char = null;
    for (const s of services) {
      const chars = await s.getCharacteristics();
      const c = chars.find((x) => x.properties.writeWithoutResponse || x.properties.write);
      if (c) { this.char = c; break; }
    }
    if (!this.char) throw new Error('Printer tersambung, tapi jalur cetaknya tidak ditemukan. Coba metode RawBT.');
    App.hooks.status();
    return true;
  },
  async forget() { try { this.device && this.device.gatt.disconnect(); } catch (e) {} this.device = null; this.char = null; localStorage.removeItem('kesh:printerId'); localStorage.removeItem('kesh:printerName'); App.hooks.status(); },
  async write(bytes) {
    const c = this.char, CH = 180, noResp = c.properties.writeWithoutResponse;
    for (let i = 0; i < bytes.length; i += CH) {
      const part = bytes.slice(i, i + CH);
      if (noResp && c.writeValueWithoutResponse) await c.writeValueWithoutResponse(part);
      else if (c.writeValueWithResponse) await c.writeValueWithResponse(part);
      else await c.writeValue(part);
      await sleep(noResp ? 25 : 5);
    }
  },
  // Pintu utama: cetak daftar baris dengan metode yang dipilih
  // jenis: 'struk' | 'dapur' → jumlah rangkap, jarak akhir, potong & logo mengikuti Format struk
  async print(lines, { logo = true, jenis = 'struk', cfg = null } = {}) {
    const mode = this.mode, c = Receipt.cfg(cfg)[jenis === 'dapur' ? 'dapur' : 'struk'];
    const pakaiLogo = logo && jenis !== 'dapur' && c.logo !== false;
    const o = { rangkap: c.rangkap, jarak: c.jarak, potong: c.potong, logo: pakaiLogo, logoUkuran: c.logoUkuran };
    if (mode === 'browser') return this.browserPrint(lines, o);
    const bytes = escpos(lines, pakaiLogo ? await logoForPrint(c.logoUkuran) : null, o);
    if (mode === 'rawbt') {
      let s = ''; bytes.forEach((x) => { s += String.fromCharCode(x); });
      location.href = 'rawbt:base64,' + btoa(s);
      return true;
    }
    try {
      try { await this.connect(false); } catch (e) { if (e.message === 'NEED_PICK') await this.connect(true); else throw e; }
      await this.write(bytes);
      return true;
    } catch (e) {
      if (e && e.name === 'NotFoundError') { toast('Pemilihan printer dibatalkan.', 'warn'); return false; }
      this.char = null; App.hooks.status();
      const pilih = await Modal.confirm('Gagal mencetak', esc(e.message || 'Printer tidak merespons.') + '<br><br>Cetak lewat dialog cetak browser saja?', { ok: 'Cetak lewat browser' });
      if (pilih) this.browserPrint(lines, o);
      return false;
    }
  },
  browserPrint(lines, o = {}) {
    const area = $('#print-area');
    area.innerHTML = Receipt.toHtml(lines, o);
    setTimeout(() => { window.print(); }, 150);
    return true;
  },
  async test() {
    const W = Receipt.cols('normal');
    const lines = [{ a: 'c', t: App.setting('Nama_Usaha', 'Teras Visena').toUpperCase(), b: true }, { a: 'c', t: 'Tes cetak Kesh' }, { a: 'l', t: '-'.repeat(W) }, { a: 'l', t: Receipt.lr('Lebar kertas', App.setting('Lebar_Kertas', '58') + ' mm', W) }, { a: 'l', t: Receipt.lr('Waktu', fmtJam(new Date()), W) }, { a: 'c', t: 'Printer siap dipakai' }];
    return this.print(lines, { cfg: { struk: { rangkap: 1 } } });
  }
};

function shareWhatsApp(trx) {
  const text = Receipt.toText(Receipt.struk(trx));
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
