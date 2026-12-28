// Ruang Kolaborasi Dareindo: daftar atau masuk, verifikasi email, lalu ruang kerja per divisi.
// Rute hash: #/ (sambutan atau beranda), #/masuk, #/daftar, #/divisi/<kunci>, #/profil.
import { buatData, MAKS_PESAN } from "./data.js?v=2026122801";
import { DIVISI, CARI } from "./divisi.js?v=2026122801";

const $ = s => document.querySelector(s);
function h(tag, props, ...anak) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of anak.flat(9)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
let toastT;
function toast(p) { const t = $("#toast"); t.textContent = p; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3500); }
const GALAT = {
  "auth/invalid-credential": "Email atau kata sandi salah.", "auth/wrong-password": "Email atau kata sandi salah.", "auth/user-not-found": "Email atau kata sandi salah.",
  "auth/invalid-email": "Format email tidak valid.", "auth/user-disabled": "Akun ini dinonaktifkan. Hubungi contribute@dareindo.com.",
  "auth/email-already-in-use": "Email ini sudah terdaftar. Silakan masuk, atau pakai Lupa kata sandi.",
  "auth/weak-password": "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.",
  "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.",
  "auth/network-request-failed": "Tidak tersambung ke server. Periksa koneksi internet.",
  "permission-denied": "Anda belum punya akses ke bagian ini.", "unavailable": "Server sedang tidak bisa dihubungi. Coba lagi sebentar lagi.",
};
const pesanGalat = e => (e && GALAT[e.code]) || (e && e.message) || "Terjadi kesalahan. Coba lagi.";
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const waktu = ms => { const d = new Date(ms + 7 * 3600e3), p = n => String(n).padStart(2, "0"); return d.getUTCDate() + " " + BULAN[d.getUTCMonth()] + ", " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + " WIB"; };

let D, S = null;

