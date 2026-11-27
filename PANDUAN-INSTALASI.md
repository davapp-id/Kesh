# Panduan Instalasi Kesh — Kasir Teras Visena

Kesh terdiri dari dua bagian:

| Bagian | Berkas | Dipasang di |
| --- | --- | --- |
| **Server (backend)** | `Kode.gs` (berkas terpisah, tidak ada di dalam ZIP) | Google Apps Script (akun Google Anda) |
| **Aplikasi (frontend)** | isi ZIP `kesh-app` | GitHub Pages (gratis, HTTPS) |

Waktu yang dibutuhkan: sekitar 30–45 menit untuk pertama kali.

---

## Tahap 1 — Pasang server di Google Apps Script

1. Buka **https://script.google.com**, lalu klik **Proyek baru**.
2. Ganti nama proyek menjadi `Kesh`. Hapus isi `Code.gs`, lalu **tempel seluruh isi `Kode.gs`** dan simpan (Ctrl+S).
3. Klik ⚙️ **Setelan proyek** dan atur **Zona waktu** ke `(GMT+08:00) Makassar` (atau sesuai lokasi toko).
4. Kembali ke editor. Di daftar fungsi pilih **`setupKesh`**, lalu klik **▶ Jalankan**.
   - Klik **Tinjau izin**, pilih akun Google Anda, lalu **Lanjutan → Buka Kesh (tidak aman) → Izinkan**. Ini normal untuk skrip buatan sendiri.
   - Buka **Log eksekusi** dan pastikan muncul `✅ Setup selesai!`.
   - Di Google Drive sekarang ada folder **Kesh** berisi spreadsheet **Kesh_DB** dan folder `Foto_Produk`, `Branding`, `Laporan`, `Arsip`.
   - ⚠️ Jalankan `setupKesh` **sekali saja**.
5. Klik **Terapkan → Penerapan baru**, lalu atur:
   - Jenis: ⚙️ **Aplikasi web**
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
6. Klik **Terapkan**, lalu **salin URL aplikasi web** (berakhiran `/exec`).

> Data contoh sudah terisi: kategori, donat box isi 3/6/9/12, 7 topping, roti, bolu, kukis, bahan baku, dan resep donat. Semuanya bisa diubah dari aplikasi.

## Tahap 2 — Isi alamat server di aplikasi

1. Ekstrak ZIP. Hasilnya folder **`kesh-app`**, dan `index.html` ada langsung di dalamnya.
2. Buka `kesh-app/js/config.js` dengan Notepad, lalu ganti baris `GAS_URL` dengan URL `/exec` dari Tahap 1:

   ```js
   GAS_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
   ```
3. Simpan.

## Tahap 3 — Unggah ke GitHub Pages

> **Folder yang di-`git init` adalah folder `kesh-app` itu sendiri** (yang berisi `index.html`), bukan folder di atasnya.

1. Pasang Git dari https://git-scm.com/download/win (pilih pengaturan bawaan). Buat akun di https://github.com bila belum punya.
2. Di GitHub: **+ → New repository**, misalnya bernama `kesh`. Pilih **Public**, dan **jangan** centang README.
3. Buka folder `kesh-app` di File Explorer, ketik `powershell` di bilah alamat, lalu Enter.
4. Pastikan berada di folder yang benar dengan perintah berikut. `index.html`, folder `css`, `js`, dan `icons` harus tampil.

   ```powershell
   dir
   ```
5. Jalankan satu per satu:

   ```powershell
   git config --global user.name "Nama Anda"
   git config --global user.email "email-github@anda.com"
   git init
   git add .
   git commit -m "Kesh v1.0.0"
   git branch -M main
   git remote add origin https://github.com/USERNAME/kesh.git
   git push -u origin main
   ```
6. Saat diminta password, tempel **Personal Access Token**, bukan password akun:
   - Buat token di https://github.com/settings/tokens → **Generate new token (classic)** → centang **repo** → salin `ghp_...`.
   - Layar memang tidak menampilkan apa-apa saat token ditempel. Itu normal. Tekan Enter.
7. Di repository GitHub buka **Settings → Pages**, lalu atur:
   - Source: **Deploy from a branch**
   - Branch: **main / (root)**
   - **Enforce HTTPS** dicentang
