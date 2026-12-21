/* =========================================================================
   Kesh — boot, login (online & offline), kerangka tampilan, status sinkron
   ========================================================================= */
'use strict';

const NAV = [
  ['kasir', 'Kasir', false], ['pesanan', 'Pesanan', false], ['riwayat', 'Riwayat', false], ['laporan', 'Laporan', true],
  ['menu', 'Menu', true], ['hpp', 'HPP', true], ['promo', 'Promo', true], ['akun', 'Akun', false]
];
const SESSION_HOURS = 12;          // minta PIN lagi setelah 12 jam

function brandMark() {
  const logo = App.setting('Logo');
  return '<span class="brand-mark' + (logo ? ' has-logo' : '') + '">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : KESH_MARK) + '</span>';
}

// ---------------------------------------------------------------- akun tersimpan (untuk login offline)
App.rememberAccount = async function (pin) {
  const s = App.session, accts = (await DB.get('accounts')) || {}, salt = uuid();
  accts[s.user.username] = { username: s.user.username, nama: s.user.nama, role: s.user.role, salt, verifier: await sha256(salt + ':' + pin), token: s.token, exp: s.exp, device: s.device };
  await DB.set('accounts', accts);
};

App.logout = async function (force) {
  await Sync.refreshCount();
  if (!force && App.outboxCount) {
    return Modal.open({ title: 'Belum bisa keluar', body: '<p style="line-height:1.5">Masih ada <b>' + App.outboxCount + ' transaksi</b> yang belum terkirim ke server. Sambungkan ke internet lalu tekan <b>Sinkronkan</b> agar data tidak hilang.</p>', foot: '<button class="btn btn-outline" data-close>Tutup</button><button class="btn btn-primary" id="lsync">Sinkronkan sekarang</button>' }).querySelector('#lsync').onclick = (e) => busy(e.target, () => Sync.run());
  }
  if (!force && !(await Modal.confirm('Keluar dari Kesh?', 'Anda perlu memasukkan PIN lagi untuk masuk.', { ok: 'Keluar' }))) return;
  const u = App.user ? App.user.username : '';
  if (u) {
    await DB.del('owner:' + u);                                       // data HPP/laba tidak ditinggal di perangkat
    const accts = (await DB.get('accounts')) || {};
    if (accts[u]) { delete accts[u].token; accts[u].exp = 0; await DB.set('accounts', accts); }
  }
  await DB.del('session');
  App.session = null; App.owner = null;
  location.hash = '';
  location.reload();
};