async function mulai() {
  D = await buatData();
  try { S = await D.sesi(); } catch { S = null; }
  addEventListener("hashchange", tampil);
  tampil();
}
const rute = () => location.hash.replace(/^#\/?/, "").split("/");
const bolehMasuk = () => S && (S.terverifikasi || S.tim);
const divisiSaya = () => (S.profil && S.profil.divisi) || [];

async function tampil() {
  scrollTo(0, 0);
  const [r, arg] = rute();
  const app = $("#app");
  if (!S) return app.replaceChildren(r === "daftar" ? halamanDaftar() : r === "masuk" ? halamanMasuk() : halamanSambutan());
  if (!bolehMasuk()) return app.replaceChildren(halamanVerifikasi());
  const isi = h("main", { class: "ruang-isi" }, h("p", { class: "memuat", text: "Memuat…" }));
  app.replaceChildren(...[pitaDemo(), kepalaAtas(), isi].filter(Boolean));
  try {
    const bagian = r === "divisi" && CARI[arg] ? await halamanDivisi(CARI[arg]) : r === "profil" ? halamanProfil() : halamanBeranda();
    isi.replaceChildren(...bagian.filter(Boolean));
  } catch (e) { isi.replaceChildren(h("div", { class: "info peringatan", text: pesanGalat(e) })); }
}

/* ------------------------------------------------------------ Sebelum masuk */
function pitaDemo() { return D.demo ? h("div", { class: "pita-demo" }, "Mode demo: data hanya tersimpan di browser ini. Coba masuk dengan demo@contoh.id, sandi demo1234. ", h("button", { class: "polos kecil", text: "Atur ulang", onclick: () => D.aturUlang() })) : null; }
function merek() {
  return h("a", { class: "merek", href: "/" }, h("img", { src: "/assets/logo/dareindo-logo-spanduk.svg", alt: "" }), h("div", null, h("b", { text: "Dareindo" }), h("span", { text: "Ruang Kolaborasi" })));
}
function bingkai(judul, ket, ...panel) {
  return h("div", null, pitaDemo(), h("div", { class: "sambutan" },
    h("div", { class: "gambar ruang-gambar" }, h("h1", { text: judul }), h("p", { text: ket }),
      h("ul", { class: "ruang-ikon-divisi", "aria-label": "Divisi" }, DIVISI.map(d => h("li", { title: d.nama }, h("span", { "aria-hidden": "true", text: d.ikon }), d.nama)))),
    h("div", { class: "panel" }, merek(), ...panel)));
}
function halamanSambutan() {
  return bingkai("Ruang Kolaborasi.", "Ruang kerja bersama untuk memulihkan lahan kritis. Pilih divisi, temui orang-orang yang bekerja di bidang yang sama, dan ikut berdiskusi.",
    h("div", { style: "display:grid;gap:10px" }, h("h2", { text: "Mari bekerja bersama" }),
      h("p", { class: "redup", text: "Terbuka untuk siapa saja yang peduli pada pemulihan alam: pegiat, peneliti, mahasiswa, warga, dan mitra." })),
    h("div", { class: "baris" }, h("a", { class: "tombol utama", href: "#/masuk", text: "Masuk" }), h("a", { class: "tombol", href: "#/daftar", text: "Daftar gratis" })),
    h("p", { class: "redup kecil" }, "Anggota tim Dareindo bisa masuk dengan akun yang sama seperti di ", h("a", { href: "/tim/", text: "aplikasi kontributor" }), "."));
}
function formMasukDaftar(daftar) {
  const galat = h("p", { class: "galat", hidden: true });
  const nama = h("input", { required: true, maxlength: 80, minlength: 2, autocomplete: "name", id: "nama" });
  const email = h("input", { type: "email", required: true, autocomplete: "username", id: "email" });
  const sandi = h("input", { type: "password", required: true, minlength: daftar ? 8 : null, autocomplete: daftar ? "new-password" : "current-password", id: "sandi" });
  const setuju = h("input", { type: "checkbox", required: true });
  const tombol = h("button", { class: "utama", type: "submit", text: daftar ? "Buat akun" : "Masuk" });
  const form = h("form", { class: "formulir", onsubmit: async ev => {
    ev.preventDefault(); galat.hidden = true; tombol.disabled = true;
    try {
      S = daftar ? await D.daftar(nama.value.trim(), email.value.trim(), sandi.value) : await D.masuk(email.value.trim(), sandi.value);
      location.hash = "#/"; tampil();
    } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
    finally { tombol.disabled = false; }
  } },
    daftar ? h("label", null, "Nama lengkap", nama) : null,
    h("label", null, "Email", email),
    h("label", null, daftar ? "Kata sandi (minimal 8 karakter)" : "Kata sandi", sandi),
    daftar ? h("label", { class: "centang" }, setuju, h("span", null, "Saya setuju dengan ", h("a", { href: "/syarat/", target: "_blank", text: "Syarat" }), " dan ", h("a", { href: "/privasi/", target: "_blank", text: "Kebijakan Privasi" }), ". Nama saya terlihat oleh anggota divisi yang sama.")) : null,
    galat, tombol);
  return { form, email, galat };
}
function halamanMasuk() {
  const { form, email, galat } = formMasukDaftar(false);
  const lupa = h("button", { type: "button", class: "polos kecil", text: "Lupa kata sandi?", onclick: async () => {
    if (!email.value.trim()) { galat.textContent = "Isi email Anda dulu, lalu tekan Lupa kata sandi."; galat.hidden = false; return; }
    try { await D.lupaSandi(email.value.trim()); toast("Jika email terdaftar, tautan atur ulang sandi sudah dikirim."); } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
  } });
  return bingkai("Masuk ke Ruang Kolaborasi.", "Gunakan email dan kata sandi Anda.",
    h("h2", { text: "Masuk" }), form,
    h("div", { class: "baris antara" }, lupa, h("span", { class: "kecil" }, "Belum punya akun? ", h("a", { href: "#/daftar", text: "Daftar" }))));
}
function halamanDaftar() {
  const { form } = formMasukDaftar(true);
  return bingkai("Bergabung dengan Ruang Kolaborasi.", "Daftar gratis dengan email. Setelah itu, verifikasi email Anda dan pilih divisi yang ingin Anda ikuti.",
    h("h2", { text: "Daftar" }), form,
    h("p", { class: "kecil" }, "Sudah punya akun? ", h("a", { href: "#/masuk", text: "Masuk" })));
}
function halamanVerifikasi() {
  const galat = h("p", { class: "galat", hidden: true });
  return bingkai("Satu langkah lagi.", "Kami perlu memastikan email ini benar milik Anda sebelum membuka ruang divisi.",
    h("h2", { text: "Verifikasi email Anda" }),
    h("p", null, "Kami sudah mengirim tautan verifikasi ke ", h("b", { text: S.email }), ". Buka email itu, klik tautannya, lalu kembali ke sini."),
    h("p", { class: "redup kecil", text: "Tidak ada di kotak masuk? Periksa folder Spam atau Promosi." }), galat,
    h("div", { class: "baris" },
      h("button", { class: "utama", text: "Saya sudah verifikasi", onclick: async () => {
        S = await D.cekVerifikasi();
        if (S.terverifikasi) { toast("Email terverifikasi. Selamat datang!"); tampil(); }
        else { galat.textContent = "Email belum terverifikasi. Klik dulu tautan di email Anda."; galat.hidden = false; }
      } }),
      h("button", { text: "Kirim ulang email", onclick: async () => { try { await D.kirimVerifikasi(); toast("Email verifikasi dikirim ulang."); } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; } } })),
    h("button", { class: "polos kecil", style: "justify-self:start", text: "Keluar", onclick: keluar }));
}
async function keluar() { await D.keluar(); S = null; location.hash = "#/"; tampil(); }

