/* =========================================================================
   Service worker khusus halaman toko online (toko.html) — cakupan "./toko"
   Tujuan: kunjungan berikutnya tampil seketika.
   • Halaman toko  : ambil dari internet dulu (maks 3,5 detik), bila lambat/offline pakai salinan
   • CSS/JS/ikon   : dari salinan (nama file berversi ?v=… → otomatis baru saat update)
   • Foto produk   : dari salinan (alamat foto baru = berkas baru), maks 150 foto
   • Server GAS    : TIDAK pernah disimpan (menu, pesanan, status selalu langsung dari server)
   ========================================================================= */
'use strict';
const VERSION = 'toko-5';
const STATIC = VERSION + '-static', IMG = 'toko-img', FONT = 'toko-font', PAGE = 'toko-page';
const IMG_MAX = 150;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(PAGE).then((c) => c.add('toko.html')).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [STATIC, IMG, FONT, PAGE];
    for (const k of await caches.keys()) if (k.indexOf('toko-') === 0 && keep.indexOf(k) < 0) await caches.delete(k);
    await self.clients.claim();
  })());
});

const fromCacheFirst = async (cacheName, req, trim) => {
  const c = await caches.open(cacheName), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) { c.put(req, res.clone()).then(() => trim && trimCache(c)).catch(() => {}); }
  return res;
};
async function trimCache(c) { const keys = await c.keys(); for (let i = 0; i < keys.length - IMG_MAX; i++) await c.delete(keys[i]); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;          // data server: selalu langsung
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(PAGE);
      const net = fetch(req).then((res) => { if (res.ok) c.put('toko.html', res.clone()); return res; });
      const timeout = new Promise((r) => setTimeout(r, 3500));
      const res = await Promise.race([net.catch(() => null), timeout]);
      if (res) return res;
      return (await c.match('toko.html')) || net;
    })());
    return;
  }
  if (url.hostname === 'lh3.googleusercontent.com') { e.respondWith(fromCacheFirst(IMG, req, true).catch(() => fetch(req))); return; }
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { e.respondWith(fromCacheFirst(FONT, req).catch(() => fetch(req))); return; }
  if (url.origin === location.origin) { e.respondWith(fromCacheFirst(STATIC, req).catch(() => fetch(req))); }
});

// Ketuk notifikasi kabar pesanan → buka/kembali ke halaman "Pesanan saya"
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'toko.html#pesanan', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = all.find((c) => c.url.indexOf('toko.html') >= 0);
    if (tab) { await tab.focus(); return; }
    await self.clients.openWindow(url);
  })());
});

// ---------------------------------------------------------------- notifikasi latar belakang (Web Push)
// Server mengirim "colekan" tanpa isi → SW mengecek status pesanan → notifikasi berbunyi walau Chrome di belakang / layar mati
const rpS = (n) => 'Rp' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function kabarTeks(o, lama) {
  const antar = o.cara === 'Antar', tf = o.bayar !== 'Di Tempat' && o.statusBayar === 'Belum', st0 = String(lama || '').split('|')[0];
  if (o.status === st0 && o.statusBayar === 'Lunas') return ['Pembayaran diterima ✅', 'Terima kasih, pembayaranmu sudah dicek toko.'];
  return ({
    Diterima: ['Pesanan sedang disiapkan 👩‍🍳', tf ? 'Silakan transfer ' + rpS(o.total) + (antar ? ' (sudah termasuk ongkir)' : '') + ', lalu kirim bukti.' : 'Kami kabari lagi saat sudah siap.'],
    Siap: [antar ? 'Pesanan sedang diantar 🛵' : 'Pesanan siap diambil 😊', antar ? 'Kurir menuju alamatmu.' : 'Silakan datang ke toko.'],
    Selesai: ['Pesanan selesai ✅', 'Terima kasih sudah memesan!'],
    Ditolak: ['Pesanan ditolak', o.catatanToko || 'Maaf, pesanan belum bisa diproses.'],
    Dibatalkan: ['Pesanan dibatalkan', o.catatanToko || 'Pesanan dibatalkan oleh toko.']
  })[o.status] || ['Kabar pesananmu', antar && o.ongkir ? 'Ongkir ' + rpS(o.ongkir) + ' · total ' + rpS(o.total) + '.' : 'Ketuk untuk melihat status terbaru.'];
}
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const notes = [];
    try {
      const c = await caches.open('push-data'), key = new URL('__kabar', self.registration.scope).href, r = await c.match(key);
      const a = r ? await r.json() : null;
      if (a && a.gas && a.list && a.list.length) {
        const res = await fetch(a.gas, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'cekPesanan', data: { list: a.list } }) });
        const j = await res.json();
        if (j.success) {
          a.st = a.st || {};
          j.data.forEach((o) => { const baru = o.status + '|' + o.statusBayar; if (a.st[o.id] !== baru) { const t = kabarTeks(o, a.st[o.id]); notes.push([t[0], t[1] + '\nKode: ' + o.id, 'toko-' + o.id]); a.st[o.id] = baru; } });
          a.list = a.list.filter((x) => { const o = j.data.find((y) => y.id === x.id); return !o || ['Baru', 'Diterima', 'Siap'].indexOf(o.status) >= 0; });
          await c.put(key, new Response(JSON.stringify(a)));
        }
      }
    } catch (err) { /* tetap tampilkan notifikasi umum */ }
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tampil = wins.some((w) => w.visibilityState === 'visible' && w.url.indexOf('toko.html') >= 0);
    wins.forEach((w) => w.postMessage({ type: 'toko-push' }));
    if (!notes.length) notes.push(['Kabar pesananmu', 'Ketuk untuk melihat status terbaru.', 'toko-kabar']);
    for (const n of notes) {
      await self.registration.showNotification(n[0], Object.assign({ body: n[1], tag: n[2], renotify: true, silent: tampil, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png', data: { url: 'toko.html#pesanan' } }, tampil ? {} : { vibrate: [300, 120, 300, 120, 300] }));   // notifikasi senyap tidak boleh punya getaran
    }
  })());
});
