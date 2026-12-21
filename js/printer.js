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

// ---------------------------------------------------------------- penyusun baris struk
const Receipt = {
  cols() { return String(App.setting('Lebar_Kertas', '58')) === '80' ? 48 : 32; },
  dots() { return String(App.setting('Lebar_Kertas', '58')) === '80' ? 576 : 384; },
  ascii(s) {
    return String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/×/g, 'x').replace(/[–—]/g, '-')
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[•·]/g, '-').replace(/[^\x20-\x7E\n]/g, '');
  },
  wrap(s, w) {
    const words = this.ascii(s).split(/\s+/), out = []; let cur = '';
    words.forEach((wd) => {
      while (wd.length > w) { if (cur) { out.push(cur); cur = ''; } out.push(wd.slice(0, w)); wd = wd.slice(w); }
      if (!cur) cur = wd; else if ((cur + ' ' + wd).length <= w) cur += ' ' + wd; else { out.push(cur); cur = wd; }
    });
    if (cur) out.push(cur);
    return out.length ? out : [''];
  },
  lr(l, r, w) { l = this.ascii(l); r = this.ascii(r); const space = w - r.length - 1; if (l.length > space) l = l.slice(0, Math.max(0, space)); return l + ' '.repeat(Math.max(1, w - l.length - r.length)) + r; },
  money(n) { return Math.round(num(n)).toLocaleString('id-ID'); },
  // Struk pembeli → daftar baris {a: 'c'|'l', t, b(bold), big}
  struk(trx) {
    const W = this.cols(), L = [], dash = '-'.repeat(W);
    const push = (t, o = {}) => L.push(Object.assign({ a: 'l', t }, o));
    const nama = App.setting('Nama_Usaha', 'Teras Visena');
    this.wrap(nama.toUpperCase(), W).forEach((t) => push(t, { a: 'c', b: true, big: W >= 32 && nama.length <= W / 2 }));
    const tag = App.setting('Tagline', ''); if (tag) this.wrap(tag, W).forEach((t) => push(t, { a: 'c' }));
    const alamat = App.setting('Alamat', ''); if (alamat) this.wrap(alamat, W).forEach((t) => push(t, { a: 'c' }));
    const wa = App.setting('No_WA', ''); if (wa) push('WA ' + wa, { a: 'c' });
    push(dash);
    push('No   : ' + trx.nota); push('Tgl  : ' + fmtTgl(trx.waktu) + ' ' + fmtJam(trx.waktu)); push('Kasir: ' + (trx.kasirNama || trx.kasir));
    if (trx.namaPembeli) this.wrap('a.n. : ' + trx.namaPembeli, W).forEach((t) => push(t, { b: true }));
    if (trx.pesananId) push('Pesanan online ' + trx.pesananId + (trx.cara === 'Antar' ? ' (diantar)' : ''));
    push(dash);
    trx.items.forEach((it) => {
      const title = it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' - ' + it.varianNama : '');
      this.wrap(title, W).forEach((t) => push(t));
      push(this.lr('  ' + it.qty + ' x ' + this.money(it.harga), this.money(it.subtotal), W));
      if (it.toppingText) this.wrap('  ' + it.toppingText, W).forEach((t) => push(t));
      if (it.opsiText) this.wrap('  ' + it.opsiText, W).forEach((t) => push(t));
      if (it.ucapan) this.wrap('  Ucapan: ' + it.ucapan + ' (' + it.keping + ' kpg)', W).forEach((t) => push(t));
    });
    push(dash);
    push(this.lr('Subtotal', this.money(trx.subtotal), W));
    if (num(trx.diskon) > 0) push(this.lr(trx.promoNama || 'Diskon', '-' + this.money(trx.diskon), W));
    if (num(trx.ongkir) > 0) push(this.lr('Ongkir', this.money(trx.ongkir), W));
    push(this.lr('TOTAL', this.money(trx.total), W), { b: true });
    push(this.lr(trx.metode, this.money(trx.metode === 'Tunai' ? trx.diterima : trx.total), W));
    if (trx.metode === 'Tunai') push(this.lr('Kembali', this.money(trx.kembalian), W));
    push(dash);
    this.wrap(App.setting('Catatan_Struk', 'Terima kasih'), W).forEach((t) => push(t, { a: 'c' }));
    return L;
  },
  // Catatan Dapur → isi box, topping, tulisan ucapan (besar)
  dapur(trx) {
    const W = this.cols(), L = [], dash = '-'.repeat(W);
    const push = (t, o = {}) => L.push(Object.assign({ a: 'l', t }, o));
    push('CATATAN DAPUR', { a: 'c', b: true, big: true });
    push(trx.nota, { a: 'c' }); push(fmtTgl(trx.waktu) + ' ' + fmtJam(trx.waktu), { a: 'c' });
    if (trx.namaPembeli) this.wrap(String(trx.namaPembeli).toUpperCase(), Math.floor(W / 2)).forEach((t) => push(t, { a: 'c', b: true, big: true }));
    if (trx.pesananId || trx.cara) push((trx.cara === 'Antar' ? 'ONLINE - DIANTAR' : 'ONLINE - DIAMBIL'), { a: 'c', b: true });
    push(dash);
    trx.items.forEach((it) => {
      this.wrap(it.qty + 'x ' + it.nama + (it.isi ? ' isi ' + it.isi : '') + (it.varianNama ? ' - ' + it.varianNama : ''), W).forEach((t) => push(t, { b: true }));
      if (it.toppingText) this.wrap('  ' + it.toppingText, W).forEach((t) => push(t));
      if (it.opsiText) this.wrap('  ' + it.opsiText, W).forEach((t) => push(t));
      if (it.ucapan) { push('UCAPAN (' + it.keping + ' keping):', { b: true }); this.wrap(it.ucapan.toUpperCase(), Math.floor(W / 2)).forEach((t) => push(t, { a: 'c', b: true, big: true })); }
      push('');
    });
    return L;
  },
  toText(lines) { const W = this.cols(); return lines.map((l) => l.a === 'c' ? ' '.repeat(Math.max(0, Math.floor((W - l.t.length) / 2))) + l.t : l.t).join('\n'); },
  toHtml(lines) {
    const w = this.cols() === 48 ? '80mm' : '58mm';
    return '<div style="width:' + w + ';padding:3mm;font:12px/1.35 \'Courier New\',monospace;color:#000">' +
      (App.setting('Logo_Struk') ? '<div style="text-align:center"><img src="' + App.setting('Logo_Struk') + '" style="width:60%;max-width:200px"></div>' : '') +
      lines.map((l) => '<div style="white-space:pre;text-align:' + (l.a === 'c' ? 'center' : 'left') + ';' + (l.b ? 'font-weight:700;' : '') + (l.big ? 'font-size:16px;' : '') + '">' + esc(l.t || ' ') + '</div>').join('') + '</div>';
  }
};