/* ------------------------------------------------------------ Setelah masuk */
function kepalaAtas() {
  const nama = S.tim ? S.tim.nama : S.profil ? S.profil.nama : S.email;
  return h("header", { class: "ruang-atas" }, h("div", { class: "ruang-atas-isi" }, merek(),
    h("nav", { class: "baris" },
      S.tim ? h("a", { class: "polos tombol kecil", href: "/tim/", text: "Aplikasi tim" }) : null,
      h("a", { class: "polos tombol kecil", href: "#/profil", text: nama }),
      h("button", { class: "polos kecil", text: "Keluar", onclick: keluar }))));
}
function halamanBeranda() {
  const saya = divisiSaya();
  const sapa = (S.tim ? S.tim.nama : S.profil ? S.profil.nama : "").split(" ")[0];
  const kartu = d => h("a", { class: "kartu ruang-kartu" + (saya.includes(d.kunci) ? " ikut" : ""), href: "#/divisi/" + d.kunci },
    h("span", { class: "ruang-ikon", "aria-hidden": "true", text: d.ikon }),
    h("b", { text: d.nama }), h("span", { class: "kecil redup", text: d.ringkas }),
    saya.includes(d.kunci) ? h("span", { class: "lencana", text: "Divisi Anda" }) : h("span", { class: "kecil tautan", text: "Lihat divisi →" }));
  const urut = [...DIVISI].sort((a, b) => saya.includes(b.kunci) - saya.includes(a.kunci));
  return [
    h("div", { class: "kepala-isi" }, h("div", null, h("h1", { text: "Halo" + (sapa ? ", " + sapa : "") + "." }),
      h("p", { class: "redup", text: saya.length ? "Anda bergabung di " + saya.length + " divisi. Buka divisi untuk berdiskusi dengan anggotanya." : "Pilih divisi yang ingin Anda ikuti. Anda bisa bergabung di lebih dari satu divisi." }))),
    S.tim ? h("div", { class: "info kecil", text: "Sebagai anggota tim Dareindo, Anda bisa membuka dan menulis di semua divisi." }) : null,
    h("div", { class: "ruang-grid" }, urut.map(kartu)),
  ];
}
async function halamanDivisi(d) {
  const saya = divisiSaya(), ikut = saya.includes(d.kunci), boleh = ikut || !!S.tim;
  const tombolIkut = h("button", { class: ikut ? "" : "utama", text: ikut ? "Keluar dari divisi" : "Gabung divisi ini", onclick: async () => {
    tombolIkut.disabled = true;
    const baru = ikut ? saya.filter(k => k !== d.kunci) : [...saya, d.kunci];
    try { await D.simpanDivisi(S, baru); S = await D.sesi(); toast(ikut ? "Anda keluar dari " + d.nama + "." : "Selamat bergabung di " + d.nama + "."); tampil(); }
    catch (e) { toast(pesanGalat(e)); tombolIkut.disabled = false; }
  } });
  const kepala = h("div", { class: "ruang-kepala-divisi" },
    h("a", { href: "#/", class: "kecil", text: "← Semua divisi" }),
    h("div", { class: "kepala-isi" }, h("div", { class: "baris", style: "gap:14px;align-items:center" }, h("span", { class: "ruang-ikon besar", "aria-hidden": "true", text: d.ikon }), h("div", null, h("h1", { text: d.nama }), h("p", { class: "redup", text: d.ringkas }))), tombolIkut));
  const fokus = h("div", { class: "kotak" }, h("h2", { text: "Fokus kerja" }), h("ul", { class: "ruang-fokus" }, d.fokus.map(f => h("li", { text: f }))));
  if (!boleh) return [kepala, fokus, h("div", { class: "kotak ruang-kunci" }, h("h2", { text: "Papan diskusi" }), h("p", { class: "redup", text: "Gabung divisi ini untuk membaca dan menulis di papan diskusinya." }))];
  return [kepala, fokus, await papan(d)];
}
async function papan(d) {
  const daftar = h("div", { class: "daftar" });
  const muat = async () => {
    const list = await D.pesan.daftar(d.kunci);
    daftar.replaceChildren(...(list.length ? list.map(p => h("article", { class: "butir ruang-pesan" },
      h("div", null,
        h("div", { class: "kecil" }, h("b", { text: p.nama }), p.tim ? h("span", { class: "lencana", text: "Tim Dareindo" }) : null, h("span", { class: "redup", text: " · " + waktu(p.dibuat) })),
        h("p", { class: "ruang-teks", text: p.isi })),
      p.uid === S.uid || (S.tim && S.tim.admin) ? h("div", { class: "aksi" }, h("button", { class: "polos kecil bahaya", text: "Hapus", onclick: async () => { if (confirm("Hapus pesan ini?")) { await D.pesan.hapus(d.kunci, p.id); muat(); } } })) : null))
      : [h("p", { class: "kosong", text: "Belum ada pesan. Mulailah dengan memperkenalkan diri." })]));
  };
  const isi = h("textarea", { required: true, maxlength: MAKS_PESAN, placeholder: "Tulis pesan untuk anggota divisi " + d.nama, rows: 3 });
  const tombol = h("button", { class: "utama", text: "Kirim" });
  const form = h("form", { class: "formulir", onsubmit: async ev => {
    ev.preventDefault(); const t = isi.value.trim(); if (!t) return;
    tombol.disabled = true;
    try { await D.pesan.kirim(S, d.kunci, t); isi.value = ""; await muat(); }
    catch (e) { toast(pesanGalat(e)); }
    finally { tombol.disabled = false; }
  } }, h("label", null, "Pesan baru", isi), h("div", { class: "baris antara" }, h("span", { class: "kecil redup", text: "Terlihat oleh semua anggota divisi ini dan tim Dareindo." }), tombol));
  await muat();
  return h("div", { class: "kotak" }, h("div", { class: "baris antara" }, h("h2", { text: "Papan diskusi" }), h("button", { class: "polos kecil", text: "Muat ulang", onclick: muat })), form, daftar);
}
function halamanProfil() {
  if (S.tim && !S.profil) return [h("div", { class: "kepala-isi" }, h("h1", { text: "Profil" })), h("div", { class: "kotak" }, h("p", null, "Nama Anda diambil dari profil di ", h("a", { href: "/tim/#/profil", text: "aplikasi tim" }), "."))];
  const nama = h("input", { required: true, minlength: 2, maxlength: 80, value: S.profil.nama });
  return [h("div", { class: "kepala-isi" }, h("div", null, h("h1", { text: "Profil" }), h("p", { class: "redup", text: S.email }))),
    h("form", { class: "kotak formulir", onsubmit: async ev => { ev.preventDefault(); await D.ubahNama(nama.value.trim()); S = await D.sesi(); toast("Nama disimpan."); tampil(); } },
      h("label", null, "Nama yang terlihat di papan diskusi", nama), h("div", { class: "baris" }, h("button", { class: "utama", text: "Simpan" }))),
    h("div", { class: "kotak" }, h("h2", { text: "Divisi Anda" }),
      divisiSaya().length ? h("div", { class: "baris" }, divisiSaya().map(k => CARI[k] && h("a", { class: "tombol kecil", href: "#/divisi/" + k, text: CARI[k].ikon + " " + CARI[k].nama }))) : h("p", { class: "redup", text: "Belum ada. Pilih divisi di halaman utama." })),
    h("p", { class: "kecil redup" }, "Ingin menghapus akun? Kirim email ke ", h("a", { href: "mailto:contribute@dareindo.com", text: "contribute@dareindo.com" }), ".")];
}

mulai().catch(e => { $("#app").replaceChildren(h("div", { class: "info peringatan", style: "margin:40px", text: "Ruang Kolaborasi gagal dimuat: " + pesanGalat(e) })); });