// ---------------------------------------------------------------- LOGIN
function showLogin(msg) {
  $('#splash').hidden = true; $('#view-app').hidden = true;
  const v = $('#view-login'); v.hidden = false;
  const nama = App.setting('Nama_Usaha', 'Teras Visena'), logo = App.setting('Logo');
  v.innerHTML = '<main class="login"><div class="card login-card"><div class="ornament" aria-hidden="true"><i></i></div>' +
    '<div class="login-logo' + (logo ? ' has-logo' : '') + '">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : KESH_MARK) + '</div>' +
    '<h1>Kesh</h1><div class="ribbon">' + esc(nama) + '</div><p class="tagline">' + esc(App.setting('Tagline', 'Lembut, wangi, nikmat di setiap gigitan')) + '</p>' +
    '<form id="lf" novalidate><div class="field"><label for="lu">Username</label><input class="input" id="lu" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>' +
    '<div class="field"><label for="lp">PIN</label><div style="position:relative"><div class="pinboxes" id="lpb">' + '<span></span>'.repeat(6) + '</div><input id="lp" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" aria-label="PIN 6 digit" style="position:absolute;inset:0;opacity:0;width:100%"></div></div>' +
    '<div class="keypad show-m">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button type="button" data-k="' + n + '">' + n + '</button>').join('') + '<button type="button" data-k="c">C</button><button type="button" data-k="0">0</button><button type="button" data-k="b" aria-label="Hapus">' + icon('backspace') + '</button></div>' +
    '<div id="lmsg">' + (msg ? '<div class="alert alert-warn">' + esc(msg) + '</div>' : '') + '</div>' +
    '<button class="btn btn-primary btn-lg btn-block" id="lbtn" type="submit">Masuk</button></form>' +
    '<div class="login-foot">Lupa PIN? Hubungi Owner</div><div class="login-foot"><button class="btn btn-ghost btn-sm" data-pwa-install hidden>' + icon('download', 'ico-sm') + 'Instal aplikasi</button></div>' +
    '<div class="login-foot small">Kesh v' + esc(window.KESH_CONFIG.APP_VERSION) + (navigator.onLine === false ? ' · offline' : '') + '</div></div></main>';
  const pin = $('#lp'), boxes = $$('#lpb span');
  const paint = () => boxes.forEach((s, i) => { s.classList.toggle('on', i < pin.value.length); s.classList.toggle('cur', i === pin.value.length); });
  pin.oninput = () => { pin.value = pin.value.replace(/\D/g, '').slice(0, 6); paint(); if (pin.value.length === 6 && $('#lu').value.trim()) $('#lf').requestSubmit(); };
  pin.onfocus = () => $('#lpb').classList.add('focus'); pin.onblur = () => $('#lpb').classList.remove('focus');
  $$('[data-k]', v).forEach((b) => b.onclick = () => { const k = b.dataset.k; pin.value = k === 'b' ? pin.value.slice(0, -1) : k === 'c' ? '' : (pin.value + k).slice(0, 6); pin.dispatchEvent(new Event('input')); });
  if (window.innerWidth < 600) pin.readOnly = true;                   // HP: pakai keypad di layar
  const last = localStorage.getItem('kesh:lastUser'); if (last) $('#lu').value = last;
  $('#lf').onsubmit = (e) => { e.preventDefault(); doLogin($('#lu').value.trim().toLowerCase(), pin.value); };
  setTimeout(() => (last ? pin : $('#lu')).focus(), 50);
  $$('[data-pwa-install]').forEach((b) => { b.hidden = !(window.PWA && window.PWA.canInstall); b.onclick = () => window.PWA.install(); });
}

async function doLogin(username, pin) {
  const msg = $('#lmsg'), btn = $('#lbtn'), show = (t, type = 'bad') => { msg.innerHTML = '<div class="alert alert-' + type + '">' + esc(t) + '</div>'; $('#lp').value = ''; $$('#lpb span').forEach((s) => s.classList.remove('on')); };
  if (!username) return show('Isi username dulu.');
  if (!/^\d{6}$/.test(pin)) return show('PIN harus 6 digit.');
  localStorage.setItem('kesh:lastUser', username);
  msg.innerHTML = '';
  // Kabar tunggu: server Google kadang perlu "bangun" dulu (beberapa detik) bila lama tidak dipakai
  const tunggu = [setTimeout(() => { msg.innerHTML = '<div class="alert alert-info">Menghubungkan ke server…</div>'; }, 2500),
    setTimeout(() => { msg.innerHTML = '<div class="alert alert-info">Server sedang bangun &amp; menyiapkan data. Biasanya kurang dari 20 detik, mohon tunggu…</div>'; }, 8000)];
  await busy(btn, async () => {
    let res = null;
    try {
      if (navigator.onLine !== false && window.KESH_CONFIG.GAS_URL.indexOf('GANTI_') < 0) res = await api('login', { username, pin, deviceId }, { tries: 2, timeout: 40000 });
    } finally { tunggu.forEach(clearTimeout); msg.innerHTML = ''; }
    if (res && res.success) {
      const d = res.data;
      App.session = { token: d.token, exp: d.exp, user: d.user, device: d.device, lastAuth: Date.now() };
      await DB.set('session', App.session);
      await App.rememberAccount(pin);
      await applyBoot(d.boot);
      return startApp();
    }
    if (res && !res.network) return show(res.message || 'Gagal masuk.');
    // Offline / server tak terjangkau → coba login offline dengan akun yang pernah masuk di perangkat ini
    const a = ((await DB.get('accounts')) || {})[username];
    if (!a) return show(window.KESH_CONFIG.GAS_URL.indexOf('GANTI_') >= 0 ? 'URL server belum diisi di js/config.js.' : res && navigator.onLine !== false ? 'Server belum menjawab (' + (res.message || 'koneksi terputus') + '). Tekan Masuk sekali lagi.' : 'Tidak ada internet, dan akun ini belum pernah masuk di perangkat ini.', 'warn');
    if (a.verifier !== await sha256(a.salt + ':' + pin)) return show('PIN salah.');
    if (!a.token || !(a.exp > Date.now())) {
      // HP online tapi server tidak menjawab → sebutkan penyebab sebenarnya, bukan "offline"
      if (res && navigator.onLine !== false) return show('Server belum menjawab (' + (res.message || 'koneksi terputus') + '). Tekan Masuk sekali lagi — percobaan kedua biasanya lebih cepat.', 'warn');
      return show('Login offline kedaluwarsa (lebih dari 7 hari atau sudah keluar). Sambungkan ke internet untuk masuk.', 'warn');
    }
    App.session = { token: a.token, exp: a.exp, user: { username: a.username, nama: a.nama, role: a.role }, device: a.device, lastAuth: Date.now(), offline: true };
    await DB.set('session', App.session);
    startApp();
    toast('Masuk dalam mode offline', 'warn');
  });
}

