# Panduan Aplikasi Android Kesh + Notifikasi Firebase

Panduan ini untuk pemula. Ikuti langkahnya berurutan, satu per satu. Tidak perlu Android Studio. Tidak perlu mengetik kode.

## Apa yang Anda dapatkan

- **Kesh menjadi aplikasi Android (APK).** Ikonnya ada di layar HP, terbuka seperti aplikasi biasa.
- **HP kasir berbunyi saat ada pesanan online baru atau bukti bayar masuk.** Bunyinya tetap keluar walau Kesh tertutup, layar mati, atau HP terkunci.
- **Nada dering dari HP.** Awalnya memakai nada dering bawaan HP; bisa diganti dengan nada dering/notifikasi/alarm lain yang ada di HP.
- **Bisa tetap berbunyi walau HP mode senyap/getar.** Bunyi memakai volume alarm HP.
- **Bisa berbunyi terus sampai notifikasi diketuk.** Atur di halaman **Pesanan → Ulangi bunyi → Terus sampai pesanan dibuka**.
- **Tampilan ikut terbarui sendiri.** Setiap kali Anda memperbarui Kesh seperti biasa (git push), aplikasi di HP mengambil versi baru tanpa perlu memasang APK lagi.

Kesh versi web (Chrome) tetap jalan seperti biasa. Pembeli tetap memesan lewat link toko di browser.

## Istilah yang dipakai

| Istilah | Artinya |
|---|---|
| **APK** | Berkas pemasang aplikasi Android. |
| **Firebase** | Layanan gratis dari Google untuk mengirim notifikasi ke HP. Kesh memakai bagian **Cloud Messaging** saja (gratis, tanpa kartu kredit). |
| **google-services.json** | Berkas "kartu identitas" aplikasi Kesh di Firebase. Dipasang ke dalam APK. |
| **Kunci akun layanan** | Berkas `.json` kedua dari Firebase. Dipasang di server Kesh (Apps Script) supaya server boleh mengirim notifikasi. Bersifat rahasia. |
| **Secret GitHub** | Tempat menyimpan data rahasia di GitHub. GitHub memakainya saat membuat APK, tanpa menampilkannya ke publik. |
| **GitHub Actions** | "Pabrik" otomatis di GitHub yang membuat APK untuk Anda (±10 menit). |

## Yang perlu disiapkan

- Laptop/PC (disarankan; langkah Firebase & GitHub lebih mudah di layar lebar).
- Akun Google yang sama dengan pemilik Apps Script Kesh.
- Akun GitHub dan repo Kesh yang sudah dipakai selama ini (contoh di panduan: `USERNAME/kesh`).
- Berkas dari Claude:
  - `Kode.gs` (server baru)
  - `kesh-app.zip` (tampilan baru, sudah berisi bahan APK)
  - `RAHASIA-kunci-APK-kesh.txt` dan `kunci-kesh.p12` (kunci tanda tangan APK)
- HP Android kasir (Android 7 ke atas, ada Layanan Google Play).

> 🔒 **Simpan `RAHASIA-kunci-APK-kesh.txt` dan `kunci-kesh.p12` di 2 tempat aman** (mis. Google Drive pribadi + flashdisk). Jangan dimasukkan ke folder repo dan jangan dibagikan. Kalau hilang, APK baru tidak bisa dipasang di atas APK lama.

**Nama paket aplikasi Kesh: `id.terasvisena.kesh`**. Nama ini dipakai di Langkah 2. Ketik persis sama, huruf kecil semua.

---

## Peta langkah

| No | Langkah | Waktu |
|---|---|---|
| 1 | Perbarui server Apps Script | 5 menit |
| 2 | Buat proyek Firebase & unduh `google-services.json` | 10 menit |
| 3 | Isi 4 secret di GitHub | 10 menit |
| 4 | Pasang kunci server Firebase di Kesh | 5 menit |
| 5 | Kirim kode ke GitHub → APK dibuat otomatis | 15 menit |
| 6 | Pasang APK di HP kasir | 5 menit |
| 7 | Atur HP: izin, nada, baterai | 5 menit |
| 8 | Tes | 2 menit |

