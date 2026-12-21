/* =========================================================================
   Kesh — inti: utilitas, ikon, penyimpanan lokal (IndexedDB), API,
   antrean sinkron offline, router SPA, toast & modal.
   ========================================================================= */
'use strict';

// ---------------------------------------------------------------- utilitas
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const rp = (n) => 'Rp' + Math.round(num(n)).toLocaleString('id-ID');
const rpShort = (n) => { n = num(n); const a = Math.abs(n); if (a >= 1e9) return 'Rp' + (n / 1e9).toFixed(1).replace('.', ',') + 'M'; if (a >= 1e6) return 'Rp' + (n / 1e6).toFixed(1).replace('.', ',') + 'jt'; if (a >= 1e3) return 'Rp' + Math.round(n / 1e3) + 'rb'; return rp(n); };
const pad = (n, l = 2) => String(n).padStart(l, '0');
const ymd = (d = new Date()) => { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fmtTgl = (d) => { d = new Date(d); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
const fmtJam = (d) => { d = new Date(d); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const fmtTglPanjang = (d) => { d = new Date(d); return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const hashStr = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- ikon (garis, gaya Lucide)
const ICONS = {
  kasir: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9h18"/><path d="M9 20v-6h6v6"/>',
  riwayat: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  laporan: '<path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>',
  menu: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M9 7h7M9 11h5"/>',
  hpp: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
  promo: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  akun: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 14v.01M14 21h.01M17.5 21H21v-3.5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14 0"/><path d="M1.4 9a16 16 0 0 1 21.2 0"/><path d="M8.5 16.4a6 6 0 0 1 7 0"/><path d="M12 20h.01"/>',
  wifioff: '<path d="M2 2l20 20"/><path d="M8.5 16.4a6 6 0 0 1 7 0"/><path d="M5 12.55a11 11 0 0 1 5.17-2.39"/><path d="M10.7 5.07A16 16 0 0 1 22.6 9"/><path d="M1.4 9a16 16 0 0 1 4.7-2.9"/><path d="M12 20h.01"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  chevron: '<path d="M9 18l6-6-6-6"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z"/>',
  device: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  warn: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  wa: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6"/><path d="M15.5 7.5l3 3L22 7l-3-3"/>',
  cup: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  backspace: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M18 9l-6 6M12 9l6 6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  pesanan: '<path d="M6 7h12l1 13H5L6 7z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  map: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  antar: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M3 6h9v8M12 9h4l3 4v4"/>',
  store: '<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const icon = (name, cls = 'ico') => '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

// Logo K bawaan Kesh (dipakai bila usaha belum mengunggah logo)
const KESH_MARK = '<svg viewBox="30 28 148 140" aria-hidden="true"><g fill="#F3E6CC"><rect x="58" y="46" width="24" height="108"/><rect x="44" y="42" width="52" height="9" rx="1"/><rect x="44" y="149" width="52" height="9" rx="1"/><polygon points="82,104 98,92 152,149 124,149"/><rect x="114" y="149" width="50" height="9" rx="1"/></g><g fill="#B8894A"><polygon points="80,100 136,52 143,60 87,108"/><polygon points="160,36 145,76 138,57 119,47"/></g></svg>';

// ---------------------------------------------------------------- IndexedDB
const DB = {
  _p: null,
  open() {
    if (this._p) return this._p;
    this._p = new Promise((res, rej) => {
      const r = indexedDB.open('kesh', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('kv');
        d.createObjectStore('outbox', { keyPath: 'id' });
        const t = d.createObjectStore('trx', { keyPath: 'clientId' });
        t.createIndex('tgl', 'tgl');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return this._p;
  },
  async _tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), s = t.objectStore(store);
      let out; const req = fn(s);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Penyimpanan perangkat gagal'));
    });
  },
  get(k) { return this._tx('kv', 'readonly', (s) => s.get(k)); },
  set(k, v) { return this._tx('kv', 'readwrite', (s) => s.put(v, k)); },
  del(k) { return this._tx('kv', 'readwrite', (s) => s.delete(k)); },
  all(store) { return this._tx(store, 'readonly', (s) => s.getAll()); },
  put(store, v) { return this._tx(store, 'readwrite', (s) => s.put(v)); },
  remove(store, k) { return this._tx(store, 'readwrite', (s) => s.delete(k)); },
  getOne(store, k) { return this._tx(store, 'readonly', (s) => s.get(k)); },
  byIndex(store, idx, val) { return this._tx(store, 'readonly', (s) => s.index(idx).getAll(val)); },
  count(store) { return this._tx(store, 'readonly', (s) => s.count()); }
};

// ---------------------------------------------------------------- pengukur kecepatan
const Perf = {
  rows: [],
  add(action, total, server) { this.rows.push({ action, total, server: server ?? null, net: server != null ? total - server : null, at: new Date().toLocaleTimeString() }); if (this.rows.length > 200) this.rows.shift(); },
  table() { console.table(this.rows.slice(-30)); }
};
window.Perf = Perf;

// ---------------------------------------------------------------- state aplikasi
const App = {
  session: null,          // {token, exp, user:{username,nama,role}, device:{kode}, lastAuth}
  menu: null,             // data menu (tanpa HPP)
  menuVer: '',
  menuAt: 0,
  owner: null,            // data khusus Owner (HPP, bahan, resep, pengguna) — tidak pernah untuk karyawan
  outboxCount: 0,
  syncing: null,          // [terkirim, total] saat mengirim
  get isOwner() { return !!(this.session && this.session.user.role === 'owner'); },
  get user() { return this.session ? this.session.user : null; },
  setting(k, d = '') { const s = (this.menu && this.menu.pengaturan) || {}; return s[k] !== undefined && s[k] !== '' ? s[k] : d; },
  hooks: { status: () => {}, menuChanged: () => {}, ownerChanged: () => {}, sessionExpired: () => {}, po: () => {} }
};
const deviceId = (() => { let id = localStorage.getItem('kesh:deviceId'); if (!id) { id = uuid(); localStorage.setItem('kesh:deviceId', id); } return id; })();

// ---------------------------------------------------------------- API (fetch ke GAS)
const READ_ACTIONS = /^(bootstrap|riwayat|detailNota|laporan|log|cekPinOwner|pesananPing|pesananList|buktiBayar|pesananBaru|fcmStatus)$/;
async function apiOnce(action, data, timeout, reqId) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout), t0 = performance.now();
  try {
    const res = await fetch(window.KESH_CONFIG.GAS_URL, {
      method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },          // wajib: hindari CORS preflight
      body: JSON.stringify({ action, token: (App.session && App.session.token) || '', reqId, data: data || {} })
    });
    const text = await res.text();
    try { const j = JSON.parse(text); Perf.add(action, Math.round(performance.now() - t0), j.ms); return j; }
    catch (e) { return { success: false, network: true, retryable: res.status >= 500 || res.status === 429, message: 'Server membalas HTTP ' + res.status + ' (bukan JSON). Periksa URL di js/config.js.' }; }
  } catch (err) {
    return { success: false, network: true, retryable: true, message: err.name === 'AbortError' ? 'Server terlalu lama merespons.' : 'Koneksi terputus.' };
  } finally { clearTimeout(timer); }
}
async function api(action, data, opt = {}) {
  if (navigator.onLine === false && !opt.force) return { success: false, network: true, offline: true, message: 'Perangkat sedang offline.' };
  const isRead = READ_ACTIONS.test(action);
  const reqId = isRead ? '' : (opt.reqId || uuid());
  const tries = opt.tries || (isRead ? 3 : 2);
  let res;
  for (let i = 0; i < tries; i++) {
    if (i) { await sleep(1200 * i); if (navigator.onLine === false) break; }
    res = await apiOnce(action, data, opt.timeout || (isRead ? (i ? 40000 : 25000) : 90000), reqId);
    if (res.success || !res.retryable && !(res.data && res.data.retry)) break;
  }
  if (!res.success && res.data && res.data.code === 'AUTH' && action !== 'login') App.hooks.sessionExpired();
  return res;
}
function warmUpServer() {
  const u = window.KESH_CONFIG.GAS_URL;
  if (!u || u.indexOf('GANTI_') >= 0 || navigator.onLine === false) return;
  fetch(u + '?ping=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
}

// ---------------------------------------------------------------- antrean sinkron (offline-first)
const Sync = {
  timer: null, backoff: 30000, running: false,
  async refreshCount() {
    const all = await DB.all('outbox').catch(() => []);
    App.outboxCount = all.filter((x) => x.kind === 'trx' && !x.failed).length;
    App.failedCount = all.filter((x) => x.failed).length;
    App.hooks.status();
    return all;
  },
  async enqueue(kind, payload) {
    const item = { id: kind === 'trx' ? payload.clientId : uuid(), kind, payload, created: Date.now(), tries: 0 };
    await DB.put('outbox', item);
    await this.refreshCount();
    this.kick();
    return item;
  },
  kick(delay = 300) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), delay); },
  async run() {
    if (this.running || !App.session) return;
    let items = (await this.refreshCount()).filter((x) => !x.failed).sort((a, b) => a.created - b.created);
    if (!items.length) { this.backoff = 30000; return; }
    if (navigator.onLine === false) { App.hooks.status(); return; }
    this.running = true;
    const total = items.length; let done = 0;
    App.syncing = [0, total]; App.hooks.status();
    try {
      while (items.length) {
        const batch = items.slice(0, 20); items = items.slice(20);
        const trx = batch.filter((x) => x.kind === 'trx').map((x) => x.payload);
        const aksi = batch.filter((x) => x.kind === 'aksi').map((x) => Object.assign({ id: x.id }, x.payload));
        const res = await api('sync', { trx, aksi, deviceKode: App.session.device && App.session.device.kode }, { reqId: 'sync-' + batch.map((x) => x.id).join('|').slice(0, 80) + '-' + batch.length });
        if (!res.success) throw new Error(res.message || 'Gagal mengirim');
        if (res.data.pembeli) Pembeli.server(res.data.pembeli);
        for (const x of batch) {
          const r = x.kind === 'trx' ? res.data.trx[x.id] : res.data.aksi[x.id];
          if (r === 'ok' || r === 'dup') {
            await DB.remove('outbox', x.id);
            if (x.kind === 'trx') { const t = await DB.getOne('trx', x.id); if (t) { t.sync = 'Terkirim'; t.syncAt = Date.now(); await DB.put('trx', t); } }
          } else {
            x.failed = true; x.error = String(r || 'Tidak ada jawaban').replace(/^error:/, ''); x.tries++;
            await DB.put('outbox', x);
            if (x.kind === 'trx') { const t = await DB.getOne('trx', x.id); if (t) { t.sync = 'Gagal'; t.syncMsg = x.error; await DB.put('trx', t); } }
          }
          done++; App.syncing = [done, total]; App.hooks.status();
        }
      }
      this.backoff = 30000;
      document.dispatchEvent(new CustomEvent('kesh:synced'));
    } catch (e) {
      this.backoff = Math.min(this.backoff * 2, 600000);
      this.kick(this.backoff);
    } finally {
      this.running = false; App.syncing = null;
      await this.refreshCount();
    }
  },
  async retryFailed() {
    const all = await DB.all('outbox');
    for (const x of all.filter((y) => y.failed)) { x.failed = false; await DB.put('outbox', x); }
    this.kick(0);
  }
};
window.addEventListener('online', () => { App.hooks.status(); Sync.kick(500); warmUpServer(); });
window.addEventListener('offline', () => App.hooks.status());
setInterval(() => { if (App.outboxCount && !Sync.running) Sync.run(); }, 60000);