// Kunci layar setelah 12 jam → minta PIN lagi (dicek di perangkat)
async function checkLock() {
  if (!App.session || Date.now() - (App.session.lastAuth || 0) < SESSION_HOURS * 3600e3 || App._locking) return;
  App._locking = true;
  const a = ((await DB.get('accounts')) || {})[App.user.username];
  const ok = await Modal.pin('Masukkan PIN', 'Sesi ' + App.user.nama + ' sudah ' + SESSION_HOURS + ' jam. Masukkan PIN untuk melanjutkan.', async (p) => (a && a.verifier === await sha256(a.salt + ':' + p)) || 'PIN salah.');
  App._locking = false;
  if (!ok) return App.logout(true);
  App.session.lastAuth = Date.now(); await DB.set('session', App.session);
}

// ---------------------------------------------------------------- kerangka aplikasi
function navItems() { return NAV.filter((n) => !n[2] || App.isOwner); }
function renderShell() {
  const v = $('#view-app'), u = App.user;
  const items = navItems();
  // HP: tombol Kasir besar di tengah, menu lain di kiri & kanan
  const side = App.isOwner ? [[['pesanan', 'Pesanan'], ['riwayat', 'Riwayat']], [['laporan', 'Laporan'], ['lainnya', 'Lainnya']]] : [[['pesanan', 'Pesanan'], ['riwayat', 'Riwayat']], [['akun', 'Akun']]];
  const bn = ([k, l]) => '<a href="#/' + k + '" data-nav="' + k + '">' + icon(k === 'lainnya' ? 'menu' : k) + '<span>' + l + '</span><span class="nbadge" data-badge="' + k + '" hidden></span></a>';
  v.innerHTML = '<div class="shell"><aside class="side" aria-label="Navigasi"><div class="brand" id="brand">' + brandMark() + '<div><b id="brandName">' + esc(App.setting('Nama_Usaha', 'Kesh')) + '</b></div></div>' +
    '<nav class="nav">' + items.map(([k, l]) => '<a href="#/' + k + '" data-nav="' + k + '">' + icon(k) + '<span>' + l + '</span><span class="nbadge" data-badge="' + k + '" hidden></span></a>').join('') + '</nav>' +
    '<div class="side-foot"><span class="avatar">' + esc((u.nama || '?')[0].toUpperCase()) + '</span><div class="who">' + esc(u.nama) + ' • ' + (App.isOwner ? 'Owner' : 'Kasir') + '</div><button class="btn btn-outline" id="sout" aria-label="Keluar">' + icon('logout', 'ico-sm') + '<span>Keluar</span></button></div></aside>' +
    '<div class="main"><header class="topbar"><div class="m-brand" id="mbrand">' + brandMark() + '<span id="mbrandName">' + esc(App.setting('Nama_Usaha', 'Kesh')) + '</span></div><span class="title" id="topTitle">Kasir</span><span class="grow"></span><span id="stat"></span><span id="prn"></span></header>' +
    '<div class="content" id="pages"></div></div></div>' +
    '<nav class="bnav" aria-label="Navigasi"><div class="bn-side">' + side[0].map(bn).join('') + '</div>' +
    '<a href="#/kasir" data-nav="kasir" class="bn-main" aria-label="Kasir"><span class="bn-btn">' + icon('kasir') + '</span><span>Kasir</span></a>' +
    '<div class="bn-side">' + side[1].map(bn).join('') + '</div></nav>';
  $('#sout').onclick = () => App.logout();
  $$('.bnav [data-nav="lainnya"]').forEach((a) => a.onclick = (e) => {
    e.preventDefault();
    const m = Modal.open({ title: 'Menu Owner', body: '<div class="list">' + [['menu', 'Kelola Menu', 'Produk, varian, box, topping'], ['hpp', 'Kalkulator HPP', 'Resep, bahan baku, biaya'], ['promo', 'Promo', 'Diskon & promo terjadwal'], ['akun', 'Akun & Pengaturan', 'Toko online, printer, pengguna']].map(([k, t, s]) => '<a class="li" href="#/' + k + '" style="text-decoration:none;color:inherit">' + icon(k) + '<div class="grow"><div class="t">' + t + '</div><div class="s">' + s + '</div></div>' + icon('chevron') + '</a>').join('') + '</div>' });
    $$('a', m).forEach((x) => x.addEventListener('click', () => m.close()));
  });
  renderStatus();
  PO.badge();
}