---

## Langkah 1 — Perbarui server Apps Script

1. Buka proyek Apps Script Kesh.
2. Buka berkas **Kode.gs**. Tekan **Ctrl+A** (pilih semua), lalu **Delete**.
3. Buka `Kode.gs` dari Claude, salin semua isinya, tempel ke editor. Tekan **💾 Simpan**.
4. Klik **Terapkan → Kelola penerapan → ✏️ Edit**.
5. Di kolom **Versi**, pilih **Versi baru**. Klik **Terapkan**.

> ⚠️ Jangan memilih "Penerapan baru". Alamat server (URL) akan berubah dan Kesh tidak tersambung.

6. Di bilah atas editor, pilih fungsi **`perbaruiIzin`** → klik **▶ Jalankan** → **Tinjau izin** → pilih akun Anda → **Lanjutan** → **Buka Kesh (tidak aman)** → **Izinkan**. Ini memberi izin server untuk menghubungi Firebase. Cukup sekali.

---

## Langkah 2 — Buat proyek Firebase & unduh google-services.json

### 2a. Buat proyek

1. Buka **https://console.firebase.google.com** dan masuk dengan akun Google Anda.
2. Klik **Buat proyek** (atau **Create a project** / **Get started**).
3. Isi nama proyek, misalnya `kesh-teras-visena`. Centang persetujuan, klik **Lanjutkan**.
4. Bila ditanya **Google Analytics**, matikan saja (tidak diperlukan). Klik **Buat proyek**.
5. Tunggu sampai muncul **"Proyek baru Anda sudah siap"**, lalu klik **Lanjutkan**.

### 2b. Daftarkan aplikasi Android

1. Di halaman depan proyek, klik ikon **Android** (robot hijau). Bila tidak terlihat, klik **+ Tambahkan aplikasi** lalu pilih **Android**.
2. Kolom **Nama paket Android**: ketik **`id.terasvisena.kesh`**.
3. Kolom **Nama panggilan aplikasi**: `Kesh` (bebas).
4. Kolom **SHA-1**: kosongkan.
5. Klik **Daftarkan aplikasi**.
6. Klik **Download google-services.json**. Berkas tersimpan di folder Unduhan.
7. Klik **Berikutnya** sampai selesai, lalu **Lanjutkan ke konsol**. Langkah "tambahkan SDK" di layar itu **lewati saja**, karena sudah diurus Kesh.

### 2c. Pastikan Cloud Messaging aktif

1. Klik ikon **⚙️ (roda gigi)** di kiri atas → **Setelan project**.
2. Buka tab **Cloud Messaging**.
3. Lihat baris **Firebase Cloud Messaging API (V1)**. Harus tertulis **Diaktifkan / Enabled** dengan tanda centang hijau.
   - Proyek baru biasanya sudah aktif.
   - Bila tertulis **Dinonaktifkan**, klik **⋮** di baris itu → **Kelola API di Google Cloud Console** → klik **Aktifkan**.

> Abaikan "Cloud Messaging API (Legacy)". Kesh memakai versi V1.

---

## Langkah 3 — Isi 4 secret di GitHub

1. Buka repo Kesh di GitHub, misalnya `https://github.com/USERNAME/kesh`.
2. Klik **Settings** (tab paling kanan) → menu kiri **Secrets and variables → Actions**.
3. Klik **New repository secret**. Isi **Name** dan **Secret**, lalu klik **Add secret**.
4. Ulangi sampai keempat secret di bawah ini terisi.

| Name (ketik persis) | Secret (isi dengan) |
|---|---|
| `APK_KUNCI_ALIAS` | Lihat berkas `RAHASIA-kunci-APK-kesh.txt` |
| `APK_KUNCI_SANDI` | Lihat berkas `RAHASIA-kunci-APK-kesh.txt` |
| `APK_KUNCI_BASE64` | Baris panjang di `RAHASIA-kunci-APK-kesh.txt`. Salin **seluruhnya**, tanpa spasi tambahan |
| `FIREBASE_JSON` | **Seluruh isi** berkas `google-services.json` dari Langkah 2b |