// ---------------------------------------------------------------- toast
function toast(msg, type = 'ok', ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'ok' ? '' : type);
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, ms);
}

// ---------------------------------------------------------------- modal
// ---------------------------------------------------------------- tombol Kembali HP/browser
// Setiap jendela (modal) yang terbuka = satu "lapisan". Tombol Kembali menutup lapisan teratas dulu,
// baru mundur ke halaman sebelumnya. Satu entri riwayat penjaga dipakai bersama oleh semua lapisan.
const Back = {
  layers: [], guard: false, skip: 0, t: null,
  push(fn) {
    this.layers.push(fn); clearTimeout(this.t);
    if (!this.guard) { history.pushState({ kg: Date.now() }, ''); this.guard = true; }
    return fn;
  },
  drop(fn) {
    const i = this.layers.lastIndexOf(fn); if (i < 0) return;
    this.layers.splice(i, 1);
    if (this.layers.length || !this.guard) return;
    clearTimeout(this.t);
    this.t = setTimeout(() => {                     // jeda kecil: bila jendela lain langsung dibuka, penjaga dipakai ulang
      if (this.layers.length || !this.guard) return;
      this.guard = false;
      if (history.state && history.state.kg) { this.skip++; history.back(); }
    }, 80);
  },
  pageChanged() { this.layers = []; this.guard = false; clearTimeout(this.t); }
};
window.addEventListener('popstate', (e) => {
  if (Back.skip) { Back.skip--; return; }
  if (Back.guard) {
    Back.guard = false;
    const fn = Back.layers.pop();
    if (Back.layers.length) { history.pushState({ kg: Date.now() }, ''); Back.guard = true; }
    if (fn) fn(true);
    return;
  }
  if (e.state && e.state.kg && !Back.layers.length) { Back.skip++; history.back(); }   // penjaga lama → lewati
});