8. Tunggu 1–2 menit. Aplikasi tampil di `https://USERNAME.github.io/kesh/`.

## Tahap 4 — Pemakaian pertama

1. Buka alamat aplikasi di **Chrome Android** atau Chrome laptop.
2. Masuk dengan **username `owner`, PIN `123456`**. Lalu segera buka **Akun → Ganti PIN**.
3. Buka **Akun → Identitas usaha** untuk mengisi nama usaha dan alamat, unggah logo, lalu simpan.
4. Buka **Akun → Pengguna → Tambah karyawan** untuk membuat akun kasir (username + PIN 6 digit).
5. Buka **Akun → Printer struk → Cari printer**:
   - Nyalakan printer thermal Bluetooth (58/80 mm, ESC/POS) lalu pilih di daftar.
   - Tekan **Tes cetak**.
6. **Instal aplikasi:**
   - Android/laptop: tombol **Instal aplikasi** di halaman login/Akun, atau menu ⋮ → **Instal aplikasi**.
   - iPhone/iPad: buka di Safari → **Bagikan** → **Tambahkan ke Layar Utama**.
7. Login pertama di setiap HP/tablet **wajib online**. Setelah itu aplikasi tetap bisa dipakai offline hingga 7 hari.

## Cara memperbarui

**Server (`Kode.gs`):** tempel kode baru, lalu **Terapkan → Kelola penerapan → ✏️ Edit → Versi: Versi baru → Terapkan**. Jangan membuat "Penerapan baru", karena URL akan berubah.

**Aplikasi (frontend):**

1. Ganti angka versi di tiga tempat, misalnya `1.0.0` → `1.0.1`:
   - semua `?v=1.0.0` di `index.html` dan `sw.js`
   - `VERSION` di `sw.js`
   - `APP_VERSION` di `js/config.js`
2. Jalankan:

   ```powershell
   git add .
   git commit -m "Perbarui Kesh 1.0.1"
   git push
   ```
3. HP kasir akan menampilkan **"Versi baru tersedia → Muat ulang"**.

## Mengatasi masalah

| Gejala | Penyebab & solusi |
| --- | --- |
| "Server membalas HTTP … (bukan JSON)" | URL di `js/config.js` salah, atau akses Web App bukan **Siapa saja**. |
| Login: "URL server belum diisi" | `GAS_URL` masih berisi `GANTI_DENGAN…`. |
| Halaman 404 di GitHub Pages | `index.html` tidak berada di root repository. Push ulang dari folder `kesh-app`. |
| Tombol "Cari printer" tidak bereaksi | Bluetooth browser hanya ada di Chrome Android/laptop. Pilih metode **RawBT** atau **Dialog cetak browser** di Akun. |
| Status "Offline · N transaksi menunggu" | Normal saat tanpa internet. Data terkirim otomatis begitu online, atau tekan chip status untuk mengirim sekarang. |
| "N gagal" di Riwayat | Baca pesannya, lalu tekan **Coba lagi**. Data tidak hilang selama belum dihapus. |
| Tampilan tidak berubah setelah update | Naikkan angka versi (lihat di atas) lalu push lagi. |
| Email ringkasan tidak datang | Periksa folder Spam. Trigger berjalan pukul 21.00 sesuai zona waktu proyek. |

## Hal penting yang perlu diketahui

- **Jangan hapus data browser atau mencopot aplikasi** selama masih ada transaksi menunggu. Gunakan **Akun → Cadangkan antrean** bila HP akan direset.
- **Logout ditahan** selama masih ada transaksi yang belum terkirim.
- **HPP** dihitung server saat transaksi **masuk ke server**, biasanya beberapa detik setelah transaksi. Untuk transaksi yang lama tertahan offline, HPP memakai resep yang berlaku saat data terkirim. Setelah tersimpan, HPP tidak berubah lagi walau resep diubah.
- **Ikon aplikasi** adalah ikon Kesh. Logo usaha yang diunggah tampil di dalam aplikasi, struk, dan laporan.
- **iPhone tidak mendukung Web Bluetooth**, jadi gunakan Android untuk mencetak langsung ke printer Bluetooth.
- **Cek kecepatan:** ketik `Perf.table()` di Console Chrome untuk melihat waktu tiap panggilan server.
