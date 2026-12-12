import { exportProgress, importProgress } from './pindah-progres-jlpt-core.mjs';

export function domainMode(origin) {
  if (origin === 'https://www.manabigonlearn.education') return 'lama';
  if (origin === 'https://manabigon.com') return 'baru';
  return null;
}
export async function readProgressFile(file) {
  if (!file || file.size < 1 || file.size > 1_000_000) throw new Error('Invalid file size');
  return file.text();
}
if (typeof document !== 'undefined') {
  const byId = id => document.getElementById(id);
  const show = text => { byId('status').textContent = text; };
  const role = domainMode(location.origin);
  if (role) byId(role).hidden = false;
  if (!role) show('Gunakan halaman dari domain resmi MANABIGON.');
  if (role === 'lama') byId('unduh').addEventListener('click', () => {
    try {
      const text = exportProgress(localStorage);
      const total = Object.values(JSON.parse(text).levels).reduce((n, level) => n + Object.keys(level).length, 0);
      if (!total) {
        show('Tidak ada progres di browser ini. Coba browser yang biasa Anda pakai di domain lama.');
        return;
      }
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'manabigon-progres-jlpt.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      show('Unduhan dimulai. Periksa folder Unduhan sebelum melanjutkan.');
    } catch {
      show('Progres tidak dapat dibaca. Tidak ada data yang dihapus.');
    }
  });
  if (role === 'baru') {
    const file = byId('file');
    const button = byId('impor');
    file.addEventListener('change', () => { button.disabled = !file.files.length; });
    button.addEventListener('click', async () => {
      const selected = file.files[0];
      file.disabled = button.disabled = true;
      try {
        const result = importProgress(localStorage, await readProgressFile(selected));
        if (result.failed.length) {
          show(result.copied + ' catatan disalin, tetapi sebagian gagal disimpan. Simpan file ini dan coba lagi setelah penyimpanan tersedia.');
        } else if (result.copied) {
          show('Berhasil menyalin ' + result.copied + ' catatan kartu. Progres lama dan penilaian yang sudah ada di domain baru tetap aman.');
        } else {
          show('Tidak ada catatan baru yang perlu ditambahkan. Progres yang ada tidak diubah.');
        }
      } catch {
        show('File tidak valid atau progres tidak bisa dibaca di browser ini. Simpan file asli dan jangan hapus data browser.');
      } finally {
        file.disabled = false;
        button.disabled = !file.files.length;
      }
    });
  }
}