// ---------------------------------------------------------------- ESC/POS
function escpos(lines, logoCanvas) {
  const b = [];
  const raw = (...a) => a.forEach((x) => b.push(x & 255));
  const txt = (s) => { for (const ch of s) b.push(ch.charCodeAt(0) & 255); };
  raw(0x1B, 0x40);                                              // init
  if (logoCanvas) { raw(0x1B, 0x61, 1); rasterImage(b, logoCanvas); raw(0x0A); }
  lines.forEach((l) => {
    raw(0x1B, 0x61, l.a === 'c' ? 1 : 0);
    raw(0x1B, 0x45, l.b ? 1 : 0);
    raw(0x1D, 0x21, l.big ? 0x11 : 0x00);
    txt(Receipt.ascii(l.t)); raw(0x0A);
  });
  raw(0x1D, 0x21, 0, 0x1B, 0x45, 0, 0x1B, 0x61, 0);
  raw(0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x42, 0x00);               // feed + potong (diabaikan printer tanpa pisau)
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
async function logoForPrint() {
  const src = App.setting('Logo_Struk'); if (!src) return null;
  try {
    const img = await dataUrlToImage(src), W = Receipt.dots();
    const target = Math.min(W, Math.round(W * 0.55)), k = target / img.naturalWidth, h = Math.round(img.naturalHeight * k);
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
  async print(lines, { logo = true } = {}) {
    const mode = this.mode;
    if (mode === 'browser') return this.browserPrint(lines);
    const bytes = escpos(lines, logo ? await logoForPrint() : null);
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
      if (pilih) this.browserPrint(lines);
      return false;
    }
  },
  browserPrint(lines) {
    const area = $('#print-area');
    area.innerHTML = Receipt.toHtml(lines);
    setTimeout(() => { window.print(); }, 150);
    return true;
  },
  async test() {
    const W = Receipt.cols();
    const lines = [{ a: 'c', t: App.setting('Nama_Usaha', 'Teras Visena').toUpperCase(), b: true }, { a: 'c', t: 'Tes cetak Kesh' }, { a: 'l', t: '-'.repeat(W) }, { a: 'l', t: Receipt.lr('Lebar kertas', App.setting('Lebar_Kertas', '58') + ' mm', W) }, { a: 'l', t: Receipt.lr('Waktu', fmtJam(new Date()), W) }, { a: 'c', t: 'Printer siap dipakai' }];
    return this.print(lines);
  }
};

function shareWhatsApp(trx) {
  const text = Receipt.toText(Receipt.struk(trx));
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
