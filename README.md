# Kesh — Kasir Teras Visena

Aplikasi kasir (PWA) untuk donat box dengan topping campur, tulisan ucapan coklat batang, roti, bolu, kukis, dan minuman. Fiturnya:

- HPP otomatis dari resep
- Promo terjadwal
- Struk thermal Bluetooth
- Laporan dengan unduhan Excel/PDF
- **Mode offline penuh**: transaksi disimpan di perangkat lalu dikirim otomatis saat ada internet

- Frontend: HTML/CSS/JS murni (folder ini), di-host di GitHub Pages
- Backend: Google Apps Script `Kode.gs` (REST API JSON) + Google Sheets/Drive
- Konfigurasi: `js/config.js` → `GAS_URL`

Langkah lengkap ada di **PANDUAN-INSTALASI.md**.

| Berkas | Isi |
| --- | --- |
| `index.html` | Kerangka aplikasi |
| `css/style.css` | Tampilan maroon × krem, responsif HP & tablet |
| `js/core.js` | Utilitas, IndexedDB, API dengan retry, antrean sinkron offline, router |
| `js/kasir.js` | Kasir, box & topping, ucapan, promo, pembayaran, riwayat |
| `js/printer.js` | Struk & Catatan Dapur: Bluetooth ESC/POS, RawBT, dialog cetak |
| `js/owner.js` | Laporan, Kelola Menu, Kalkulator HPP, Promo, Akun & Pengaturan |
| `js/app.js` | Boot, login online/offline, navigasi, status sinkron |
| `sw.js`, `pwa.js`, `manifest.webmanifest` | PWA: instal, offline, banner versi baru |