const Modal = {
  open({ title = '', body = '', foot = '', cls = '', onClose, head } = {}) {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="modal ' + cls + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      (head !== undefined ? head : '<div class="modal-head"><h3>' + esc(title) + '</h3><button class="icon-btn" data-close aria-label="Tutup">' + icon('x') + '</button></div>') +
      '<div class="modal-body">' + body + '</div>' + (foot ? '<div class="modal-foot">' + foot + '</div>' : '') + '</div>';
    const close = (fromBack) => { if (!ov.isConnected) return; ov.remove(); document.removeEventListener('keydown', onKey); if (fromBack !== true) Back.drop(close); onClose && onClose(); };
    Back.push(close);
    const onKey = (e) => { if (e.key === 'Escape' && ov === $('#modals').lastElementChild) close(); };
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    $('#modals').appendChild(ov);
    const m = ov.firstElementChild; m.close = () => close();
    setTimeout(() => { const f = m.querySelector('[autofocus]'); if (f) f.focus(); }, 50);
    return m;
  },
  confirm(title, text, { ok = 'Ya, lanjutkan', danger = false } = {}) {
    return new Promise((res) => {
      let v = false;
      const m = this.open({ title, body: '<p style="margin:4px 0 8px;line-height:1.5">' + text + '</p>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + esc(ok) + '</button>', onClose: () => res(v) });
      m.querySelector('[data-ok]').onclick = () => { v = true; m.close(); };
    });
  },
  prompt(title, label, { value = '', placeholder = '', ok = 'Simpan', textarea = false, type = 'text' } = {}) {
    return new Promise((res) => {
      let v = null;
      const inp = textarea ? '<textarea class="input" id="pv" placeholder="' + esc(placeholder) + '" autofocus>' + esc(value) + '</textarea>' : '<input class="input" id="pv"' + (type === 'number' ? ' type="number" inputmode="numeric" min="0"' : '') + ' value="' + esc(value) + '" placeholder="' + esc(placeholder) + '" autofocus>';
      const m = this.open({ title, body: '<div class="field"><label for="pv">' + esc(label) + '</label>' + inp + '</div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" data-ok>' + esc(ok) + '</button>', onClose: () => res(v) });
      m.querySelector('[data-ok]').onclick = () => { v = m.querySelector('#pv').value.trim(); m.close(); };
    });
  },
  // Dialog PIN 6 digit dengan keypad; check(pin) → true/false atau pesan error
  pin(title, sub, check) {
    return new Promise((res) => {
      let pin = '', okv = null;
      const m = this.open({
        title, cls: '', body: '<p class="muted" style="margin:0 0 14px">' + esc(sub || '') + '</p><div class="pinboxes" id="pb">' + '<span></span>'.repeat(6) + '</div><div id="pe" class="field-err" style="min-height:20px;margin:8px 0"></div><div class="keypad">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button type="button" data-k="' + n + '">' + n + '</button>').join('') + '<button type="button" data-k="c">C</button><button type="button" data-k="0">0</button><button type="button" data-k="b" aria-label="Hapus">' + icon('backspace') + '</button></div>',
        onClose: () => res(okv)
      });
      const paint = () => $$('#pb span', m).forEach((s, i) => s.classList.toggle('on', i < pin.length));
      const press = async (k) => {
        if (k === 'b') pin = pin.slice(0, -1); else if (k === 'c') pin = ''; else if (pin.length < 6) pin += k;
        paint();
        if (pin.length === 6) {
          $('#pe', m).innerHTML = '<span class="spin" style="display:inline-block;vertical-align:-3px"></span>';
          const r = await check(pin);
          if (r === true) { okv = pin; m.close(); } else { $('#pe', m).textContent = typeof r === 'string' ? r : 'PIN salah.'; pin = ''; paint(); }
        }
      };
      m.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => press(b.dataset.k));
      const kd = (e) => { if (!m.isConnected) return document.removeEventListener('keydown', kd); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('b'); };
      document.addEventListener('keydown', kd);
    });
  }
};

