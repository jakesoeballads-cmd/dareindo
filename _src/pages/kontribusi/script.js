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

/* Kontributor yang ditampilkan admin lewat aplikasi tim (dareindo.com/tim/, menu Data kontributor).
   Dibaca langsung dari Firestore (koleksi kontributor_publik, hanya kolom publik). Proyek dan kunci
   sama dengan tim/aplikasi/konfigurasi.js; kunci ini memang boleh publik. */
(async () => {
  const URL_KONTRIBUTOR = 'https://firestore.googleapis.com/v1/projects/dareindo-contributor-dashboard/databases/(default)/documents/kontributor_publik?pageSize=300&key=AIzaSyA22fkkh85WyVl1YyjchFVR2RSzBkT7T1k';
  let dok;
  try {
    const r = await fetch(URL_KONTRIBUTOR);
    if (!r.ok) return;
    dok = (await r.json()).documents || [];
  } catch { return; }
  const bahasa = document.documentElement.lang || 'id';
  const nilai = v => v == null ? '' : 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(nilai)
    : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, nilai(x)])) : '';
  const alih = o => (o && (o[bahasa] || o.id)) || '';
  const el = (tag, kelas, teks) => { const e = document.createElement(tag); if (kelas) e.className = kelas; if (teks) e.textContent = teks; return e; };
  const daftar = dok.map(d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, nilai(v)])))
    .filter(k => k.nama).sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
  /* Nama bidang dalam bahasa halaman, diambil dari kotak centang formulir kontributor. */
  const namaBidang = slug => (document.querySelector(`#form-kontributor [data-bidang="${CSS.escape(slug)}"]`)?.parentElement?.textContent || '').trim();
  const gambarDari = k => /^data:image\/(jpeg|png);base64,/.test(k.foto || '') ? k.foto : '';
  const inisial = nama => nama.split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();

  /* Jendela detail: gambar besar, peran, cerita lengkap, bidang keahlian, dan tautan. */
  const dialog = el('dialog', 'dialog-k');
  dialog.setAttribute('aria-labelledby', 'judul-dialog-k');
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  const buka = (k, jenis) => {
    const isi = el('div', 'isi-k');
    const tutup = el('button', 'tutup-k', '×'); tutup.type = 'button'; tutup.setAttribute('aria-label', t('tutup')); tutup.addEventListener('click', () => dialog.close());
    const gambar = gambarDari(k);
    if (gambar) { const img = el('img', jenis === 'badan' ? 'logo-besar' : 'foto-besar'); img.src = gambar; img.alt = ''; isi.append(img); }
    else if (jenis === 'perorangan') { const s = el('span', 'foto-besar inisial', inisial(k.nama)); s.style.cssText = 'display:grid;place-items:center;font:400 2.6rem var(--display);color:var(--lumut)'; isi.append(s); }
    const h = el('h4', '', k.nama); h.id = 'judul-dialog-k'; isi.append(h);
    if (alih(k.peran)) isi.append(el('p', 'peran-k', alih(k.peran)));
    if (alih(k.cerita)) isi.append(el('p', 'cerita', alih(k.cerita)));
    const bidang = (Array.isArray(k.keahlian) ? k.keahlian : []).map(namaBidang).filter(Boolean);
    if (bidang.length) {
      isi.append(el('p', 'judul-bidang', t('kontributor_bidang')));
      const ul = el('ul', 'bidang-k'); bidang.forEach(b => ul.append(el('li', '', b))); isi.append(ul);
    }
    if (/^https?:\/\//.test(k.tautan || '')) { const a = el('a', 'tautan', document.querySelector('#kontributor-kami .daftar-k')?.dataset.kunjungi || k.tautan); a.href = k.tautan; a.rel = 'noopener'; a.target = '_blank'; isi.append(a); }
    dialog.replaceChildren(tutup, isi);
    dialog.style.position = 'fixed';
    dialog.showModal();
    tutup.focus();
  };

  for (const ul of document.querySelectorAll('#kontributor-kami .daftar-k[data-jenis]')) {
    const isi = daftar.filter(k => (k.jenis === 'badan' ? 'badan' : 'perorangan') === ul.dataset.jenis);
    if (!isi.length) continue;
    ul.querySelector('.kosong-k')?.remove();
    for (const k of isi) {
      const li = el('li', 'kartu-k bisa-buka');
      li.tabIndex = 0; li.setAttribute('role', 'button'); li.setAttribute('aria-haspopup', 'dialog');
      li.addEventListener('click', e => { if (!e.target.closest('a')) buka(k, ul.dataset.jenis); });
      li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); buka(k, ul.dataset.jenis); } });
      const gambar = gambarDari(k);
      if (ul.dataset.jenis === 'perorangan') {
        if (gambar) { const img = el('img', 'foto'); img.src = gambar; img.alt = ''; img.loading = 'lazy'; li.append(img); }
        else { const s = el('span', 'foto inisial', inisial(k.nama)); s.setAttribute('aria-hidden', 'true'); li.append(s); }
      } else if (gambar) {
        const w = el('div', 'logo-badan'), img = el('img', 'logo'); img.src = gambar; img.alt = ''; img.loading = 'lazy'; w.append(img); li.append(w);
      }
      const teks = el('div');
      teks.append(el('h4', '', k.nama));
      if (alih(k.peran)) teks.append(el('p', 'peran-k', alih(k.peran)));
      if (alih(k.cerita)) teks.append(el('p', 'cerita ringkas', alih(k.cerita)));
      teks.append(el('span', 'lagi', t('kontributor_selengkapnya') + ' →'));
      li.append(teks);
      ul.append(li);
    }
  }
})();
