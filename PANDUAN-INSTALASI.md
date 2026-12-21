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

## Toko online — pembeli memesan lewat link

Pembeli membuka **`https://USERNAME.github.io/NAMA-REPO/toko.html`**. Link ini ada di **Akun → Toko online** dan di menu **Pesanan → Link toko**. Pembeli tidak perlu login.

**Siapkan sekali (Owner): Akun → Toko online**

1. **Jam buka.** Isi jam buka toko.
2. **Pengantaran.** Nyalakan bila toko melayani antar, lalu isi area antar dan info ongkir.
   - **Gratis ongkir sampai jarak (km).** Contoh: isi `2` agar pembeli yang titik lokasinya paling jauh 2 km dari toko otomatis mendapat gratis ongkir. Jarak dihitung garis lurus dari titik toko ke titik pembeli.
   - **Minimal belanja** untuk gratis ongkir boleh dikosongkan.
   - Fitur ini butuh **lokasi toko** (langkah 4) dan pembeli yang menandai titik lokasinya.
3. **Cara bayar.** Pilih yang diterima: bayar di tempat, transfer/QRIS, atau keduanya. Untuk transfer, isi nomor rekening dan unggah gambar QRIS. Gambar QRIS langsung tersimpan begitu selesai diunggah (muncul pesan *Gambar QRIS tersimpan ✓*). Pembeli yang halamannya sedang terbuka melihat QRIS baru paling lambat 1 menit kemudian, atau saat mereka membuka halaman isi data.
4. **Lokasi toko di Google Maps:**
   1. Buka Google Maps.
   2. Tekan lama titik toko.
   3. Pilih **Bagikan → Salin link**.
   4. Tempel link itu di kolom lokasi. Peta otomatis tampil di halaman toko.
5. **Kelola Menu.** Di setiap produk, isi **Keterangan singkat** dan pastikan ada **foto**. Foto tampil besar di halaman toko. Matikan **Tampilkan di toko online** untuk produk atau **topping** yang hanya dijual di toko. Topping yang disembunyikan tetap bisa dipilih di kasir.
6. Tekan **Simpan toko online**.
7. **QR code toko.** Tekan **QR code** (di Akun → Toko online atau Pesanan → Link toko). Dari sana Anda bisa **Unduh PNG**, **Bagikan** ke WhatsApp, atau **Cetak** (ukuran A5) untuk ditempel di meja kasir.

**Titik lokasi pembeli.** Saat memilih *Diantar*, pembeli menekan **Tandai titik lokasi di peta**.
1. Peta terbuka di lokasi HP pembeli. Ada tombol **Satelit** untuk melihat atap rumah.
2. Pembeli menggeser peta sampai pin merah tepat di rumahnya.
3. Pembeli menekan **Pakai titik ini**.

Di Kesh, pesanan itu menampilkan jarak dari toko dan tombol **Buka titik lokasi di Maps** untuk kurir. Peta butuh internet. Bila peta tidak muncul, pembeli tetap bisa menulis alamat saja.

**Nada dering pesanan (Owner).** Buka **Pesanan → Nada → Ubah**.
- Pilih nada: Ding-dong, Kaching kasir, Dering telepon, Alarm nyaring, Marimba, atau Bip bip. Tekan ▶ untuk mendengar.
- Pilih ulangan: sekali, 3 kali, atau **terus sampai pesanan dibuka** (berbunyi tiap 12 detik, paling lama 10 menit).
- Pilihan ini berlaku di semua HP kasir.
- Agar nyaring: besarkan **volume media** HP, matikan mode senyap, dan biarkan Kesh tetap terbuka (boleh di latar belakang).

**Notifikasi saat Kesh/Chrome di latar belakang (Web Push).** Mulai v1.12, server mengirim notifikasi langsung ke HP. HP tetap berbunyi walau Kesh atau toko online tidak sedang dibuka, Chrome di latar belakang, atau layar mati.
- **HP kasir:** buka **Pesanan → Nyalakan** sekali di setiap HP. Bila sudah aktif, muncul label *Notif latar belakang aktif*.
- **Pembeli:** cukup menekan **Nyalakan** di halaman *Pesanan saya*. Biasanya izin juga diminta otomatis setelah pesanan terkirim.
- Saat aplikasi terbuka, yang berbunyi adalah nada pilihan Anda. Saat di latar belakang, yang berbunyi adalah **nada notifikasi Chrome** di HP. Atur nadanya di **Setelan HP → Aplikasi → Chrome → Notifikasi**.
- Agar tidak terlambat:
  - Izinkan notifikasi Chrome.
  - Matikan **mode hemat baterai** untuk Chrome (Setelan → Aplikasi → Chrome → Baterai → *Tidak dibatasi*).
  - Jangan aktifkan mode Jangan Ganggu.