**Cara menyalin isi google-services.json:**

1. Klik kanan berkas → **Buka dengan → Notepad**.
2. Tekan **Ctrl+A**, lalu **Ctrl+C**.
3. Tempel di kolom **Secret**. Isinya harus dimulai dengan `{` dan diakhiri `}`.

> Secret yang sudah disimpan tidak bisa dilihat lagi, hanya bisa diganti (**Update**). Ini normal.

---

## Langkah 4 — Pasang kunci server Firebase di Kesh

Kunci ini membuat server Kesh boleh mengirim notifikasi ke HP kasir.

### 4a. Unduh kunci akun layanan

1. Di Firebase: **⚙️ → Setelan project → tab Akun layanan** (Service accounts).
2. Pada bagian **Firebase Admin SDK**, klik **Buat kunci pribadi baru** (Generate new private key).
3. Klik **Buat kunci**. Sebuah berkas `.json` terunduh (namanya panjang, mis. `kesh-teras-visena-firebase-adminsdk-xxxx.json`).

> 🔒 Berkas ini rahasia. Jangan dikirim ke siapa pun dan jangan diunggah ke GitHub.

### 4b. Pasang di Kesh

1. Buka Kesh sebagai **Owner**. Boleh dari Chrome di laptop/HP, atau dari aplikasi Android nanti.
2. Buka **Akun** (menu **Lainnya → Akun**), gulir ke kartu **Notifikasi Android (Firebase)**.
3. Ketuk **Pilih berkas .json**, lalu pilih berkas dari Langkah 4a.
   - Cara lain: buka berkasnya dengan Notepad, salin semua, lalu tempel ke kotak.
4. Ketuk **Simpan kunci**. Kesh memeriksa kunci ke Google.
5. Berhasil bila muncul **"Kunci Firebase tersimpan & valid ✓"** dan label **Kunci terpasang**.

**Jika muncul pesan:**

| Pesan | Artinya & solusi |
|---|---|
| "Itu berkas google-services.json…" | Berkasnya tertukar. Di sini yang dipakai berkas kunci dari **Langkah 4a**, bukan google-services.json. |
| "Isi bukan JSON yang utuh" | Ada bagian yang tidak tersalin. Pakai tombol **Pilih berkas .json** saja. |
| "Kunci Firebase ditolak Google…" | Kunci sudah dihapus di Firebase atau salah proyek. Buat kunci baru (Langkah 4a) lalu pasang lagi. |

---

## Langkah 5 — Kirim kode ke GitHub (APK dibuat otomatis)

1. Ekstrak `kesh-app.zip`, lalu timpa isi folder repo Kesh di komputer Anda dengan isi ZIP.
   - Isi ZIP sudah termasuk folder tersembunyi **`.github`** dan folder **`_android`**. Pastikan keduanya ikut tersalin.
   - Di Windows, folder `.github` mungkin tersembunyi. Aktifkan **File Explorer → Tampilan → Item tersembunyi**.
2. Buka PowerShell/Terminal di folder repo itu (folder yang berisi `index.html`), lalu jalankan:

   ```
   git add .
   git commit -m "Kesh 1.13.0 - aplikasi Android + notifikasi Firebase"
   git push
   ```

3. Buka repo di GitHub → tab **Actions**. Akan terlihat **Bangun APK Kesh** sedang berjalan (lingkaran kuning).
4. Tunggu ±10–15 menit sampai menjadi **centang hijau ✅**.
   - Bila tidak berjalan sendiri: klik **Bangun APK Kesh** → **Run workflow** → **Run workflow**.
5. Buka halaman **Releases** di repo (kolom kanan halaman depan repo). Di sana ada **Kesh.apk**.

