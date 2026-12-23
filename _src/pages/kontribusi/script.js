const $ = id => document.getElementById(id);
/* Label kolom diambil dari halaman, jadi email ikut bahasa halaman. */
const label = id => (document.querySelector(`label[for="${id}"]`)?.textContent || id).replace(/\s*\(.*\)\s*$/, '').trim();
const kirimEmail = (subjek, isi) => {
  location.href = 'mailto:contribute@dareindo.com?subject=' + encodeURIComponent(subjek) + '&body=' + encodeURIComponent(isi);
};
const susun = baris => baris.filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\n\n');

/* GPS perangkat */
$('tombol-gps').addEventListener('click', () => {
  if (!('geolocation' in navigator)) { $('status-gps').textContent = t('gps_tidak_didukung'); return; }
  $('status-gps').textContent = t('gps_mencari');
  navigator.geolocation.getCurrentPosition(p => {
    $('koordinat').value = p.coords.latitude.toFixed(6) + ', ' + p.coords.longitude.toFixed(6);
    $('status-gps').textContent = t('gps_ditemukan', { m: Math.round(p.coords.accuracy) });
  }, () => {
    $('status-gps').textContent = t('gps_gagal');
  }, { enableHighAccuracy: true, timeout: 15000 });
});

/* Tanpa nama: sembunyikan kolom kontak */
$('anonim').addEventListener('change', e => {
  $('kolom-kontak').hidden = e.target.checked;
  if (e.target.checked) { $('nama').value = ''; $('telepon').value = ''; }
});

/* Informasi lahan → email */
const formLahan = $('form-lahan');
formLahan.addEventListener('submit', e => {
  e.preventDefault();
  if (!$('lokasi').value.trim()) {
    $('galat').textContent = t('isi_lokasi'); $('galat').hidden = false; $('lokasi').focus(); return;
  }
  $('galat').hidden = true;
  const kondisi = [...formLahan.querySelectorAll('[name=kondisi]:checked')].map(c => c.value).join(', ');
  const teks = formLahan.dataset.judul.toUpperCase() + '\n\n' + susun([
    [label('lokasi'), $('lokasi').value],
    [label('koordinat'), $('koordinat').value],
    [label('peta'), $('peta').value],
    [$('judul-kondisi').textContent, kondisi],
    [label('luas'), $('luas').value],
    [label('kepemilikan'), $('kepemilikan').value],
    [label('cerita'), $('cerita').value],
    [formLahan.dataset.pelapor, $('anonim').checked ? formLahan.dataset.anonim : [$('nama').value, $('telepon').value].filter(v => v.trim()).join(' / ')],
  ]) + '\n\n' + formLahan.dataset.foto;
  $('teks-laporan').value = teks;
  $('cadangan').hidden = false;
  kirimEmail(formLahan.dataset.judul + ': ' + $('lokasi').value.trim(), teks);
});

$('tombol-salin').addEventListener('click', async () => {
  const el = $('teks-laporan');
  try { await navigator.clipboard.writeText(el.value); } catch { el.select(); document.execCommand('copy'); }
  $('tombol-salin').textContent = t('tersalin');
});

/* Pendaftaran kontributor → email */
const formKontributor = $('form-kontributor');
formKontributor.addEventListener('submit', e => {
  e.preventDefault();
  if (!$('k-nama').value.trim() || !$('k-email').value.trim()) {
    $('k-galat').textContent = t('isi_nama_email'); $('k-galat').hidden = false; return;
  }
  $('k-galat').hidden = true;
  const keahlian = [...formKontributor.querySelectorAll('[name=keahlian]:checked')].map(c => c.value).join(', ');
  const bidang = [...formKontributor.querySelectorAll('[name=bidang]:checked')].map(c => c.value).join(', ');
  kirimEmail(formKontributor.dataset.judul + ': ' + $('k-nama').value.trim(), susun([
    [label('k-nama'), $('k-nama').value],
    [label('k-email'), $('k-email').value],
    [label('k-telepon'), $('k-telepon').value],
    [label('k-domisili'), $('k-domisili').value],
    [$('judul-keahlian').textContent, keahlian],
    [$('judul-bidang').textContent, bidang],
    [$('judul-status').textContent, formKontributor.querySelector('[name=status]:checked')?.value || ''],
    [label('k-pesan'), $('k-pesan').value],
  ]));
});

/* Bentuk kontribusi mengikuti bidang keahlian yang dicentang. */
const aturBentuk = () => {
  const dipilih = new Set([...formKontributor.querySelectorAll('[name=keahlian]:checked')].map(c => c.dataset.bidang));
  const tampil = new Set();
  formKontributor.querySelectorAll('#pilihan-bentuk label').forEach(l => {
    const input = l.querySelector('input');
    /* Bentuk yang sama di dua bidang cukup tampil sekali. */
    const muncul = dipilih.has(l.dataset.untuk) && !tampil.has(input.value);
    if (muncul) tampil.add(input.value);
    l.hidden = !muncul;
    if (!muncul) input.checked = false;
  });
  $('bentuk-kosong').hidden = tampil.size > 0;
};
formKontributor.querySelectorAll('[name=keahlian]').forEach(c => c.addEventListener('change', aturBentuk));

/* Datang dari dropdown "Kontribusi" di menu: centang bidang yang dipilih. */
const bidangDipilih = new URLSearchParams(location.search).get('bidang');
const kotakBidang = bidangDipilih && formKontributor.querySelector(`[data-bidang="${CSS.escape(bidangDipilih)}"]`);
if (kotakBidang) {
  kotakBidang.checked = true;
  /* Gulir ke pilihan bidang setelah gambar dan video selesai dimuat, supaya posisinya tidak bergeser. */
  addEventListener('load', () => kotakBidang.closest('.kolom').scrollIntoView({ block: 'center' }));
}
aturBentuk();
