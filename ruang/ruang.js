// Ruang Kolaborasi Dareindo: divisi terbuka tanpa akun; ajukan akses (relawan / berbayar) untuk ikut papan diskusi.
// Rute hash: #/ (semua divisi), #/divisi/<kunci>, #/ajukan/<kunci>, #/masuk, #/profil.
import { buatData, MAKS_PESAN, beritahuPengajuan } from "./data.js?v=2026122803";
import { DIVISI, CARI } from "./divisi.js?v=2026122803";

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
const MINAT = [["relawan", "Relawan", "Membantu tanpa bayaran, sesuai waktu luang Anda."], ["berbayar", "Kontributor berbayar", "Bekerja dengan imbalan untuk tugas yang disepakati."], ["keduanya", "Keduanya bisa", "Terbuka untuk dua-duanya, tergantung kebutuhan."]];
const NAMA_MINAT = Object.fromEntries(MINAT.map(m => [m[0], m[1]]));

let D, S = null;

async function mulai() {
  D = await buatData();
  try { S = await D.sesi(); } catch { S = null; }
  addEventListener("hashchange", tampil);
  tampil();
}
const rute = () => location.hash.replace(/^#\/?/, "").split("/");
const diajukan = () => (S && S.profil && S.profil.divisi) || [];
const disetujui = () => (S && S.profil && S.profil.akses) || [];
// "anggota" = boleh membuka papan, "menunggu" = sudah diajukan, null = belum.
const status = k => !S ? null : S.tim ? "anggota" : diajukan().includes(k) ? (disetujui().includes(k) && S.terverifikasi ? "anggota" : "menunggu") : null;

async function tampil() {
  scrollTo(0, 0);
  const [r, arg] = rute();
  const isi = h("main", { class: "ruang-isi" }, h("p", { class: "memuat", text: "Memuat…" }));
  $("#app").replaceChildren(...[pitaDemo(), kepalaAtas(), pitaVerifikasi(), isi].filter(Boolean));
  try {
    const bagian = r === "divisi" && CARI[arg] ? await halamanDivisi(CARI[arg])
      : r === "ajukan" ? halamanAjukan(CARI[arg] ? arg : null)
      : r === "masuk" ? (S ? (location.hash = "#/", []) : halamanMasuk())
      : r === "profil" && S ? halamanProfil()
      : halamanBeranda();
    isi.replaceChildren(...bagian.filter(Boolean));
  } catch (e) { isi.replaceChildren(h("div", { class: "info peringatan", text: pesanGalat(e) })); }
}

/* ------------------------------------------------------------ Kerangka */
function pitaDemo() {
  return D.demo ? h("div", { class: "pita-demo" }, "Mode demo: data hanya di browser ini. Akun contoh demo@contoh.id, sandi demo1234. ",
    S && diajukan().some(k => !disetujui().includes(k)) ? h("button", { class: "polos kecil", text: "Setujui pengajuan saya", onclick: async () => { await D.setujuiDemo(); S = await D.sesi(); tampil(); } }) : null,
    h("button", { class: "polos kecil", text: "Atur ulang", onclick: () => D.aturUlang() })) : null;
}
function merek() {
  return h("a", { class: "merek", href: "#/" }, h("img", { src: "/assets/logo/dareindo-logo-spanduk.svg", alt: "" }), h("div", null, h("b", { text: "Dareindo" }), h("span", { text: "Ruang Kolaborasi" })));
}
const namaSaya = () => S ? (S.tim ? S.tim.nama : S.profil ? S.profil.nama : S.email) : "";
function kepalaAtas() {
  return h("header", { class: "ruang-atas" }, h("div", { class: "ruang-atas-isi" }, merek(),
    h("nav", { class: "baris" },
      h("a", { class: "polos tombol kecil", href: "/", text: "dareindo.com" }),
      S && S.tim ? h("a", { class: "polos tombol kecil", href: "/tim/", text: "Aplikasi tim" }) : null,
      S ? [h("a", { class: "polos tombol kecil", href: "#/profil", text: namaSaya() }), h("button", { class: "polos kecil", text: "Keluar", onclick: keluar })]
        : h("a", { class: "tombol kecil", href: "#/masuk", text: "Masuk" }))));
}
function pitaVerifikasi() {
  if (!S || S.terverifikasi || S.tim) return null;
  return h("div", { class: "ruang-pita" }, h("div", { class: "ruang-pita-isi" },
    h("span", null, "Verifikasi email Anda: buka tautan yang kami kirim ke ", h("b", { text: S.email }), ". Periksa juga folder Spam."),
    h("span", { class: "baris" },
      h("button", { class: "utama kecil", text: "Saya sudah verifikasi", onclick: async () => { S = await D.cekVerifikasi(); toast(S.terverifikasi ? "Email terverifikasi. Terima kasih!" : "Email belum terverifikasi. Klik dulu tautan di email Anda."); tampil(); } }),
      h("button", { class: "kecil", text: "Kirim ulang", onclick: async () => { try { await D.kirimVerifikasi(); toast("Email verifikasi dikirim ulang."); } catch (e) { toast(pesanGalat(e)); } } }))));
}
async function keluar() { await D.keluar(); S = null; location.hash = "#/"; tampil(); }
const lencana = k => { const st = status(k); return st === "anggota" ? h("span", { class: "lencana", text: "Divisi Anda" }) : st === "menunggu" ? h("span", { class: "lencana kuning", text: "Menunggu persetujuan" }) : null; };

/* ------------------------------------------------------------ Semua divisi (tanpa login) */
function halamanBeranda() {
  const kartu = d => h("a", { class: "kartu ruang-kartu" + (status(d.kunci) === "anggota" ? " ikut" : ""), href: "#/divisi/" + d.kunci },
    h("span", { class: "ruang-ikon", "aria-hidden": "true", text: d.ikon }),
    h("b", { text: d.nama }), h("span", { class: "kecil redup", text: d.ringkas }),
    lencana(d.kunci) || h("span", { class: "kecil tautan", text: "Lihat divisi →" }));
  const urut = [...DIVISI].sort((a, b) => !!status(b.kunci) - !!status(a.kunci));
  return [
    h("section", { class: "ruang-pembuka" },
      h("h1", { text: S ? "Halo, " + namaSaya().split(" ")[0] + "." : "Ruang Kolaborasi." }),
      h("p", { class: "lead", text: "Ruang kerja bersama untuk memulihkan lahan kritis. Pilih divisi yang sesuai minat Anda, lalu ajukan akses sebagai relawan atau kontributor berbayar." }),
      h("ol", { class: "ruang-langkah" }, h("li", null, h("b", { text: "Pilih divisi" }), " yang Anda minati."), h("li", null, h("b", { text: "Ajukan akses" }), " sebagai relawan atau kontributor berbayar."), h("li", null, h("b", { text: "Mulai berkolaborasi" }), " di papan diskusi setelah disetujui."))),
    S && S.tim ? h("div", { class: "info kecil", text: "Sebagai anggota tim Dareindo, Anda bisa membuka dan menulis di semua divisi." }) : null,
    h("div", { class: "ruang-grid" }, urut.map(kartu)),
  ];
}

/* ------------------------------------------------------------ Satu divisi */
async function halamanDivisi(d) {
  const st = status(d.kunci);
  const aksi = st === "anggota" && !S.tim ? h("button", { text: "Keluar dari divisi", onclick: async ev => {
      if (!confirm("Keluar dari " + d.nama + "?")) return;
      ev.target.disabled = true; await D.keluarDivisi(S, d.kunci); S = await D.sesi(); toast("Anda keluar dari " + d.nama + "."); tampil();
    } })
    : st === "menunggu" ? h("span", { class: "lencana kuning", text: "Menunggu persetujuan" })
    : !st ? h("a", { class: "tombol utama", href: "#/ajukan/" + d.kunci, text: "Ajukan akses" }) : null;
  const kepala = h("div", { class: "ruang-kepala-divisi" },
    h("a", { href: "#/", class: "kecil", text: "← Semua divisi" }),
    h("div", { class: "kepala-isi" }, h("div", { class: "baris", style: "gap:14px;align-items:center;flex-wrap:nowrap" }, h("span", { class: "ruang-ikon besar", "aria-hidden": "true", text: d.ikon }), h("div", null, h("h1", { text: d.nama }), h("p", { class: "redup", text: d.ringkas }))), aksi));
  const fokus = h("div", { class: "kotak" }, h("h2", { text: "Fokus kerja" }), h("ul", { class: "ruang-fokus" }, d.fokus.map(f => h("li", { text: f }))));
  if (st === "anggota") return [kepala, fokus, await papan(d)];
  const kunci = st === "menunggu"
    ? h("div", { class: "kotak ruang-kunci" }, h("h2", { text: "Papan diskusi" }),
        h("p", { class: "redup", text: disetujui().includes(d.kunci) && !S.terverifikasi ? "Akses Anda sudah disetujui. Verifikasi email Anda untuk membuka papan diskusi." : "Pengajuan Anda sedang ditinjau tim Dareindo. Papan diskusi terbuka setelah disetujui." }))
    : h("div", { class: "kotak ruang-ajak" }, h("h2", { text: "Ingin ikut di divisi ini?" }),
        h("p", { text: "Ajukan akses sebagai relawan atau kontributor berbayar. Setelah disetujui, Anda bisa membaca dan menulis di papan diskusi divisi ini." }),
        h("div", { class: "baris" }, h("a", { class: "tombol utama", href: "#/ajukan/" + d.kunci, text: "Ajukan akses sebagai kontributor" })));
  return [kepala, fokus, kunci];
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

/* ------------------------------------------------------------ Ajukan akses */
function halamanAjukan(pilih) {
  const sudah = diajukan();
  const galat = h("p", { class: "galat", hidden: true });
  const kotakDivisi = DIVISI.map(d => h("label", { class: "centang ruang-pilih" },
    h("input", { type: "checkbox", name: "divisi", value: d.kunci, checked: d.kunci === pilih || sudah.includes(d.kunci), disabled: disetujui().includes(d.kunci) }),
    h("span", null, d.ikon + " " + d.nama)));
  const minatAwal = (S && S.profil && S.profil.minat) || "";
  const pilihMinat = MINAT.map(([k, label, ket]) => h("label", { class: "centang ruang-pilih" },
    h("input", { type: "radio", name: "minat", value: k, required: true, checked: k === minatAwal }), h("span", null, h("b", { text: label }), h("br"), h("span", { class: "kecil redup", text: ket }))));
  const pesan = h("textarea", { name: "pesan", maxlength: 1000, rows: 3, placeholder: "Keahlian, pengalaman, atau waktu yang bisa Anda berikan (opsional)", value: (S && S.profil && S.profil.pesan) || "" });
  const nama = h("input", { required: true, minlength: 2, maxlength: 80, autocomplete: "name", id: "nama" });
  const email = h("input", { type: "email", required: true, autocomplete: "username", id: "email" });
  const sandi = h("input", { type: "password", required: true, minlength: 8, autocomplete: "new-password", id: "sandi" });
  const tombol = h("button", { class: "utama", type: "submit", text: "Kirim pengajuan" });
  const form = h("form", { class: "formulir", onsubmit: async ev => {
    ev.preventDefault(); galat.hidden = true;
    const divisi = [...form.querySelectorAll("input[name=divisi]:checked")].map(i => i.value);
    if (!divisi.length) { galat.textContent = "Pilih minimal satu divisi."; galat.hidden = false; return; }
    const isian = { divisi, minat: form.querySelector("input[name=minat]:checked").value, pesan: pesan.value.trim() };
    tombol.disabled = true;
    try {
      if (S) { await D.ajukan(S, isian); S = await D.sesi(); }
      else S = await D.daftar(nama.value.trim(), email.value.trim(), sandi.value, isian);
      beritahuPengajuan({ Nama: namaSaya(), Email: S.email, Divisi: divisi.map(k => CARI[k].nama).join(", "), Sebagai: NAMA_MINAT[isian.minat], Cerita: isian.pesan || "-",
        Tinjau: location.origin + "/tim/#/admin-kolaborator" });
      $("#app main").replaceChildren(terkirim());
    } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
    finally { tombol.disabled = false; }
  } },
    h("fieldset", { class: "ruang-set" }, h("legend", { text: "Divisi yang Anda minati" }), h("div", { class: "ruang-pilihan" }, kotakDivisi)),
    h("fieldset", { class: "ruang-set" }, h("legend", { text: "Anda tertarik sebagai" }), h("div", { class: "ruang-pilihan tiga" }, pilihMinat)),
    h("label", null, "Ceritakan sedikit tentang Anda", pesan),
    S ? null : h("fieldset", { class: "ruang-set" }, h("legend", { text: "Buat akun" }),
      h("p", { class: "kecil redup" }, "Akun dipakai untuk masuk ke papan diskusi setelah disetujui. Sudah punya akun? ", h("a", { href: "#/masuk", text: "Masuk dulu" }), "."),
      h("div", { class: "dua" }, h("label", null, "Nama lengkap", nama), h("label", null, "Email", email)),
      h("label", null, "Kata sandi (minimal 8 karakter)", sandi),
      h("label", { class: "centang" }, h("input", { type: "checkbox", required: true }), h("span", null, "Saya setuju dengan ", h("a", { href: "/syarat/", target: "_blank", text: "Syarat" }), " dan ", h("a", { href: "/privasi/", target: "_blank", text: "Kebijakan Privasi" }), ". Nama saya terlihat oleh anggota divisi yang sama."))),
    galat, h("div", { class: "baris" }, tombol, h("a", { href: pilih ? "#/divisi/" + pilih : "#/", class: "kecil", text: "Batal" })));
  return [h("a", { href: pilih ? "#/divisi/" + pilih : "#/", class: "kecil", text: "← Kembali" }),
    h("div", { class: "kepala-isi" }, h("div", null, h("h1", { text: "Ajukan akses sebagai kontributor" }), h("p", { class: "redup", text: "Tim Dareindo meninjau setiap pengajuan. Kami menghubungi Anda lewat email." }))),
    h("div", { class: "kotak" }, form)];
}
function terkirim() {
  return h("div", { class: "kotak ruang-terkirim" }, h("span", { class: "ruang-ikon besar", "aria-hidden": "true", text: "🌱" }),
    h("h1", { text: "Pengajuan terkirim." }),
    h("p", { text: "Terima kasih. Tim Dareindo akan meninjau pengajuan Anda dan mengabari lewat email. Setelah disetujui, papan diskusi divisi terbuka untuk Anda." }),
    S && !S.terverifikasi && !S.tim ? h("p", { class: "info kecil" }, "Sementara itu, verifikasi email Anda lewat tautan yang kami kirim ke ", h("b", { text: S.email }), ".") : null,
    h("div", { class: "baris" }, h("a", { class: "tombol utama", href: "#/", text: "Kembali ke semua divisi" })));
}

/* ------------------------------------------------------------ Masuk & profil */
function halamanMasuk() {
  const galat = h("p", { class: "galat", hidden: true });
  const email = h("input", { type: "email", required: true, autocomplete: "username", id: "email" });
  const sandi = h("input", { type: "password", required: true, autocomplete: "current-password", id: "sandi" });
  const tombol = h("button", { class: "utama", type: "submit", text: "Masuk" });
  const form = h("form", { class: "formulir", onsubmit: async ev => {
    ev.preventDefault(); galat.hidden = true; tombol.disabled = true;
    try { S = await D.masuk(email.value.trim(), sandi.value); location.hash = "#/"; tampil(); }
    catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
    finally { tombol.disabled = false; }
  } }, h("label", null, "Email", email), h("label", null, "Kata sandi", sandi), galat, tombol);
  const lupa = h("button", { type: "button", class: "polos kecil", text: "Lupa kata sandi?", onclick: async () => {
    if (!email.value.trim()) { galat.textContent = "Isi email Anda dulu, lalu tekan Lupa kata sandi."; galat.hidden = false; return; }
    try { await D.lupaSandi(email.value.trim()); toast("Jika email terdaftar, tautan atur ulang sandi sudah dikirim."); } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
  } });
  return [h("div", { class: "kotak ruang-masuk" }, h("h1", { text: "Masuk" }),
    h("p", { class: "redup", text: "Untuk kontributor yang sudah mengajukan akses, dan anggota tim Dareindo." }), form,
    h("div", { class: "baris antara" }, lupa, h("span", { class: "kecil" }, "Belum punya akun? ", h("a", { href: "#/ajukan", text: "Ajukan akses" }))))];
}
function halamanProfil() {
  if (S.tim && !S.profil) return [h("div", { class: "kepala-isi" }, h("h1", { text: "Profil" })), h("div", { class: "kotak" }, h("p", null, "Nama Anda diambil dari profil di ", h("a", { href: "/tim/#/profil", text: "aplikasi tim" }), "."))];
  const nama = h("input", { required: true, minlength: 2, maxlength: 80, value: S.profil ? S.profil.nama : "" });
  const baris = k => CARI[k] && h("a", { class: "butir ruang-butir-divisi", href: "#/divisi/" + k }, h("span", { text: CARI[k].ikon + " " + CARI[k].nama }), lencana(k));
  return [h("div", { class: "kepala-isi" }, h("div", null, h("h1", { text: "Profil" }), h("p", { class: "redup", text: S.email }))),
    S.profil ? h("form", { class: "kotak formulir", onsubmit: async ev => { ev.preventDefault(); await D.ubahNama(nama.value.trim()); S = await D.sesi(); toast("Nama disimpan."); tampil(); } },
      h("label", null, "Nama yang terlihat di papan diskusi", nama), h("div", { class: "baris" }, h("button", { class: "utama", text: "Simpan" }))) : null,
    h("div", { class: "kotak" }, h("div", { class: "baris antara" }, h("h2", { text: "Divisi Anda" }), h("a", { class: "tombol kecil", href: "#/ajukan", text: "+ Ajukan divisi lain" })),
      S.profil && S.profil.minat ? h("p", { class: "kecil redup", text: "Tertarik sebagai: " + NAMA_MINAT[S.profil.minat] }) : null,
      diajukan().length ? h("div", { class: "daftar" }, diajukan().map(baris)) : h("p", { class: "redup", text: "Belum ada. Pilih divisi di halaman utama." })),
    h("p", { class: "kecil redup" }, "Ingin menghapus akun? Kirim email ke ", h("a", { href: "mailto:contribute@dareindo.com", text: "contribute@dareindo.com" }), ".")];
}

mulai().catch(e => { $("#app").replaceChildren(h("div", { class: "info peringatan", style: "margin:40px", text: "Ruang Kolaborasi gagal dimuat: " + pesanGalat(e) })); });
