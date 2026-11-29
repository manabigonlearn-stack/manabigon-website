# MANABIGON CBT

Paket pertama: **Simulasi Ujian TG2 PM — Paket 01**.

## Perilaku peserta

- Sesi baru berisi 50 soal dan berlangsung 70 menit sejak tombol Mulai ujian ditekan.
- Seluruh soal tersusun vertikal. Peserta dapat menggulir, kembali ke soal sebelumnya, atau memakai daftar nomor soal.
- Pilihan disimpan di server. Status per soal membedakan jawaban tersimpan dan perubahan yang masih menunggu koneksi.
- Memuat ulang halaman melanjutkan sesi yang sama beserta deadline dan pilihan tersimpan.
- Tombol Selesai ujian meminta konfirmasi dan menunggu penyimpanan jawaban. Saat waktu habis, server menutup sesi menggunakan pilihan yang sudah tersimpan sebelum deadline.
- Setelah selesai, peserta melihat nilai, jumlah benar/salah/belum dijawab, jawaban benar, terjemahan, dan pembahasan seluruh soal. Hasil dapat dibuka lagi dari riwayat selama akses paket masih aktif.

## Pemasangan database

Database 01–03 harus sudah terpasang. Jalankan SQL sebagai administrator proyek Supabase dengan urutan berikut:

1. `supabase/migrations/MANABIGON_Database_05_CBT_70Menit.sql`
2. `MANABIGON_Database_06_Soal_Set1.sql`, berkas privat yang diberikan terpisah kepada pemilik MANABIGON.

Berkas 06 berisi isi lengkap 50 soal, kunci, pembahasan, dan lima gambar. Simpan di database privat; jangan unggah ke repository atau direktori website publik. Berkas ini membuat produk draf yang belum aktif. Harga dan masa akses tidak diisi otomatis, dan tidak ada pembayaran atau langganan yang dibuat.

Setelah pemasangan, hasil pemeriksaan berkas 06 harus menunjukkan judul paket di atas, durasi 70, jumlah soal 50, jumlah kunci 50, dan jumlah pembahasan 50. Untuk menawarkan paket, admin menetapkan harga/masa akses dan mengaktifkan produknya. Akses peserta mengikuti pesanan berstatus paid, pembayaran terverifikasi dengan nominal yang cocok, serta langganan yang masih aktif.

Pemesanan di website masih menghasilkan draf pesan untuk dikirim ke admin. Pembaruan ini tidak menambahkan layanan pembayaran atau aktivasi otomatis.

## Pemeriksaan setelah pemasangan

Opsional: buka `supabase/tests/MANABIGON_Database_07_CBT_Test_50Soal.sql`, ganti `GANTI_DENGAN_EMAIL_AKUN_UJI` dengan email akun uji yang sudah terdaftar, kemudian jalankan di SQL Editor. Tes memakai data sintetis dan membatalkan seluruh data ujinya. Hasil yang diharapkan adalah PASS.

Tes lokal telah dijalankan dengan PostgreSQL/PGlite dan fixture Supabase Auth: migrasi berulang, impor 50 soal berulang, batas 70 menit, isolasi akun, penyimpanan jawaban, nilai, penolakan pembahasan sebelum submit, penolakan jawaban setelah deadline, serta salinan soal yang tetap konsisten ketika naskah sumber berubah. Alur browser desktop dan lebar 390 piksel diperiksa memakai fixture sintetis, termasuk refresh dan waktu habis. Ini tidak menggantikan pengujian akun berlangganan pada proyek Supabase asli setelah pemasangan.

## Catatan implementasi

Frontend memakai satu klien Supabase dengan publishable key. Kunci rahasia/service-role tidak diperlukan di browser. Fungsi server memeriksa kepemilikan dan hak akses; salinan soal/kunci disimpan di schema `manabigon_private` yang tidak dapat dibaca oleh role peserta. Browser menerima kunci dan pembahasan hanya melalui `cbt_review_exam` setelah sesi selesai.

Sesi yang sudah dimulai sebelum migrasi mempertahankan deadline sebelumnya. Hasil lama yang tidak memiliki salinan soal tetap tercatat tanpa pembahasan yang direkonstruksi. Jika suatu instalasi sudah melayani ujian aktif, lakukan migrasi saat tidak ada permintaan ujian versi lama yang sedang berjalan.

Penamaan Paket 01 berasal dari Set 1 yang diberikan pemilik. Pada pembahasan soal 8, satu kalimat yang bertentangan dengan perhitungan batas atas telah diperbaiki; kunci B tetap sama. Rincian perubahan materi disertakan pada catatan konten privat.