// tombol → spinner selama proses
// Tombol sedang memproses: tidak bisa ditekan lagi + abu-abu sampai selesai
async function busy(btn, fn) {
  if (!btn) return fn();
  if (btn.classList.contains('is-busy')) return;
  const html = btn.innerHTML; btn.disabled = true; btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = '<span class="spin"></span>' + esc(btn.dataset.busy || '');
  try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy'); btn.innerHTML = html; } }
}
// Kunci tombol simpan berdasarkan id selama data dikirim ke server (tetap terkunci walau halaman digambar ulang)
const Saving = {
  ids: new Map(),
  async run(id, label, fn) {
    if (this.ids.has(id)) return;
    this.ids.set(id, label || ' Menyimpan…'); this.apply();
    try { return await fn(); } finally { this.ids.delete(id); this.apply(id); }
  },
  apply(done) {
    this.ids.forEach((label, id) => { const b = document.getElementById(id); if (b && !b.classList.contains('is-busy')) { b.dataset.html = b.innerHTML; b.disabled = true; b.classList.add('is-busy'); b.innerHTML = '<span class="spin"></span>' + esc(label); } });
    if (done) { const b = document.getElementById(done); if (b && b.classList.contains('is-busy') && b.dataset.html !== undefined) { b.disabled = false; b.classList.remove('is-busy'); b.innerHTML = b.dataset.html; delete b.dataset.html; } }
  }
};
new MutationObserver(() => { if (Saving.ids.size) Saving.apply(); }).observe(document.documentElement, { childList: true, subtree: true });

