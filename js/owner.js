/* =========================================================================
   Kesh — halaman Owner (Laporan, Menu, HPP, Promo) & Akun (semua peran)
   ========================================================================= */
'use strict';

// Data Owner diubah LANGSUNG di perangkat (tampil seketika), lalu dikirim ke server di latar belakang.
// Bila server menolak, perubahan dikembalikan seperti semula dan muncul pesan.
const SHEET_KEY = { Produk: 'produk', Varian_Produk: 'varian', Paket_Box: 'paket', Topping: 'topping', Add_On: 'addon', Kategori: 'kategori', Opsi_Minuman: 'opsi', Bahan_Baku: 'bahan', Biaya_Tambahan: 'biaya', Biaya_Tetap: 'biayaTetap', Promo: 'promo', Kemasan: 'kemasan' };
const SHEET_PREFIX = { Produk: 'PRD', Varian_Produk: 'VAR', Paket_Box: 'BOX', Topping: 'TOP', Add_On: 'ADD', Kategori: 'KAT', Opsi_Minuman: 'OPS', Bahan_Baku: 'BHN', Biaya_Tambahan: 'BYA', Biaya_Tetap: 'BTP', Promo: 'PRM', Kemasan: 'KMS' };
const O = {
  inflight: 0, _t: null, _m: null,
  list(k) { return (App.owner && App.owner[k]) || []; },
  persist() { clearTimeout(this._t); this._t = setTimeout(() => App.owner && DB.set('owner:' + App.user.username, App.owner), 250); },
  touch() { App.hooks.ownerChanged(); this.persist(); },
  // Segarkan menu kasir setelah semua penyimpanan selesai (tidak menghambat)
  refreshSoon() { clearTimeout(this._m); this._m = setTimeout(() => { if (this.inflight) return this.refreshSoon(); refreshMenu(); }, 2500); },
  async send(action, data, revert, okMsg) {
    this.inflight++;
    const r = await api(action, data);
    this.inflight--;
    if (!r.success) { revert && revert(); this.touch(); toast('Gagal menyimpan: ' + (r.message || 'coba lagi'), 'error', 4500); return null; }
    if (okMsg) toast(okMsg, 'ok', 1500);
    this.refreshSoon();
    return r;
  }
};
function newLocalId(sheet) { return (SHEET_PREFIX[sheet] || 'ID') + '-' + uuid().replace(/-/g, '').slice(0, 8).toUpperCase(); }
async function saveMaster(sheet, data, okMsg = 'Tersimpan ✓') {
  if (navigator.onLine === false) { toast('Perubahan data butuh internet.', 'warn'); return false; }
  const key = SHEET_KEY[sheet]; App.owner[key] = App.owner[key] || [];
  const list = App.owner[key];
  if (!data.ID) data.ID = newLocalId(sheet);
  const prev = list.find((r) => r.ID === data.ID), snap = prev ? Object.assign({}, prev) : null;
  if (prev) Object.assign(prev, data); else list.push(Object.assign({ Status: 'Aktif' }, data));
  if (sheet === 'Bahan_Baku') HPP.syncManual();
  O.touch();
  const r = await O.send('simpanMaster', { sheet, row: data }, () => {
    const i = list.findIndex((x) => x.ID === data.ID);
    if (snap) list[i] = snap; else if (i >= 0) list.splice(i, 1);
  }, okMsg);
  if (!r) return false;
  const cur = list.find((x) => x.ID === data.ID); if (cur && r.data && r.data.row) Object.assign(cur, r.data.row);
  O.persist();
  return true;
}
function needOnlineOwner(el) {
  if (App.owner) return false;
  el.innerHTML = '<div class="empty">' + icon('wifioff') + '<div><b>Data Owner belum tersedia di perangkat ini.</b><br>Sambungkan ke internet lalu buka lagi halaman ini.</div><button class="btn btn-outline" style="margin-top:12px" onclick="refreshMenu(true).then(route)">Muat ulang</button></div>';
  return true;
}
const statusBadge = (s) => String(s) === 'Nonaktif' ? '<span class="badge b-muted">Nonaktif</span>' : '<span class="badge b-ok">Aktif</span>';

// ---------------------------------------------------------------- HPP (sama dengan rumus server)
const HPP = {
  grp(id) { const b = O.list('bahan').find((x) => x.ID === id); return b && b.Kelompok === 'Topping' ? 'Topping' : 'Utama'; },
  unit() { const o = {}; O.list('bahan').forEach((b) => { o[b.ID] = num(b.Harga_Beli) / (num(b.Isi_per_Satuan) || 1); }); return o; },
  rows(tipe, id) { return O.list('resep').filter((r) => r.Tipe === tipe && String(r.ID_Item) === String(id)); },
  hasil(tipe, id) { const r = O.list('resepInfo').find((x) => x.Tipe === tipe && String(x.ID_Item) === String(id)); return r ? num(r.Hasil_Jadi) || 1 : 1; },
  // Isian/topping di resep produk & varian dihitung PER BIJI (bisa diubah ke "per adonan")
  isianPer(tipe, id) { const r = O.list('resepInfo').find((x) => x.Tipe === tipe && String(x.ID_Item) === String(id)); return r && r.Isian_Per === 'Adonan' ? 'Adonan' : 'Biji'; },
  perBiji(tipe, per) { return (tipe === 'Produk' || tipe === 'Varian') && per !== 'Adonan'; },
  calc(tipe, rows, hasil, per) {
    const u = this.unit(), pb = this.perBiji(tipe, per); let adonan = 0, isian = 0;
    rows.forEach((r) => { if (!r.ID_Bahan) return; const c = num(r.Takaran) * (u[r.ID_Bahan] || 0); if (pb && this.grp(r.ID_Bahan) === 'Topping') isian += c; else adonan += c; });
    return { adonan, isian, per: adonan / (Math.max(1, num(hasil)) || 1) + isian };
  },
  raw(tipe, id, manual) { const rows = this.rows(tipe, id); if (!rows.length) return num(manual); return this.calc(tipe, rows, this.hasil(tipe, id), this.isianPer(tipe, id)).per; },
  extra(katId) { return O.list('biaya').filter((b) => String(b.Status) !== 'Nonaktif').reduce((s, b) => { const t = b.Berlaku_Untuk || 'Semua'; return s + (t === 'Semua' || t === katId ? num(b.Nominal_per_Unit) : 0); }, 0); },
  // Biaya bulanan (gaji, sewa, listrik…) ÷ pcs terjual per bulan → tambahan HPP per pcs (sama dengan server)
  tetap() {
    const s = (App.owner && App.owner.pengaturan) || {}, a = (App.owner && App.owner.tetap) || {};
    const total = O.list('biayaTetap').filter((b) => String(b.Status) !== 'Nonaktif').reduce((t, b) => t + num(b.Nominal_Bulan), 0);
    const mode = s.Pcs_Bulan_Mode === 'Manual' ? 'Manual' : 'Otomatis', auto = num(a.auto), manual = num(s.Pcs_Bulan);
    const pcs = mode === 'Manual' ? manual : (auto > 0 ? auto : manual);
    return { total, pcs, per: total > 0 && pcs > 0 ? total / pcs : 0, mode, auto, manual, hari: num(a.hari), terjual: num(a.terjual) };
  },
  produk(p) { return this.raw('Produk', p.ID, p.HPP_Manual) + this.extra(p.ID_Kategori) + this.tetap().per; },
  varian(v) { const p = O.list('produk').find((x) => x.ID === v.ID_Produk) || {}; return this.raw('Varian', v.ID, v.HPP_Manual) + this.extra(p.ID_Kategori) + this.tetap().per; },
  topping(t) { return this.raw('Topping', t.ID, t.Biaya_Manual); },
  addon(a) { return this.raw('AddOn', a.ID, a.HPP_Manual); },
  // HPP manual di Kelola Menu = biaya bahan per unit dari resep (sama seperti yang ditulis server)
  AUTO: [['produk', 'Produk', 'HPP_Manual'], ['varian', 'Varian', 'HPP_Manual'], ['topping', 'Topping', 'Biaya_Manual'], ['addon', 'AddOn', 'HPP_Manual']],
  syncManual() { this.AUTO.forEach(([key, tipe, col]) => O.list(key).forEach((r) => { if (this.rows(tipe, r.ID).length) r[col] = Math.round(this.raw(tipe, r.ID, 0)); })); },
  auto(tipe, r, full) { if (!r || !r.ID || !this.rows(tipe, r.ID).length) return null; return { val: Math.round(this.raw(tipe, r.ID, 0)), hint: 'Terisi otomatis dari resep di Kalkulator HPP.' + (full ? ' HPP lengkap (+ biaya tambahan & kemasan): ' + rp(full(r)) + '.' : '') }; },
  margin(harga, hpp) { harga = num(harga); return harga > 0 ? Math.round((harga - hpp) / harga * 100) : null; },
  // Kemasan: harga per pcs = harga beli per pak ÷ isi per pak
  kemUnit(id) { const k = O.list('kemasan').find((x) => x.ID === id); return k ? num(k.Harga_Beli) / (num(k.Isi_per_Pak) || 1) : 0; },
  // Kemasan bisa lebih dari satu: "KMS-CUP:1,KMS-OPP:1" (format lama "KMS-OPP" = 1 pcs)
  kemList(v) { return String(v || '').split(',').map((x) => { const p = x.trim().split(':'); return { id: p[0], n: p.length > 1 ? Math.max(0, num(p[1])) : 1 }; }).filter((x) => x.id && x.n > 0); },
  kemCost(v) { return this.kemList(v).reduce((s, x) => s + this.kemUnit(x.id) * x.n, 0); },
  kemNama(v) { return this.kemList(v).map((x) => { const k = O.list('kemasan').find((y) => y.ID === x.id); return (x.n > 1 ? x.n + '× ' : '') + (k ? k.Nama : '?'); }).join(' + '); },
  kemUses(v, id) { return this.kemList(v).some((x) => x.id === id); },
  kemProduk(p) { return p && p.Tipe_Jual !== 'Box' && p.ID_Kemasan ? this.kemCost(p.ID_Kemasan) : 0; },
  kemVarian(v) { if (v.ID_Kemasan) return this.kemCost(v.ID_Kemasan); return this.kemProduk(O.list('produk').find((x) => x.ID === v.ID_Produk)); },
  kemPaket(b) { return this.kemCost(b.ID_Kemasan); }
};
// Pilih beberapa kemasan sekaligus + jumlah pcs masing-masing
function kemPickHtml(id, val, kosong) {
  const cur = {}; HPP.kemList(val).forEach((x) => { cur[x.id] = x.n; });
  const list = O.list('kemasan').filter((k) => k.Status !== 'Nonaktif' || cur[k.ID]).sort((a, b) => String(a.Nama).localeCompare(String(b.Nama), 'id', { numeric: true }));
  return '<input type="hidden" id="' + id + '" value="' + esc(val || '') + '"><div class="kempick" data-kp="' + id + '">' +
    '<div class="kp-sum" data-kps>' + kemSum(val, kosong) + '</div>' +
    (list.length ? list.map((k) => { const n = cur[k.ID] || 0; return '<div class="kp-row' + (n ? ' on' : '') + '" data-kid="' + esc(k.ID) + '"><span class="grow"><b>' + esc(k.Nama) + '</b><span class="small muted"> ' + rp(HPP.kemUnit(k.ID)) + '/pcs</span></span><div class="step sm"><button type="button" data-kd="-1" aria-label="Kurangi"' + (n ? '' : ' disabled') + '>' + icon('minus', 'ico-sm') + '</button><span>' + n + '</span><button type="button" data-kd="1" aria-label="Tambah">' + icon('plus', 'ico-sm') + '</button></div></div>'; }).join('')
      : '<div class="hint">Belum ada kemasan. Tambahkan di Kalkulator HPP → Kemasan.</div>') + '<span hidden data-kosong="' + esc(kosong) + '"></span></div>';
}
function kemSum(val, kosong) { const c = HPP.kemCost(val); return HPP.kemList(val).length ? esc(HPP.kemNama(val)) + ' = <b>' + rp(c) + '</b>' : '<span class="muted">' + esc(kosong) + '</span>'; }
document.addEventListener('click', (e) => {
  const b = e.target.closest('.kempick [data-kd]'); if (!b) return;
  const box = b.closest('.kempick'), row = b.closest('[data-kid]'), inp = document.getElementById(box.dataset.kp);
  const cur = {}; HPP.kemList(inp.value).forEach((x) => { cur[x.id] = x.n; });
  const id = row.dataset.kid, n = Math.max(0, Math.min(20, (cur[id] || 0) + num(b.dataset.kd)));
  if (n) cur[id] = n; else delete cur[id];
  inp.value = Object.keys(cur).map((k) => k + ':' + cur[k]).join(',');
  row.querySelector('.step span').textContent = n; row.querySelector('[data-kd="-1"]').disabled = !n; row.classList.toggle('on', n > 0);
  box.querySelector('[data-kps]').innerHTML = kemSum(inp.value, box.querySelector('[data-kosong]').dataset.kosong);
});
const kemasanOpts = (kosong) => () => [['', kosong]].concat(O.list('kemasan').filter((k) => k.Status !== 'Nonaktif').map((k) => [k.ID, k.Nama + ' — ' + rp(HPP.kemUnit(k.ID)) + '/pcs']));
const marginMin = () => num((App.owner && App.owner.pengaturan && App.owner.pengaturan.Margin_Min) || App.setting('Margin_Min', 30)) || 30;
const untungBadge = (u) => '<span class="badge ' + (u < 0 ? 'b-bad' : 'b-plain') + '">' + (u < 0 ? 'rugi ' : 'untung ') + rp(Math.abs(u)) + '</span>';
const marginBadge = (m) => m === null ? '' : m < marginMin() ? '<span class="badge b-warn">' + icon('warn', 'ico-sm') + ' margin ' + m + '%</span>' : '<span class="badge b-ok">margin ' + m + '%</span>';

