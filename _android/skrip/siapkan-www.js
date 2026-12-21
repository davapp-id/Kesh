#!/usr/bin/env node
/* Menyalin tampilan aplikasi (akar repo) ke _android/www untuk dibundel di APK,
 * lalu menulis alamat situs (untuk pembaruan otomatis) ke capacitor.config.json.
 * Pemakaian: node skrip/siapkan-www.js --url https://nama.github.io/repo/ --repo nama/repo */
const fs = require('fs');
const path = require('path');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : ''; };
const ANDROID = path.resolve(__dirname, '..');
const AKAR = path.resolve(ANDROID, '..');
const WWW = path.join(ANDROID, 'www');
const cfgApk = JSON.parse(fs.readFileSync(path.join(ANDROID, 'apk.config.json'), 'utf8'));
const LEWATI = new Set(cfgApk.lewati || []);
function salin(dari, ke, akar) {
  fs.mkdirSync(ke, { recursive: true });
  for (const n of fs.readdirSync(dari)) {
    if (n.startsWith('.') || /\.md$/i.test(n) || (akar && LEWATI.has(n))) continue;
    const a = path.join(dari, n), b = path.join(ke, n);
    if (fs.statSync(a).isDirectory()) salin(a, b, false); else fs.copyFileSync(a, b);
  }
}
fs.rmSync(WWW, { recursive: true, force: true });
salin(AKAR, WWW, true);
if (!fs.existsSync(path.join(WWW, 'index.html'))) { console.error('index.html tidak ditemukan di akar repo. Folder _android harus berada di dalam repo tampilan.'); process.exit(1); }
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
if (!/apk\.js/.test(html)) console.warn('PERINGATAN: index.html belum memuat js/apk.js — pembaruan otomatis & tombol kembali tidak aktif.');
const cfgPath = path.join(ANDROID, 'capacitor.config.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
let url = arg('url');
if (url && !url.endsWith('/')) url += '/';
cfg.plugins = cfg.plugins || {};
cfg.plugins.Jembatan = Object.assign({}, cfg.plugins.Jembatan, { urlPembaruan: url, repo: arg('repo') });
fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
console.log('Tampilan disalin ke www/. Alamat pembaruan:', url || '(kosong)');