- Notifikasi latar belakang tidak berjalan di **mode Samaran (incognito)**. Di iPhone, notifikasi latar belakang hanya berjalan bila Kesh dipasang ke Layar Utama (iOS 16.4 ke atas).

**Notifikasi untuk pembeli.** Halaman toko memantau pesanan yang masih berjalan. Saat pesanan **disiapkan**, **diantar/siap diambil**, **selesai**, atau pembayaran **diterima**, HP pembeli berbunyi dan muncul pemberitahuan.
- Pembeli menekan **Nyalakan** di halaman *Pesanan saya* agar notifikasi juga muncul di bilah HP.
- Notifikasi bekerja selama halaman toko masih terbuka di browser (boleh di latar belakang).
- Angka kecil di tombol **Pesanan saya** hanya menghitung pesanan yang masih berjalan, dan hilang setelah pesanan selesai.

**Alur pesanan**

| Langkah | Pembeli (toko.html) | Kasir (Kesh → Pesanan) |
| --- | --- | --- |
| 1 | Memilih menu, lalu mengisi nama dan nomor WA. Memilih ambil atau diantar, lalu cara bayar. | HP berbunyi. Angka merah muncul di menu **Pesanan**. |
| 2 | Status: *Menunggu konfirmasi toko* | Tekan **Terima pesanan**. Bila diantar, isi ongkirnya. Lalu tekan **Kabari via WA**. |
| 3 | Status: *Sedang disiapkan* (ongkir tampil). Pembeli transfer lalu mengirim bukti. | Cetak **Catatan dapur**. Bukti bayar bisa dilihat, lalu tekan **Tandai lunas**. |
| 4 | Status: *Siap diambil / Sedang diantar* | Tekan **Siap diambil / Siap diantar**. |
| 5 | Status: *Selesai* | Tekan **Terima pembayaran**. Pesanan menjadi transaksi biasa: masuk Riwayat dan Laporan, HPP dihitung otomatis. Ongkir tidak dihitung sebagai omzet. |

Tekan **Nyalakan** di halaman Pesanan agar HP kasir menampilkan notifikasi. Aplikasi Kesh perlu tetap terbuka (boleh di latar belakang) agar notifikasi muncul.

**Atas nama pembeli:** setiap transaksi di kasir punya kolom **Atas nama**. Bila dikosongkan, Kesh otomatis menulis **Pembeli 1, Pembeli 2, …** sesuai urutan pembeli hari itu. Nama ini tercetak di struk dan Catatan Dapur.

## Biaya bulanan (gaji, sewa, listrik) di HPP

Buka **HPP → Biaya → Biaya bulanan**.

1. Tekan **Tambah**, lalu isi nama biaya dan nominal per bulan. Contoh: *Gaji karyawan Rp3.000.000*, *Sewa tempat Rp1.500.000*.
2. Pilih cara membagi:
   - **Otomatis.** Kesh memakai rata-rata pcs terjual 30 hari terakhir. Angka ini diperbarui sekali sehari dan baru aktif setelah ada 7 hari penjualan.
   - **Isi sendiri.** Isi perkiraan pcs terjual per bulan, lalu tekan **Simpan**.
3. Kesh menghitung **tambahan HPP per pcs** = total biaya bulanan ÷ pcs per bulan. Contoh: Rp4.500.000 ÷ 3.000 pcs = Rp1.500 per pcs.

Tambahan ini otomatis masuk ke HPP semua produk dan varian, Kalkulator HPP, dan laba di Laporan untuk transaksi berikutnya. Donat di dalam box dihitung per biji, jadi box isi 6 mendapat 6 × Rp1.500. Transaksi lama tidak berubah.

Selama penjualan belum 7 hari, mode **Otomatis** memakai angka yang diisi sendiri.

## Format struk & Catatan Dapur

Owner bisa mengatur tampilan struk di **Akun → Format struk → Atur format struk**:

- **Ukuran huruf:** nama toko, info toko, isi struk, dan baris TOTAL (kecil / normal / tinggi / besar).
- **Bagian yang dicetak:** logo, alamat, WA, kasir, nama pembeli, rincian topping, kembalian, dan lainnya.
- **Tata letak:** rata kepala, jenis garis pemisah, item 1 atau 2 baris, ukuran logo, teks tambahan di atas/bawah.
- **Kertas:** jarak kosong di akhir struk, jumlah rangkap (1–3), potong otomatis.

