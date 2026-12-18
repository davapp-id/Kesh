/* =========================================================================
   Service worker khusus halaman toko online (toko.html) — cakupan "./toko"
   Tujuan: kunjungan berikutnya tampil seketika.
   • Halaman toko  : ambil dari internet dulu (maks 3,5 detik), bila lambat/offline pakai salinan
   • CSS/JS/ikon   : dari salinan (nama file berversi ?v=… → otomatis baru saat update)
   • Foto produk   : dari salinan (alamat foto baru = berkas baru), maks 150 foto
   • Server GAS    : TIDAK pernah disimpan (menu, pesanan, status selalu langsung dari server)
   ========================================================================= */
'use strict';
const VERSION = 'toko-4';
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
