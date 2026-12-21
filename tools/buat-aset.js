#!/usr/bin/env node
/* Menulis aset.json di akar repo: versi tampilan + daftar berkas yang diunduh APK saat pembaruan otomatis.
 * Jalankan SETIAP kali tampilan diperbarui (setelah menaikkan versi di versi.json), sebelum push.
 *   node tools/buat-aset.js            → aset.json  (versi diambil dari versi.json)
 *   node tools/buat-aset.js 1.2.0      → sekaligus menulis versi.json = 1.2.0 */
const fs = require('fs');
const path = require('path');
const AKAR = path.resolve(__dirname, '..');
const pVersi = path.join(AKAR, 'versi.json');
if (process.argv[2]) fs.writeFileSync(pVersi, JSON.stringify({ versi: process.argv[2] }, null, 1) + '\n');
const versi = JSON.parse(fs.readFileSync(pVersi, 'utf8')).versi;
let lewati = ['_android', '.github', '.git', 'node_modules', 'test', 'tests', 'out', 'tools', 'server', 'backend'];
try { lewati = JSON.parse(fs.readFileSync(path.join(AKAR, '_android', 'apk.config.json'), 'utf8')).lewati || lewati; } catch (e) { /* bawaan */ }
const berkas = [];
(function jalan(d, rel) {
  for (const n of fs.readdirSync(d).sort()) {
    if (n.startsWith('.') || /\.md$/i.test(n) || (!rel && lewati.includes(n))) continue;
    const p = path.join(d, n), r = rel ? rel + '/' + n : n;
    if (fs.statSync(p).isDirectory()) jalan(p, r); else berkas.push(r);
  }
})(AKAR, '');
if (!berkas.includes('aset.json')) berkas.push('aset.json');
fs.writeFileSync(path.join(AKAR, 'aset.json'), JSON.stringify({ versi, berkas }, null, 1) + '\n');
console.log('aset.json', versi, berkas.length, 'berkas');