Tab **Catatan dapur** punya pengaturan sendiri. Pratinjau di sebelah kanan (di HP: di atas) berubah langsung. Tekan **Tes cetak** untuk mencoba tanpa menyimpan, lalu **Simpan**. Format berlaku di semua HP kasir. Ukuran **kecil** memakai huruf Font B printer; beberapa printer murah tidak mendukungnya dan mencetak ukuran normal.

## Aplikasi Android (APK) + notifikasi Firebase

Kesh bisa dipasang sebagai aplikasi Android yang berbunyi saat ada pesanan online walau aplikasi tertutup. Langkah lengkapnya ada di **PANDUAN-APK-FIREBASE.md**.

## Cara memperbarui

**Server (`Kode.gs`):** tempel kode baru, lalu **Terapkan → Kelola penerapan → ✏️ Edit → Versi: Versi baru → Terapkan**. Jangan membuat "Penerapan baru", karena URL akan berubah.

> **Khusus update ke v1.1.0:** setelah menempel kode, pilih fungsi **`perbaruiIzin`** di bilah atas editor lalu tekan **Jalankan**. Izinkan akses yang diminta: Kesh perlu membaca link Google Maps. Langkah ini cukup sekali.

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
| Halaman toko: "Alamat server belum diatur" | `GAS_URL` di `js/config.js` kosong. Isi lalu push. |
| Peta tidak muncul di halaman toko | Tempel ulang link Google Maps, atau isi koordinat langsung (mis. `0.5021, 117.5512`) di Akun → Toko online. |
| Pesanan online tidak berbunyi | Buka menu Pesanan → **Nyalakan** notifikasi. Pastikan aplikasi Kesh tetap terbuka. |
| Server menolak dengan pesan izin/otorisasi | Jalankan fungsi `perbaruiIzin` sekali di editor Apps Script (lihat bagian Cara memperbarui). |
| Email ringkasan tidak datang | Periksa folder Spam. Trigger berjalan pukul 21.00 sesuai zona waktu proyek. |

## Hal penting yang perlu diketahui

- **Jangan hapus data browser atau mencopot aplikasi** selama masih ada transaksi menunggu. Gunakan **Akun → Cadangkan antrean** bila HP akan direset.
- **Logout ditahan** selama masih ada transaksi yang belum terkirim.
- **HPP** dihitung server saat transaksi **masuk ke server**, biasanya beberapa detik setelah transaksi. Untuk transaksi yang lama tertahan offline, HPP memakai resep yang berlaku saat data terkirim. Setelah tersimpan, HPP tidak berubah lagi walau resep diubah.
- **Ikon aplikasi** adalah ikon Kesh. Logo usaha yang diunggah tampil di dalam aplikasi, struk, dan laporan.
- **iPhone tidak mendukung Web Bluetooth**, jadi gunakan Android untuk mencetak langsung ke printer Bluetooth.
- **Cek kecepatan:** ketik `Perf.table()` di Console Chrome untuk melihat waktu tiap panggilan server.


## Login lambat atau gagal padahal online

- **Penyebab umum.** Server Apps Script "tidur" bila lama tidak dipakai, sehingga permintaan pertama perlu beberapa detik untuk bangun. Mulai v1.12.1, trigger 5 menit (`flushLogs`) menjaga data menu dan owner selalu siap di cache, jadi login hanya membaca 2 sheet.
- **Pastikan trigger aktif.** Buka Apps Script → **Pemicu (ikon jam)**. Harus ada `flushLogs` (tiap 5 menit). Bila tidak ada, jalankan fungsi `setupKesh` **hanya** pada pemasangan baru, atau tambahkan trigger `flushLogs` secara manual: *Time-driven → Minutes timer → Every 5 minutes*.
- **Lihat penyebab pastinya.** Buka Apps Script → **Eksekusi**. Cari baris `doPost` yang gagal atau berdurasi lama, lalu klik untuk melihat pesan errornya. Sheet *Log_Aktivitas* juga mencatat `SLOW` untuk permintaan yang lebih dari beberapa detik.
- **Pesan di layar login** kini menyebut penyebab sebenarnya (mis. *Server terlalu lama merespons* atau *Server membalas HTTP …*), tidak lagi selalu "Login offline kedaluwarsa".
