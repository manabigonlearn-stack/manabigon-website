# MANABIGON CBT

Paket pertama: **Simulasi Ujian TG2 PM — Paket 01**.

## Harga, masa akses, dan pemesanan

- Pembayaran yen: **JPY 8.000**.
- Pembayaran rupiah: **IDR 800.000**. Kedua harga merupakan pilihan harga tetap, bukan hasil konversi kurs otomatis.
- Akses berlaku **12 bulan kalender sejak aktivasi setelah pembayaran diverifikasi**.
- Satu akun peserta menggunakan satu browser yang didaftarkan pada satu perangkat. Perangkat didaftarkan oleh peserta sesudah akses berbayarnya aktif. Keluar dari akun tidak menghapus pendaftaran perangkat.
- Ganti perangkat/browser atau kehilangan data browser ditangani admin melalui reset perangkat. Pembatasan ini memakai pendaftaran browser dan pemeriksaan server, bukan identifikasi perangkat keras.
- Pemesanan dan pertanyaan: WhatsApp **+62 851-2139-6259**. Website menyiapkan pesan yang dibuka di WhatsApp; pengunjung tetap menekan Kirim sendiri.
- TikTok dan Instagram: **@manabigonlearn**, menggunakan tautan yang diberikan pemilik.

## Panel admin

Akun yang terdaftar sebagai admin dapat membuka **Panel admin** setelah masuk ke website. Panel menyediakan pencarian email peserta secara tepat, tinjauan pembayaran sebelum aktivasi, 20 aktivasi terbaru, serta reset perangkat dengan alasan dan konfirmasi. Nominal ditetapkan sesuai mata uang; referensi pembayaran wajib diisi dan pengulangan referensi yang sama tidak membuat transaksi kedua.

Hak admin diperiksa di server melalui daftar ID akun privat dan sesi Supabase yang masih berlaku. Nama profil, email yang diketik di browser, serta metadata yang bisa diubah pengguna tidak memberikan hak admin. Semua tindakan memeriksa kembali penerima dan mencatat ID admin yang menjalankan tindakan. Panel tidak membutuhkan langganan CBT untuk akun admin.

Tombol **Uji CBT admin** membuka ruang ujian dengan status **Akses uji admin**. Hak ini berasal dari daftar admin aktif dan memerlukan sesi masuk yang valid. Admin dapat berpindah perangkat dan browser untuk mengerjakan simulasi 50 soal selama 70 menit dengan aturan penyimpanan, deadline, dan pembahasan yang sama. Pengujian ini tidak membuat pesanan, pembayaran, atau langganan berbayar. Hasilnya tersimpan pada riwayat akun admin.

Pemeriksaan paket berbayar tetap terpisah dari hak uji admin: pencarian peserta dan daftar aktivasi hanya mencerminkan pembelian. Akun peserta biasa memerlukan paket berbayar yang valid. Pencabutan hak admin menghentikan akses uji; paket berbayar yang sah, jika ada, tetap mengikuti masa berlaku paket tersebut.

Aktivasi baru berlaku 12 bulan sejak waktu aktivasi, termasuk jika peserta masih memiliki akses aktif. Aktivasi tidak menambahkan 12 bulan ke tanggal akhir sebelumnya. Pembayaran tetap diverifikasi manusia sebelum tombol konfirmasi ditekan.

## Perilaku peserta

- Sesi baru berisi 50 soal dan berlangsung 70 menit sejak tombol Mulai ujian ditekan.
- Seluruh soal tersusun vertikal. Peserta dapat menggulir, kembali ke soal sebelumnya, atau memakai daftar nomor soal.
- Pilihan disimpan di server. Status per soal membedakan jawaban tersimpan dan perubahan yang masih menunggu koneksi.
- Memuat ulang halaman melanjutkan sesi yang sama beserta deadline dan pilihan tersimpan.
- Tombol Selesai ujian meminta konfirmasi dan menunggu penyimpanan jawaban. Saat waktu habis, server menutup sesi menggunakan pilihan yang sudah tersimpan sebelum deadline.
- Setelah selesai, peserta melihat nilai, jumlah benar/salah/belum dijawab, jawaban benar, terjemahan, dan pembahasan seluruh soal. Hasil dapat dibuka lagi dari riwayat selama akses paket masih aktif.

## Penilaian berbobot 200 poin