function renderStatus() {
  const s = $('#stat'); if (!s) return;
  const off = navigator.onLine === false, n = App.outboxCount || 0, f = App.failedCount || 0;
  let h;
  if (App.syncing) h = '<span class="chip chip-send"><span class="spin" style="width:14px;height:14px"></span>Mengirim… ' + App.syncing[0] + '/' + App.syncing[1] + '</span>';
  else if (off) h = '<button class="chip chip-warn" id="schip">' + icon('wifioff', 'ico-sm') + 'Offline' + (n ? ' · ' + n + ' transaksi menunggu' : '') + '</button>';
  else if (n || f) h = '<button class="chip chip-warn" id="schip">' + icon('refresh', 'ico-sm') + (n ? n + ' menunggu' : '') + (f ? (n ? ' · ' : '') + f + ' gagal' : '') + '</button>';
  else h = '<span class="chip chip-ok"><span class="dot" style="background:var(--ok)"></span>Online · Tersinkron</span>';
  s.innerHTML = h;
  const c = $('#schip'); if (c) c.onclick = () => { if (off) return toast('Transaksi aman tersimpan di perangkat dan akan dikirim saat ada internet.', 'info', 3500); Sync.retryFailed(); };
  const p = $('#prn');
  if (p) p.innerHTML = Printer.name && Printer.mode === 'bt' ? '<button class="chip hide-m" id="pchip"><span class="dot" style="background:' + (Printer.connected ? 'var(--ok)' : 'var(--border-d)') + '"></span>' + (Printer.connected ? 'Printer terhubung' : 'Printer') + '</button>' : '';
  const pc = $('#pchip'); if (pc) pc.onclick = () => { if (!Printer.connected) Printer.connect(true).then(() => toast('Printer tersambung')).catch((e) => e.name !== 'NotFoundError' && toast(e.message, 'error')); };
  const pend = (App.owner && App.owner.pending) ? App.owner.pending.length : 0;
  $$('[data-badge="riwayat"], [data-badge="laporan"]').forEach((b) => { b.hidden = !(App.isOwner && pend && b.dataset.badge === 'laporan'); b.textContent = pend; });
  $$('[data-badge="riwayat"]').forEach((b) => { b.hidden = !(n || f); b.textContent = n + f; });
}