**Link unduhan tetap** (selalu versi terbaru — simpan & bagikan ke kasir):

```
https://github.com/USERNAME/kesh/releases/latest/download/Kesh.apk
```

Ganti `USERNAME` dengan username GitHub Anda. Bila nama repo bukan `kesh`, ganti juga.

---

## Langkah 6 — Pasang APK di HP kasir

1. Di HP kasir, buka link unduhan di atas dengan Chrome. Unduh **Kesh.apk**.
2. Buka berkas yang terunduh (dari notifikasi unduhan atau aplikasi **File**).
3. Bila muncul **"Instal aplikasi tidak dikenal"**: ketuk **Setelan** → nyalakan **Izinkan dari sumber ini** → kembali → **Instal**.
4. Bila muncul peringatan **Play Protect** ("Aplikasi tidak dikenal"): ketuk **Detail lainnya → Tetap instal**.
   - Ini wajar untuk aplikasi buatan sendiri yang tidak lewat Play Store.
5. Buka **Kesh** dari layar HP. Masuk dengan username & PIN seperti biasa.

> Bila HP ini sebelumnya memakai Kesh di Chrome dengan notifikasi aktif, matikan notifikasi Chrome untuk Kesh agar tidak berbunyi dua kali. Caranya: Chrome → **⋮ → Setelan → Setelan situs → Notifikasi** → pilih alamat Kesh → **Blokir**.

---

## Langkah 7 — Atur HP (sekali saja per HP)

1. Di aplikasi Kesh, buka **Pesanan**. Ketuk **Ganti nada** (atau **Atur** pada kotak kuning).
2. Semua baris berikut harus bertanda ✓:

| Baris | Bila belum ✓ |
|---|---|
| Firebase di aplikasi | Secret `FIREBASE_JSON` belum diisi saat APK dibuat. Isi (Langkah 3), jalankan ulang Actions (Langkah 5 no. 4), pasang APK baru. |
| Izin notifikasi | Ketuk **Izinkan** → **Izinkan**. |
| Kanal "Pesanan baru" | Ketuk **Buka** → nyalakan kategori **Pesanan baru**. |
| Terdaftar di server Kesh | Pastikan online, ketuk **Daftarkan**. |
| Kunci Firebase di server | Owner belum menyelesaikan **Langkah 4**. |
| Bebas dari hemat baterai | Ketuk **Atur** → **Izinkan**. |

3. **Nada dering pesanan:** awalnya **Nada dering bawaan HP**. Untuk mengganti, ketuk **Ganti nada…**, pilih nada dering/notifikasi/alarm yang ada di HP, lalu ketuk **OK**. Setiap HP kasir boleh memilih nadanya sendiri.
4. **Tetap berbunyi walau HP mode senyap/getar** — biarkan tercentang agar kasir tidak melewatkan pesanan. Bunyi memakai **volume alarm**, jadi pastikan volume alarm HP tidak nol.
5. **Pengaturan merek HP** (penting agar tidak telat saat layar mati). Kotak paling bawah menampilkan petunjuk sesuai merek HP Anda. Ringkasnya:

| Merek | Yang dinyalakan |
|---|---|
| Xiaomi / Redmi / POCO | Setelan → Aplikasi → Kelola aplikasi → Kesh → **Mulai otomatis: ON**, **Penghemat baterai: Tanpa batasan** |
| OPPO / realme | Setelan → Aplikasi → Kesh → Penggunaan baterai → izinkan **aktivitas latar belakang** & **mulai otomatis** |
| vivo / iQOO | Setelan → Baterai → **Konsumsi daya latar belakang tinggi** → Kesh ON; Aplikasi → Kesh → **Mulai otomatis** |
| Samsung | Setelan → Aplikasi → Kesh → Baterai → **Tidak dibatasi** |
| Lainnya | Setelan → Aplikasi → Kesh → Baterai → **Tidak dibatasi** |

**Untuk Owner — cara mengulang bunyi (berlaku di semua HP kasir):** Pesanan → **Ulangi bunyi**:

- **Sekali**, atau **3 kali**: bunyi satu putaran.
- **Terus sampai pesanan dibuka**: berdering terus sampai notifikasi diketuk atau digeser.

Lalu ketuk **Simpan**.

---

## Langkah 8 — Tes

1. Di **Pesanan → Ganti nada**, ketuk **Tes sekarang**. HP harus langsung berbunyi. Geser notifikasinya untuk menghentikan bunyi.
2. Ketuk **Tes dari server**, lalu **segera kunci layar HP**. Dalam ±10 detik HP harus berbunyi.
   - Ini tes yang paling penting: berarti jalur Apps Script → Firebase → HP sudah benar.
3. Tes sungguhan: buka link toko dari HP lain, buat 1 pesanan percobaan. Tutup Kesh di HP kasir dan matikan layarnya. HP kasir harus berbunyi.

**Selesai! 🎉**

---

## Suara narasi (membacakan pesanan)

Setelah nada berbunyi, HP bisa membacakan pesanan, misalnya: *"Pesanan baru dari Budi, diambil. Total dua puluh ribu rupiah."* Ini juga jalan saat Kesh tertutup.

**Owner mengatur (berlaku di semua HP):** Pesanan → **Bunyi & suara** (di Chrome: tombol **Ubah**) → nyalakan **Suara narasi** → centang yang ingin dibacakan:

- Nama pemesan
- Ambil / diantar
- Rincian pesanan (mis. "1 Donat Box isi 6, 2 Roti Keju")
- Total harga
- Cara bayar

Ketuk **Dengar contoh**, lalu **Simpan**.

**Di masing-masing HP:** Pesanan → **Ganti nada** → bagian **Suara narasi**. Di sana bisa mematikan suara khusus untuk HP itu, dan ada tombol **Tes suara**. Bila tertulis *"Data suara Bahasa Indonesia belum ada"*, ketuk **Tes suara**. HP membuka halaman pemasangan suara Google: pilih **Bahasa Indonesia**, unduh (±10–30 MB), lalu tes lagi.

Catatan:
- Urutannya: **nada dering HP → suara** (jeda kurang dari 1 detik). Nada HP yang panjang dipotong ±3,5 detik supaya suara cepat terdengar.
- Bila nada pilihan gagal diputar, Kesh memakai nada notifikasi bawaan HP, lalu nada Kesh, supaya selalu ada bunyi.
- Tombol **Tes** di halaman Pesanan membunyikan persis seperti pesanan masuk: nada lalu suara, sesuai pilihan Ulangi bunyi.
- Ulangi bunyi **3 kali** = nada + suara diulang 3 kali.
- **Terus sampai dibuka** = nada terus berbunyi dan suara dibacakan sekali.
- Suara memakai volume alarm bila **Tetap berbunyi walau senyap** dicentang.
- Di Kesh versi Chrome, suara hanya terdengar saat Kesh sedang terbuka.

## Pemakaian sehari-hari

- Kesh boleh ditutup. Saat pesanan masuk, HP berbunyi dan muncul notifikasi **🔔 Pesanan online baru**.
- Ketuk notifikasi → Kesh terbuka langsung di halaman **Pesanan**, bunyi berhenti.
- Saat Kesh sedang terbuka di layar pun, pesanan baru tetap dibunyikan dengan nada HP lewat notifikasi.
- **Mencetak struk:** Bluetooth langsung hanya ada di Chrome. Di aplikasi Android pakai metode **RawBT** (Akun → Printer struk → Metode cetak → Aplikasi RawBT) atau **Dialog cetak**.
- **Unduh laporan Excel/PDF, QR toko, cadangan:** otomatis tersimpan di folder **Download/Kesh** di HP.
- **Bagikan** (link toko, QR) memakai menu Bagikan Android, jadi bisa langsung ke WhatsApp.

## Cara memperbarui nanti