Sesi baru Paket 01 mengikuti empat kelompok materi pada panduan OTAFF. Pemilihan soal didasarkan pada isi soal, jenis teori/praktik, dan bidang materi yang dirujuk. Soal yang tidak terpilih tetap disimpan dalam katalog privat.

| Kelompok | Jumlah soal | Poin per jawaban benar | Poin maksimal |
| --- | ---: | ---: | ---: |
| Teori: dasar pengelola proses, sanitasi, keselamatan dan kesehatan kerja | 15 | 3 | 45 |
| Teori: pengendalian mutu, produksi, dan tanggung jawab sosial | 20 | 4 | 80 |
| Praktik: sanitasi, keselamatan dan kesehatan kerja | 7 | 5 | 35 |
| Praktik: pengendalian mutu dan produksi | 8 | 5 | 40 |
| **Total** | **50** | | **200** |

Jawaban salah atau kosong memperoleh 0 poin. Hasil simulasi **Lulus** jika jumlah poin minimal **130**, termasuk tepat 130; hasil **Tidak lulus** jika di bawah 130. Persentase pada penilaian baru dihitung dari poin yang diperoleh dibagi 200. Jumlah jawaban benar tetap ditampilkan sebagai informasi terpisah.

Peserta melihat jenis soal dan bobot 3, 4, atau 5 poin pada tiap soal. Setelah selesai, hasil utama menampilkan poin dari 200, status kelulusan simulasi, rincian per kelompok, serta poin yang diperoleh pada setiap pembahasan. Status tersebut adalah hasil latihan MANABIGON.

Server menetapkan dan memvalidasi komposisi 15/20/7/8 saat membuat sesi. Bobot, kelompok materi, soal, dan kunci disalin ke sesi yang sama; browser hanya mengirim pilihan jawaban. Perubahan katalog kemudian tidak mengubah penilaian sesi yang telah dimulai.

Hasil dan sesi yang telah dimulai sebelum pembaruan tetap memakai penilaian lama berdasarkan persentase jawaban benar. Sesi tersebut ditandai sebagai penilaian lama dan tidak diberi poin atau status kelulusan baru secara retroaktif. Ujian baru memakai aturan 200 poin.

## Pemasangan database

Database 01–03 harus sudah terpasang. Jalankan SQL sebagai administrator proyek Supabase dengan urutan berikut:

1. `supabase/migrations/MANABIGON_Database_05_CBT_70Menit.sql`
2. `MANABIGON_Database_06_Soal_Set1.sql`, berkas privat yang diberikan terpisah kepada pemilik MANABIGON.
3. `supabase/migrations/20261129183344_cbt_pricing_and_device.sql`, untuk harga, akses satu tahun, aktivasi produk, dan pendaftaran perangkat.
4. `supabase/migrations/20261129185847_cbt_admin_panel.sql`, untuk hak admin privat, API panel admin, dan catatan tindakan admin.
5. `supabase/migrations/20261129191026_cbt_admin_recent_email_type.sql`, untuk menyelaraskan tipe email Supabase Auth pada daftar aktivasi.
6. `supabase/migrations/20261129194737_cbt_admin_test_access.sql`, untuk akses uji admin pada ruang CBT dengan pemeriksaan sesi dan perangkat yang sama.
7. `supabase/migrations/20261129220801_cbt_otaff_weighted_scoring.sql`, untuk pemilihan soal per kelompok, salinan bobot per sesi, nilai dari 200 poin, dan batas lulus 130 poin.
8. Impor pembaruan konten berbobot dari berkas privat pemilik. Pembaruan mengklasifikasikan 50 soal awal, menyimpan empat soal yang tidak dipilih, dan menambahkan empat pengganti dari bank soal yang diberikan pemilik. Hasil akhirnya 54 soal dalam katalog privat dengan tepat 50 soal terpilih.
9. `supabase/migrations/20261201100035_cbt_admin_multidevice.sql`, untuk akses admin lintas perangkat dan browser.

Berkas 06 berisi isi lengkap 50 soal, kunci, pembahasan, dan lima gambar. Simpan di database privat; jangan unggah ke repository atau direktori website publik. Berkas ini membuat produk draf yang belum aktif. Harga dan masa akses tidak diisi otomatis, dan tidak ada pembayaran atau langganan yang dibuat.