// Nama toko di sidebar: huruf mengecil otomatis bila namanya panjang
function fitBrand() {
  const n = String(App.setting('Nama_Usaha', 'Kesh')).length, el = $('#brandName');
  if (el) el.style.fontSize = (n <= 9 ? 26 : n <= 13 ? 22 : n <= 18 ? 18 : 16) + 'px';
  document.title = App.setting('Nama_Usaha', 'Kesh') + ' — Kasir';
}

async function startApp() {
  $('#splash').hidden = true; $('#view-login').hidden = true; $('#view-app').hidden = false;
  Cart.load();
  renderShell();
  fitBrand();
  if (!location.hash || location.hash === '#/' || location.hash === '#') location.hash = '#/kasir'; else route();
  App.hooks.status = renderStatus;
  App.hooks.menuChanged = () => {
    $$('.brand-mark').forEach((b) => { b.outerHTML = brandMark(); });
    ['#brandName', '#mbrandName'].forEach((id) => { const el = $(id); if (el) el.textContent = App.setting('Nama_Usaha', 'Kesh'); });
    fitBrand();
    if (App.currentPage === 'kasir') Kasir.show(); else Kasir.renderCart();
  };
  App.hooks.ownerChanged = chainHook(App.hooks.ownerChanged, renderStatus);
  App.hooks.pendingChanged = () => refreshMenu();
  App.hooks.sessionExpired = async () => {
    if (App._expired) return; App._expired = true;
    toast('Sesi berakhir. Silakan masuk lagi — transaksi yang belum terkirim tetap aman.', 'warn', 5000);
    await DB.del('session'); App.session = null;
    setTimeout(() => showLogin('Sesi berakhir. Masuk lagi untuk melanjutkan pengiriman data.'), 800);
  };
  await Sync.refreshCount();
  Sync.kick(1500);
  PO.start();
  warmUpServer();
  if (App.isOwner) {                                   // laporan disiapkan di latar belakang (setelah aplikasi tampil & setiap selesai sinkron)
    setTimeout(() => Laporan.prefetch(), 5000);
    document.addEventListener('kesh:synced', () => { Laporan.syncAt = Date.now(); });
    document.addEventListener('kesh:synced', debounce(() => Laporan.prefetch(), 4000));
  }
  refreshMenu().then(() => { if (App.currentPage === 'kasir') Kasir.renderMenuWarn(); });
  checkLock();
  // rapikan transaksi lama yang sudah terkirim (> 30 hari)
  DB.all('trx').then((all) => { const lim = Date.now() - 30 * 864e5; all.filter((t) => t.sync === 'Terkirim' && new Date(t.waktu).getTime() < lim).forEach((t) => DB.remove('trx', t.clientId)); }).catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !App.session) return;
  if (Date.now() - (App._lastVisible || 0) > 120000) { warmUpServer(); refreshMenu(); Sync.kick(800); }
  App._lastVisible = Date.now();
  checkLock();
});
setInterval(() => { if (App.session && document.visibilityState === 'visible') refreshMenu(); }, 10 * 60 * 1000);

// ---------------------------------------------------------------- BOOT (tampil dari data perangkat dulu → instan)
(async function boot() {
  try {
    const [sess, menu] = await Promise.all([DB.get('session'), DB.get('menu')]);
    if (menu) { App.menu = menu.data; App.menuVer = menu.ver; App.menuAt = menu.at; }
    if (sess && sess.exp > Date.now()) {
      App.session = sess;
      if (App.isOwner) App.owner = (await DB.get('owner:' + sess.user.username)) || null;
      return startApp();
    }
    showLogin(sess ? 'Sesi sudah berakhir. Silakan masuk lagi.' : '');
    warmUpServer();
  } catch (e) {
    console.error(e);
    $('#splash').innerHTML = '<div class="empty"><b>Penyimpanan perangkat tidak bisa dipakai.</b><br>Matikan mode penyamaran/incognito, lalu buka lagi Kesh.</div>';
  }
})();
