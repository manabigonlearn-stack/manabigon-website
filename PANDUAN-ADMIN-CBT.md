# Panduan admin CBT MANABIGON

Paket CBT berharga **¥8.000** untuk pembayaran yen atau **Rp800.000** untuk pembayaran rupiah. Akses berlaku **12 bulan kalender sejak aktivasi** dan digunakan melalui satu browser yang didaftarkan pada satu perangkat.

## 1. Pemesanan melalui WhatsApp

Pengunjung memilih paket CBT di website, mengisi nama dan email akun belajar, kemudian memilih pembayaran JPY atau IDR. Tombol WhatsApp menyiapkan pesan ke **+62 851-2139-6259**. Pengunjung menekan Kirim di WhatsApp untuk mengirim pesanan.

Peserta perlu membuat akun di website dan mengonfirmasi emailnya agar akun tersebut dapat dipakai untuk belajar. Gunakan email akun yang sama saat mengaktifkan paket.

## 2. Aktivasi setelah pembayaran diterima

Periksa pembayaran yang benar-benar masuk terlebih dahulu. Fungsi di bawah mencatat pesanan lunas, pembayaran terverifikasi, dan akses peserta. Fungsi ini hanya dapat dijalankan oleh administrator database atau layanan server yang berwenang; peserta tidak dapat menjalankannya dari browser.

Di SQL Editor proyek Supabase MANABIGON, ganti email dan referensi pembayaran pada salah satu contoh berikut.

### Pembayaran yen

```sql
select manabigon_private.cbt_admin_confirm_payment(
  p_email => 'EMAIL_PESERTA',
  p_currency => 'JPY',
  p_amount => 8000,
  p_receipt_reference => 'REFERENSI_PEMBAYARAN_UNIK'
);
```

### Pembayaran rupiah

```sql
select manabigon_private.cbt_admin_confirm_payment(
  p_email => 'EMAIL_PESERTA',
  p_currency => 'IDR',
  p_amount => 800000,
  p_receipt_reference => 'REFERENSI_PEMBAYARAN_UNIK'
);
```

Gunakan referensi transaksi yang jelas dan unik. Menjalankan kembali data yang sama dengan referensi yang sama mengembalikan aktivasi pertama, sehingga akses tidak bertambah tanpa sengaja. Referensi yang sama untuk akun, mata uang, atau nominal berbeda ditolak.

Periksa tanggal mulai dan berakhir pada hasil fungsi. Dua belas bulan kalender dihitung menurut waktu Jepang; tanggal 29 Februari menjadi 28 Februari jika tahun berikutnya tidak memiliki tanggal 29 Februari.

Setelah aktivasi berhasil, peserta membuka website, masuk ke akunnya, lalu memilih **Gunakan perangkat ini** di ruang CBT. Sesudah browser didaftarkan, peserta dapat memulai **Simulasi Ujian TG2 PM — Paket 01**: 50 soal, 70 menit.

## 3. Pergantian perangkat atau browser

Browser lain akan ditolak untuk akses CBT walaupun email dan password benar. Peserta menghubungi admin jika mengganti perangkat, mengganti browser, atau kehilangan data browser.

Setelah memverifikasi permintaan pemilik akun, jalankan:

```sql
select manabigon_private.cbt_admin_reset_device(
  p_email => 'EMAIL_PESERTA',
  p_reason => 'ALASAN_RESET_YANG_SUDAH_DIVERIFIKASI'
);
```

Peserta kemudian masuk dari browser yang ingin dipakai dan mendaftarkannya. Identitas browser lama dicabut. Reset perangkat tidak memperpanjang masa akses atau mengubah jawaban ujian yang tersimpan.

Pendaftaran perangkat memakai identitas browser yang disimpan di perangkat dan diperiksa oleh server. Ini bukan identifikasi perangkat keras. Browser berbeda pada ponsel/laptop yang sama dihitung sebagai browser berbeda. Gunakan browser biasa yang sama, dan hindari mode privat yang menghapus data setelah ditutup.

## 4. Status pemesanan dan akses

- Membuka WhatsApp belum berarti pesan sudah dikirim.
- Membuat akun belum berarti paket sudah dibayar.
- Aktivasi dilakukan setelah admin memverifikasi pembayaran.
- Saat akses berakhir, server menghentikan akses CBT dan pembahasan premium.
- Tombol Keluar mengakhiri sesi akun; pendaftaran browser tetap tersimpan agar peserta dapat masuk lagi dari browser yang sama.

## 5. Materi dan kunci jawaban

Bank soal lengkap dan kunci hanya disimpan di Supabase. Jangan unggah berkas impor soal privat ke GitHub publik. Perubahan harga, pemesanan, dan perangkat ini tetap mempertahankan 50 soal Paket 01 serta aturan pembahasan setelah ujian selesai.