Pada tahap impor awal, pemeriksaan berkas 06 menunjukkan judul paket di atas, durasi 70, serta 50 soal, kunci, dan pembahasan. Sesudah pembaruan konten berbobot, pemeriksaan memakai 50 soal yang terpilih dari katalog 54 soal, dengan komposisi 15/20/7/8 dan total 200 poin. Jangan menjalankan ulang impor awal 06 pada katalog yang sudah memakai pembaruan berbobot; gunakan berkas pembaruan privat. Migrasi harga/perangkat mengaktifkan produk dengan harga JPY 8.000 / IDR 800.000, akses 12 bulan kalender, dan satu perangkat. Akses peserta mengikuti pesanan berstatus paid, pembayaran terverifikasi dengan mata uang dan nominal yang cocok, serta langganan yang masih aktif.

Langkah aktivasi pelanggan setelah pembayaran diterima serta reset perangkat tersedia di [Panduan admin CBT](PANDUAN-ADMIN-CBT.md). Pemasangan migrasi tidak membuat pembayaran atau akses peserta secara otomatis.

Migrasi panel admin juga tidak mengangkat akun mana pun menjadi admin. Pengelola database harus memverifikasi akun pemilik dan memasukkan ID akun tersebut ke `manabigon_private.cbt_admins` melalui koneksi yang berwenang. Jangan memasukkan email atau ID pemilik ke HTML publik maupun data awal migrasi yang dibagikan. Peserta tidak memiliki akses langsung ke tabel hak admin atau catatan admin.

Pemesanan di website menghasilkan pesan WhatsApp yang memuat produk, email akun CBT, mata uang, harga, dan ketentuan akses. Pembayaran dikonfirmasi oleh admin; membuka WhatsApp atau membuat akun tidak langsung mengaktifkan akses.

## Pemeriksaan setelah pemasangan

Untuk versi penilaian berbobot, gunakan `supabase/tests/MANABIGON_Database_18_Uji_Bobot_200.sql`. Tes memakai akun, sesi, katalog, dan hasil sintetis yang dibatalkan seluruhnya, tanpa memerlukan email pemilik. Pemeriksaan meliputi batas 0/129/130/200, salah atau kosong bernilai nol, kuota dan keunikan soal, salinan bobot, penolakan kunci sebelum selesai, kepemilikan, perangkat, akses, sesi masuk, serta pelestarian penilaian lama.

Berkas uji 07, 09, dan 15 disimpan sebagai pemeriksaan versi sebelum penilaian berbobot. Untuk instalasi historis dengan aturan perangkat, berkas 09 memerlukan `GANTI_DENGAN_EMAIL_AKUN_UJI` diganti dengan email akun peserta biasa yang belum memiliki paket atau perangkat terikat; seluruh fixture dibatalkan. Gunakan berkas 18 untuk jalur CBT versi terbaru.

Untuk panel admin, gunakan `supabase/tests/MANABIGON_Database_12_Uji_Panel_Admin.sql` setelah kedua migrasi admin. Ikuti pembungkus transaksi pada awal berkas dan set `manabigon.test_email` ke email akun yang sudah terdaftar. Tes membuat peserta sintetis serta sesi, izin admin, pembayaran, perangkat, dan audit sementara di dalam subtransaksi yang dibatalkan. Baris izin admin yang sudah ada dipulihkan persis. Hasil akhir yang diharapkan adalah PASS, tanpa transaksi peserta baru.

Untuk akses uji admin, jalankan `supabase/tests/MANABIGON_Database_15_Uji_Akses_Admin.sql` setelah migrasi akses uji. Tes ini membuat akun admin dan peserta sintetis secara terpisah sehingga tidak memerlukan email pemilik atau mengubah sesi/perangkat pemilik. Tes memeriksa alur 50 soal/70 menit, penyimpanan, deadline, pembahasan setelah selesai, pencabutan peran/sesi, perangkat kedua, serta akses berbayar yang tetap sah setelah peran admin dicabut. Fase uji admin memeriksa bahwa tidak ada transaksi dibuat; seluruh fixture dan hasil uji dibatalkan.

Pengujian panel admin telah lulus di PostgreSQL/PGlite dan langsung di Supabase: akun biasa/anonim ditolak, metadata palsu tidak memberikan hak, sesi dan peran yang dicabut ditolak, penerima tetap, harga/masa akses sesuai, pengulangan referensi tidak menggandakan transaksi atau audit, serta reset dari snapshot lama tidak mencabut perangkat pengganti. Tipe email `varchar(255)` pada Supabase Auth tercakup dalam pengujian. Alur konfirmasi dan tampilan desktop/ponsel diperiksa dengan data sintetis, termasuk pembersihan data saat pergantian akun dan pencabutan peran.