// ---------------------------------------------------------------- router SPA (halaman tidak dibuang)
const Pages = {};
function registerPage(name, def) { Pages[name] = Object.assign({ owner: false, title: name }, def); }
function go(name, param) { const h = '#/' + name + (param ? '/' + encodeURIComponent(param) : ''); if (location.hash === h) route(); else location.hash = h; }
function route() {
  if (!App.session) return;
  let [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  let def = Pages[name];
  if (!def || (def.owner && !App.isOwner)) { name = 'kasir'; def = Pages.kasir; }
  const host = $('#pages');
  let el = host.querySelector('.page[data-page="' + name + '"]');
  if (!el) { el = document.createElement('section'); el.className = 'page'; el.dataset.page = name; el.innerHTML = def.template(); host.appendChild(el); def.init && def.init(el); }
  $$('.page', host).forEach((p) => { p.hidden = p !== el; });
  if (App.currentPage !== name) Back.pageChanged();
  App.currentPage = name;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
  const t = $('#topTitle'); if (t) t.textContent = def.title;
  document.body.dataset.page = name;
  def.show && def.show(el, param && decodeURIComponent(param));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------- data menu (helper)
const M = {
  list(k) { return (App.menu && App.menu[k]) || []; },
  kategori() { return this.list('kategori').slice().sort((a, b) => num(a.Urutan) - num(b.Urutan)); },
  produk(id) { return this.list('produk').find((p) => p.ID === id); },
  paketOf(pid) { return this.list('paket').filter((b) => b.ID_Produk === pid).sort((a, b) => num(a.Isi) - num(b.Isi)); },
  varianOf(pid) { return this.list('varian').filter((v) => v.ID_Produk === pid).sort((a, b) => num(a.Urutan) - num(b.Urutan)); },
  toppings() { return this.list('topping').slice().sort((a, b) => num(a.Urutan) - num(b.Urutan)); },
  addonUcapan() { return this.list('addon')[0] || null; },
  opsiGroups() { const g = {}; this.list('opsi').forEach((o) => { (g[o.Grup] = g[o.Grup] || []).push(o); }); return g; },
  hargaMulai(p) {
    if (p.Tipe_Jual === 'Box') { const b = this.paketOf(p.ID); return b.length ? num(b[0].Harga_Jual) : 0; }
    if (p.Tipe_Jual === 'Varian') { const v = this.varianOf(p.ID); return v.length ? Math.min(...v.map((x) => num(x.Harga_Jual))) : 0; }
    return num(p.Harga_Jual);
  }
};

// Simpan menu ke perangkat agar aplikasi langsung tampil (juga saat offline)
async function applyBoot(boot) {
  if (!boot) return;
  if (boot.menu) {
    App.menu = boot.menu; App.menuVer = boot.ver; App.menuAt = Date.now();
    await DB.set('menu', { ver: boot.ver, at: App.menuAt, data: boot.menu });
    App.hooks.menuChanged();
  } else if (boot.same) {
    App.menuAt = Date.now();
    const c = await DB.get('menu'); if (c) { c.at = App.menuAt; await DB.set('menu', c); }
  }
  if (boot.pembeli) Pembeli.server(boot.pembeli);
  if (boot.po) App.hooks.po(boot.po);
  if (boot.owner && App.isOwner) { App.owner = boot.owner; }
  if (App.owner && App.isOwner && (boot.owner || boot.pending)) {
    App.owner.pending = boot.pending || App.owner.pending || [];
    await DB.set('owner:' + App.user.username, App.owner); App.hooks.ownerChanged();
  }
}
async function refreshMenu(force) {
  if (!App.session || navigator.onLine === false) return;
  const res = await api('bootstrap', { ver: force ? '' : App.menuVer, hasOwner: !!App.owner });
  if (res.success) await applyBoot(res.data);
  return res;
}

// ---------------------------------------------------------------- muat pustaka dari CDN saat dibutuhkan
const _libs = {};
function loadScript(src) {
  if (_libs[src]) return _libs[src];
  _libs[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => { delete _libs[src]; rej(new Error('Gagal memuat pustaka (butuh internet).')); }; document.head.appendChild(s); });
  return _libs[src];
}

// ---------------------------------------------------------------- gambar: perkecil & olah di perangkat
function fileToImage(file) {
  return new Promise((res, rej) => { const url = URL.createObjectURL(file); const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('Berkas bukan gambar yang valid.')); img.src = url; });
}
function dataUrlToImage(src) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error('Gambar gagal dibaca.')); img.src = src; });
}
// Potong persegi di tengah lalu perkecil
function squareCanvas(img, size, bg) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, size, size); }
  const s = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = ((img.naturalWidth || img.width) - s) / 2, sy = ((img.naturalHeight || img.height) - s) / 2;
  g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  return c;
}
function resizeCanvas(img, maxW) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, maxW / w);
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
// Versi hitam-putih untuk printer thermal
function toMonoCanvas(img, width) {
  const w = width, k = w / (img.naturalWidth || img.width), h = Math.round((img.naturalHeight || img.height) * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const a = p[i + 3] / 255, lum = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) * a + 255 * (1 - a);
    const v = lum < 150 ? 0 : 255; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

// ---------------------------------------------------------------- nama pembeli default: "Pembeli N" (urutan pembeli hari itu)
// N = jumlah transaksi hari ini (dari server saat sinkron terakhir, atau hitungan perangkat bila lebih besar) + 1
const Pembeli = {
  _s: null,
  async load() { if (!this._s) this._s = (await DB.get('pembeliSeq')) || { day: '', n: 0, srv: 0 }; if (this._s.day !== ymd()) this._s = { day: ymd(), n: 0, srv: 0 }; return this._s; },
  async preview() { const s = await this.load(); return 'Pembeli ' + (Math.max(s.n, s.srv) + 1); },
  async take() { const s = await this.load(); s.n = Math.max(s.n, s.srv) + 1; await DB.set('pembeliSeq', s); return 'Pembeli ' + s.n; },
  async server(p) { if (!p || p.tgl !== ymd()) return; const s = await this.load(); s.srv = Math.max(s.srv, num(p.n)); await DB.set('pembeliSeq', s); }
};

// ---------------------------------------------------------------- nomor nota offline (kode perangkat)
async function nextNota() {
  const d = new Date(), key = String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate());
  const seq = (await DB.get('notaSeq')) || {};
  const n = (seq.day === key ? seq.n : 0) + 1;
  await DB.set('notaSeq', { day: key, n });
  const kode = (App.session.device && App.session.device.kode) || 'X';
  return 'KSH-' + key + '-' + kode + '-' + pad(n, 4);
}
