# Aplikasi tim Dareindo (dareindo.com/tim/)

Ruang kerja internal: halaman sambutan, masuk dengan email + kata sandi, dasbor anggota
(jam kerja, tugas, laporan lapangan dengan foto, pengumuman, profil) dan menu admin
(anggota tim, data kontributor, rekap jam + CSV). File di folder ini ditulis tangan, bukan hasil `_src/build.py`.

- `index.html` halaman aplikasi (noindex, tidak ditautkan dari menu situs)
- `aplikasi/aplikasi.js` tampilan, `aplikasi/data.js` lapisan data (Firebase atau demo)
- `aplikasi/konfigurasi.js` konfigurasi Firebase. Proyek: dareindo-contributor-dashboard. apiKey kosong = mode demo
- `aplikasi/firebase-sdk.js` SDK Firebase yang dibundel (firebase@13.4.0: app, auth, firestore). Dipakai juga oleh `/ruang/`
- `firestore.rules` aturan keamanan database

## Menyiapkan Firebase (sekali saja)

1. Buka https://console.firebase.google.com, buat proyek baru (Google Analytics boleh dimatikan). Paket gratis (Spark) cukup.
2. **Authentication** > Get started > Sign-in method > aktifkan **Email/Password** (tanpa "Email link").
3. **Authentication** > Settings > Authorized domains > tambahkan `dareindo.com`.
4. **Firestore Database** > Create database > lokasi **asia-southeast2 (Jakarta)** > production mode.
5. Firestore > tab **Rules** > hapus isinya, tempel seluruh isi `tim/firestore.rules`, lalu **Publish**.
6. Project settings (ikon roda gigi) > General > Your apps > ikon Web `</>` > daftarkan aplikasi "Tim Dareindo"
   (tanpa Hosting). Salin nilai `apiKey`, `authDomain`, `projectId`, `appId` ke `aplikasi/konfigurasi.js`.
7. Akun admin pertama: Authentication > Users > **Add user** dengan email admin dan kata sandi. Salin **User UID**-nya.
8. Firestore > Data > Start collection `anggota` > Document ID = User UID tadi, lalu tambahkan field:
   `email` (string), `nama` (string), `peran` (string, "Admin"), `admin` (boolean, true), `aktif` (boolean, true).
9. Opsional: Authentication > Templates > ubah bahasa email ke Bahasa Indonesia dan nama pengirim ke "Tim Dareindo".

Setelah itu admin masuk di dareindo.com/tim/, lalu menambah anggota di menu **Anggota tim**.
Anggota menerima email untuk membuat kata sandi sendiri. Tidak perlu akun Google atau akun lain.

## Menu Kontributor (admin)

Pendaftaran kontributor tetap masuk lewat email ke contribute@dareindo.com. Admin memilih siapa yang
dimasukkan, lalu menambahkannya di menu **Data kontributor** (bisa menempel isi email agar kolom terisi sendiri).

- Koleksi `kontributor/{id}`: data lengkap (nama, email, HP, domisili, bidang, bentuk, minat, status, catatan, izin). Hanya admin.
- Koleksi `kontributor_publik/{id}`: salinan untuk bagian "Kontributor kami" di /kontribusi/, hanya nama, gambar,
  peran, cerita, dan tautan. Bisa dibaca siapa pun. Dibuat otomatis saat admin mencentang izin tertulis dan
  "Tampilkan di halaman Kontribusi", dihapus otomatis saat centang dilepas atau kontributor dihapus.
- Pilihan bidang, bentuk kontribusi, dan minat diambil dari `aplikasi/bidang.js`, yang ditulis ulang oleh
  `python3 _src/build.py` dari formulir di `_src/pages/kontribusi/`. Jangan edit file itu langsung.
- Setelah aturan di `firestore.rules` berubah, tempel ulang seluruh isinya di Firebase Console > Firestore > Rules > Publish.

## Ruang Kolaborasi (dareindo.com/ruang/)

Tombol "Ruang Kolaborasi" di hero Beranda membuka `/ruang/` (kode di folder `ruang/`, ditulis tangan). Daftar divisi terbuka
tanpa login. Pengunjung memilih divisi lalu **Ajukan akses** sebagai relawan, kontributor berbayar, atau keduanya; formulir itu
sekaligus membuat akun (email + kata sandi) dan mengirim email verifikasi. Admin menyetujui atau menolak di menu **Ruang Kolaborasi**
aplikasi tim; setelah disetujui (dan email terverifikasi) papan diskusi divisi itu terbuka. Kabari pendaftar lewat email secara manual.

- Proyek Firebase sama dengan aplikasi tim. Anggota tim yang aktif masuk dengan akun yang sama dan bisa membuka semua divisi.
- Koleksi `kolaborator/{uid}` (nama, email, divisi = diajukan, akses = disetujui admin, minat, pesan, dibuat): hanya pemilik akun dan admin.
  Hanya admin yang bisa mengisi `akses`.
- Koleksi `ruang/{divisi}/pesan/{id}`: dibaca dan ditulis oleh kontributor yang disetujui di divisi itu dan emailnya terverifikasi, dan oleh anggota tim aktif.
  Penulis dan admin bisa menghapus pesan.
- Daftar divisi ada di `ruang/divisi.js`. Menambah divisi: tambahkan di sana DAN di `divisiSah` pada `firestore.rules`, lalu tempel ulang aturannya.
- Authentication > Sign-in method > Email/Password harus mengizinkan pendaftaran (default: ya).
- Pemberitahuan pengajuan baru dikirim ke contribute@dareindo.com lewat FormSubmit (`EMAIL_PEMBERITAHUAN` di `ruang/data.js`).
  Pengajuan pertama memicu email aktivasi dari FormSubmit: klik **Activate Form** sekali.
- Opsional: Authentication > Templates > Email address verification, ubah ke Bahasa Indonesia.

## Catatan

- **Setiap kali file di `aplikasi/` berubah, naikkan angka `?v=` (mis. `?v=20261224`) di `index.html` dan di semua baris
  `import ... from "./....js?v=..."`** (aplikasi.js, data.js, kontributor.js, dan file di `ruang/`), dengan angka yang sama di semua tempat.
  Tanpa itu, ponsel yang pernah membuka aplikasi bisa terus memakai versi lama dari cache.

- Siapa pun bisa membuat akun Firebase (memang dibuka untuk Ruang Kolaborasi), tetapi tanpa dokumen `anggota/{uid}`
  yang dibuat admin akun itu tidak bisa membaca data tim apa pun; hanya profilnya sendiri dan papan divisi yang ia ikuti (lihat `firestore.rules`).
- Foto laporan diperkecil (maks. 1280 px) dan disimpan di Firestore, bukan Cloud Storage, agar tetap di paket gratis.
  Paket gratis: 1 GiB data, 50.000 baca dan 20.000 tulis per hari.
- Menonaktifkan anggota memblokir akses datanya. Untuk menghapus akun login sepenuhnya, hapus di Authentication > Users.
- Memperbarui SDK: `npm i firebase esbuild`, lalu bundel ulang ekspor yang dipakai di `data.js` ke `aplikasi/firebase-sdk.js`.