Pengujian penilaian berbobot telah lulus di PostgreSQL/PGlite dan langsung di Supabase, termasuk batas 0/129/130/200, komposisi 15/20/7/8, pelestarian sesi lama, dan pemeriksaan akun/perangkat/sesi. Impor konten privat telah diterapkan: katalog 54 soal, 50 terpilih, total 200 poin. Tampilan hasil desktop dan lebar ponsel 390px diperiksa memakai soal sintetis; seluruh konten lengkap tetap di database privat.

Tes lokal telah dijalankan dengan PostgreSQL/PGlite dan fixture Supabase Auth: migrasi berulang, impor 50 soal berulang, batas 70 menit, isolasi akun, penyimpanan jawaban, nilai, penolakan pembahasan sebelum submit, penolakan jawaban setelah deadline, serta salinan soal yang tetap konsisten ketika naskah sumber berubah. Tes harga/perangkat juga sudah lulus langsung di Supabase: dua mata uang, masa akses kalender, idempotensi referensi pembayaran, penolakan perangkat kedua, pemeriksaan sesi masuk, reset perangkat, dan rollback data uji. Alur browser diperiksa memakai fixture sintetis; aktivasi pelanggan asli tetap memerlukan pembayaran yang diverifikasi admin.

## Catatan implementasi

Frontend memakai satu klien Supabase dengan publishable key. Kunci rahasia/service-role tidak diperlukan di browser. Fungsi server memeriksa kepemilikan dan hak akses; salinan soal/kunci disimpan di schema `manabigon_private` yang tidak dapat dibaca oleh role peserta. Browser menerima kunci dan pembahasan hanya melalui `cbt_review_exam` setelah sesi selesai. Riwayat berbobot memakai `cbt_my_attempts_v2`; kontrak riwayat lama dipertahankan untuk kompatibilitas. Sesi baru ditandai `otaff_200_v1`, sedangkan sesi lama memakai `legacy_count_v1`.

RPC ujian memeriksa sesi Supabase dan akses efektif. Identitas browser terdaftar diwajibkan untuk peserta berbayar. Browser menyimpan token acak 256 bit; server menyimpan hash token. Peserta mendaftarkan perangkat pertama setelah paket berbayar aktif. Akun admin aktif dapat membuka ruang ujian langsung. Reset hanya tersedia bagi administrator; token lama dicabut. Pembayaran rupiah disimpan sebagai IDR, tidak dimasukkan ke kolom jumlah yen.

`cbt_eligible_subscriptions` tetap khusus pembelian berbayar. Helper privat `cbt_effective_access` digunakan pada jalur ujian/perangkat dan menambahkan hak uji hanya untuk ID akun dari sesi aktif yang ada di daftar admin privat. `access_type` pada status perangkat membedakan `admin`, `paid`, dan `none`. Tidak ada perubahan izin baca langsung terhadap soal/kunci. Pencabutan peran atau kedaluwarsa paket diperiksa kembali saat memanggil RPC CBT.

API aktivasi admin mengunci identitas penerima dan membandingkan ID akun serta email yang ditinjau sebelum menjalankan aktivasi. Reset mengunci pendaftaran perangkat dan memeriksa waktu pendaftaran yang ditinjau, sehingga tampilan lama tidak dapat mencabut perangkat pengganti. Data peserta di panel dibersihkan saat keluar, berpindah akun, atau server menolak hak admin. Catatan admin privat menyimpan pelaku, penerima, waktu, dan rincian tindakan tanpa menyimpan token sesi atau identitas rahasia browser.

Sesi yang sudah dimulai sebelum migrasi mempertahankan deadline sebelumnya. Hasil lama yang tidak memiliki salinan soal tetap tercatat tanpa pembahasan yang direkonstruksi. Jika suatu instalasi sudah melayani ujian aktif, lakukan migrasi saat tidak ada permintaan ujian versi lama yang sedang berjalan.

Paket 01 memakai 46 soal dari Set 1 serta empat soal yang dipilih dari Set 2 dan Set 3 berdasarkan jenis dan kelompok materi. Urutan dalam sesi disusun per kelompok penilaian dan diberi nomor 1–50. Nomor sumber, klasifikasi, serta alasan pemilihan disimpan dalam catatan konten privat. Pada pembahasan soal sumber Set 1 nomor 8, satu kalimat yang bertentangan dengan perhitungan batas atas telah diperbaiki; kunci B tetap sama.