| Yang berubah | Yang dilakukan | Di HP kasir |
|---|---|---|
| Tampilan / fitur Kesh (biasa) | Seperti biasa: `git add .` → `git commit` → `git push` (versi sudah dinaikkan oleh Claude) | Terbarui sendiri saat Kesh dibuka, lalu dipakai saat Kesh ditinggalkan |
| Server (`Kode.gs`) | Seperti biasa: Kelola penerapan → Edit → Versi baru | — |
| Bagian Android (`_android/…`) | Cukup `git push`. APK baru dibuat otomatis | Unduh & pasang **Kesh.apk** dari link yang sama, di atas yang lama. Data tidak hilang |
| Ganti proyek Firebase | Ganti secret `FIREBASE_JSON` → jalankan Actions → pasang APK baru; pasang kunci baru di Akun (Langkah 4) | Pasang APK baru |

> Jangan mengubah nama paket `id.terasvisena.kesh` dan jangan membuat kunci tanda tangan baru. Keduanya harus tetap sama selamanya.

---

## Mengatasi masalah

| Masalah | Penyebab & solusi |
|---|---|
| Actions merah ❌ di langkah **Periksa kunci tanda tangan** | Secret `APK_KUNCI_*` belum diisi atau namanya salah ketik. Periksa Langkah 3, lalu **Re-run jobs**. |
| Actions merah ❌ dengan tulisan **FIREBASE_JSON bukan JSON yang utuh** | Isi secret terpotong. Salin ulang seluruh isi google-services.json (Langkah 3). |
| Actions merah ❌ dengan tulisan **google-services.json bukan untuk paket id.terasvisena.kesh** atau **No matching client found** | Nama paket di Firebase salah ketik. Di Firebase tambahkan aplikasi Android baru dengan nama paket `id.terasvisena.kesh`, unduh ulang google-services.json, ganti secret `FIREBASE_JSON`. |
| Actions merah ❌ di langkah **Terbitkan di Releases** (403) | Repo → Settings → Actions → General → **Workflow permissions** → pilih **Read and write permissions** → Save → Re-run. |
| "Aplikasi tidak terpasang" saat memperbarui APK | APK baru ditandatangani kunci berbeda. Pastikan secret `APK_KUNCI_*` masih dari berkas RAHASIA yang sama. |
| **Tes sekarang** bunyi, **Tes dari server** tidak | Lihat pesan merahnya. "Kunci Firebase belum dipasang" → Langkah 4. "Proyek Firebase berbeda" → kunci server & google-services.json harus dari **proyek Firebase yang sama**. |
| Notifikasi muncul tapi tanpa suara | Volume alarm/notifikasi HP nol, atau mode Jangan Ganggu aktif. Nyalakan **Tetap berbunyi walau senyap** dan besarkan **volume alarm**. |
| Bunyi telat/baru muncul saat layar dinyalakan | Pengaturan baterai & mulai otomatis (Langkah 7 no. 5). |
| Ingin nada lain | Pesanan → **Ganti nada** → **Ganti nada…** → pilih nada di HP → OK. |
| HP berbunyi dua kali | HP itu juga menerima notifikasi dari Kesh di Chrome. Blokir notifikasi Chrome untuk Kesh (Langkah 6). |
| Link toko/QR di aplikasi berisi `localhost` | Buka Kesh dalam keadaan online sekali agar alamat situs terbaca. |

## Hal penting

- **Biaya:** Firebase Cloud Messaging gratis. Tidak perlu memasukkan kartu kredit.
- **iPhone:** APK hanya untuk Android. Di iPhone tetap pakai Kesh lewat Safari/Chrome.
- **Keamanan:** kunci akun layanan disimpan di **Script Properties** server Apps Script (bukan di Sheet dan bukan di GitHub). Owner bisa menggantinya atau menghapusnya kapan saja di Akun.
- **HP yang dipakai bergantian:** HP terdaftar atas nama akun yang terakhir masuk di HP itu. Daftarnya terlihat di Akun → Notifikasi Android (Firebase) → HP terdaftar.