// ---------------------------------------------------------------- form generik
function fieldHtml(f, v, row) {
  const id = 'f_' + f.k, req = f.req ? ' <span style="color:var(--bad)">*</span>' : '';
  let input;
  const au = f.auto && row ? f.auto(row) : null;           // nilai otomatis (mis. HPP dari resep)
  if (au) return '<div class="field" data-fk="' + f.k + '"' + (f.full ? ' style="grid-column:1/-1"' : '') + '><label for="' + id + '">' + esc(f.label) + ' <span class="badge b-ok" style="font-size:11px">otomatis</span></label><input class="input num is-auto" id="' + id + '" type="number" value="' + au.val + '" readonly tabindex="-1"><div class="hint">' + esc(au.hint) + '</div><div class="field-err" hidden></div></div>';
  const val = v === undefined || v === null || (v === '' && f.type === 'yn' && f.def) ? (f.def ?? '') : v;
  switch (f.type) {
    case 'kemasan': input = kemPickHtml(id, val, f.kosong || '— tanpa kemasan —'); break;
    case 'select': input = '<select class="input" id="' + id + '">' + (typeof f.options === 'function' ? f.options() : f.options).map(([a, b]) => '<option value="' + esc(a) + '"' + (String(a) === String(val) ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select>'; break;
    case 'yn': input = '<label class="row" style="min-height:44px"><span class="switch"><input type="checkbox" id="' + id + '"' + (val === 'Y' ? ' checked' : '') + '><span></span></span><span class="small">' + esc(f.on || 'Ya') + '</span></label>'; break;
    case 'textarea': input = '<textarea class="input" id="' + id + '">' + esc(val) + '</textarea>'; break;
    case 'color': input = '<input class="input" type="color" id="' + id + '" value="' + esc(val || '#C8924A') + '" style="padding:4px;height:44px">'; break;
    case 'foto': input = '<div class="row"><div id="' + id + '_pv" style="width:64px;height:64px;border-radius:10px;overflow:hidden;background:var(--paper);display:grid;place-items:center;flex:none">' + (val ? '<img src="' + esc(val) + '" style="width:100%;height:100%;object-fit:cover">' : icon('image')) + '</div><input type="hidden" id="' + id + '" value="' + esc(val) + '"><label class="btn btn-outline btn-sm">' + icon('upload', 'ico-sm') + 'Pilih foto<input type="file" accept="image/*" hidden data-foto="' + id + '"></label>' + (val ? '<button type="button" class="btn btn-ghost btn-sm" data-fotodel="' + id + '">Hapus</button>' : '') + '</div>'; break;
    case 'date': input = '<input class="input" type="date" id="' + id + '" value="' + esc(val ? ymd(val) : '') + '">'; break;
    case 'time': input = '<input class="input" type="time" id="' + id + '" value="' + esc(String(val).slice(0, 5)) + '">'; break;
    case 'number': input = '<input class="input" type="number" inputmode="decimal" step="any" id="' + id + '" value="' + esc(val) + '"' + (f.min !== undefined ? ' min="' + f.min + '"' : '') + '>'; break;
    default: input = '<input class="input" id="' + id + '" value="' + esc(val) + '"' + (f.max ? ' maxlength="' + f.max + '"' : '') + '>';
  }
  return '<div class="field" data-fk="' + f.k + '"' + (f.full ? ' style="grid-column:1/-1"' : '') + '><label for="' + id + '">' + esc(f.label) + req + '</label>' + input + (f.hint ? '<div class="hint">' + esc(f.hint) + '</div>' : '') + '<div class="field-err" hidden></div></div>';
}
function readForm(root, fields) {
  const o = {};
  fields.forEach((f) => { const el = $('#f_' + f.k, root); if (!el) return; o[f.k] = f.type === 'yn' ? (el.checked ? 'Y' : 'N') : f.type === 'number' ? (el.value === '' ? '' : num(el.value)) : el.value.trim(); });
  return o;
}
function validate(root, fields, data) {
  let ok = true;
  fields.forEach((f) => {
    const box = root.querySelector('[data-fk="' + f.k + '"]'); if (!box) return;
    const err = box.querySelector('.field-err'), inp = box.querySelector('.input');
    let msg = '';
    if (f.req && (data[f.k] === '' || data[f.k] === undefined)) msg = f.label + ' wajib diisi.';
    else if (f.type === 'number' && f.min !== undefined && data[f.k] !== '' && num(data[f.k]) < f.min) msg = f.label + ' minimal ' + f.min + '.';
    else if (f.check) msg = f.check(data[f.k], data) || '';
    err.hidden = !msg; err.textContent = msg; if (inp) inp.classList.toggle('is-error', !!msg);
    if (msg) ok = false;
  });
  return ok;
}
async function uploadFoto(file, maxW = 480, q = 0.8) {
  if (!/^image\//.test(file.type)) throw new Error('Pilih berkas gambar.');
  const img = await fileToImage(file);
  const c = resizeCanvas(img, maxW);                       // lebih kecil → unggah lebih cepat, tetap tajam di layar
  const r = await api('uploadFoto', { dataUrl: c.toDataURL('image/jpeg', q) });
  if (!r.success) throw new Error(r.message);
  return r.data.url;
}
function formModal({ title, sheet, row = {}, fields, cls = 'wide', onSaved, extraFoot = '' }) {
  const m = Modal.open({ title, cls, body: '<div class="grid2">' + fields.map((f) => fieldHtml(f, row[f.k], row)).join('') + '</div>', foot: extraFoot + '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" id="fsave" data-busy=" Menyimpan…">Simpan</button>' });
  let uploading = null;
  $$('[data-foto]', m).forEach((inp) => inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    const id = inp.dataset.foto, pv = $('#' + id + '_pv', m);
    pv.innerHTML = '<span class="spin" style="color:var(--maroon)"></span>';
    uploading = uploadFoto(f).then((url) => { $('#' + id, m).value = url; pv.innerHTML = '<img src="' + esc(url) + '" style="width:100%;height:100%;object-fit:cover">'; })
      .catch((e) => { pv.innerHTML = icon('image'); toast(e.message, 'error'); }).finally(() => { uploading = null; });
  });
  $$('[data-fotodel]', m).forEach((b) => b.onclick = () => { $('#' + b.dataset.fotodel, m).value = ''; $('#' + b.dataset.fotodel + '_pv', m).innerHTML = icon('image'); b.remove(); });
  $('#fsave', m).onclick = () => {
    const data = Object.assign({}, row.ID ? { ID: row.ID } : {}, readForm(m, fields));
    if (!row.ID && !fields.some((f) => f.k === 'Status')) data.Status = 'Aktif';
    if (!validate(m, fields, data)) return;
    busy($('#fsave', m), async () => {
      if (uploading) { await uploading; fields.forEach((f) => { if (f.type === 'foto') data[f.k] = $('#f_' + f.k, m).value; }); }   // tunggu foto selesai terunggah
      m.close();
      const saving = saveMaster(sheet, data);
      onSaved && onSaved(data);                    // daftar langsung diperbarui
      saving.then((ok) => { if (!ok && onSaved) onSaved(data); });
    });
  };
  return m;
}
// Baris daftar ringkas: gambar · nama + 1 baris keterangan · status (bila nonaktif) · panah
function simpleRow(r, title, sub, media = '') {
  const off = String(r.Status) === 'Nonaktif';
  return '<button class="li li-btn' + (off ? ' is-off' : '') + '" data-e="' + esc(r.ID) + '">' + media +
    '<span class="grow"><span class="t">' + esc(title) + '</span><span class="s clamp">' + esc(sub) + '</span></span>' +
    (off ? '<span class="badge b-muted">Nonaktif</span>' : '') + icon('chevron') + '</button>';
}
// Form ubah + tombol Aktifkan/Nonaktifkan di bagian bawah form
function editWithToggle({ title, sheet, row, fields, after }) {
  const off = String(row.Status) === 'Nonaktif';
  const m = formModal({ title, sheet, row, fields: fields.filter((f) => f.k !== 'Status'), onSaved: after,
    extraFoot: row.ID ? '<button class="btn btn-ghost" id="ftoggle" style="flex:0 0 auto;color:' + (off ? 'var(--ok)' : 'var(--bad)') + '">' + (off ? 'Aktifkan' : 'Nonaktifkan') + '</button>' : '' });
  const t = m.querySelector('#ftoggle');
  if (t) t.onclick = () => { m.close(); toggleStatus(sheet, row, after); };
  return m;
}
async function toggleStatus(sheet, row, after) {
  const aktif = String(row.Status) !== 'Nonaktif';
  if (aktif && !(await Modal.confirm('Nonaktifkan?', '<b>' + esc(row.Nama || row.Nama_Varian || ('Isi ' + row.Isi)) + '</b> tidak akan tampil di kasir. Data lama tetap tersimpan untuk laporan.', { ok: 'Nonaktifkan', danger: true }))) return;
  const saving = saveMaster(sheet, { ID: row.ID, Status: aktif ? 'Nonaktif' : 'Aktif' }, aktif ? 'Dinonaktifkan ✓' : 'Diaktifkan ✓');
  after && after();
  saving.then(() => after && after());
}

// ---------------------------------------------------------------- definisi kolom master
const kategoriOpts = () => O.list('kategori').map((k) => [k.ID, k.Nama + (k.Status === 'Nonaktif' ? ' (nonaktif)' : '')]);
const prodOpts = (tipe) => () => O.list('produk').filter((p) => !tipe || p.Tipe_Jual === tipe).map((p) => [p.ID, p.Nama]);
// Pengaturan halaman toko online (toko.html)
const TOKO_F = [
  { k: 'Online_Aktif', label: 'Toko online', type: 'yn', on: 'Terima pesanan online', def: 'Y' },
  { k: 'Jam_Buka', label: 'Jam buka', hint: 'Contoh: Setiap hari 07.00–21.00' },
  { k: 'Online_Antar', label: 'Pengantaran', type: 'yn', on: 'Bisa diantar (ongkir dari toko)', def: 'Y' },
  { k: 'Area_Antar', label: 'Area antar', hint: 'Contoh: Sangatta Utara & Sangatta Selatan' },
  { k: 'Ongkir_Info', label: 'Info ongkir untuk pembeli', full: true, hint: 'Contoh: Ongkir mulai Rp5.000, dikonfirmasi toko lewat WhatsApp' },
  { k: 'Gratis_Ongkir_Km', label: 'Gratis ongkir sampai jarak (km)', type: 'number', min: 0, step: '0.5', hint: 'Contoh: 2 → gratis ongkir untuk titik pembeli ≤ 2 km dari toko (garis lurus). Kosong/0 = tidak ada. Butuh lokasi toko di bawah.' },
  { k: 'Gratis_Ongkir_Min', label: 'Minimal belanja untuk gratis ongkir (Rp)', type: 'number', min: 0, hint: 'Kosong/0 = tanpa minimal belanja.' },
  { k: 'Online_Bayar_Tempat', label: 'Bayar di tempat', type: 'yn', on: 'Bayar di toko / saat diterima', def: 'Y' },
  { k: 'Online_Transfer', label: 'Bayar dulu', type: 'yn', on: 'Transfer bank / QRIS', def: 'Y' },
  { k: 'Rekening', label: 'Rekening tujuan transfer', type: 'textarea', hint: 'Contoh: BRI 0123 4567 8901 a.n. Dani. Boleh lebih dari satu baris.' },
  { k: 'QRIS_URL', label: 'Gambar QRIS', type: 'foto', hint: 'Foto/tangkapan layar QRIS toko — tampil besar di halaman bayar. Langsung tersimpan setelah dipilih.' },
  { k: 'Maps_Lokasi', label: 'Lokasi toko di Google Maps', full: true, hint: 'Buka Google Maps → tekan lama titik toko → Bagikan → Salin link, lalu tempel di sini. Bisa juga koordinat, mis. 0.5021, 117.5512.' },
  { k: 'Online_Info', label: 'Pengumuman di halaman toko (opsional)', type: 'textarea', full: true, hint: 'Contoh: Pesanan untuk besok pagi paling lambat jam 20.00.' }
];
const STATUS_F = { k: 'Status', label: 'Status', type: 'select', options: [['Aktif', 'Aktif'], ['Nonaktif', 'Nonaktif']], def: 'Aktif' };
const DEF = {
  Produk: [
    { k: 'Nama', label: 'Nama produk', req: true, max: 60 }, { k: 'ID_Kategori', label: 'Kategori', type: 'select', options: kategoriOpts, req: true },
    { k: 'Tipe_Jual', label: 'Cara jual', type: 'select', options: [['Satuan', 'Satuan (per biji)'], ['Box', 'Box (isi 3/6/9/12 + topping)'], ['Varian', 'Varian (loyang/potong/ukuran)']], def: 'Satuan' },
    { k: 'Harga_Jual', label: 'Harga jual (Rp)', type: 'number', min: 0, hint: 'Untuk Satuan. Box & Varian memakai harga di tab Paket Box / Varian.' },
    { k: 'HPP_Manual', label: 'HPP manual (Rp)', type: 'number', min: 0, hint: 'Dipakai bila resep belum diisi di Kalkulator HPP. Untuk Box: HPP 1 donat polos.', auto: (r) => HPP.auto('Produk', r, (x) => HPP.produk(x) + HPP.kemProduk(x)) },
    { k: 'ID_Kemasan', label: 'Kemasan per item', type: 'kemasan', full: true, kosong: 'Tanpa kemasan', hint: 'Boleh lebih dari satu, mis. cup + plastik OPP. Box donat: kemasan diatur di tab Paket Box.' },
    { k: 'Urutan', label: 'Urutan tampil', type: 'number', min: 0, def: 1 },
    { k: 'Pakai_Topping', label: 'Isi box dari topping', type: 'yn', on: 'Ya = box donat + topping', hint: 'Box tanpa topping (mis. Roti Box) diisi dari produk Satuan di kategori yang sama — boleh sama atau campur.' }, { k: 'Pakai_Ucapan', label: 'Tulisan ucapan', type: 'yn', on: 'Bisa ditambah ucapan' },
    { k: 'Pakai_Opsi', label: 'Opsi minuman', type: 'yn', on: 'Suhu / gula / ekstra' }, STATUS_F,
    { k: 'Foto_URL', label: 'Foto produk', type: 'foto', full: true },
    { k: 'Tampil_Online', label: 'Toko online', type: 'yn', on: 'Tampilkan di toko online', def: 'Y', hint: 'Matikan bila produk hanya dijual di toko. Produk tersembunyi tetap bisa jadi isi box.' },
    { k: 'Deskripsi', label: 'Keterangan singkat (untuk toko online)', type: 'textarea', full: true, hint: 'Contoh: Donat lembut susu, isi 6 rasa pilihan. Maks 200 huruf.' }
  ],
  Varian_Produk: [
    { k: 'ID_Produk', label: 'Produk', type: 'select', options: prodOpts('Varian'), req: true }, { k: 'Nama_Varian', label: 'Nama varian', req: true, hint: 'Contoh: Per Loyang, Per Potong, Regular, Large' },
    { k: 'Harga_Jual', label: 'Harga jual (Rp)', type: 'number', min: 0, req: true }, { k: 'HPP_Manual', label: 'HPP manual (Rp)', type: 'number', min: 0, auto: (r) => HPP.auto('Varian', r, (x) => HPP.varian(x) + HPP.kemVarian(x)) },
    { k: 'ID_Kemasan', label: 'Kemasan', type: 'kemasan', full: true, kosong: 'Ikut kemasan produk', hint: 'Kosongkan untuk ikut kemasan produk. Contoh: bolu per loyang pakai kotak bolu, per potong pakai mika.' },
    { k: 'Urutan', label: 'Urutan', type: 'number', def: 1 }, STATUS_F
  ],
  Paket_Box: [
    { k: 'ID_Produk', label: 'Produk box', type: 'select', options: prodOpts('Box'), req: true }, { k: 'Isi', label: 'Isi per box', type: 'number', min: 1, req: true, hint: 'Jumlah donat/roti di dalam satu box.' },
    { k: 'Harga_Jual', label: 'Harga per box (Rp)', type: 'number', min: 0, req: true },
    { k: 'ID_Kemasan', label: 'Kemasan box', type: 'kemasan', full: true, kosong: 'Tanpa kemasan', hint: 'Pilih kotak sesuai isi (boleh tambah stiker, tas, dll). Harga diatur di Kalkulator HPP → Kemasan.' }, STATUS_F
  ],
  Kemasan: [
    { k: 'Nama', label: 'Nama kemasan', req: true, full: true, hint: 'Contoh: Kotak donat isi 6, Plastik OPP roti, Mika bolu potong' },
    { k: 'Harga_Beli', label: 'Harga beli per pak (Rp)', type: 'number', min: 0, req: true }, { k: 'Isi_per_Pak', label: 'Isi per pak (pcs)', type: 'number', min: 1, req: true, def: 1, hint: 'Contoh: 1 pak OPP isi 100 lembar → 100' },
    STATUS_F
  ],
  Topping: [
    { k: 'Nama', label: 'Nama topping', req: true }, { k: 'Biaya_Manual', label: 'Biaya bahan per donat (Rp)', type: 'number', min: 0, hint: 'Dipakai bila resep topping belum diisi.', auto: (r) => HPP.auto('Topping', r) },
    { k: 'Urutan', label: 'Urutan', type: 'number', def: 1 }, STATUS_F,
    { k: 'Foto_URL', label: 'Foto donat bertopping', type: 'foto', full: true, hint: 'Foto donat yang sudah diberi topping ini. Tampil di layar kasir saat memilih topping.' },
    { k: 'Warna', label: 'Warna cadangan', type: 'color', hint: 'Dipakai bila foto belum diunggah atau gagal dimuat.' },
    { k: 'Tampil_Online', label: 'Toko online', type: 'yn', on: 'Tampilkan di toko online', def: 'Y', hint: 'Matikan bila topping ini hanya dijual langsung di toko (tetap bisa dipilih di kasir).' }
  ],
  Add_On: [
    { k: 'Nama', label: 'Nama add-on', req: true }, { k: 'Harga_per_Keping', label: 'Harga per keping (Rp)', type: 'number', min: 0, req: true },
    { k: 'HPP_Manual', label: 'HPP per keping (Rp)', type: 'number', min: 0, auto: (r) => HPP.auto('AddOn', r) }, { k: 'Maks_Karakter', label: 'Maks. karakter per keping', type: 'number', min: 1, def: 15 }, STATUS_F
  ],
  Kategori: [{ k: 'Nama', label: 'Nama kategori', req: true }, { k: 'Urutan', label: 'Urutan', type: 'number', def: 1 }, STATUS_F],
  Opsi_Minuman: [
    { k: 'Grup', label: 'Grup', type: 'select', options: [['Suhu', 'Suhu (pilih satu)'], ['Gula', 'Gula (pilih satu)'], ['Ukuran', 'Ukuran (pilih satu)'], ['Ekstra', 'Ekstra (boleh banyak)']] },
    { k: 'Nama', label: 'Nama opsi', req: true }, { k: 'Tambah_Harga', label: 'Tambahan harga (Rp)', type: 'number', min: 0, def: 0 }, { k: 'Tambah_HPP', label: 'Tambahan HPP (Rp)', type: 'number', min: 0, def: 0 }, STATUS_F
  ],
  Bahan_Baku: [
    { k: 'Kelompok', label: 'Kelompok bahan', type: 'select', options: [['Utama', 'Bahan utama (adonan)'], ['Topping', 'Bahan topping / isian']], full: true, hint: 'Bahan utama dipakai untuk adonan; bahan topping/isian untuk olesan, isi roti, taburan, dsb.' },
    { k: 'Nama', label: 'Nama bahan', req: true }, { k: 'Satuan', label: 'Satuan takaran', type: 'select', options: [['g', 'gram (g)'], ['ml', 'mililiter (ml)'], ['butir', 'butir'], ['pcs', 'pcs'], ['lembar', 'lembar']] },
    { k: 'Harga_Beli', label: 'Harga beli per kemasan (Rp)', type: 'number', min: 0, req: true }, { k: 'Isi_per_Satuan', label: 'Isi per kemasan', type: 'number', min: 0.0001, req: true, hint: 'Contoh: tepung 1 kg → isi 1000 (g)' }, STATUS_F
  ],
  Biaya_Tambahan: [
    { k: 'Nama', label: 'Nama biaya', req: true, hint: 'Contoh: gas & listrik, plastik, tenaga' }, { k: 'Nominal_per_Unit', label: 'Biaya per unit produk (Rp)', type: 'number', min: 0, req: true },
    { k: 'Berlaku_Untuk', label: 'Berlaku untuk', type: 'select', options: () => [['Semua', 'Semua produk']].concat(O.list('kategori').map((k) => [k.ID, 'Kategori ' + k.Nama])) }, STATUS_F
  ],
  Biaya_Tetap: [
    { k: 'Nama', label: 'Nama biaya', req: true, hint: 'Contoh: gaji karyawan, sewa tempat, listrik, internet' },
    { k: 'Nominal_Bulan', label: 'Nominal per bulan (Rp)', type: 'number', min: 0, req: true, hint: 'Contoh: gaji 2 karyawan @ Rp1.500.000 → isi 3000000' }, STATUS_F
  ],
  Promo: [
    { k: 'Nama', label: 'Nama promo', req: true, full: true },
    { k: 'Jenis', label: 'Jenis promo', type: 'select', options: [['Persen', 'Diskon %'], ['Nominal', 'Potongan Rupiah'], ['BeliXGratisY', 'Beli X gratis Y'], ['Harga_Paket', 'Harga paket spesial']] },
    { k: 'Nilai', label: 'Nilai', type: 'number', min: 0, hint: 'Persen: 10 = 10%. Nominal: rupiah. Harga paket: harga baru per item.' },
    { k: 'Beli_X', label: 'Beli X (untuk Beli X gratis Y)', type: 'number', min: 0 }, { k: 'Gratis_Y', label: 'Gratis Y', type: 'number', min: 0 },
    { k: 'Target', label: 'Berlaku untuk', type: 'select', options: [['Semua', 'Semua item'], ['Kategori', 'Satu kategori'], ['Produk', 'Satu produk'], ['Paket', 'Satu paket box']] },
    { k: 'ID_Target', label: 'Pilih target', type: 'select', options: () => [['', '— (semua)']].concat(O.list('kategori').map((k) => [k.ID, 'Kategori: ' + k.Nama]), O.list('produk').map((p) => [p.ID, 'Produk: ' + p.Nama]), O.list('paket').map((b) => [b.ID, 'Paket: isi ' + b.Isi])) },
    { k: 'Min_Belanja', label: 'Minimal belanja (Rp)', type: 'number', min: 0, def: 0 }, { k: 'Kode', label: 'Kode promo (opsional)', hint: 'Kosongkan bila promo otomatis' },
    { k: 'Mulai', label: 'Tanggal mulai', type: 'date' }, { k: 'Selesai', label: 'Tanggal selesai', type: 'date' },
    { k: 'Jam_Mulai', label: 'Jam mulai', type: 'time' }, { k: 'Jam_Selesai', label: 'Jam selesai', type: 'time' },
    { k: 'Kuota', label: 'Kuota pemakaian', type: 'number', min: 0, def: 0, hint: '0 = tanpa batas' }, STATUS_F
  ]
};
DEF.Promo.find((f) => f.k === 'Selesai').check = (v, d) => (v && d.Mulai && v < d.Mulai ? 'Tanggal selesai sebelum tanggal mulai.' : '');
DEF.Promo.find((f) => f.k === 'Nilai').check = (v, d) => (d.Jenis === 'Persen' && num(v) > 100 ? 'Persen maksimal 100.' : (['Persen', 'Nominal', 'Harga_Paket'].includes(d.Jenis) && !(num(v) > 0) ? 'Isi nilai promo.' : ''));
DEF.Promo.find((f) => f.k === 'Beli_X').check = (v, d) => (d.Jenis === 'BeliXGratisY' && !(num(v) > 0) ? 'Isi jumlah beli.' : '');
DEF.Promo.find((f) => f.k === 'Gratis_Y').check = (v, d) => (d.Jenis === 'BeliXGratisY' && !(num(v) > 0) ? 'Isi jumlah gratis.' : '');
DEF.Promo.find((f) => f.k === 'ID_Target').check = (v, d) => (d.Target !== 'Semua' && !v ? 'Pilih target promo.' : '');

// ---------------------------------------------------------------- halaman Menu
const MenuPage = {
  tab: 'Produk',
  TABS: [['Produk', 'Produk'], ['Varian_Produk', 'Varian'], ['Paket_Box', 'Paket Box'], ['Topping', 'Topping'], ['Add_On', 'Add-On'], ['Kategori', 'Kategori'], ['Opsi_Minuman', 'Opsi Minuman']],
  template() { return '<div class="page-head"><h2>Kelola Menu</h2><span class="grow"></span><button class="btn btn-primary" id="mnew">' + icon('plus', 'ico-sm') + 'Tambah</button></div><div class="tabs" id="mtabs"></div><div id="mbody"></div>'; },
  init(el) { $('#mnew', el).onclick = () => this.edit({}); App.hooks.ownerChanged = chainHook(App.hooks.ownerChanged, () => { if (App.currentPage === 'menu') this.render(); }); },
  show() { this.render(); },
  key(sheet) { return { Produk: 'produk', Varian_Produk: 'varian', Paket_Box: 'paket', Topping: 'topping', Add_On: 'addon', Kategori: 'kategori', Opsi_Minuman: 'opsi' }[sheet]; },
  render() {
    const body = $('#mbody'); if (!body || needOnlineOwner(body)) return;
    $('#mtabs').innerHTML = this.TABS.map(([k, l]) => '<button class="' + (k === this.tab ? 'on' : '') + '" data-t="' + k + '">' + l + '</button>').join('');
    $$('#mtabs [data-t]').forEach((b) => b.onclick = () => { this.tab = b.dataset.t; this.render(); });
    const rows = O.list(this.key(this.tab)).slice().sort((a, b) => (String(a.Status) === 'Nonaktif') - (String(b.Status) === 'Nonaktif') || num(a.Urutan) - num(b.Urutan) || num(a.Isi) - num(b.Isi));
    const pname = (id) => (O.list('produk').find((p) => p.ID === id) || {}).Nama || '?';
    const kname = (id) => (O.list('kategori').find((k) => k.ID === id) || {}).Nama || '-';
    const sub = (r) => ({
      Produk: () => kname(r.ID_Kategori) + ' · ' + r.Tipe_Jual + (r.Tipe_Jual === 'Satuan' ? ' · ' + rp(r.Harga_Jual) : '') + (r.ID_Kemasan && r.Tipe_Jual !== 'Box' ? ' · ' + HPP.kemNama(r.ID_Kemasan) : '') + (r.Pakai_Topping === 'Y' ? ' · topping' : '') + (r.Pakai_Ucapan === 'Y' ? ' · ucapan' : '') + (r.Tampil_Online === 'N' ? ' · tidak tampil online' : ''),
      Varian_Produk: () => pname(r.ID_Produk) + ' · ' + rp(r.Harga_Jual),
      Paket_Box: () => pname(r.ID_Produk) + ' · ' + rp(r.Harga_Jual) + ' · ' + (r.ID_Kemasan ? HPP.kemNama(r.ID_Kemasan) + ' ' + rp(HPP.kemPaket(r)) : 'tanpa kemasan'),
      Topping: () => 'Biaya ' + rp(HPP.topping(r)) + '/donat' + (r.Tampil_Online === 'N' ? ' · tidak tampil online' : ''),
      Add_On: () => rp(r.Harga_per_Keping) + '/keping · maks ' + r.Maks_Karakter + ' karakter',
      Kategori: () => O.list('produk').filter((p) => p.ID_Kategori === r.ID && p.Status !== 'Nonaktif').length + ' produk aktif',
      Opsi_Minuman: () => r.Grup + (num(r.Tambah_Harga) ? ' · +' + rp(r.Tambah_Harga) : '')
    }[this.tab])();
    const title = (r) => this.tab === 'Paket_Box' ? 'Box isi ' + r.Isi : (r.Nama || r.Nama_Varian);
    if (!rows.length) { $('#mbody').innerHTML = '<div class="empty">' + icon('menu') + '<div>Belum ada data. Tekan <b>Tambah</b>.</div></div>'; return; }
    $('#mbody').innerHTML = '<div class="list">' + rows.map((r) => simpleRow(r, title(r), sub(r),
      this.tab === 'Produk' ? '<span class="thumb">' + prodImg(r) + '</span>' : this.tab === 'Topping' ? topImg(r, 'swatch swatch-lg') : '')).join('') + '</div>';
    $$('#mbody [data-e]').forEach((b) => b.onclick = () => this.edit(rows.find((r) => r.ID === b.dataset.e)));
  },
  edit(row) {
    const label = this.TABS.find((t) => t[0] === this.tab)[1];
    editWithToggle({ title: (row.ID ? 'Ubah ' : 'Tambah ') + label, sheet: this.tab, row, fields: DEF[this.tab], after: () => this.render() });
  }
};

// ---------------------------------------------------------------- halaman Kalkulator HPP
const HppPage = {
  tab: 'resep', filter: 'Produk', sel: null, bgrp: 'Utama',
  template() {
    return '<div class="page-head"><h2>Kalkulator HPP</h2></div><div class="tabs" id="htabs"><button data-t="resep" class="on">Resep</button><button data-t="bahan">Bahan Baku</button><button data-t="kemasan">Kemasan</button><button data-t="biaya">Biaya</button></div><div id="hbody"></div>';
  },
  init(el) {
    $$('#htabs [data-t]', el).forEach((b) => b.onclick = () => { this.tab = b.dataset.t; $$('#htabs button', el).forEach((x) => x.classList.toggle('on', x === b)); this.render(); });
    App.hooks.ownerChanged = chainHook(App.hooks.ownerChanged, () => { if (App.currentPage === 'hpp' && !this.dirty) this.render(); });
  },
  // Item yang dibuka tercatat di alamat (#/hpp/Produk~ID) → tombol Kembali HP kembali ke daftar
  async show(el, param) {
    if (param) {
      if (param === this._key && this.sel && this.dirty) return;      // tetap di resep yang sedang diubah (perubahan tidak hilang)
      const [tipe, id] = param.split('~');
      this.tab = 'resep'; $$('#htabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'resep'));
      if (['Produk', 'Varian', 'Topping', 'AddOn'].includes(tipe)) this.filter = tipe;
      this.sel = this.items().find((i) => i.tipe === tipe && String(i.id) === id) || null;
      this._key = param;
    } else if (this.sel) {
      if (this.dirty && !(await Modal.confirm('Buang perubahan?', 'Resep <b>' + esc(this.sel.nama) + '</b> belum disimpan.', { ok: 'Buang', danger: true }))) { go('hpp', this._key); return; }
      this.dirty = false; this.sel = null;
    }
    this.render();
  },
  open(item) {
    const key = item.tipe + '~' + item.id;
    if (this.sel) { this.dirty = false; location.replace('#/hpp/' + encodeURIComponent(key)); } else go('hpp', key);   // ganti item: tidak menumpuk riwayat
  },
  closeDetail() { this.dirty = false; if (/^#\/hpp\/./.test(location.hash)) history.back(); else { this.sel = null; this.render(); } },
  items() {
    const P = O.list('produk').filter((p) => p.Status !== 'Nonaktif');
    if (this.filter === 'Produk') return P.filter((p) => p.Tipe_Jual !== 'Varian').map((p) => {
      if (p.Tipe_Jual === 'Box' && p.Pakai_Topping !== 'Y') {            // Roti Box dsb: HPP dari produk isinya
        const isi = P.filter((x) => x.ID_Kategori === p.ID_Kategori && x.Tipe_Jual === 'Satuan');
        const avg = isi.length ? isi.reduce((t, x) => t + HPP.produk(x), 0) / isi.length : 0;
        return { tipe: 'Produk', id: p.ID, nama: p.Nama, kat: p.ID_Kategori, hpp: avg, harga: 0, box: true, isiBox: isi, unit: 'isi (rata-rata)' };
      } const h = HPP.produk(p) + HPP.kemProduk(p); return { tipe: 'Produk', id: p.ID, nama: p.Nama, kat: p.ID_Kategori, kem: HPP.kemProduk(p), kemNama: p.Tipe_Jual !== 'Box' ? HPP.kemNama(p.ID_Kemasan) : '', hpp: h, harga: p.Tipe_Jual === 'Satuan' ? num(p.Harga_Jual) : 0, box: p.Tipe_Jual === 'Box', unit: p.Tipe_Jual === 'Box' ? 'donat polos' : 'biji' }; });
    if (this.filter === 'Varian') return O.list('varian').filter((v) => v.Status !== 'Nonaktif').map((v) => { const p = P.find((x) => x.ID === v.ID_Produk) || {}; return { tipe: 'Varian', id: v.ID, nama: (p.Nama || '') + ' — ' + v.Nama_Varian, kat: p.ID_Kategori, kem: HPP.kemVarian(v), kemNama: HPP.kemNama(v.ID_Kemasan || p.ID_Kemasan), hpp: HPP.varian(v) + HPP.kemVarian(v), harga: num(v.Harga_Jual), unit: v.Nama_Varian }; });
    if (this.filter === 'Topping') return O.list('topping').filter((t) => t.Status !== 'Nonaktif').map((t) => ({ tipe: 'Topping', id: t.ID, nama: 'Topping ' + t.Nama, hpp: HPP.topping(t), harga: 0, unit: 'donat' }));
    return O.list('addon').filter((a) => a.Status !== 'Nonaktif').map((a) => ({ tipe: 'AddOn', id: a.ID, nama: a.Nama, hpp: HPP.addon(a), harga: num(a.Harga_per_Keping), unit: 'keping' }));
  },
  render() {
    const body = $('#hbody'); if (!body || needOnlineOwner(body)) return;
    if (this.tab === 'bahan') return this.renderMaster('Bahan_Baku', 'bahan', (b) => rp(b.Harga_Beli) + ' / ' + b.Isi_per_Satuan + ' ' + b.Satuan + ' → ' + rp(num(b.Harga_Beli) / (num(b.Isi_per_Satuan) || 1)).replace(/,00$/, '') + '/' + b.Satuan + (b.Tgl_Update ? ' · diperbarui ' + fmtTgl(b.Tgl_Update) : ''));
    if (this.tab === 'kemasan') return this.renderMaster('Kemasan', 'kemasan', (k) => {
      const pakai = O.list('paket').filter((b) => HPP.kemUses(b.ID_Kemasan, k.ID) && b.Status !== 'Nonaktif').map((b) => 'Box isi ' + b.Isi)
        .concat(O.list('produk').filter((p) => HPP.kemUses(p.ID_Kemasan, k.ID) && p.Tipe_Jual !== 'Box' && p.Status !== 'Nonaktif').map((p) => p.Nama))
        .concat(O.list('varian').filter((v) => HPP.kemUses(v.ID_Kemasan, k.ID) && v.Status !== 'Nonaktif').map((v) => v.Nama_Varian));
      return rp(k.Harga_Beli) + ' / ' + num(k.Isi_per_Pak) + ' pcs → ' + rp(HPP.kemUnit(k.ID)) + '/pcs · ' + (pakai.length ? 'dipakai: ' + pakai.join(', ') : 'belum dipakai');
    });
    if (this.tab === 'biaya') { this.renderMaster('Biaya_Tambahan', 'biaya', (b) => rp(b.Nominal_per_Unit) + ' per unit · ' + (b.Berlaku_Untuk === 'Semua' || !b.Berlaku_Untuk ? 'semua produk' : 'kategori ' + ((O.list('kategori').find((k) => k.ID === b.Berlaku_Untuk) || {}).Nama || '?'))); return this.renderTetap(); }
    const items = this.items();
    if (!this.sel || !items.find((i) => i.id === this.sel.id && i.tipe === this.sel.tipe)) this.sel = null;
    body.innerHTML = '<div class="split' + (this.sel ? ' detail-open' : '') + '" id="hsplit"><div class="split-list"><div class="pills wrap" style="margin-bottom:10px">' + ['Produk', 'Varian', 'Topping', 'Add-On'].map((f) => '<button class="pill' + (f === this.filter ? ' active' : '') + '" data-f="' + f + '">' + f + '</button>').join('') + '</div>' +
      '<div class="list">' + (items.length ? items.map((i) => { const mg = HPP.margin(i.harga, i.hpp); return '<button class="li' + (this.sel && this.sel.id === i.id ? ' sel' : '') + '" data-i="' + esc(i.id) + '" style="text-align:left;width:100%"><div class="grow"><div class="t">' + esc(i.nama) + '</div><div class="s">HPP ' + rp(i.hpp) + ' / ' + esc(i.unit) + (i.isiBox ? ' · dari produk isi' : HPP.rows(i.tipe, i.id).length ? '' : ' · <i>tanpa resep</i>') + '</div><div class="row wrap" style="margin-top:4px;gap:6px">' + marginBadge(mg) + (i.harga ? untungBadge(i.harga - Math.round(i.hpp)) : '') + '</div></div>' + icon('chevron') + '</button>'; }).join('') : '<div class="empty">Belum ada item.</div>') + '</div></div>' +
      '<div class="split-detail" id="hdetail">' + (this.sel ? '' : '<div class="card card-pad empty">Pilih item di sebelah kiri untuk mengisi resep.</div>') + '</div></div>';
    $$('[data-f]', body).forEach((b) => b.onclick = () => { this.filter = b.dataset.f === 'Add-On' ? 'AddOn' : b.dataset.f; const had = this.sel; this.sel = null; this.dirty = false; if (had && /^#\/hpp\/./.test(location.hash)) location.replace('#/hpp'); else this.render(); });
    $$('[data-f]', body).forEach((b) => b.classList.toggle('active', (b.dataset.f === 'Add-On' ? 'AddOn' : b.dataset.f) === this.filter));
    $$('[data-i]', body).forEach((b) => b.onclick = async () => { const it = items.find((i) => i.id === b.dataset.i); if (this.sel && this.dirty && !(await Modal.confirm('Buang perubahan?', 'Resep <b>' + esc(this.sel.nama) + '</b> belum disimpan.', { ok: 'Buang', danger: true }))) return; this.open(it); });
    if (this.sel) this.detail(this.sel);
  },
  detailIsiBox(item) {
    const el = $('#hdetail'); let target = 40;
    const pakets = O.list('paket').filter((b) => b.ID_Produk === item.id && b.Status !== 'Nonaktif').sort((a, b) => num(a.Isi) - num(b.Isi));
    const paint = () => {
      el.innerHTML = '<div class="card card-pad"><button class="btn btn-ghost btn-sm show-m" id="hback" style="margin:-6px 0 6px -8px">' + icon('back', 'ico-sm') + 'Daftar</button><h3 style="font-size:24px">' + esc(item.nama) + '</h3>' +
        '<p class="muted small" style="margin:6px 0 12px">Box ini diisi produk satuan (boleh sama atau campur), jadi tidak perlu resep sendiri. HPP saat transaksi = jumlah HPP tiap isi yang dipilih + kemasan box. Di bawah ini perkiraan memakai rata-rata isi.</p>' +
        '<div class="res-card"><div class="label-up" style="margin-bottom:6px">HPP produk isi</div>' + (item.isiBox.length ? item.isiBox.map((x) => '<div class="sumline"><span>' + esc(x.Nama) + '</span><span>' + rp(HPP.produk(x)) + '</span></div>').join('') + '<div class="sumline" style="border-top:1px dashed var(--border-d);margin-top:6px;padding-top:6px"><b>Rata-rata</b><b>' + rp(item.hpp) + '</b></div>' : '<div class="muted">Belum ada produk Satuan di kategori ini.</div>') + '</div>' +
        '<div class="card card-pad" style="margin-top:12px"><div class="row between"><span class="flabel">Target margin</span><b>' + target + '%</b></div><input type="range" min="5" max="80" id="hrange2" value="' + target + '" aria-label="Target margin">' +
        (pakets.length ? '<div class="tbl-wrap" style="margin-top:10px"><table class="tbl boxsim"><tr><th>Box</th><th class="r">Harga</th><th class="r">HPP*</th><th class="r">Untung</th><th class="r">Margin</th><th class="r">Harga saran</th></tr>' +
          pakets.map((b) => { const h = item.hpp * num(b.Isi) + HPP.kemPaket(b); return '<tr><td class="nw b-isi">Box isi ' + b.Isi + '</td><td class="r" data-l="Harga">' + rp(b.Harga_Jual) + '</td><td class="r" data-l="HPP*">' + rp(h) + '</td><td class="r" data-l="Untung"><b class="' + (b.Harga_Jual - Math.round(h) < 0 ? 'v-dn' : 'v-up') + '">' + rp(b.Harga_Jual - Math.round(h)) + '</b></td><td class="r b-mg">' + marginBadge(HPP.margin(b.Harga_Jual, h)) + '</td><td class="r" data-l="Harga saran">' + rp(Math.ceil(h / (1 - target / 100) / 500) * 500) + '</td></tr>'; }).join('') +
          '</table></div><div class="hint">*HPP box = rata-rata HPP isi × jumlah isi + kemasan box.</div>' : '<div class="hint" style="margin-top:8px">Belum ada paket box. Tambahkan di Kelola Menu → Paket Box.</div>') + '</div></div>';
      $('#hrange2', el).oninput = (e) => { target = num(e.target.value); paint(); };
      const back = $('#hback', el); if (back) back.onclick = () => this.closeDetail();
    };
    paint();
  },
  detail(item) {
    if (item.isiBox) return this.detailIsiBox(item);
    const el = $('#hdetail'), unit = HPP.unit(), bahan = O.list('bahan').filter((b) => b.Status !== 'Nonaktif');
    const st = { hasil: HPP.hasil(item.tipe, item.id), isianPer: HPP.isianPer(item.tipe, item.id), rows: HPP.rows(item.tipe, item.id).map((r) => ({ ID_Bahan: r.ID_Bahan, Takaran: r.Takaran, grp: HPP.grp(r.ID_Bahan) })), target: 40 };
    if (!st.rows.length) st.rows.push({ ID_Bahan: '', Takaran: '', grp: item.tipe === 'Topping' ? 'Topping' : 'Utama' });
    const G = [['Utama', 'Bahan utama (adonan)'], ['Topping', 'Topping / isian']];
    const rowGrp = (r) => (r.ID_Bahan ? HPP.grp(r.ID_Bahan) : r.grp || 'Utama');
    const gSub = (g) => st.rows.filter((r) => rowGrp(r) === g && r.ID_Bahan).reduce((t, r) => t + num(r.Takaran) * (unit[r.ID_Bahan] || 0), 0);
    const extra = ['Produk', 'Varian'].includes(item.tipe) ? HPP.extra(item.kat) : 0;
    const tetap = ['Produk', 'Varian'].includes(item.tipe) ? HPP.tetap().per : 0;
    const produk = item.tipe === 'Produk' ? O.list('produk').find((p) => p.ID === item.id) : null;
    const manual = item.tipe === 'Produk' ? num(produk.HPP_Manual) : item.tipe === 'Varian' ? num((O.list('varian').find((v) => v.ID === item.id) || {}).HPP_Manual) : item.tipe === 'Topping' ? num((O.list('topping').find((t) => t.ID === item.id) || {}).Biaya_Manual) : num((O.list('addon').find((a) => a.ID === item.id) || {}).HPP_Manual);
    const calc = () => {
      const valid = st.rows.filter((r) => r.ID_Bahan && num(r.Takaran) > 0);
      const k = HPP.calc(item.tipe, valid, st.hasil, st.isianPer);
      const per = valid.length ? k.per : manual;
      return { total: k.adonan, isian: k.isian, per, hpp: per + extra + tetap + (item.kem || 0), pakaiResep: valid.length > 0 };
    };
    const paint = () => {
      const c = calc(), mg = HPP.margin(item.harga, c.hpp), saran = c.hpp / (1 - Math.min(95, st.target) / 100);
      const boxRows = item.box ? O.list('paket').filter((b) => b.ID_Produk === item.id && b.Status !== 'Nonaktif').sort((a, b) => num(a.Isi) - num(b.Isi)).map((b) => {
        const avgTop = O.list('topping').filter((t) => t.Status !== 'Nonaktif'); const tAvg = avgTop.length ? avgTop.reduce((s, t) => s + HPP.topping(t), 0) / avgTop.length : 0;
        const h = c.hpp * num(b.Isi) + HPP.kemPaket(b) + tAvg * num(b.Isi);
        return '<tr><td class="nw b-isi">Box isi ' + b.Isi + '</td><td class="r" data-l="Harga">' + rp(b.Harga_Jual) + '</td><td class="r" data-l="HPP*">' + rp(h) + '</td><td class="r" data-l="Untung"><b class="' + (b.Harga_Jual - Math.round(h) < 0 ? 'v-dn' : 'v-up') + '">' + rp(b.Harga_Jual - Math.round(h)) + '</b></td><td class="r b-mg">' + marginBadge(HPP.margin(b.Harga_Jual, h)) + '</td><td class="r" data-l="Harga saran">' + rp(h / (1 - Math.min(95, st.target) / 100)) + '</td></tr>';
      }).join('') : '';
      const pb = HPP.perBiji(item.tipe, st.isianPer);
      $('#hres', el).innerHTML = '<div class="res-card"><div class="sumline"><span>Bahan ' + (pb ? 'utama ' : '') + 'per adonan</span><b>' + rp(c.total) + '</b></div><div class="sumline muted"><span>÷ ' + (num(st.hasil) || 1) + ' hasil jadi</span><span>' + rp(c.pakaiResep ? c.total / (Math.max(1, num(st.hasil)) || 1) : 0) + '</span></div>' +
        (pb && c.isian ? '<div class="sumline"><span>Topping / isian per biji</span><span>' + rp(c.isian) + '</span></div>' : '') +
        (extra ? '<div class="sumline"><span>Biaya tambahan / unit</span><span>' + rp(extra) + '</span></div>' : '') +
        (tetap ? '<div class="sumline"><span>Gaji, sewa &amp; biaya bulanan / unit</span><span>' + rp(tetap) + '</span></div>' : '') +
        (item.kem ? '<div class="sumline"><span>Kemasan' + (item.kemNama ? ' (' + esc(item.kemNama) + ')' : '') + '</span><span>' + rp(item.kem) + '</span></div>' : '') +
        (!c.pakaiResep ? '<div class="hint" style="margin-top:6px">Resep kosong — memakai HPP manual ' + rp(manual) + '.</div>' : '') +
        '<div style="border-top:1px dashed var(--border-d);margin-top:8px;padding-top:8px;text-align:center"><div class="label-up">HPP per ' + esc(item.unit) + '</div><div class="big num">' + rp(c.hpp) + '</div></div></div>';
      const untung = item.harga - Math.round(c.hpp), hj = Math.max(1, num(st.hasil) || 1), saranR = Math.ceil(saran / 500) * 500;
      $('#hsim', el).innerHTML = (item.harga ? '<div class="row between"><span>Harga jual sekarang <b>' + rp(item.harga) + '</b></span>' + marginBadge(mg) + '</div>' +
          '<div class="profit' + (untung < 0 ? ' neg' : '') + '"><div class="row between"><span>' + (untung < 0 ? 'Rugi' : 'Keuntungan') + ' per ' + esc(item.unit) + '</span><b class="num">' + rp(Math.abs(untung)) + '</b></div>' +
          '<div class="small muted">' + rp(item.harga) + ' − HPP ' + rp(c.hpp) + '</div>' +
          (!item.box && hj > 1 && c.pakaiResep ? '<div class="row between" style="margin-top:6px"><span class="small">Per adonan (' + hj + ' ' + esc(item.unit) + ')</span><b class="num">' + (untung < 0 ? '−' : '') + rp(Math.abs(untung) * hj) + '</b></div>' : '') + '</div>' : '') +
        '<div class="row between" style="margin-top:10px"><span class="flabel">Target margin</span><b>' + st.target + '%</b></div><input type="range" min="5" max="80" step="1" id="hrange" value="' + st.target + '" aria-label="Target margin">' +
        (item.box ? '<div class="tbl-wrap" style="margin-top:10px"><table class="tbl boxsim"><tr><th>Box</th><th class="r">Harga</th><th class="r">HPP*</th><th class="r">Untung</th><th class="r">Margin</th><th class="r">Harga saran</th></tr>' + boxRows + '</table></div><div class="hint">*HPP box = donat polos × isi + kemasan + rata-rata biaya topping.</div>'
          : '<div class="row between" style="margin-top:8px"><span>Harga saran</span><b class="num">' + rp(saranR) + '</b></div><div class="row between small muted"><span>Keuntungan di harga saran</span><span class="num">' + rp(saranR - Math.round(c.hpp)) + ' / ' + esc(item.unit) + '</span></div>');
      $('#hrange', el).oninput = (e) => { st.target = num(e.target.value); paint(); };
    };
    const rowHtml = (r, i) => {
      const b = bahan.find((x) => x.ID === r.ID_Bahan), g = rowGrp(r);
      const opts = bahan.filter((x) => (x.Kelompok === 'Topping' ? 'Topping' : 'Utama') === g || x.ID === r.ID_Bahan);
      const err = r.ID_Bahan && r.Takaran !== '' && !(num(r.Takaran) > 0);
      return '<tr><td class="c-b"><select class="input" data-rb="' + i + '" aria-label="Bahan"><option value="">— pilih ' + (g === 'Topping' ? 'topping/isian' : 'bahan utama') + ' —</option>' + opts.map((x) => '<option value="' + x.ID + '"' + (x.ID === r.ID_Bahan ? ' selected' : '') + '>' + esc(x.Nama) + '</option>').join('') + '</select></td>' +
        '<td class="c-t" style="width:120px"><input class="input' + (err ? ' is-error' : '') + '" type="number" inputmode="decimal" min="0" step="any" data-rt="' + i + '" value="' + esc(r.Takaran) + '" aria-label="Takaran" placeholder="Takaran">' + (err ? '<div class="field-err">Takaran harus lebih dari 0</div>' : '') + '</td>' +
        '<td class="c-s muted">' + esc(b ? b.Satuan : '') + '</td><td class="c-h r muted">' + (b ? '<span class="show-m">@ </span>' + rp(unit[b.ID]) + '<span class="show-m">/' + esc(b.Satuan) + '</span>' : '') + '</td><td class="c-u r" data-sub="' + i + '">' + (b ? rp(num(r.Takaran) * unit[b.ID]) : '') + '</td>' +
        '<td class="c-d"><button class="icon-btn" data-rd="' + i + '" aria-label="Hapus baris">' + icon('trash', 'ico-sm') + '</button></td></tr>';
    };
    const rowsHtml = () => G.map(([g, l]) => {
      const idx = st.rows.map((r, i) => i).filter((i) => rowGrp(st.rows[i]) === g);
      const pbT = g === 'Topping' && ['Produk', 'Varian'].includes(item.tipe);
      return '<tr class="rgrp' + (g === 'Topping' ? ' rgrp-t' : '') + '"><td colspan="6"><div class="row between wrap" style="gap:6px"><b>' + l + (g === 'Utama' ? ' <span class="small muted" style="font-weight:500">· takaran per adonan</span>' : '') + '</b><span>Subtotal <b data-gsub="' + g + '">' + rp(gSub(g)) + '</b></span></div>' +
        (pbT ? '<div class="seg seg-sm" style="margin-top:8px"><button type="button" class="' + (st.isianPer !== 'Adonan' ? 'on' : '') + '" data-iper="Biji">Takaran per biji</button><button type="button" class="' + (st.isianPer === 'Adonan' ? 'on' : '') + '" data-iper="Adonan">Takaran per adonan</button></div><div class="hint" style="margin-top:6px">' + (st.isianPer !== 'Adonan' ? 'Isi takaran untuk <b>1 biji</b> (mis. meses 8 g per roti). Tidak dibagi hasil jadi.' : 'Isi takaran untuk <b>1 adonan</b>; dibagi ' + (num(st.hasil) || 1) + ' hasil jadi seperti bahan utama.') + '</div>' : '') + '</td></tr>' +
        idx.map((i) => rowHtml(st.rows[i], i)).join('') +
        '<tr class="radd"><td colspan="6"><button class="btn btn-ghost btn-sm" data-radd="' + g + '">' + icon('plus', 'ico-sm') + (g === 'Utama' ? 'Tambah bahan utama' : 'Tambah topping / isian') + '</button></td></tr>';
    }).join('');
    el.innerHTML = '<div class="card card-pad"><button class="btn btn-ghost btn-sm show-m" id="hback" style="margin:-6px 0 6px -8px">' + icon('back', 'ico-sm') + 'Daftar</button><div class="row wrap between"><h3 style="font-size:24px;min-width:0;overflow-wrap:anywhere">' + esc(item.nama) + '</h3><button class="btn btn-outline btn-sm" id="hcopy">' + icon('copy', 'ico-sm') + 'Salin dari resep lain</button><label class="row small">Hasil jadi per adonan <input class="input" type="number" min="1" id="hhasil" value="' + st.hasil + '" style="width:90px"> <span>' + (item.unit === 'donat polos' ? 'donat' : 'pcs') + '</span></label></div>' +
      '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl resep"><thead><tr><th>Bahan</th><th>Takaran</th><th>Satuan</th><th class="r">Harga/unit</th><th class="r">Subtotal</th><th></th></tr></thead><tbody id="hrows">' + rowsHtml() + '</tbody></table></div>' +
      '<div class="row" style="margin-top:8px"><span class="grow"></span><button class="btn btn-ghost btn-sm" id="hnewb">' + icon('plus', 'ico-sm') + 'Bahan baru…</button></div>' +
      '<div class="' + (item.box ? 'stack' : 'charts2') + '" style="margin-top:12px"><div id="hres"></div><div class="card card-pad" id="hsim"></div></div>' +
      '<div class="hint" style="margin-top:10px">' + icon('info', 'ico-sm') + ' HPP transaksi lama tidak berubah saat harga bahan atau resep diubah.</div>' +
      '<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-outline" id="hcancel">Batal</button><button class="btn btn-primary" id="hsave" data-busy=" Menyimpan…">Simpan resep</button></div></div>';
    const bindRows = () => {
      $$('[data-rb]', el).forEach((s) => s.onchange = () => { st.rows[s.dataset.rb].ID_Bahan = s.value; this.dirty = true; redraw(); });
      $$('[data-rt]', el).forEach((s) => s.oninput = () => { st.rows[s.dataset.rt].Takaran = s.value; this.dirty = true; const i = s.dataset.rt, r = st.rows[i]; const sub = $('[data-sub="' + i + '"]', el); if (sub && r.ID_Bahan) sub.textContent = rp(num(r.Takaran) * (unit[r.ID_Bahan] || 0)); $$('[data-gsub]', el).forEach((x) => { x.textContent = rp(gSub(x.dataset.gsub)); }); s.classList.toggle('is-error', s.value !== '' && !(num(s.value) > 0)); paint(); });
      $$('[data-rd]', el).forEach((b) => b.onclick = () => { st.rows.splice(num(b.dataset.rd), 1); this.dirty = true; redraw(); });
      $$('[data-iper]', el).forEach((b) => b.onclick = () => { st.isianPer = b.dataset.iper; this.dirty = true; redraw(); });
      $$('[data-radd]', el).forEach((b) => b.onclick = () => { st.rows.push({ ID_Bahan: '', Takaran: '', grp: b.dataset.radd }); redraw(); const sel = $$('[data-rb]', el).pop(); if (sel) sel.focus(); });
    };
    const redraw = () => { $('#hrows', el).innerHTML = rowsHtml(); bindRows(); paint(); };
    bindRows(); paint();
    $('#hhasil', el).oninput = (e) => { st.hasil = e.target.value; this.dirty = true; paint(); };
    $('#hcopy', el).onclick = () => this.copyFrom(item, (src, mode, hasil) => {
      const isi = src.rows.map((r) => ({ ID_Bahan: r.ID_Bahan, Takaran: r.Takaran, grp: HPP.grp(r.ID_Bahan) }));
      if (mode === 'utama') st.rows = isi.filter((r) => r.grp === 'Utama').concat(st.rows.filter((r) => r.ID_Bahan && rowGrp(r) === 'Topping'));
      else { st.rows = isi; st.isianPer = src.isianPer; }
      if (hasil) { st.hasil = src.hasil; $('#hhasil', el).value = src.hasil; }
      this.dirty = true; redraw();
      toast('Resep disalin dari ' + src.nama + '. Sesuaikan ' + (mode === 'utama' ? 'topping/isian' : 'bahannya') + ', lalu tekan Simpan resep.', 'info', 4500);
    });
    $('#hnewb', el).onclick = () => formModal({ title: 'Bahan baru', sheet: 'Bahan_Baku', fields: DEF.Bahan_Baku, onSaved: () => { this.dirty = false; this.render(); } });
    $('#hcancel', el).onclick = () => this.closeDetail();
    const back = $('#hback', el); if (back) back.onclick = () => this.closeDetail();
    $('#hsave', el).onclick = () => {
      if (st.rows.some((r) => r.ID_Bahan && !(num(r.Takaran) > 0))) { redraw(); return toast('Takaran harus lebih dari 0.', 'error'); }
      if (!(num(st.hasil) >= 1)) return toast('Hasil jadi minimal 1.', 'error');
      if (navigator.onLine === false) return toast('Menyimpan resep butuh internet.', 'warn');
      const rows = st.rows.filter((x) => x.ID_Bahan).map((x) => ({ ID_Bahan: x.ID_Bahan, Takaran: num(x.Takaran) }));
      const snapR = App.owner.resep.slice(), snapI = App.owner.resepInfo.slice();
      App.owner.resep = App.owner.resep.filter((r) => !(r.Tipe === item.tipe && String(r.ID_Item) === String(item.id)))
        .concat(rows.map((r) => ({ ID: newLocalId('RSP'), Tipe: item.tipe, ID_Item: item.id, ID_Bahan: r.ID_Bahan, Takaran: r.Takaran })));
      App.owner.resepInfo = App.owner.resepInfo.filter((r) => !(r.Tipe === item.tipe && String(r.ID_Item) === String(item.id))).concat([{ Tipe: item.tipe, ID_Item: item.id, Hasil_Jadi: num(st.hasil), Isian_Per: st.isianPer }]);
      HPP.syncManual();
      this.dirty = false; O.touch(); this.render();
      Saving.run('hsave', ' Menyimpan…', () => O.send('simpanResep', { tipe: item.tipe, idItem: item.id, hasil: num(st.hasil), isianPer: st.isianPer, rows }, () => { App.owner.resep = snapR; App.owner.resepInfo = snapI; HPP.syncManual(); this.render(); }, 'Resep disimpan, HPP diperbarui ✓'));
    };
  },
  // Daftar resep lain yang bisa disalin ke resep yang sedang dibuka
  copyFrom(item, apply) {
    const P = O.list('produk'), name = (tipe, id) => {
      if (tipe === 'Produk') { const p = P.find((x) => x.ID === id); return p && p.Nama; }
      if (tipe === 'Varian') { const v = O.list('varian').find((x) => x.ID === id); if (!v) return ''; const p = P.find((x) => x.ID === v.ID_Produk) || {}; return (p.Nama || '') + ' — ' + v.Nama_Varian; }
      if (tipe === 'Topping') { const t = O.list('topping').find((x) => x.ID === id); return t && 'Topping ' + t.Nama; }
      const a = O.list('addon').find((x) => x.ID === id); return a && a.Nama;
    };
    const seen = {}, src = [], unit = HPP.unit();
    O.list('resep').forEach((r) => {
      const k = r.Tipe + '|' + r.ID_Item; if (seen[k] || (r.Tipe === item.tipe && String(r.ID_Item) === String(item.id))) return; seen[k] = 1;
      const nm = name(r.Tipe, String(r.ID_Item)); if (!nm) return;
      const rows = HPP.rows(r.Tipe, r.ID_Item), hasil = HPP.hasil(r.Tipe, r.ID_Item);
      const u = rows.filter((x) => HPP.grp(x.ID_Bahan) === 'Utama'), t = rows.filter((x) => HPP.grp(x.ID_Bahan) === 'Topping');
      src.push({ tipe: r.Tipe, id: r.ID_Item, nama: nm, rows, hasil, u: u.length, t: t.length, isianPer: HPP.isianPer(r.Tipe, r.ID_Item), per: HPP.calc(r.Tipe, rows, hasil, HPP.isianPer(r.Tipe, r.ID_Item)).per });
    });
    src.sort((a, b) => (a.tipe === item.tipe ? 0 : 1) - (b.tipe === item.tipe ? 0 : 1) || a.nama.localeCompare(b.nama, 'id'));
    if (!src.length) return toast('Belum ada resep lain yang bisa disalin.', 'warn');
    let q = '', pick = null;
    const m = Modal.open({ cls: 'wide', title: 'Salin resep ke ' + item.nama, body: '<div id="cpb"></div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary grow" id="cpok" disabled>Salin resep</button>' });
    const paint = () => {
      const list = src.filter((x) => !q || x.nama.toLowerCase().includes(q));
      $('#cpb', m).innerHTML = (pick ? '' : '<input class="input" id="cpq" placeholder="Cari resep…" value="' + esc(q) + '" style="margin-bottom:10px">') +
        (pick ? '<div class="res-card"><div class="row between"><b>' + esc(pick.nama) + '</b><button class="linkbtn" id="cpch">Ganti</button></div><div class="small muted" style="margin-top:4px">' + pick.u + ' bahan utama · ' + pick.t + ' topping/isian · hasil ' + pick.hasil + ' · bahan ' + rp(pick.per) + '/pcs</div>' +
          '<div class="small" style="margin-top:8px">' + pick.rows.map((r) => { const b = O.list('bahan').find((x) => x.ID === r.ID_Bahan) || {}; return '<span class="badge ' + (HPP.grp(r.ID_Bahan) === 'Topping' ? 'b-warn' : 'b-plain') + '" style="margin:0 4px 4px 0">' + esc(b.Nama || '?') + ' ' + num(r.Takaran) + ' ' + esc(b.Satuan || '') + '</span>'; }).join('') + '</div></div>' +
          '<div class="flabel" style="margin-top:14px">Yang disalin</div>' +
          '<label class="opt-row"><input type="radio" name="cpm" value="utama"' + (pick.u ? ' checked' : ' disabled') + '><span><b>Bahan utama (adonan) saja</b><br><span class="small muted">Topping/isian di resep ' + esc(item.nama) + ' tetap — cocok untuk roti dengan adonan sama, isian beda.</span></span></label>' +
          '<label class="opt-row"><input type="radio" name="cpm" value="semua"' + (pick.u ? '' : ' checked') + '><span><b>Semua bahan</b><br><span class="small muted">Seluruh isi resep diganti dengan resep ' + esc(pick.nama) + '.</span></span></label>' +
          '<label class="row" style="gap:10px;margin-top:10px"><input type="checkbox" id="cph" checked><span>Salin juga hasil jadi per adonan (' + pick.hasil + ')</span></label>' +
          '<div class="hint">Belum tersimpan sampai Anda menekan <b>Simpan resep</b>.</div>'
        : '<div class="list">' + (list.length ? list.map((x) => '<button class="li li-btn" data-cp="' + esc(x.tipe + '|' + x.id) + '"><span class="grow"><span class="t">' + esc(x.nama) + '</span><span class="s">' + x.u + ' bahan utama · ' + x.t + ' topping/isian · bahan ' + rp(x.per) + '/pcs</span></span>' + icon('chevron') + '</button>').join('') : '<div class="empty">Tidak ditemukan.</div>') + '</div>');
      const qi = $('#cpq', m); if (qi) { qi.oninput = () => { q = qi.value.toLowerCase(); const pos = qi.selectionStart; paint(); const n = $('#cpq', m); n.focus(); n.setSelectionRange(pos, pos); }; }
      $$('[data-cp]', m).forEach((b) => b.onclick = () => { pick = src.find((x) => x.tipe + '|' + x.id === b.dataset.cp); paint(); });
      const ch = $('#cpch', m); if (ch) ch.onclick = () => { pick = null; paint(); };
      $('#cpok', m).disabled = !pick;
    };
    $('#cpok', m).onclick = () => { if (!pick) return; const mode = ($('input[name="cpm"]:checked', m) || {}).value || 'semua'; const h = $('#cph', m).checked; m.close(); apply(pick, mode, h); };
    paint();
  },
  // Biaya bulanan: gaji, sewa, listrik… → dibagi otomatis ke HPP setiap pcs
  renderTetap() {
    const body = $('#hbody'), t = HPP.tetap();
    const rows = O.list('biayaTetap').slice().sort((a, b) => (String(a.Status) === 'Nonaktif') - (String(b.Status) === 'Nonaktif') || num(b.Nominal_Bulan) - num(a.Nominal_Bulan));
    const autoTxt = t.auto > 0 ? 'Rata-rata penjualan: <b>' + num(t.auto).toLocaleString('id-ID') + ' pcs/bulan</b> <span class="muted">(dari ' + t.hari + ' hari terakhir)</span>'
      : 'Belum cukup data penjualan' + (t.hari ? ' (baru ' + t.hari + ' hari)' : '') + '. Otomatis aktif setelah 7 hari penjualan' + (t.manual ? ' — sementara memakai angka manual.' : '; isi perkiraan manual dulu.');
    body.insertAdjacentHTML('afterbegin', '<div class="card card-pad tetap-card" style="margin-bottom:18px">' +
      '<div class="row" style="margin-bottom:4px"><h3 class="grow" style="font-size:20px">Biaya bulanan</h3><button class="btn btn-primary btn-sm" id="btnew">' + icon('plus', 'ico-sm') + 'Tambah</button></div>' +
      '<p class="muted small" style="margin:0 0 12px">Gaji karyawan, sewa tempat, listrik, internet… Cukup isi nominal per bulan — aplikasi membaginya otomatis ke HPP setiap pcs yang terjual (donat dalam box dihitung per biji).</p>' +
      '<div class="list">' + (rows.length ? rows.map((r) => { const off = String(r.Status) === 'Nonaktif'; return '<button class="li li-btn' + (off ? ' is-off' : '') + '" data-bt="' + esc(r.ID) + '"><span class="grow"><span class="t">' + esc(r.Nama) + '</span><span class="s">' + rp(r.Nominal_Bulan) + ' / bulan</span></span>' + (off ? '<span class="badge b-muted">Nonaktif</span>' : '') + icon('chevron') + '</button>'; }).join('')
        : '<div class="empty">Belum ada biaya bulanan.<br><span class="small">Contoh: Gaji karyawan Rp3.000.000, Sewa tempat Rp1.500.000.</span></div>') + '</div>' +
      '<div class="res-card" style="margin-top:12px"><div class="sumline"><span>Total biaya per bulan</span><b>' + rp(t.total) + '</b></div>' +
        '<div class="flabel" style="margin-top:10px">Dibagi ke jumlah pcs terjual per bulan</div>' +
        '<div class="pills wrap" style="margin:6px 0 8px"><button class="pill' + (t.mode === 'Otomatis' ? ' active' : '') + '" data-pm="Otomatis">Otomatis</button><button class="pill' + (t.mode === 'Manual' ? ' active' : '') + '" data-pm="Manual">Isi sendiri</button></div>' +
        (t.mode === 'Otomatis' ? '<div class="small">' + autoTxt + '</div>' : '') +
        (t.mode === 'Manual' || !(t.auto > 0) ? '<div class="row" style="gap:8px;margin-top:8px"><input class="input" id="pcsb" type="number" min="1" inputmode="numeric" placeholder="Contoh: 3000" value="' + (t.manual || '') + '" style="max-width:170px" aria-label="Perkiraan pcs terjual per bulan"><span class="small muted grow">pcs / bulan</span><button class="btn btn-outline btn-sm" id="pcss" data-busy=" Menyimpan…">Simpan</button></div>' : '') +
        '<div style="border-top:1px dashed var(--border-d);margin-top:10px;padding-top:10px;text-align:center"><div class="label-up">Tambahan HPP per pcs</div><div class="big num">' + rp(t.per) + '</div>' +
        (t.total && !t.pcs ? '<div class="hint">Isi jumlah pcs per bulan agar biaya bulanan masuk ke HPP.</div>' : t.per ? '<div class="hint">' + rp(t.total) + ' ÷ ' + num(t.pcs).toLocaleString('id-ID') + ' pcs. Sudah masuk ke HPP semua produk, laporan laba, dan kalkulator.</div>' : '') + '</div></div></div>' +
      '<h3 style="font-size:20px;margin:0 0 4px">Biaya per unit</h3>');
    $('#btnew').onclick = () => formModal({ title: 'Tambah biaya bulanan', sheet: 'Biaya_Tetap', fields: DEF.Biaya_Tetap.filter((f) => f.k !== 'Status'), onSaved: () => this.render() });
    $$('#hbody [data-bt]').forEach((b) => b.onclick = () => editWithToggle({ title: 'Ubah biaya bulanan', sheet: 'Biaya_Tetap', row: rows.find((r) => r.ID === b.dataset.bt), fields: DEF.Biaya_Tetap, after: () => this.render() }));
    const savePcs = (data, btnId) => {
      if (navigator.onLine === false) return toast('Menyimpan butuh internet.', 'warn');
      const snap = Object.assign({}, App.owner.pengaturan);
      Object.assign(App.owner.pengaturan, data); O.touch(); this.render();
      const run = () => O.send('simpanPengaturan', data, () => { App.owner.pengaturan = snap; }, 'Tersimpan ✓');
      return btnId ? Saving.run(btnId, ' Menyimpan…', run) : run();
    };
    $$('#hbody [data-pm]').forEach((b) => b.onclick = () => { if (b.dataset.pm !== t.mode) savePcs({ Pcs_Bulan_Mode: b.dataset.pm }); });
    const ps = $('#pcss'); if (ps) ps.onclick = () => { const v = Math.round(num($('#pcsb').value)); if (!(v > 0)) return toast('Isi jumlah pcs per bulan (angka).', 'warn'); savePcs({ Pcs_Bulan: v }, 'pcss'); };
  },
  renderMaster(sheet, key, sub) {
    const isB = sheet === 'Bahan_Baku', inG = (r) => (r.Kelompok === 'Topping' ? 'Topping' : 'Utama') === this.bgrp;
    const all = O.list(key);
    const rows = (isB ? all.filter(inG) : all).slice().sort((a, b) => (String(a.Status) === 'Nonaktif') - (String(b.Status) === 'Nonaktif') || String(a.Nama).localeCompare(String(b.Nama), 'id', { numeric: true }));
    $('#hbody').innerHTML = '<div class="row" style="margin-bottom:12px"><span class="muted small grow">' + (sheet === 'Bahan_Baku' ? 'Harga bahan diperbarui → semua HPP terkait ikut dihitung ulang.' : sheet === 'Kemasan' ? 'Harga kemasan per pcs masuk ke HPP produk, varian, atau box yang memakainya.' : 'Biaya tambahan ditambahkan ke HPP setiap produk/varian.') + '</span><button class="btn btn-primary" id="hmnew">' + icon('plus', 'ico-sm') + 'Tambah</button></div>' +
      (isB ? '<div class="pills" style="margin-bottom:12px">' + [['Utama', 'Bahan utama'], ['Topping', 'Topping & isian']].map(([g, l]) => '<button class="pill' + (g === this.bgrp ? ' active' : '') + '" data-bg="' + g + '">' + l + ' <b class="pc-n">' + all.filter((r) => (r.Kelompok === 'Topping' ? 'Topping' : 'Utama') === g).length + '</b></button>').join('') + '</div>' : '') +
      '<div class="list">' + (rows.length ? rows.map((r) => simpleRow(r, r.Nama, sub(r))).join('') : '<div class="empty">' + (isB ? (this.bgrp === 'Topping' ? 'Belum ada bahan topping/isian.<br><span class="small">Contoh: selai, keju parut, meses, coklat batang. Tekan Tambah, atau ubah bahan lama lalu pilih kelompok “Bahan topping / isian”.</span>' : 'Belum ada bahan utama.') : 'Belum ada data.') + '</div>') + '</div>';
    $$('#hbody [data-bg]').forEach((b) => b.onclick = () => { this.bgrp = b.dataset.bg; this.render(); });
    $('#hmnew').onclick = () => formModal({ title: sheet === 'Kemasan' ? 'Tambah kemasan' : isB ? (this.bgrp === 'Topping' ? 'Tambah bahan topping/isian' : 'Tambah bahan utama') : 'Tambah', sheet, row: isB ? { Kelompok: this.bgrp } : undefined, fields: DEF[sheet].filter((f) => f.k !== 'Status'), onSaved: () => this.render() });
    $$('#hbody [data-e]').forEach((b) => b.onclick = () => editWithToggle({ title: 'Ubah ' + (sheet === 'Bahan_Baku' ? 'bahan' : sheet === 'Kemasan' ? 'kemasan' : 'biaya'), sheet, row: rows.find((r) => r.ID === b.dataset.e), fields: DEF[sheet], after: () => this.render() }));
  }
};

// ---------------------------------------------------------------- grafik SVG (tanpa pustaka)
const Chart = {
  tip(e, html) { let t = $('#ctip'); if (!t) { t = document.createElement('div'); t.id = 'ctip'; t.className = 'tip'; document.body.appendChild(t); } if (!html) { t.hidden = true; return; } t.hidden = false; t.innerHTML = html; t.style.left = Math.min(window.innerWidth - 200, e.clientX + 12) + 'px'; t.style.top = (e.clientY - 40) + 'px'; },
  axisMax(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; },
  frame(W, H, L, B, max, labels, every) {
    let s = '';
    for (let i = 0; i <= 4; i++) { const y = 10 + (H - B - 10) * (1 - i / 4); s += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#E2D3B5" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#6B5A4E">' + rpShort(max * i / 4).replace('Rp', '') + '</text>'; }
    const step = (W - L) / labels.length;
    labels.forEach((l, i) => { if (i % every === 0) s += '<text x="' + (L + step * i + step / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#6B5A4E">' + esc(l) + '</text>'; });
    return s;
  },
  line(el, rows, names) {
    const W = 560, H = 230, L = 44, B = 24, max = this.axisMax(Math.max(1, ...rows.map((r) => Math.max(r[1], r[2]))));
    const step = (W - L) / Math.max(1, rows.length), X = (i) => L + step * i + step / 2, Y = (v) => 10 + (H - B - 10) * (1 - v / max);
    const path = (k) => rows.map((r, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(r[k]).toFixed(1)).join(' ');
    const labels = rows.map((r) => { const d = new Date(r[0] + 'T00:00:00'); return d.getDate() + ' ' + BULAN[d.getMonth()]; });
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik omzet dan laba harian">' + this.frame(W, H, L, B, max, labels, Math.ceil(rows.length / 6)) +
      '<path d="' + path(1) + '" fill="none" stroke="#4A1820" stroke-width="2.5" stroke-linejoin="round"/><path d="' + path(2) + '" fill="none" stroke="#C8924A" stroke-width="2.5" stroke-linejoin="round"/>' +
      rows.map((r, i) => '<rect x="' + (X(i) - step / 2) + '" y="0" width="' + step + '" height="' + (H - B) + '" fill="transparent" data-i="' + i + '"/>').join('') + '</svg>' +
      '<div class="legend"><span><i style="background:#4A1820"></i>' + names[0] + '</span><span><i style="background:#C8924A"></i>' + names[1] + '</span></div>';
    $$('rect[data-i]', el).forEach((b) => { b.onmousemove = (e) => { const r = rows[b.dataset.i]; this.tip(e, '<b>' + labels[b.dataset.i] + '</b><br>' + names[0] + ' ' + rp(r[1]) + '<br>' + names[1] + ' ' + rp(r[2])); }; b.onmouseleave = () => this.tip(null, ''); b.ontouchstart = (e) => { const t = e.touches[0]; b.onmousemove({ clientX: t.clientX, clientY: t.clientY }); }; });
  },
  bars(el, rows, names) {
    const W = 560, H = 230, L = 44, B = 24, max = this.axisMax(Math.max(1, ...rows.map((r) => Math.max(r[1], r[2]))));
    const step = (W - L) / rows.length, bw = Math.min(18, step * 0.32), Y = (v) => 10 + (H - B - 10) * (1 - v / max);
    const labels = rows.map((r) => BULAN[num(r[0].slice(5, 7)) - 1]);
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik omzet dan laba bulanan">' + this.frame(W, H, L, B, max, labels, rows.length > 8 && window.innerWidth < 600 ? 2 : 1) +
      rows.map((r, i) => { const cx = L + step * i + step / 2; return '<rect x="' + (cx - bw - 1) + '" y="' + Y(r[1]) + '" width="' + bw + '" height="' + (H - B - Y(r[1])) + '" rx="2" fill="#4A1820"/><rect x="' + (cx + 1) + '" y="' + Y(r[2]) + '" width="' + bw + '" height="' + (H - B - Y(Math.max(0, r[2]))) + '" rx="2" fill="#C8924A"/><rect x="' + (cx - step / 2) + '" y="0" width="' + step + '" height="' + (H - B) + '" fill="transparent" data-i="' + i + '"/>'; }).join('') + '</svg>' +
      '<div class="legend"><span><i style="background:#4A1820"></i>' + names[0] + '</span><span><i style="background:#C8924A"></i>' + names[1] + '</span></div>';
    $$('rect[data-i]', el).forEach((b) => { b.onmousemove = (e) => { const r = rows[b.dataset.i]; this.tip(e, '<b>' + labels[b.dataset.i] + ' ' + r[0].slice(0, 4) + '</b><br>' + names[0] + ' ' + rp(r[1]) + '<br>' + names[1] + ' ' + rp(r[2])); }; b.onmouseleave = () => this.tip(null, ''); });
  },
  hbars(rows, unit, empty) {
    if (!rows.length) return '<div class="empty" style="padding:16px">' + icon(empty.icon || 'info') + '<div>' + empty.text + '</div>' + (empty.btn || '') + '</div>';
    const max = Math.max(...rows.map((r) => r[1]));
    return rows.map((r) => '<div class="hbar"><span class="n" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span><span class="bar" style="display:block;width:' + Math.max(3, r[1] / max * 100) + '%"></span></span><b class="num">' + r[1] + '</b></div>').join('') + '<div class="hint" style="text-align:right">satuan: ' + unit + '</div>';
  }
};

// ---------------------------------------------------------------- halaman Laporan
const Laporan = {
  preset: 'bulan', dari: '', sampai: '', data: null, q: '', fk: '', fm: '', fs: '', limit: 100,
  template() {
    return '<div class="page-head"><h2>Laporan</h2><span class="grow"></span><div class="pills" id="lpre">' + [['hari', 'Hari ini'], ['7', '7 hari'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['custom', 'Rentang…']].map(([k, l]) => '<button class="pill" data-p="' + k + '">' + l + '</button>').join('') + '</div></div>' +
      '<div id="lcustom" class="row wrap" hidden style="margin-bottom:12px"><input type="date" class="input" id="ldari" style="width:auto"><span>s/d</span><input type="date" class="input" id="lsampai" style="width:auto"><button class="btn btn-primary btn-sm" id="lgo">Terapkan</button></div>' +
      '<div id="lnote"></div><div id="lpend"></div><div class="kpis" id="lkpi"></div>' +
      '<div class="charts2"><div class="card chart-card"><h4>Omzet & laba harian</h4><div class="chart" id="lc1"></div></div><div class="card chart-card"><h4>Omzet & laba bulanan</h4><div class="chart" id="lc2"></div></div></div>' +
      '<div class="charts3"><div class="card chart-card"><h4>Topping donat terlaris</h4><div id="lt1"></div></div><div class="card chart-card"><h4>Roti terlaris</h4><div id="lt2"></div></div><div class="card chart-card"><h4>Minuman terlaris</h4><div id="lt3"></div></div></div>' +
      '<div class="card card-pad" style="margin-top:12px"><div class="row wrap"><h4 style="margin:0;font-size:16px" class="grow">Data transaksi</h4><button class="btn btn-outline btn-sm" id="lxls">' + icon('download', 'ico-sm') + 'Unduh Excel</button><button class="btn btn-outline btn-sm" id="lpdf">' + icon('download', 'ico-sm') + 'Unduh PDF</button></div>' +
      '<div class="row wrap" style="margin:12px 0"><label class="search" style="max-width:260px">' + icon('search') + '<input class="input" id="lq" type="search" placeholder="Cari nota / pembeli / item…"></label><select class="input" id="lfk" style="width:auto"></select><select class="input" id="lfm" style="width:auto"><option value="">Semua metode</option><option>Tunai</option><option>QRIS</option><option>Transfer</option></select><select class="input" id="lfs" style="width:auto"><option value="">Semua status</option><option>Selesai</option><option>Dibatalkan</option><option>Menunggu Batal</option><option>Perlu Dicek</option></select></div>' +
      '<div id="ltbl"></div></div>';
  },
  init(el) {
    $$('#lpre [data-p]', el).forEach((b) => b.onclick = () => { this.preset = b.dataset.p; $('#lcustom', el).hidden = this.preset !== 'custom'; if (this.preset !== 'custom') this.load(); this.paintPre(); });
    $('#lgo', el).onclick = () => { this.load(); };
    $('#lq', el).oninput = debounce((e) => { this.q = e.target.value.toLowerCase(); this.limit = 100; this.table(); }, 250);
    ['lfk', 'lfm', 'lfs'].forEach((id) => $('#' + id, el).onchange = (e) => { this[id.slice(1)] = e.target.value; this.limit = 100; this.table(); });
    $('#lxls', el).onclick = () => busy($('#lxls', el), () => this.excel());
    $('#lpdf', el).onclick = () => busy($('#lpdf', el), () => this.pdf());
    $('#ldari', el).value = ymd(new Date(Date.now() - 6 * 864e5)); $('#lsampai', el).value = ymd();
    document.addEventListener('kesh:synced', () => { if (App.currentPage === 'laporan') this.load(true); });
  },
  // Siapkan laporan "Bulan ini" di latar belakang → saat menu Laporan dibuka, angka langsung tampil
  async prefetch() {
    if (!App.isOwner || navigator.onLine === false || App.currentPage === 'laporan') return;
    const n = new Date(), dari = ymd(new Date(n.getFullYear(), n.getMonth(), 1)), sampai = ymd(n), key = 'lap:' + App.user.username + ':' + dari + '_' + sampai;
    const c = await DB.get(key); if (c && Date.now() - c.t < 60000 && c.t > (this.syncAt || 0)) return;
    const r = await api('laporan', { dari, sampai }, { tries: 1 });
    if (r.success) await DB.set(key, { t: Date.now(), h: hashStr(JSON.stringify(r.data)), data: r.data });
  },
  paintPre() { $$('#lpre [data-p]').forEach((b) => b.classList.toggle('active', b.dataset.p === this.preset)); },
  range() {
    const n = new Date(), t = ymd(n);
    if (this.preset === 'hari') return [t, t];
    if (this.preset === '7') return [ymd(new Date(n - 6 * 864e5)), t];
    if (this.preset === 'lalu') { const a = new Date(n.getFullYear(), n.getMonth() - 1, 1), b = new Date(n.getFullYear(), n.getMonth(), 0); return [ymd(a), ymd(b)]; }
    if (this.preset === 'custom') { let a = $('#ldari').value || t, b = $('#lsampai').value || t; if (a > b) [a, b] = [b, a]; return [a, b]; }
    return [ymd(new Date(n.getFullYear(), n.getMonth(), 1)), t];
  },
  show() { this.paintPre(); this.load(); },
  async load(force) {
    const [dari, sampai] = this.range(); this.dari = dari; this.sampai = sampai;
    const key = 'lap:' + App.user.username + ':' + dari + '_' + sampai;
    const c = await DB.get(key);
    if (c) this.render(c.data, true); else this.skeleton();
    this.note(c);
    if (c && !force && Date.now() - c.t < 60000 && c.t > (this.syncAt || 0)) return;   // data cache masih segar & tidak ada transaksi baru sejak itu
    if (navigator.onLine === false) return;
    const r = await api('laporan', { dari, sampai });
    if (r.success) {
      const h = hashStr(JSON.stringify(r.data));
      await DB.set(key, { t: Date.now(), h, data: r.data });
      if (this.dari === dari && this.sampai === sampai && (!c || c.h !== h)) this.render(r.data, false);
      this.note({ t: Date.now() });
    } else if (!c) $('#lkpi').innerHTML = '<div class="empty" style="grid-column:1/-1">' + esc(r.message) + '<br><button class="btn btn-outline" style="margin-top:10px" onclick="Laporan.load(true)">Coba lagi</button></div>';
  },
  note(c) {
    const parts = [];
    if (App.outboxCount) parts.push('Belum termasuk <b>' + App.outboxCount + ' transaksi</b> yang belum terkirim dari perangkat ini.');
    if (navigator.onLine === false && c) parts.push('Offline — menampilkan data terakhir (' + fmtTgl(c.t) + ' ' + fmtJam(c.t) + ').');
    $('#lnote').innerHTML = parts.length ? '<div class="notice">' + icon('info') + '<div>' + parts.join(' ') + '</div></div>' : '';
  },
  skeleton() { $('#lkpi').innerHTML = Array(5).fill('<div class="card kpi"><div class="skel" style="height:12px;width:60%"></div><div class="skel" style="height:28px;margin-top:10px"></div></div>').join(''); ['#lc1', '#lc2'].forEach((s) => { $(s).innerHTML = '<div class="skel" style="height:200px"></div>'; }); },
  render(L) {
    this.data = L;
    const k = L.kpi, delta = (a, b) => { if (!b) return ''; const d = Math.round((a - b) / Math.abs(b) * 100); return '<span class="d" style="color:' + (d >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + (d >= 0 ? '▲' : '▼') + Math.abs(d) + '%</span>'; };
    const big = (v) => (window.innerWidth < 600 ? rpShort(v) : rp(v));
    $('#lkpi').innerHTML = [['Omzet', big(k.omzet), delta(k.omzet, k.prevOmzet)], ['HPP', big(k.hpp), ''], ['Laba kotor', big(k.laba), delta(k.laba, k.prevLaba)], ['Jumlah nota', k.nota + (k.online ? '<span class="small muted" style="font-family:var(--sans);font-size:12px"> · ' + k.online + ' online</span>' : ''), delta(k.nota, k.prevNota)], ['Rata-rata / nota', big(k.rata), '']]
      .map(([a, b, c]) => '<div class="card kpi"><div class="label-up">' + a + c + '</div><div class="v num">' + b + '</div></div>').join('');
    Chart.line($('#lc1'), L.harian, ['Omzet', 'Laba']);
    Chart.bars($('#lc2'), L.bulanan, ['Omzet', 'Laba']);
    $('#lt1').innerHTML = Chart.hbars(L.topTopping, 'donat', { text: 'Belum ada data topping.' });
    $('#lt2').innerHTML = Chart.hbars(L.topRoti, 'biji', { text: 'Belum ada data roti.' });
    $('#lt3').innerHTML = Chart.hbars(L.topMinum, 'cup', { icon: 'cup', text: 'Belum ada data minuman', btn: '<br><button class="btn btn-outline btn-sm" style="margin-top:8px" onclick="go(\'menu\')">Tambah menu minuman</button>' });
    const pend = L.pending || [];
    $('#lpend').innerHTML = pend.length ? '<div class="card card-pad" style="margin-bottom:12px;border-color:var(--warn)"><div class="row"><span style="color:var(--warn)">' + icon('bell') + '</span><b class="grow">' + pend.length + ' nota menunggu keputusan Owner</b></div>' + pend.slice(0, 5).map((t) => '<div class="li" style="margin-top:8px"><div class="grow"><div class="t">' + esc(t.No_Nota) + ' <span class="badge b-warn">' + esc(t.Status) + '</span></div><div class="s">' + fmtTgl(t.Waktu) + ' ' + fmtJam(t.Waktu) + ' · ' + esc(t.Kasir) + ' · ' + rp(t.Total) + (t.Catatan ? ' · ' + esc(t.Catatan) : '') + '</div></div><button class="btn btn-outline btn-sm" data-pn="' + esc(t.No_Nota) + '">Tinjau</button></div>').join('') + '</div>' : '';
    $$('[data-pn]').forEach((b) => b.onclick = () => { const t = pend.find((x) => x.No_Nota === b.dataset.pn); Riwayat.detail({ nota: t.No_Nota, status: t.Status, catatan: t.Catatan, server: true }).then(() => {}); });
    const kasir = Array.from(new Set(L.tabel.map((t) => t.Kasir)));
    $('#lfk').innerHTML = '<option value="">Semua kasir</option>' + kasir.map((x) => '<option' + (x === this.fk ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
    this.table();
  },
  filtered() {
    if (!this.data) return [];
    return this.data.tabel.filter((t) => (!this.fk || t.Kasir === this.fk) && (!this.fm || t.Metode === this.fm) && (!this.fs || t.Status === this.fs) && (!this.q || (t.No_Nota + ' ' + (t.Nama_Pembeli || '') + ' ' + (t.ID_Pesanan || '') + ' ' + t.Item).toLowerCase().includes(this.q)));
  },
  table() {
    const rows = this.filtered(), el = $('#ltbl');
    if (!rows.length) { el.innerHTML = '<div class="empty">Tidak ada transaksi pada rentang ini.</div>'; return; }
    const badge = (s) => '<span class="badge ' + (s === 'Selesai' ? 'b-ok' : s === 'Dibatalkan' ? 'b-bad' : 'b-warn') + '">' + esc(s) + '</span>';
    const show = rows.slice(0, this.limit);
    el.innerHTML = (window.innerWidth < 600
      ? '<div class="list">' + show.map((t) => '<div class="li"><div class="grow"><div class="t">' + esc(t.Nama_Pembeli || t.No_Nota) + (t.Sumber === 'Online' ? ' <span class="badge b-info">Online</span>' : '') + '</div><div class="s">' + (t.Nama_Pembeli ? esc(t.No_Nota) + ' · ' : '') + fmtTgl(t.Waktu) + ' ' + fmtJam(t.Waktu) + ' · ' + esc(t.Kasir) + ' · ' + esc(t.Metode) + '</div><div style="margin-top:4px">' + badge(t.Status) + '</div></div><div style="text-align:right"><b>' + rp(t.Total) + '</b><div class="s">laba ' + rp(t.Laba_Kotor) + '</div></div></div>').join('') + '</div>'
      : '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>No. Nota</th><th>Waktu</th><th>Pembeli</th><th>Kasir</th><th>Item</th><th class="r">Diskon</th><th class="r">Total</th><th>Metode</th><th class="r">HPP</th><th class="r">Laba</th><th>Status</th></tr></thead><tbody>' +
        show.map((t) => '<tr><td>' + esc(t.No_Nota) + '</td><td>' + fmtTgl(t.Waktu) + ' ' + fmtJam(t.Waktu) + '</td><td>' + esc(t.Nama_Pembeli || '-') + (t.Sumber === 'Online' ? ' <span class="badge b-info">Online</span>' : '') + '</td><td>' + esc(t.Kasir) + '</td><td style="max-width:260px">' + esc(t.Item) + '</td><td class="r">' + (num(t.Diskon) ? rp(t.Diskon) : '-') + '</td><td class="r">' + rp(t.Total) + '</td><td>' + esc(t.Metode) + '</td><td class="r">' + rp(t.Total_HPP) + '</td><td class="r">' + rp(t.Laba_Kotor) + '</td><td>' + badge(t.Status) + '</td></tr>').join('') + '</tbody></table></div>') +
      '<div class="row between small muted" style="margin-top:10px"><span>Menampilkan ' + show.length + ' dari ' + rows.length + '</span>' + (rows.length > show.length ? '<button class="btn btn-ghost btn-sm" id="lmore">Tampilkan lebih banyak</button>' : '') + '</div>';
    const more = $('#lmore'); if (more) more.onclick = () => { this.limit += 200; this.table(); };
  },
  exportRows() { return this.filtered().map((t) => ({ 'No. Nota': t.No_Nota, Waktu: fmtTgl(t.Waktu) + ' ' + fmtJam(t.Waktu), Pembeli: t.Nama_Pembeli || '', Sumber: t.Sumber || 'Kasir', 'No. Pesanan': t.ID_Pesanan || '', Kasir: t.Kasir, Perangkat: t.Perangkat, Item: t.Item, Subtotal: num(t.Subtotal), Promo: t.Nama_Promo, Diskon: num(t.Diskon), Ongkir: num(t.Ongkir), Total: num(t.Total), Metode: t.Metode, HPP: num(t.Total_HPP), 'Laba Kotor': num(t.Laba_Kotor), Status: t.Status, Catatan: t.Catatan })); },
  async excel() {
    if (!this.data) return;
    await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    const k = this.data.kpi, wb = XLSX.utils.book_new();
    const ring = [['Laporan ' + App.setting('Nama_Usaha', 'Kesh')], ['Periode', this.dari + ' s/d ' + this.sampai], [], ['Omzet', k.omzet], ['HPP', k.hpp], ['Laba kotor', k.laba], ['Jumlah nota', k.nota], ['Rata-rata/nota', k.rata], ['Total diskon', k.diskon], ['Ongkir (tidak masuk omzet)', k.ongkir || 0], ['Nota pesanan online', k.online || 0], [], ['Topping terlaris', 'donat']].concat(this.data.topTopping, [[], ['Roti terlaris', 'biji']], this.data.topRoti, [[], ['Minuman terlaris', 'cup']], this.data.topMinum);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ring), 'Ringkasan');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(this.exportRows()), 'Transaksi');
    XLSX.writeFile(wb, 'Laporan-Kesh-' + this.dari + '_' + this.sampai + '.xlsx');
  },
  async pdf() {
    if (!this.data) return;
    await loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js');
    await loadScript('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js');
    const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }), k = this.data.kpi;
    doc.setTextColor(74, 24, 32); doc.setFontSize(16); doc.text('Laporan ' + App.setting('Nama_Usaha', 'Kesh'), 14, 15);
    doc.setFontSize(10); doc.setTextColor(43, 26, 20); doc.text('Periode ' + this.dari + ' s/d ' + this.sampai + '   ·   Omzet ' + rp(k.omzet) + '   ·   HPP ' + rp(k.hpp) + '   ·   Laba kotor ' + rp(k.laba) + '   ·   ' + k.nota + ' nota', 14, 22);
    const rows = this.exportRows();
    doc.autoTable({ startY: 27, head: [['No. Nota', 'Waktu', 'Pembeli', 'Kasir', 'Item', 'Diskon', 'Total', 'Metode', 'HPP', 'Laba', 'Status']], body: rows.map((r) => [r['No. Nota'], r.Waktu, r.Pembeli + (r.Sumber === 'Online' ? ' (online)' : ''), r.Kasir, r.Item, rp(r.Diskon), rp(r.Total), r.Metode, rp(r.HPP), rp(r['Laba Kotor']), r.Status]), styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: [74, 24, 32], textColor: [246, 239, 226] }, alternateRowStyles: { fillColor: [246, 239, 226] }, columnStyles: { 4: { cellWidth: 62 } } });
    doc.save('Laporan-Kesh-' + this.dari + '_' + this.sampai + '.pdf');
  }
};

// ---------------------------------------------------------------- halaman Promo
const PromoPage = {
  stats: {},
  template() { return '<div class="page-head"><h2>Promo</h2><span class="grow"></span><button class="btn btn-primary" id="pnew">' + icon('plus', 'ico-sm') + 'Buat promo</button></div><div id="pbody"></div>'; },
  init(el) { $('#pnew', el).onclick = () => this.edit({}); App.hooks.ownerChanged = chainHook(App.hooks.ownerChanged, () => { if (App.currentPage === 'promo') this.render(); }); },
  async show() {
    this.render();
    const n = new Date(), dari = ymd(new Date(n.getFullYear(), n.getMonth(), 1)), c = await DB.get('lap:' + App.user.username + ':' + dari + '_' + ymd());
    const data = c ? c.data : null;
    if (!data && navigator.onLine !== false) { const r = await api('laporan', { dari, sampai: ymd() }); if (r.success) this.calc(r.data); } else if (data) this.calc(data);
  },
  calc(L) { this.stats = {}; L.tabel.filter((t) => t.ID_Promo && t.Status !== 'Dibatalkan').forEach((t) => { const s = this.stats[t.ID_Promo] = this.stats[t.ID_Promo] || { n: 0, d: 0, o: 0 }; s.n++; s.d += num(t.Diskon); s.o += num(t.Total); }); this.render(); },
  label(p) {
    const j = { Persen: 'Diskon ' + num(p.Nilai) + '%', Nominal: 'Potongan ' + rp(p.Nilai), BeliXGratisY: 'Beli ' + p.Beli_X + ' gratis ' + p.Gratis_Y, Harga_Paket: 'Harga spesial ' + rp(p.Nilai) }[p.Jenis] || p.Jenis;
    const t = p.Target === 'Semua' || !p.Target ? 'semua item' : (O.list('kategori').find((k) => k.ID === p.ID_Target) || O.list('produk').find((x) => x.ID === p.ID_Target) || {}).Nama || (O.list('paket').find((b) => b.ID === p.ID_Target) ? 'box isi ' + O.list('paket').find((b) => b.ID === p.ID_Target).Isi : '?');
    const w = [p.Mulai ? fmtTgl(p.Mulai) : '', p.Selesai ? fmtTgl(p.Selesai) : ''].filter(Boolean).join('–'), j2 = p.Jam_Mulai || p.Jam_Selesai ? String(p.Jam_Mulai || '00:00').slice(0, 5) + '–' + String(p.Jam_Selesai || '23:59').slice(0, 5) : '';
    return j + ' · ' + t + (num(p.Min_Belanja) ? ' · min. ' + rp(p.Min_Belanja) : '') + (w ? ' · ' + w : '') + (j2 ? ' · jam ' + j2 : '') + (p.Kode ? ' · kode ' + p.Kode : '');
  },
  render() {
    const el = $('#pbody'); if (!el || needOnlineOwner(el)) return;
    const rows = O.list('promo').slice().sort((a, b) => (String(a.Status) === 'Nonaktif') - (String(b.Status) === 'Nonaktif'));
    if (!rows.length) { el.innerHTML = '<div class="empty">' + icon('promo') + '<div>Belum ada promo.</div></div>'; return; }
    el.innerHTML = '<div class="list">' + rows.map((p) => {
      const s = this.stats[p.ID] || { n: 0, d: 0, o: 0 }, live = Promo.active(p, 1e12, p.Kode);
      return '<div class="li" style="align-items:flex-start;' + (String(p.Status) === 'Nonaktif' ? 'opacity:.6' : '') + '"><div class="grow"><div class="row wrap"><span class="t">' + esc(p.Nama) + '</span>' + (String(p.Status) === 'Nonaktif' ? '<span class="badge b-muted">Nonaktif</span>' : live ? '<span class="badge b-ok">Berlaku sekarang</span>' : '<span class="badge b-warn">Aktif, di luar jadwal/kuota</span>') + '</div>' +
        '<div class="s">' + esc(this.label(p)) + '</div><div class="s" style="margin-top:4px">Dipakai ' + num(p.Terpakai) + (num(p.Kuota) ? ' / ' + num(p.Kuota) : '') + ' kali · bulan ini: ' + s.n + ' nota, potongan ' + rp(s.d) + ', omzet ' + rp(s.o) + '</div></div>' +
        '<button class="icon-btn" data-e="' + p.ID + '" aria-label="Ubah">' + icon('edit') + '</button><button class="btn btn-ghost btn-sm" data-s="' + p.ID + '">' + (String(p.Status) === 'Nonaktif' ? 'Aktifkan' : 'Nonaktifkan') + '</button></div>';
    }).join('') + '</div>';
    $$('[data-e]', el).forEach((b) => b.onclick = () => this.edit(rows.find((r) => r.ID === b.dataset.e)));
    $$('[data-s]', el).forEach((b) => b.onclick = () => toggleStatus('Promo', rows.find((r) => r.ID === b.dataset.s), () => this.render()));
  },
  edit(row) { formModal({ title: row.ID ? 'Ubah promo' : 'Buat promo', sheet: 'Promo', row: Object.assign({ Jenis: 'Persen', Target: 'Semua', Status: 'Aktif' }, row), fields: DEF.Promo, onSaved: () => this.render() }); }
};

// ---------------------------------------------------------------- Format struk & Catatan Dapur (Owner)
const StrukFormat = {
  open() {
    let d = Receipt.cfg(), tab = 'struk';
    const m = Modal.open({
      title: 'Format struk', cls: 'wide sf-modal',
      body: '<div class="pills" id="sftab" role="tablist" style="margin-bottom:12px"><button class="pill active" data-t="struk">Struk pembeli</button><button class="pill" data-t="dapur">Catatan dapur</button></div>' +
        '<div class="sf-grid"><div id="sfform" class="stack"></div><div class="sf-prev"><div class="flabel">Pratinjau (' + (Receipt.lebar80() ? '80' : '58') + ' mm)</div><div class="sf-kertas" id="sfprev"></div></div></div>',
      foot: '<button class="btn btn-ghost" id="sfreset">Kembalikan bawaan</button><span class="grow"></span><button class="btn btn-outline" id="sftes">' + icon('printer', 'ico-sm') + 'Tes cetak</button><button class="btn btn-primary" id="sfsave" data-busy=" Menyimpan…">Simpan</button>'
    });
    const sel = (k, label, opts) => '<div class="field"><label for="sf_' + k + '">' + label + '</label><select class="input" id="sf_' + k + '" data-k="' + k + '">' + opts.map(([v, l]) => '<option value="' + v + '"' + (String(d[tab][k]) === String(v) ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>';
    const cek = (k, label) => '<label class="sf-cek"><input type="checkbox" data-k="' + k + '"' + (d[tab][k] ? ' checked' : '') + '><span>' + label + '</span></label>';
    const angka = (k, label, min, max, unit) => '<div class="field"><label for="sf_' + k + '">' + label + '</label><div class="row"><input class="input" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" id="sf_' + k + '" data-k="' + k + '" value="' + esc(d[tab][k]) + '" style="max-width:90px"><span class="muted small">' + unit + '</span></div></div>';
    const teks = (k, label, ph) => '<div class="field"><label for="sf_' + k + '">' + label + '</label><textarea class="input" rows="2" maxlength="200" id="sf_' + k + '" data-k="' + k + '" placeholder="' + esc(ph) + '">' + esc(d[tab][k] || '') + '</textarea></div>';
    const grup = (judul, isi) => '<div><div class="sf-judul">' + judul + '</div>' + isi + '</div>';
    const GARIS = [['-', '- - - - (strip)'], ['=', '= = = = (ganda)'], ['.', '. . . . (titik)'], ['*', '* * * * (bintang)'], ['kosong', 'Baris kosong'], ['tidak', 'Tanpa garis']];
    const paintForm = () => {
      const f = $('#sfform', m);
      if (tab === 'struk') {
        f.innerHTML =
          grup('Ukuran huruf', '<div class="grid2">' + sel('ukNama', 'Nama toko', UKURAN) + sel('ukInfo', 'Tagline, alamat, WA, catatan', UKURAN.slice(0, 2)) + sel('ukIsi', 'Isi struk (item & harga)', UKURAN.slice(0, 3)) + sel('ukTotal', 'Baris TOTAL', UKURAN) + '</div>') +
          grup('Tampilkan', '<div class="sf-ceks">' + cek('logo', 'Logo') + cek('tTagline', 'Tagline') + cek('tAlamat', 'Alamat') + cek('tWa', 'No. WA') + cek('tNota', 'No. nota') + cek('tTanggal', 'Tanggal & jam') + cek('tKasir', 'Nama kasir') + cek('tPembeli', 'Nama pembeli') + cek('tOnline', 'Kode pesanan online') + cek('tTopping', 'Rincian topping') + cek('tOpsi', 'Opsi minuman') + cek('tUcapan', 'Tulisan ucapan') + cek('tBayar', 'Metode bayar') + cek('tKembali', 'Kembalian') + cek('tCatatan', 'Catatan kaki') + '</div>') +
          grup('Tata letak', '<div class="grid2">' + sel('rataKepala', 'Kepala struk', [['c', 'Rata tengah'], ['l', 'Rata kiri']]) + sel('garis', 'Garis pemisah', GARIS) + sel('formatItem', 'Baris item', [['dua', '2 baris (nama, lalu jumlah × harga)'], ['satu', '1 baris (2x Roti Keju ... 20.000)']]) + sel('logoUkuran', 'Ukuran logo', [['kecil', 'Kecil'], ['sedang', 'Sedang'], ['besar', 'Besar']]) + '</div>') +
          grup('Teks tambahan', teks('teksAtas', 'Di bawah alamat', 'mis. IG @terasvisena · Buka 07.00–21.00') + teks('teksBawah', 'Di bawah catatan kaki', 'mis. Kritik & saran: 0812…') + '<div class="hint">Catatan kaki utama diubah di kartu <b>Struk & laporan</b>.</div>') +
          grup('Kertas', '<div class="grid2">' + angka('jarak', 'Jarak kosong di akhir', 0, 8, 'baris') + angka('rangkap', 'Jumlah cetak', 1, 3, 'rangkap') + '</div>' + cek('potong', 'Potong kertas otomatis (printer berpisau)'));
      } else {
        f.innerHTML =
          grup('Ukuran huruf', '<div class="grid2">' + sel('ukJudul', 'Judul CATATAN DAPUR', UKURAN) + sel('ukPembeli', 'Nama pembeli', UKURAN) + sel('ukItem', 'Daftar item', UKURAN.slice(0, 3)) + sel('ukUcapan', 'Tulisan ucapan', UKURAN) + '</div>') +
          grup('Tampilkan', '<div class="sf-ceks">' + cek('tJudul', 'Judul') + cek('tNota', 'No. nota') + cek('tTanggal', 'Tanggal & jam') + cek('tPembeli', 'Nama pembeli') + cek('tCara', 'Ambil / diantar') + cek('tTopping', 'Rincian topping') + cek('tOpsi', 'Opsi minuman') + cek('tUcapan', 'Tulisan ucapan') + '</div>') +
          grup('Tata letak', '<div class="grid2">' + sel('garis', 'Garis pemisah', GARIS) + '</div>') +
          grup('Kertas', '<div class="grid2">' + angka('jarak', 'Jarak kosong di akhir', 0, 8, 'baris') + angka('rangkap', 'Jumlah cetak', 1, 3, 'rangkap') + '</div>' + cek('potong', 'Potong kertas otomatis (printer berpisau)'));
      }
      $$('[data-k]', f).forEach((el) => {
        const ev = el.tagName === 'TEXTAREA' || el.type === 'number' ? 'input' : 'change';
        el.addEventListener(ev, () => { d[tab][el.dataset.k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value; paintPrev(); });
      });
      paintPrev();
    };
    const paintPrev = () => {
      const c = Receipt.cfg(d), trx = Receipt.contoh();
      const lines = tab === 'struk' ? Receipt.struk(trx, d) : Receipt.dapur(trx, d);
      const k = c[tab], rangkap = k.rangkap > 1 ? '<div class="sf-catat">× ' + k.rangkap + ' rangkap</div>' : '';
      $('#sfprev', m).innerHTML = Receipt.toHtml(lines, { pratinjau: true, logo: tab === 'struk' && k.logo, logoUkuran: k.logoUkuran }) + '<div class="sf-sobek" style="height:' + (k.jarak * 8) + 'px"></div>' + (k.potong ? '<div class="sf-potong">✂ potong</div>' : '') + rangkap;
    };
    $$('#sftab [data-t]', m).forEach((b) => b.onclick = () => { tab = b.dataset.t; $$('#sftab [data-t]', m).forEach((x) => x.classList.toggle('active', x === b)); paintForm(); });
    $('#sfreset', m).onclick = () => { d[tab] = Object.assign({}, STRUK_DEF[tab]); paintForm(); toast('Pengaturan ' + (tab === 'struk' ? 'struk' : 'catatan dapur') + ' dikembalikan ke bawaan. Tekan Simpan untuk memakainya.'); };
    $('#sftes', m).onclick = (e) => busy(e.currentTarget, () => { const trx = Receipt.contoh(); return Printer.print(tab === 'struk' ? Receipt.struk(trx, d) : Receipt.dapur(trx, d), { jenis: tab, cfg: d, logo: tab === 'struk' }); });
    $('#sfsave', m).onclick = (e) => busy(e.currentTarget, async () => {
      const c = Receipt.cfg(d), v = JSON.stringify(c);
      const r = await api('simpanPengaturan', { Struk_Format: v });
      if (!r.success) return toast(r.message || 'Gagal menyimpan', 'error');
      [App.menu && App.menu.pengaturan, App.owner && App.owner.pengaturan].forEach((o) => { if (o) o.Struk_Format = v; });
      if (App.menu) DB.set('menu', App.menu).catch(() => {});
      m.close(); toast('Format struk disimpan ✓ Berlaku di semua HP kasir.');
    });
    paintForm();
  }
};

// ---------------------------------------------------------------- halaman Akun & Pengaturan
const Akun = {
  template() { return '<div class="page-head"><h2>Akun & Pengaturan</h2></div><div id="abody" class="stack"></div>'; },
  init() { App.hooks.ownerChanged = chainHook(App.hooks.ownerChanged, () => { if (App.currentPage === 'akun') this.render(); }); },
  show() { this.render(); },
  render() {
    const u = App.user, sec = (t, body) => '<div class="card card-pad"><h3 style="font-size:22px;margin-bottom:12px">' + t + '</h3>' + body + '</div>';
    const mode = Printer.mode;
    let html = sec('Profil', '<div class="row wrap"><span class="avatar">' + esc((u.nama || '?')[0].toUpperCase()) + '</span><div class="grow"><b>' + esc(u.nama) + '</b><div class="muted small">' + esc(u.username) + ' · ' + (u.role === 'owner' ? 'Owner' : 'Karyawan') + ' · Perangkat ' + esc((App.session.device && App.session.device.kode) || '-') + '</div></div><button class="btn btn-outline btn-sm" id="apin">' + icon('key', 'ico-sm') + 'Ganti PIN</button><button class="btn btn-outline btn-sm" id="aout">' + icon('logout', 'ico-sm') + 'Keluar</button></div>' +
      '<div style="margin-top:12px"><button class="btn btn-primary btn-sm" data-pwa-install hidden>' + icon('download', 'ico-sm') + 'Instal aplikasi di perangkat ini</button></div>');
    html += sec('Sinkron data', '<div id="asyncst"></div><div class="row wrap" style="margin-top:12px"><button class="btn btn-primary btn-sm" id="async">' + icon('refresh', 'ico-sm') + 'Sinkronkan sekarang</button><button class="btn btn-outline btn-sm" id="aexp">' + icon('download', 'ico-sm') + 'Cadangkan antrean</button><label class="btn btn-outline btn-sm">' + icon('upload', 'ico-sm') + 'Pulihkan cadangan<input type="file" accept="application/json" id="aimp" hidden></label></div>' +
      '<div class="hint" style="margin-top:8px">Jangan hapus data browser atau copot aplikasi selama masih ada transaksi yang menunggu dikirim.</div>');
    html += sec('Printer struk', '<div class="grid2"><div class="field"><label for="apm">Metode cetak</label><select class="input" id="apm"><option value="bt"' + (mode === 'bt' ? ' selected' : '') + '>Bluetooth langsung (Chrome Android)</option><option value="rawbt"' + (mode === 'rawbt' ? ' selected' : '') + '>Aplikasi RawBT (Android)</option><option value="browser"' + (mode === 'browser' ? ' selected' : '') + '>Dialog cetak browser</option></select></div>' +
      '<div class="field"><span class="flabel">Printer</span><div class="row" style="min-height:44px">' + (Printer.name ? '<span class="dot" style="background:' + (Printer.connected ? 'var(--ok)' : 'var(--border-d)') + '"></span><b>' + esc(Printer.name) + '</b><span class="muted small">' + (Printer.connected ? 'terhubung' : 'belum tersambung') + '</span>' : '<span class="muted">Belum ada printer</span>') + '</div></div></div>' +
      '<div class="row wrap" style="margin-top:10px">' + (mode === 'bt' ? '<button class="btn btn-primary btn-sm" id="abt">' + icon('printer', 'ico-sm') + (Printer.name ? 'Sambungkan ulang' : 'Cari printer') + '</button>' + (Printer.name ? '<button class="btn btn-ghost btn-sm" id="abtf">Lupakan printer</button>' : '') : '') + '<button class="btn btn-outline btn-sm" id="atest">Tes cetak</button></div>' +
      (mode === 'bt' && !Printer.supported() ? '<div class="notice" style="margin-top:12px">' + icon('warn') + '<div>' + (window.KApk && KApk.aktif() ? 'Aplikasi Android Kesh mencetak lewat <b>RawBT</b> (pasang dari Play Store) atau <b>Dialog cetak</b>. Bluetooth langsung hanya di Chrome.' : 'Browser ini tidak mendukung Bluetooth (mis. iPhone/Safari/Firefox). Pilih metode <b>RawBT</b> atau <b>Dialog cetak browser</b>.') + '</div></div>' : '') +
      (mode === 'rawbt' ? '<div class="hint" style="margin-top:8px">Pasang aplikasi <b>RawBT</b> dari Play Store, sambungkan printer di aplikasi itu, lalu tekan Tes cetak.</div>' : ''));
    if (window.KApk) html += KApk.secHp(sec);
    if (App.isOwner && App.owner) {
      const s = App.owner.pengaturan || {};
      html += sec('Identitas usaha', '<div class="grid2">' + fieldHtml({ k: 'Nama_Usaha', label: 'Nama usaha', req: true, max: 40 }, s.Nama_Usaha) + fieldHtml({ k: 'Tagline', label: 'Tagline (opsional)', max: 60 }, s.Tagline) + fieldHtml({ k: 'Alamat', label: 'Alamat' }, s.Alamat) + fieldHtml({ k: 'No_WA', label: 'No. WhatsApp' }, s.No_WA) + '</div>' +
        '<div class="row wrap" style="margin-top:16px;align-items:flex-start;gap:16px"><div><span class="flabel">Logo usaha</span><div style="width:96px;height:96px;border-radius:16px;overflow:hidden;background:' + (App.setting('Logo') ? '#FBF4E6;border:1px solid var(--border)' : 'var(--maroon)') + ';display:grid;place-items:center;margin-top:6px" id="alogo">' + (App.setting('Logo') ? '<img src="' + App.setting('Logo') + '" style="width:100%;height:100%;object-fit:contain" alt="Logo usaha">' : '<span style="font-family:var(--serif);font-size:44px;color:#F3E6CC">' + esc((s.Nama_Usaha || 'K')[0]) + '</span>') + '</div></div>' +
        '<div class="grow" style="min-width:220px"><div class="row wrap"><label class="btn btn-outline btn-sm">' + icon('upload', 'ico-sm') + 'Unggah logo<input type="file" accept="image/png,image/jpeg,image/webp" id="alogof" hidden></label>' + (App.setting('Logo') ? '<button class="btn btn-ghost btn-sm" id="alogodel">Hapus logo</button>' : '') + '</div><div class="hint" style="margin-top:6px">PNG/JPG/WebP maks. 2 MB. Ukuran otomatis 1:1 tanpa terpotong; PNG transparan tetap transparan. Kesh otomatis membuat versi warna (aplikasi & laporan) dan versi hitam-putih (struk).</div></div></div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn btn-primary" id="aident" data-busy=" Menyimpan…">Simpan identitas</button></div>');
      html += sec('Struk & laporan', '<div class="grid2">' + fieldHtml({ k: 'Catatan_Struk', label: 'Catatan kaki struk' }, s.Catatan_Struk) + fieldHtml({ k: 'Lebar_Kertas', label: 'Lebar kertas', type: 'select', options: [['58', '58 mm'], ['80', '80 mm']] }, s.Lebar_Kertas) +
        fieldHtml({ k: 'Margin_Min', label: 'Batas margin minimum (%)', type: 'number', min: 0 }, s.Margin_Min) + fieldHtml({ k: 'Email_Ringkasan', label: 'Email ringkasan harian (21.00)', hint: 'Kosongkan = email pemilik Apps Script' }, s.Email_Ringkasan) + '</div>' +
        '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn btn-primary" id="astruk" data-busy=" Menyimpan…">Simpan</button></div>');
      const ln = tokoLink(), titik = s.Maps_Titik || '';
      html += sec('Format struk', '<div class="row wrap"><div class="grow muted small" style="min-width:200px">Ukuran huruf, bagian yang dicetak, garis, teks tambahan, jarak kertas & jumlah rangkap — untuk struk pembeli dan Catatan Dapur. Berlaku di semua HP kasir.</div><button class="btn btn-primary btn-sm" id="asformat">' + icon('printer', 'ico-sm') + 'Atur format struk</button></div>');
      html += sec('Toko online', '<div class="tl-link"><div class="grow" style="min-width:0"><div class="label-up">Link untuk pembeli</div><a href="' + esc(ln) + '" target="_blank" rel="noopener" class="tl-url">' + esc(ln) + '</a></div><button class="btn btn-outline btn-sm" id="atlcopy">' + icon('copy', 'ico-sm') + 'Salin</button><button class="btn btn-outline btn-sm" id="atlqr">' + icon('qr', 'ico-sm') + 'QR code</button><button class="btn btn-primary btn-sm" id="atlshare">' + icon('wa', 'ico-sm') + 'Bagikan</button></div>' +
        '<div class="grid2" style="margin-top:14px">' + TOKO_F.map((f) => fieldHtml(f, s[f.k])).join('') + '</div>' +
        (titik || s.Maps_Lokasi ? '<div class="map-prev"><iframe title="Peta lokasi toko" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=' + encodeURIComponent(titik || s.Maps_Lokasi) + '&z=16&output=embed"></iframe>' + (s.Maps_Lokasi && !titik ? '<div class="hint" style="padding:6px 10px">Titik koordinat belum terbaca dari link — peta memakai teks alamat. Coba tempel koordinat (mis. 0.5021, 117.5512).</div>' : '') + '</div>' : '') +
        '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn btn-primary" id="atoko" data-busy=" Menyimpan…">Simpan toko online</button></div>');
      html += sec('Pengguna', '<div class="list">' + App.owner.pengguna.map((p) => '<div class="li"><span class="avatar">' + esc(String(p.Nama || '?')[0].toUpperCase()) + '</span><div class="grow"><div class="t">' + esc(p.Nama) + ' <span class="muted small">@' + esc(p.Username) + '</span></div><div class="s">' + (p.Peran === 'owner' ? 'Owner' : 'Karyawan') + (p.Login_Terakhir ? ' · masuk terakhir ' + fmtTgl(p.Login_Terakhir) : '') + '</div></div>' + statusBadge(p.Status) + '<button class="icon-btn" data-u="' + esc(p.Username) + '" aria-label="Ubah">' + icon('edit') + '</button></div>').join('') + '</div><button class="btn btn-outline btn-sm" id="aunew" style="margin-top:12px">' + icon('plus', 'ico-sm') + 'Tambah karyawan</button>');
      html += sec('Perangkat', '<div class="list">' + App.owner.perangkat.map((d) => '<div class="li">' + icon('device') + '<div class="grow"><div class="t">Kode ' + esc(d.Kode) + ' — ' + esc(d.Nama) + '</div><div class="s">' + (d.Terakhir_Sinkron ? 'Sinkron terakhir ' + fmtTgl(d.Terakhir_Sinkron) + ' ' + fmtJam(d.Terakhir_Sinkron) : 'Belum pernah sinkron') + '</div></div><button class="icon-btn" data-d="' + esc(d.Kode) + '" aria-label="Ganti nama">' + icon('edit') + '</button></div>').join('') + '</div><div class="hint" style="margin-top:8px">Kode perangkat dipakai di nomor nota (mis. KSH-261127-A-0007) agar nota offline tidak pernah bentrok.</div>');
      if (window.KApk) html += KApk.secServer(sec);
      html += sec('Log aktivitas', '<button class="btn btn-outline btn-sm" id="alog">Lihat 200 aktivitas terakhir</button>');
    } else if (App.isOwner) html += sec('Pengaturan Owner', '<div class="muted">Sambungkan ke internet untuk mengelola identitas usaha, pengguna, dan perangkat.</div>');
    html += '<div class="muted small" style="text-align:center">Kesh v' + esc(window.KESH_CONFIG.APP_VERSION) + ' · perangkat ' + esc(deviceId.slice(0, 8)) + '</div>';
    $('#abody').innerHTML = html;
    this.syncInfo();
    this.bind();
    if (window.KApk) KApk.bindAkun();
    window.PWA && window.dispatchEvent(new Event('pwa:repaint'));
    $$('[data-pwa-install]').forEach((b) => { b.hidden = !(window.PWA && window.PWA.canInstall); b.onclick = () => window.PWA.install(); });
  },
  async syncInfo() {
    const all = await DB.all('outbox'), el = $('#asyncst'); if (!el) return;
    const t = all.filter((x) => x.kind === 'trx' && !x.failed).length, a = all.filter((x) => x.kind === 'aksi' && !x.failed).length, f = all.filter((x) => x.failed).length;
    el.innerHTML = '<div class="row wrap">' + (navigator.onLine === false ? '<span class="chip chip-warn">' + icon('wifioff', 'ico-sm') + 'Offline</span>' : '<span class="chip chip-ok">' + icon('wifi', 'ico-sm') + 'Online</span>') +
      '<span class="chip">' + t + ' transaksi menunggu</span>' + (a ? '<span class="chip">' + a + ' aksi menunggu</span>' : '') + (f ? '<span class="chip" style="color:var(--bad)">' + f + ' gagal</span>' : '') + '</div>' +
      '<div class="hint" style="margin-top:6px">Menu terakhir diperbarui: ' + (App.menuAt ? fmtTgl(App.menuAt) + ' ' + fmtJam(App.menuAt) : '-') + '</div>';
  },
  bind() {
    const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
    on('aout', () => App.logout());
    on('apin', () => this.gantiPin());
    on('async', (e) => busy(e.currentTarget, async () => { await Sync.retryFailed(); await Sync.run(); await refreshMenu(true); this.syncInfo(); toast(App.outboxCount ? 'Sebagian data masih menunggu.' : 'Semua data sudah terkirim.'); }));
    on('aexp', async () => { const data = { app: 'kesh', at: new Date().toISOString(), device: deviceId, outbox: await DB.all('outbox'), trx: (await DB.all('trx')).filter((t) => t.sync !== 'Terkirim') }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = 'kesh-cadangan-' + ymd() + '.json'; a.click(); toast(data.outbox.length + ' antrean dicadangkan'); });
    const imp = $('#aimp'); if (imp) imp.onchange = async () => {
      try { const d = JSON.parse(await imp.files[0].text()); if (d.app !== 'kesh') throw new Error('Bukan berkas cadangan Kesh.'); for (const t of d.trx || []) await DB.put('trx', t); for (const x of d.outbox || []) await DB.put('outbox', x); await Sync.refreshCount(); Sync.kick(); toast((d.outbox || []).length + ' antrean dipulihkan'); this.syncInfo(); }
      catch (e) { toast(e.message, 'error'); }
    };
    const pm = $('#apm'); if (pm) pm.onchange = () => { Printer.mode = pm.value; this.render(); };
    on('abt', (e) => busy(e.currentTarget, async () => { try { Printer.char = null; await Printer.connect(true); toast('Printer tersambung'); } catch (err) { if (err.name !== 'NotFoundError') toast(err.message, 'error'); } this.render(); }));
    on('abtf', async () => { await Printer.forget(); this.render(); });
    on('asformat', () => StrukFormat.open());
    on('atest', (e) => busy(e.currentTarget, () => Printer.test().then(() => this.render())));
    on('aident', (e) => this.saveSettings(e.currentTarget, ['Nama_Usaha', 'Tagline', 'Alamat', 'No_WA']));
    on('astruk', (e) => this.saveSettings(e.currentTarget, ['Catatan_Struk', 'Lebar_Kertas', 'Margin_Min', 'Email_Ringkasan']));
    on('atoko', (e) => this.saveSettings(e.currentTarget, TOKO_F));
    on('atlcopy', async () => { try { await navigator.clipboard.writeText(tokoLink()); } catch (err) { /* abaikan */ } toast('Link toko disalin'); });
    on('atlshare', () => PO.shareLink());
    on('atlqr', () => TokoQR.open());
    $$('#abody [data-foto]').forEach((inp) => inp.onchange = async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return;
      const id = inp.dataset.foto, pv = $('#' + id + '_pv');
      pv.innerHTML = '<span class="spin" style="color:var(--maroon)"></span>';
      try { const url = await uploadFoto(f, 900, 0.92); $('#' + id).value = url; pv.innerHTML = '<img src="' + esc(url) + '" style="width:100%;height:100%;object-fit:contain">'; await this.saveFoto(id, url); }
      catch (err) { pv.innerHTML = icon('image'); toast(err.message, 'error'); }
    });
    $$('#abody [data-fotodel]').forEach((b) => b.onclick = async () => { const id = b.dataset.fotodel; $('#' + id).value = ''; $('#' + id + '_pv').innerHTML = icon('image'); b.remove(); await this.saveFoto(id, ''); });
    const lf = $('#alogof'); if (lf) lf.onchange = () => { const f = lf.files[0]; lf.value = ''; if (f) this.logo(f); };
    on('alogodel', async (e) => { if (!(await Modal.confirm('Hapus logo?', 'Struk dan aplikasi akan memakai inisial nama usaha.', { ok: 'Hapus', danger: true }))) return; const r = await api('uploadLogo', { logo: '', logoStruk: '', hapus: true }); if (!r.success) return toast(r.message, 'error'); await refreshMenu(true); toast('Logo dihapus'); this.render(); });
    on('aunew', () => this.user({}));
    $$('[data-u]').forEach((b) => b.onclick = () => this.user(App.owner.pengguna.find((p) => p.Username === b.dataset.u)));
    $$('[data-d]').forEach((b) => b.onclick = async () => { const d = App.owner.perangkat.find((x) => x.Kode === b.dataset.d); const v = await Modal.prompt('Nama perangkat', 'Nama untuk perangkat ' + d.Kode, { value: d.Nama }); if (!v) return; const lama = d.Nama; d.Nama = v; O.touch(); O.send('namaiPerangkat', { kode: d.Kode, nama: v }, () => { d.Nama = lama; }, 'Nama perangkat disimpan ✓'); });
    on('alog', async (e) => busy(e.currentTarget, async () => { const r = await api('log', {}); if (!r.success) return toast(r.message, 'error'); Modal.open({ title: 'Log aktivitas', cls: 'wide', body: '<div class="tbl-wrap"><table class="tbl"><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr>' + r.data.map((l) => '<tr><td>' + fmtTgl(l.Waktu) + ' ' + fmtJam(l.Waktu) + '</td><td>' + esc(l.Username) + '</td><td>' + esc(l.Aksi) + '</td><td>' + esc(l.Detail) + '</td></tr>').join('') + '</table></div>' }); }));
  },
  // Gambar (mis. QRIS) langsung tersimpan begitu selesai diunggah → toko online ikut berganti tanpa perlu tekan Simpan
  async saveFoto(id, url) {
    const k = id.replace(/^f_/, ''), f = TOKO_F.find((x) => x.k === k), nama = f ? f.label : 'Gambar';
    const r = await api('simpanPengaturan', { [k]: url });
    if (!r.success) return toast(nama + ' belum tersimpan: ' + (r.message || 'coba lagi'), 'error', 4500);
    App.owner.pengaturan[k] = url; if (App.menu && App.menu.pengaturan) App.menu.pengaturan[k] = url; O.touch(); O.refreshSoon();
    toast(url ? nama + ' tersimpan ✓ — langsung tampil di toko online' : nama + ' dihapus ✓', 'ok', 2600);
  },
  saveSettings(btn, keys) {
    const root = btn.closest('.card'), fields = keys.map((k) => (typeof k === 'object' ? k : { k, label: k.replace(/_/g, ' '), req: k === 'Nama_Usaha', type: k === 'Margin_Min' ? 'number' : k === 'Lebar_Kertas' ? 'select' : 'text' })).filter((f) => f.type !== 'foto');   // gambar disimpan sendiri saat diunggah
    const data = readForm(root, fields);
    if (!validate(root, fields, data)) return;
    if (navigator.onLine === false) return toast('Menyimpan pengaturan butuh internet.', 'warn');
    const snapO = Object.assign({}, App.owner.pengaturan), snapM = Object.assign({}, App.menu.pengaturan);
    Object.assign(App.owner.pengaturan, data); Object.assign(App.menu.pengaturan, data);
    O.touch(); App.hooks.menuChanged();
    Saving.run(btn.id, ' Menyimpan…', () => O.send('simpanPengaturan', data, () => { App.owner.pengaturan = snapO; App.menu.pengaturan = snapM; App.hooks.menuChanged(); }, 'Pengaturan disimpan ✓'));
  },
  async logo(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast('Format harus PNG, JPG, atau WebP.', 'error');
    if (file.size > 2 * 1024 * 1024) return toast('Ukuran logo maksimal 2 MB.', 'error');
    let img; try { img = await fileToImage(file); } catch (e) { return toast(e.message, 'error'); }
    // Logo selalu UTUH di dalam persegi 1:1 (tidak ada bagian terpotong).
    // PNG/WebP transparan tetap transparan; JPG diberi latar putih.
    const w = img.naturalWidth, h = img.naturalHeight;
    const probe = document.createElement('canvas'); probe.width = Math.min(w, 200); probe.height = Math.max(1, Math.round(h * probe.width / w));
    probe.getContext('2d').drawImage(img, 0, 0, probe.width, probe.height);
    const px = probe.getContext('2d').getImageData(0, 0, probe.width, probe.height).data;
    let transparan = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { transparan = true; break; }
    const draw = (size) => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      if (!transparan) { g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); }
      const k = (size * 0.92) / Math.max(w, h);                    // ruang tepi 4% agar tidak mepet
      g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
      return c;
    };
    const make = () => {
      let c, logo = '';
      for (const size of [256, 220, 180, 150]) {
        c = draw(size);
        logo = c.toDataURL('image/png');
        if (logo.length > 45000) { const wp = c.toDataURL('image/webp', 0.9); if (wp.startsWith('data:image/webp') && wp.length < logo.length) logo = wp; }
        if (logo.length > 45000 && !transparan) logo = c.toDataURL('image/jpeg', 0.85);
        if (logo.length <= 45000) break;
      }
      const mono = toMonoCanvas(draw(256), 256).toDataURL('image/png');
      return { logo, mono };
    };
    const chk = 'background-image:linear-gradient(45deg,#e6dccb 25%,transparent 25%),linear-gradient(-45deg,#e6dccb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e6dccb 75%),linear-gradient(-45deg,transparent 75%,#e6dccb 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;background-color:#fff';
    const m = Modal.open({ title: 'Pratinjau logo', cls: 'wide', body: '<p class="muted small" style="margin:0 0 8px">Logo otomatis disesuaikan ke ukuran 1:1 tanpa terpotong' + (transparan ? ', latar transparan dipertahankan' : '') + '.</p><div class="row wrap" style="gap:20px;margin-top:8px;align-items:flex-start" id="lprev"></div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" id="lsave" data-busy=" Mengunggah…">Simpan logo</button>' });
    const out = make();
    $('#lprev', m).innerHTML =
      '<div><div class="label-up">Ukuran 1:1' + (transparan ? ' (transparan)' : '') + '</div><div style="width:120px;height:120px;margin-top:6px;border-radius:12px;box-shadow:var(--shadow);' + (transparan ? chk : '') + '"><img src="' + out.logo + '" style="width:100%;height:100%;display:block"></div></div>' +
      '<div><div class="label-up">Di aplikasi</div><div class="brand-mark has-logo" style="width:72px;height:72px;border-radius:16px;margin-top:6px"><img src="' + out.logo + '" alt=""></div></div>' +
      '<div><div class="label-up">Struk (hitam-putih)</div><div style="background:#fff;padding:10px;margin-top:6px;box-shadow:var(--shadow);width:200px;text-align:center;font:11px \'Courier New\',monospace"><img src="' + out.mono + '" style="width:110px"><div style="font-weight:700">' + esc(App.setting('Nama_Usaha', '').toUpperCase()) + '</div><div>' + esc(App.setting('Tagline', '')) + '</div><div>--------------------</div></div></div>';
    $('#lsave', m).onclick = () => busy($('#lsave', m), async () => {
      if (out.logo.length > 48000 || out.mono.length > 48000) return toast('Logo terlalu rumit untuk disimpan. Coba gambar yang lebih sederhana.', 'error');
      const r = await api('uploadLogo', { logo: out.logo, logoStruk: out.mono });
      if (!r.success) return toast(r.message, 'error');
      await refreshMenu(true); m.close(); toast('Logo tersimpan — tampil di semua perangkat'); this.render();
    });
  },
  user(row) {
    const isNew = !row.Username;
    const fields = [
      { k: 'Username', label: 'Username', req: true, hint: 'Huruf kecil/angka tanpa spasi', check: (v) => (/^[a-z0-9._-]{3,20}$/.test(String(v).toLowerCase()) ? '' : 'Username 3–20 huruf kecil/angka, tanpa spasi.') },
      { k: 'Nama', label: 'Nama', req: true }, { k: 'Peran', label: 'Peran', type: 'select', options: [['karyawan', 'Karyawan (kasir)'], ['owner', 'Owner']], def: 'karyawan' },
      { k: 'PIN', label: isNew ? 'PIN 6 digit' : 'PIN baru (kosongkan bila tetap)', req: isNew, check: (v) => (v && !/^\d{6}$/.test(v) ? 'PIN harus 6 digit angka.' : '') }, STATUS_F
    ];
    const m = Modal.open({ title: isNew ? 'Tambah pengguna' : 'Ubah pengguna', cls: 'wide', body: '<div class="grid2">' + fields.map((f) => fieldHtml(f, row[f.k])).join('') + '</div>', foot: '<button class="btn btn-outline" data-close>Batal</button><button class="btn btn-primary" id="usave" data-busy=" Menyimpan…">Simpan</button>' });
    if (!isNew) $('#f_Username', m).readOnly = true;
    $('#f_PIN', m).setAttribute('inputmode', 'numeric'); $('#f_PIN', m).maxLength = 6;
    $('#usave', m).onclick = () => { const d = readForm(m, fields); if (!validate(m, fields, d)) return; busy($('#usave', m), async () => { const r = await api('simpanPengguna', d); if (!r.success) return toast(r.message, 'error'); App.owner.pengguna = r.data.pengguna; O.touch(); m.close(); toast('Pengguna disimpan'); }); };
  },
  async gantiPin() {
    if (navigator.onLine === false) return toast('Ganti PIN butuh internet.', 'warn');
    const lama = await Modal.pin('Ganti PIN', 'Masukkan PIN lama', async () => true); if (!lama) return;
    const baru = await Modal.pin('Ganti PIN', 'Masukkan PIN baru (6 digit)', async () => true); if (!baru) return;
    await Modal.pin('Ganti PIN', 'Ulangi PIN baru', async (p) => {
      if (p !== baru) return 'PIN tidak sama.';
      const r = await api('gantiPin', { pinLama: lama, pinBaru: baru });
      if (!r.success) return r.message;
      await App.rememberAccount(baru);
      toast('PIN berhasil diganti'); return true;
    });
  }
};

function chainHook(a, b) { return (...x) => { a && a(...x); b(...x); }; }

registerPage('laporan', { title: 'Laporan', owner: true, template: () => Laporan.template(), init: (el) => Laporan.init(el), show: () => Laporan.show() });
registerPage('menu', { title: 'Kelola Menu', owner: true, template: () => MenuPage.template(), init: (el) => MenuPage.init(el), show: () => MenuPage.show() });
registerPage('hpp', { title: 'Kalkulator HPP', owner: true, template: () => HppPage.template(), init: (el) => HppPage.init(el), show: (el, param) => HppPage.show(el, param) });
registerPage('promo', { title: 'Promo', owner: true, template: () => PromoPage.template(), init: (el) => PromoPage.init(el), show: () => PromoPage.show() });
registerPage('akun', { title: 'Akun', template: () => Akun.template(), init: (el) => Akun.init(el), show: () => Akun.show() });
