// Aplikasi alur kerja tim Dareindo: sambutan, masuk, dasbor anggota dan admin.
// Rute memakai hash (#/jam, #/tugas, ...) agar berjalan di GitHub Pages tanpa server.
import { buatData, PERAN, MAKS_JAM } from "./data.js?v=2026122802";
import { halamanKontributor } from "./kontributor.js?v=2026122802";
import { DIVISI } from "/ruang/divisi.js?v=2026122802";

const J = 3600e3, H = 864e5, WIB = 7 * J;
const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const w = ms => new Date(ms + WIB);
const p2 = n => String(n).padStart(2, "0");
const awalHari = ms => Math.floor((ms + WIB) / H) * H - WIB;
const awalMinggu = ms => { const d = awalHari(ms); return d - ((w(d).getUTCDay() + 6) % 7) * H; };
const jamMenit = ms => p2(w(ms).getUTCHours()) + ":" + p2(w(ms).getUTCMinutes());
const tglISO = ms => { const d = w(ms); return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()); };
const tgl = ms => { const d = w(ms); return d.getUTCDate() + " " + BULAN[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
const tglTeks = iso => iso ? tgl(Date.parse(iso + (iso.length === 10 ? "T00:00:00+07:00" : ""))) : "";
const dariWIB = (t, jm) => { const [y, m, d] = t.split("-").map(Number); const [hh, mm] = jm.split(":").map(Number); return Date.UTC(y, m - 1, d, hh, mm) - WIB; };
const durasi = ms => { const m = Math.round(Math.max(0, ms) / 60000); return Math.floor(m / 60) + " j " + p2(m % 60) + " m"; };
const akhir = e => e.selesai || Math.min(Date.now(), e.mulai + MAKS_JAM);
const irisan = (e, a, b) => Math.max(0, Math.min(akhir(e), b) - Math.max(e.mulai, a));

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
function toast(pesan) { const t = $("#toast"); t.textContent = pesan; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3500); }
const GALAT_FIREBASE = {
  "auth/invalid-credential": "Email atau kata sandi salah.", "auth/wrong-password": "Email atau kata sandi salah.", "auth/user-not-found": "Email atau kata sandi salah.",
  "auth/invalid-email": "Format email tidak valid.", "auth/user-disabled": "Akun ini dinonaktifkan. Hubungi admin.",
  "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.", "auth/weak-password": "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.",
  "auth/requires-recent-login": "Demi keamanan, keluar lalu masuk lagi sebelum mengganti kata sandi.", "auth/network-request-failed": "Tidak tersambung ke server. Periksa koneksi internet.",
  "permission-denied": "Anda tidak punya akses untuk tindakan ini.", "unavailable": "Server sedang tidak bisa dihubungi. Coba lagi sebentar lagi.",
};
const pesanGalat = e => {
  if (e && GALAT_FIREBASE[e.code]) return GALAT_FIREBASE[e.code];
  const m = (e && (e.message || e.error_description)) || "";
  if (/Invalid login credentials/i.test(m)) return "Email atau kata sandi salah.";
  if (/fetch|network/i.test(m)) return "Tidak tersambung ke server. Periksa koneksi internet.";
  return m || "Terjadi kesalahan. Coba lagi.";
};

let D, saya = null, nama = new Map(), detak;
const RUTE_ANGGOTA = [
  ["dasbor", "Beranda", "🏠"], ["jam", "Jam kerja", "⏱"], ["tugas", "Tugas", "✅"],
  ["laporan", "Laporan lapangan", "📍"], ["pengumuman", "Pengumuman", "📣"], ["profil", "Profil", "👤"],
];
const RUTE_ADMIN = [["admin-anggota", "Anggota tim", "👥"], ["admin-kontributor", "Data kontributor", "🌱"], ["admin-kolaborator", "Ruang Kolaborasi", "🤝"], ["admin-rekap", "Rekap jam", "📊"]];

async function mulai() {
  D = await buatData();
  try { saya = await D.sesi(); } catch { saya = null; }
  addEventListener("hashchange", tampil);
  tampil();
}

async function tampil() {
  clearInterval(detak);
  const rute = (location.hash.replace(/^#\/?/, "") || "").split("?")[0];
  const app = $("#app");
  if (!saya) return app.replaceChildren(rute === "masuk" ? halamanMasuk() : halamanSambutan());
  if (saya.aktif === false) { await D.keluar(); saya = null; toast("Akun Anda dinonaktifkan."); return tampil(); }
  const semua = [...RUTE_ANGGOTA, ...(saya.admin ? RUTE_ADMIN : [])];
  const aktif = semua.find(r => r[0] === rute) ? rute : "dasbor";
  if (saya.admin && !nama.size) await muatNama();
  const isi = h("main", { class: "isi" }, h("p", { class: "memuat", text: "Memuat…" }));
  app.replaceChildren(kerangka(aktif, isi));
  try { isi.replaceChildren(...[].concat(await HALAMAN[aktif]())); }
  catch (e) { isi.replaceChildren(h("div", { class: "info peringatan", text: pesanGalat(e) })); }
}
async function muatNama() { try { (await D.anggota.daftar()).forEach(a => nama.set(a.id, a)); } catch {} }
const namaDari = id => (id === saya.id ? saya.nama : (nama.get(id) || {}).nama) || "Anggota";

/* ------------------------------------------------------------ Sambutan & masuk */
function merek() {
  return h("a", { class: "merek", href: "#/" }, h("img", { src: "/assets/logo/dareindo-logo-spanduk.svg", alt: "" }), h("div", null, h("b", { text: "Dareindo" }), h("span", { text: "Ruang kerja tim" })));
}
function pitaDemo() { return D.demo ? h("div", { class: "pita-demo" }, "Mode demo: data hanya tersimpan di browser ini. Coba masuk dengan admin@dareindo.com, sandi demo1234.") : null; }
function halamanSambutan() {
  return h("div", null, pitaDemo(), h("div", { class: "sambutan" },
    h("div", { class: "gambar" }, h("h1", { text: "Selamat datang, tim Dareindo." }), h("p", { text: "Satu tempat untuk jam kerja, tugas, laporan lapangan, dan kabar terbaru dari tim." })),
    h("div", { class: "panel" }, merek(),
      h("div", { style: "display:grid;gap:10px" }, h("h2", { text: "Ruang kerja internal" }), h("p", { class: "redup", text: "Khusus anggota tim PT Daya Reforestasi Indonesia: web developer, koordinator lapangan, HR, dan marketing." })),
      h("div", { class: "baris" }, h("a", { class: "tombol utama", href: "#/masuk", text: "Masuk" })),
      h("p", { class: "redup kecil" }, "Belum punya akun? Akun dibuat oleh admin. Hubungi ", h("a", { href: "mailto:admin@dareindo.com", text: "admin@dareindo.com" }), "."))));
}
function halamanMasuk() {
  const galat = h("p", { class: "galat", hidden: true });
  const email = h("input", { type: "email", required: true, autocomplete: "username", id: "email" });
  const sandi = h("input", { type: "password", required: true, autocomplete: "current-password", id: "sandi" });
  const tombol = h("button", { class: "utama", type: "submit", text: "Masuk" });
  const form = h("form", { class: "formulir", onsubmit: async ev => {
    ev.preventDefault(); galat.hidden = true; tombol.disabled = true;
    try { saya = await D.masuk(email.value.trim(), sandi.value); if (!saya) throw new Error("Akun belum terdaftar sebagai anggota tim. Hubungi admin."); location.hash = "#/dasbor"; tampil(); }
    catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
    finally { tombol.disabled = false; }
  } }, h("label", null, "Email", email), h("label", null, "Kata sandi", sandi), galat, tombol);
  const lupa = h("button", { type: "button", class: "polos kecil", text: "Lupa kata sandi?", onclick: async () => {
    if (!email.value.trim()) { galat.textContent = "Isi email Anda dulu, lalu tekan Lupa kata sandi."; galat.hidden = false; return; }
    try { await D.lupaSandi(email.value.trim()); toast("Jika email terdaftar, tautan atur ulang sandi sudah dikirim."); } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
  } });
  return h("div", null, pitaDemo(), h("div", { class: "sambutan" },
    h("div", { class: "gambar" }, h("h1", { text: "Masuk ke ruang kerja." }), h("p", { text: "Gunakan email yang sudah didaftarkan admin. Tidak perlu akun Google atau akun lain." })),
    h("div", { class: "panel" }, merek(), h("h2", { text: "Masuk" }), form, h("div", { class: "baris antara" }, lupa, h("a", { href: "#/", class: "kecil", text: "Kembali" })))));
}
/* ------------------------------------------------------------ Kerangka */
function kerangka(aktif, isi) {
  const samping = h("aside", { class: "samping" });
  const tautan = ([r, label, ikon]) => h("a", { href: "#/" + r, "aria-current": r === aktif ? "page" : null, onclick: () => samping.classList.remove("buka") }, h("span", { "aria-hidden": "true", text: ikon }), label);
  samping.append(merek(), h("nav", null, RUTE_ANGGOTA.map(tautan), saya.admin ? [h("span", { class: "judul-grup", text: "Admin" }), RUTE_ADMIN.map(tautan)] : null),
    h("div", { class: "akun" }, h("b", { text: saya.nama || saya.email }), h("span", { class: "redup", text: saya.peran }),
      h("button", { class: "polos", style: "justify-self:start", text: "Keluar", onclick: async () => { await D.keluar(); saya = null; nama.clear(); location.hash = "#/"; tampil(); } }),
      D.demo ? h("button", { class: "polos kecil", style: "justify-self:start", text: "Atur ulang data demo", onclick: () => D.aturUlangDemo() }) : null));
  const tombolMenu = h("button", { "aria-label": "Buka menu", text: "☰ Menu", onclick: () => samping.classList.toggle("buka") });
  return h("div", null, pitaDemo(), h("div", { class: "kerangka" }, samping, h("div", { style: "min-width:0" }, h("div", { class: "bar-hp" }, merek(), tombolMenu), isi)));
}
const kepala = (judul, ket, ...aksi) => h("div", { class: "kepala-isi" }, h("div", null, h("h1", { text: judul }), ket ? h("p", { class: "redup", text: ket }) : null), aksi.length ? h("div", { class: "baris" }, aksi) : null);

/* ------------------------------------------------------------ Halaman */
const HALAMAN = {
  async "admin-kolaborator"() {
    const list = await D.kolaborator.daftar();
    const nm = Object.fromEntries(DIVISI.map(d => [d.kunci, d.ikon + " " + d.nama]));
    const MINAT = { relawan: "Relawan", berbayar: "Kontributor berbayar", keduanya: "Relawan atau berbayar" };
    const tunggu = k => (k.divisi || []).filter(x => !(k.akses || []).includes(x));
    const ubah = async (k, u, pesan) => { try { await D.kolaborator.ubah(k.id, u); toast(pesan); tampil(); } catch (e) { toast(pesanGalat(e)); } };
    const kartu = k => h("div", { class: "butir" },
      h("div", null, h("b", { text: k.nama }), " ", h("a", { class: "kecil", href: "mailto:" + k.email, text: k.email }),
        h("p", { class: "kecil" }, (k.divisi || []).map(x => h("span", { class: "lencana" + ((k.akses || []).includes(x) ? "" : " kuning"), style: "margin:2px 4px 2px 0", text: (nm[x] || x) + ((k.akses || []).includes(x) ? "" : " · menunggu") }))),
        h("p", { class: "kecil redup", text: [MINAT[k.minat] || "", k.dibuat ? "mendaftar " + tgl(k.dibuat) : ""].filter(Boolean).join(" · ") }),
        k.pesan ? h("p", { class: "kecil", text: "“" + k.pesan + "”" }) : null),
      h("div", { class: "aksi" },
        tunggu(k).length ? [
          h("button", { class: "utama kecil", text: "Setujui", onclick: () => ubah(k, { akses: [...new Set([...(k.akses || []), ...k.divisi])] }, k.nama + " disetujui. Kabari lewat email.") }),
          h("button", { class: "polos kecil bahaya", text: "Tolak", onclick: () => { if (confirm("Tolak pengajuan " + k.nama + " untuk " + tunggu(k).map(x => nm[x]).join(", ") + "?")) ubah(k, { divisi: k.divisi.filter(x => (k.akses || []).includes(x)) }, "Pengajuan ditolak."); } })]
        : (k.akses || []).length ? h("button", { class: "polos kecil bahaya", text: "Cabut akses", onclick: () => { if (confirm("Cabut semua akses " + k.nama + "?")) ubah(k, { akses: [] }, "Akses dicabut."); } }) : null));
    const menunggu = list.filter(k => tunggu(k).length), aktifL = list.filter(k => !tunggu(k).length && (k.akses || []).length);
    return [kepala("Ruang Kolaborasi", "Pengajuan dari dareindo.com/ruang/. Yang disetujui bisa membuka papan diskusi divisinya, tidak bisa melihat data tim.", h("a", { class: "tombol", href: "/ruang/", text: "Buka Ruang Kolaborasi" })),
      h("div", { class: "kotak" }, h("h2", null, "Menunggu persetujuan ", h("span", { class: "redup", text: "(" + menunggu.length + ")" })),
        menunggu.length ? h("div", { class: "daftar" }, menunggu.map(kartu)) : h("p", { class: "kosong", text: "Tidak ada pengajuan baru." })),
      h("div", { class: "kotak" }, h("h2", null, "Kontributor aktif ", h("span", { class: "redup", text: "(" + aktifL.length + ")" })),
        h("div", { class: "baris" }, DIVISI.map(d => h("span", { class: "lencana", text: d.ikon + " " + d.nama + ": " + aktifL.filter(k => k.akses.includes(d.kunci) && k.divisi.includes(d.kunci)).length }))),
        aktifL.length ? h("div", { class: "daftar" }, aktifL.map(kartu)) : h("p", { class: "kosong", text: "Belum ada." }))];
  },
  async dasbor() {
    const ws = awalMinggu(Date.now());
    const [jam, tugas, peng] = await Promise.all([D.jam.daftar({ userId: saya.id, dari: ws, sampai: ws + 7 * H }), D.tugas.daftar(), D.pengumuman.daftar()]);
    const totMinggu = jam.reduce((t, e) => t + irisan(e, ws, ws + 7 * H), 0);
    const tugasSaya = tugas.filter(t => t.untuk === saya.id && t.status !== "selesai");
    const sapa = (() => { const j = w(Date.now()).getUTCHours(); return j < 11 ? "Selamat pagi" : j < 15 ? "Selamat siang" : j < 18 ? "Selamat sore" : "Selamat malam"; })();
    return [kepala(sapa + ", " + (saya.nama || "").split(" ")[0] + ".", saya.peran + " · " + tgl(Date.now())),
      h("div", { class: "kartu-kartu" },
        h("a", { class: "kartu", href: "#/jam" }, h("span", { class: "redup kecil", text: "Jam kerja minggu ini" }), h("span", { class: "besar angka", text: durasi(totMinggu) }), h("span", { class: "kecil", text: "Buka pencatat jam →" })),
        h("a", { class: "kartu", href: "#/tugas" }, h("span", { class: "redup kecil", text: "Tugas terbuka untuk Anda" }), h("span", { class: "besar angka", text: String(tugasSaya.length) }), h("span", { class: "kecil", text: "Lihat tugas →" })),
        h("a", { class: "kartu", href: "#/laporan" }, h("span", { class: "redup kecil", text: "Laporan lapangan" }), h("span", { class: "besar", text: "+" }), h("span", { class: "kecil", text: "Tulis laporan →" }))),
      h("div", { class: "kotak" }, h("div", { class: "baris antara" }, h("h2", { text: "Pengumuman terbaru" }), h("a", { href: "#/pengumuman", class: "kecil", text: "Semua" })),
        peng.length ? h("div", { class: "daftar" }, peng.slice(0, 3).map(kartuPengumuman)) : h("p", { class: "kosong", text: "Belum ada pengumuman." }))];
  },

  async jam() {
    const S = { minggu: awalMinggu(Date.now()) };
    const wadah = h("div", { style: "display:grid;gap:20px" });
    const render = async () => {
      const [run, list] = await Promise.all([D.jam.berjalan(), D.jam.daftar({ userId: saya.id, dari: S.minggu, sampai: S.minggu + 7 * H })]);
      wadah.replaceChildren(panelTimer(run, render), panelMinggu(S, list, render));
    };
    await render();
    return [kepala("Jam kerja", "Nyalakan timer saat mulai bekerja, atau tambahkan jam secara manual. Waktu dalam WIB."), wadah];
  },

  async tugas() {
    const list = await D.tugas.daftar();
    const anggota = saya.admin ? [...nama.values()].filter(a => a.aktif) : [saya];
    const formBaru = h("form", { class: "kotak formulir", hidden: true, onsubmit: async ev => {
      ev.preventDefault(); const f = new FormData(ev.target);
      await D.tugas.tambah({ judul: f.get("judul").trim(), deskripsi: f.get("deskripsi").trim(), untuk: f.get("untuk"), tenggat: f.get("tenggat") || null, status: "baru" });
      toast("Tugas ditambahkan."); tampil();
    } }, h("h3", { text: "Tugas baru" }),
      h("label", null, "Judul", h("input", { name: "judul", required: true, maxlength: 140 })),
      h("label", null, "Rincian", h("textarea", { name: "deskripsi", maxlength: 2000 })),
      h("div", { class: "dua" }, h("label", null, "Untuk", h("select", { name: "untuk" }, anggota.map(a => h("option", { value: a.id, text: a.nama + (a.id === saya.id ? " (saya)" : "") + " · " + a.peran })))),
        h("label", null, "Tenggat (opsional)", h("input", { type: "date", name: "tenggat" }))),
      h("div", { class: "baris" }, h("button", { class: "utama", text: "Simpan" }), h("button", { type: "button", text: "Batal", onclick: () => (formBaru.hidden = true) })));
    const KOLOM = [["baru", "Baru"], ["dikerjakan", "Sedang dikerjakan"], ["selesai", "Selesai"]];
    const kartuTugas = t => {
      const i = KOLOM.findIndex(k => k[0] === t.status);
      const telat = t.tenggat && t.status !== "selesai" && t.tenggat < tglISO(Date.now());
      return h("div", { class: "butir" },
        h("div", null, h("b", { text: t.judul }), t.deskripsi ? h("p", { class: "kecil", text: t.deskripsi }) : null,
          h("p", { class: "kecil redup" }, saya.admin || t.dibuat_oleh === saya.id ? "Untuk " + namaDari(t.untuk) : "Dari " + namaDari(t.dibuat_oleh), t.tenggat ? [" · tenggat ", h("span", { class: telat ? "lencana kuning" : null, text: tglTeks(t.tenggat) })] : null)),
        h("div", { class: "aksi" },
          i > 0 ? h("button", { class: "polos kecil", text: "← " + KOLOM[i - 1][1], onclick: async () => { await D.tugas.ubah(t.id, { status: KOLOM[i - 1][0] }); tampil(); } }) : null,
          i < 2 ? h("button", { class: "polos kecil", text: KOLOM[i + 1][1] + " →", onclick: async () => { await D.tugas.ubah(t.id, { status: KOLOM[i + 1][0] }); tampil(); } }) : null,
          saya.admin || t.dibuat_oleh === saya.id ? h("button", { class: "polos kecil bahaya", text: "Hapus", onclick: async () => { if (confirmHapus(this)) { await D.tugas.hapus(t.id); tampil(); } } }) : null));
    };
    return [kepala("Tugas", saya.admin ? "Semua tugas tim." : "Tugas untuk Anda dan yang Anda buat.", h("button", { class: "utama", text: "+ Tugas baru", onclick: () => { formBaru.hidden = false; formBaru.querySelector("input").focus(); } })),
      formBaru,
      h("div", { class: "kolom-tugas" }, KOLOM.map(([k, label]) => { const isi = list.filter(t => t.status === k); return h("section", null, h("h3", null, label, " ", h("span", { class: "redup", text: "(" + isi.length + ")" })), isi.length ? isi.map(kartuTugas) : h("p", { class: "redup kecil", text: "Kosong." })); }))];
  },

  async laporan() {
    const list = await D.laporan.daftar();
    const berkas = h("input", { type: "file", name: "foto", accept: "image/*", multiple: true });
    const galat = h("p", { class: "galat", hidden: true });
    const form = h("form", { class: "kotak formulir", hidden: true, onsubmit: async ev => {
      ev.preventDefault(); const f = new FormData(ev.target); const tombol = ev.target.querySelector("button.utama");
      const fotos = [...berkas.files].slice(0, 6);
      tombol.disabled = true; tombol.textContent = "Mengunggah…";
      try { await D.laporan.tambah({ tanggal: f.get("tanggal"), lokasi: f.get("lokasi").trim(), isi: f.get("isi").trim(), berkas: fotos }); toast("Laporan tersimpan."); tampil(); }
      catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; tombol.disabled = false; tombol.textContent = "Simpan laporan"; }
    } }, h("h3", { text: "Laporan baru" }),
      h("div", { class: "dua" }, h("label", null, "Tanggal", h("input", { type: "date", name: "tanggal", required: true, value: tglISO(Date.now()), max: tglISO(Date.now()) })), h("label", null, "Lokasi", h("input", { name: "lokasi", required: true, maxlength: 200, placeholder: "Desa, kecamatan, kabupaten" }))),
      h("label", null, "Isi laporan", h("textarea", { name: "isi", required: true, maxlength: 5000, placeholder: "Apa yang dilihat, dikerjakan, dan perlu ditindaklanjuti" })),
      h("label", null, "Foto (maksimal 6, otomatis diperkecil)", berkas), galat,
      h("div", { class: "baris" }, h("button", { class: "utama", text: "Simpan laporan" }), h("button", { type: "button", text: "Batal", onclick: () => (form.hidden = true) })));
    const kartu = l => {
      const foto = h("div", { class: "foto-foto" });
      if (l.jumlah_foto) D.laporan.urlFoto(l.id).then(urls => foto.replaceChildren(...urls.map(u => h("a", { href: u, target: "_blank", rel: "noopener" }, h("img", { src: u, alt: "Foto laporan", loading: "lazy" })))));
      return h("div", { class: "kotak" },
        h("div", { class: "baris antara" }, h("div", null, h("h3", { text: l.lokasi }), h("p", { class: "kecil redup", text: tglTeks(l.tanggal) + (saya.admin ? " · " + namaDari(l.user_id) : "") })),
          saya.admin || l.user_id === saya.id ? h("button", { class: "polos kecil bahaya", text: "Hapus", onclick: async () => { if (confirmHapus()) { await D.laporan.hapus(l.id); tampil(); } } }) : null),
        h("p", { style: "white-space:pre-wrap", text: l.isi }), foto);
    };
    return [kepala("Laporan lapangan", saya.admin ? "Semua laporan dari tim." : "Laporan yang Anda kirim.", h("button", { class: "utama", text: "+ Laporan baru", onclick: () => (form.hidden = false) })),
      form, list.length ? list.map(kartu) : h("p", { class: "kosong", text: "Belum ada laporan." })];
  },

  async pengumuman() {
    const list = await D.pengumuman.daftar();
    const form = saya.admin ? h("form", { class: "kotak formulir", onsubmit: async ev => {
      ev.preventDefault(); const f = new FormData(ev.target);
      await D.pengumuman.tambah({ judul: f.get("judul").trim(), isi: f.get("isi").trim() }); toast("Pengumuman dikirim."); tampil();
    } }, h("h3", { text: "Pengumuman baru" }), h("label", null, "Judul", h("input", { name: "judul", required: true, maxlength: 140 })), h("label", null, "Isi", h("textarea", { name: "isi", required: true, maxlength: 4000 })), h("div", null, h("button", { class: "utama", text: "Kirim ke tim" }))) : null;
    return [kepala("Pengumuman", "Kabar untuk seluruh tim."), form, list.length ? h("div", { class: "daftar" }, list.map(kartuPengumuman)) : h("p", { class: "kosong", text: "Belum ada pengumuman." })];
  },

  async profil() {
    const galat = h("p", { class: "galat", hidden: true });
    return [kepala("Profil", saya.email),
      h("form", { class: "kotak formulir", onsubmit: async ev => { ev.preventDefault(); const f = new FormData(ev.target); saya = await D.ubahProfil({ nama: f.get("nama").trim(), telepon: f.get("telepon").trim() }); toast("Profil disimpan."); tampil(); } },
        h("h3", { text: "Data diri" }), h("div", { class: "dua" }, h("label", null, "Nama", h("input", { name: "nama", required: true, value: saya.nama || "" })), h("label", null, "Nomor HP (opsional)", h("input", { name: "telepon", type: "tel", value: saya.telepon || "" }))),
        h("p", { class: "kecil redup", text: "Peran: " + saya.peran + ". Peran diatur oleh admin." }), h("div", null, h("button", { class: "utama", text: "Simpan" }))),
      h("form", { class: "kotak formulir", onsubmit: async ev => {
        ev.preventDefault(); const f = new FormData(ev.target);
        if (f.get("s1") !== f.get("s2")) { galat.textContent = "Kedua kata sandi tidak sama."; galat.hidden = false; return; }
        try { await D.gantiSandi(f.get("s1")); saya = await D.sesi(); ev.target.reset(); galat.hidden = true; toast("Kata sandi diperbarui."); tampil(); } catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; }
      } }, h("h3", { text: "Ganti kata sandi" }), h("div", { class: "dua" }, h("label", null, "Kata sandi baru", h("input", { name: "s1", type: "password", minlength: 8, required: true, autocomplete: "new-password" })), h("label", null, "Ulangi", h("input", { name: "s2", type: "password", minlength: 8, required: true, autocomplete: "new-password" }))), galat, h("div", null, h("button", { class: "utama", text: "Ganti kata sandi" })))];
  },

  async "admin-anggota"() {
    const list = await D.anggota.daftar(); nama.clear(); list.forEach(a => nama.set(a.id, a));
    const hasil = h("div", { class: "info", hidden: true });
    const tampilSandi = (a, r) => { hasil.hidden = false; hasil.replaceChildren(h("b", { text: "Akun untuk " + a.email + " siap." }), h("br"), r && r.demo ? "Di mode demo tidak ada email yang dikirim. Anggota demo masuk dengan sandi demo1234." : "Email untuk membuat kata sandi sudah dikirim ke alamat itu. Minta anggota memeriksa kotak masuk dan folder spam."); };
    const form = h("form", { class: "kotak formulir", onsubmit: async ev => {
      ev.preventDefault(); const f = new FormData(ev.target); const isian = { email: f.get("email").trim().toLowerCase(), nama: f.get("nama").trim(), peran: f.get("peran") };
      try { const r = await D.anggota.undang(isian); ev.target.reset(); toast("Anggota ditambahkan."); const segar = await HALAMAN["admin-anggota"](); $(".isi").replaceChildren(...segar); tampilSandi(isian, r); }
      catch (e) { toast(pesanGalat(e)); }
    } }, h("h3", { text: "Tambah anggota" }),
      h("div", { class: "dua" }, h("label", null, "Nama", h("input", { name: "nama", required: true })), h("label", null, "Email", h("input", { name: "email", type: "email", required: true })),
        h("label", null, "Peran", h("select", { name: "peran" }, PERAN.map(p => h("option", { text: p }))))),
      h("div", null, h("button", { class: "utama", text: "Buat akun" })));
    const baris = a => h("tr", null,
      h("td", null, h("b", { text: a.nama || "–" }), a.admin ? [" ", h("span", { class: "lencana", text: "admin" })] : null, a.aktif ? null : [" ", h("span", { class: "lencana kuning", text: "nonaktif" })], h("div", { class: "kecil redup", text: a.email })),
      h("td", null, a.admin ? a.peran : h("select", { "aria-label": "Peran " + a.nama, onchange: async ev => { await D.anggota.ubah(a.id, { peran: ev.target.value }); toast("Peran diubah."); } }, PERAN.map(p => h("option", { text: p, selected: p === a.peran })))),
      h("td", { class: "n" }, a.admin ? null : [
        h("button", { class: "polos kecil", text: "Kirim ulang email sandi", onclick: async () => { try { tampilSandi(a, await D.anggota.aturUlangSandi(a.id)); } catch (e) { toast(pesanGalat(e)); } } }),
        h("button", { class: "polos kecil" + (a.aktif ? " bahaya" : ""), text: a.aktif ? "Nonaktifkan" : "Aktifkan", onclick: async () => { await D.anggota.ubah(a.id, { aktif: !a.aktif }); toast(a.aktif ? "Akun dinonaktifkan. Datanya tetap tersimpan." : "Akun diaktifkan lagi."); tampil(); } })]));
    return [kepala("Anggota tim", "Hanya admin yang bisa membuat akun. Anggota menerima email untuk membuat kata sandinya sendiri, lalu masuk dengan email dan sandi itu."), form, hasil,
      h("div", { class: "tabelwrap" }, h("table", null, h("thead", null, h("tr", null, h("th", { text: "Anggota" }), h("th", { text: "Peran" }), h("th", { class: "n", text: "Aksi" }))), h("tbody", null, list.map(baris))))];
  },

  async "admin-kontributor"() {
    return halamanKontributor({ D, h, kepala, toast, pesanGalat, tglTeks, confirmHapus, tampil });
  },

  async "admin-rekap"() {
    const S = { minggu: awalMinggu(Date.now()), peran: "" };
    const wadah = h("div", { style: "display:grid;gap:14px" });
    const render = async () => {
      const ws = S.minggu, list = await D.jam.daftar({ dari: ws, sampai: ws + 7 * H });
      const per = new Map();
      for (const e of list) { if (irisan(e, ws, ws + 7 * H) <= 0) continue; if (!per.has(e.user_id)) per.set(e.user_id, []); per.get(e.user_id).push(e); }
      const baris = [...per.entries()].filter(([u]) => !S.peran || (nama.get(u) || {}).peran === S.peran).map(([u, es]) => ({ u, es, hari: HARI.map((_, i) => es.reduce((t, e) => t + irisan(e, ws + i * H, ws + (i + 1) * H), 0)) })).sort((a, b) => namaDari(a.u).localeCompare(namaDari(b.u), "id"));
      const jd = ms => ms ? (ms / J).toFixed(2).replace(".", ",") : "–";
      const csv = () => {
        const q = v => { const s = String(v ?? ""); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"' : s; };
        const rows = [["Nama", "Peran", "Tanggal", "Mulai (WIB)", "Selesai (WIB)", "Durasi (jam)", "Catatan", "Manual"]];
        for (const b of baris) for (const e of b.es) rows.push([namaDari(b.u), (nama.get(b.u) || {}).peran || "", tglISO(e.mulai), jamMenit(e.mulai), e.selesai ? jamMenit(e.selesai) : "berjalan", (irisan(e, ws, ws + 7 * H) / J).toFixed(2), e.catatan || "", e.manual ? "ya" : "tidak"]);
        const a = h("a", { href: URL.createObjectURL(new Blob(["﻿" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv" })), download: "jam-kerja-" + tglISO(ws) + ".csv" }); a.click();
      };
      wadah.replaceChildren(
        h("div", { class: "baris antara" }, navMinggu(S, render),
          h("div", { class: "baris" }, h("select", { style: "width:auto", "aria-label": "Saring peran", onchange: ev => { S.peran = ev.target.value; render(); } }, h("option", { value: "", text: "Semua peran" }), PERAN.map(p => h("option", { text: p, selected: p === S.peran }))), h("button", { class: "utama", text: "Unduh CSV", onclick: csv }))),
        h("div", { class: "tabelwrap" }, h("table", null,
          h("thead", null, h("tr", null, h("th", { text: "Nama" }), HARI.map((d, i) => h("th", { class: "n", text: d.slice(0, 3) + " " + w(ws + i * H).getUTCDate() })), h("th", { class: "n", text: "Total" }))),
          h("tbody", null, baris.length ? baris.map(b => h("tr", null, h("td", null, h("b", { text: namaDari(b.u) }), h("div", { class: "kecil redup", text: (nama.get(b.u) || {}).peran || "" })), b.hari.map(v => h("td", { class: "n", text: jd(v) })), h("td", { class: "n", style: "font-weight:700", text: jd(b.hari.reduce((x, y) => x + y, 0)) })))
            : h("tr", null, h("td", { colspan: 9, class: "redup", style: "text-align:center;padding:20px", text: "Belum ada jam tercatat pada minggu ini." }))))));
    };
    await render();
    return [kepala("Rekap jam", "Total jam per anggota, Senin sampai Minggu, WIB."), wadah];
  },
};

function confirmHapus() { return window.confirm("Hapus? Tindakan ini tidak bisa dibatalkan."); }
function kartuPengumuman(p) {
  return h("div", { class: "butir" }, h("div", null, h("b", { text: p.judul }), h("p", { style: "white-space:pre-wrap", text: p.isi }), h("p", { class: "kecil redup", text: tgl(Date.parse(p.dibuat)) })),
    saya.admin ? h("div", { class: "aksi" }, h("button", { class: "polos kecil bahaya", text: "Hapus", onclick: async () => { if (confirmHapus()) { await D.pengumuman.hapus(p.id); tampil(); } } })) : null);
}

function navMinggu(S, render) {
  const kini = awalMinggu(Date.now());
  return h("div", { class: "baris" },
    h("button", { class: "polos", "aria-label": "Minggu sebelumnya", text: "‹", onclick: () => { S.minggu -= 7 * H; render(); } }),
    h("b", { text: tgl(S.minggu).replace(/ \d{4}$/, "") + " – " + tgl(S.minggu + 6 * H) }),
    h("button", { class: "polos", "aria-label": "Minggu berikutnya", text: "›", disabled: S.minggu >= kini, onclick: () => { S.minggu += 7 * H; render(); } }),
    S.minggu !== kini ? h("button", { class: "polos kecil", text: "Minggu ini", onclick: () => { S.minggu = kini; render(); } }) : null);
}

function panelTimer(run, render) {
  const jam = h("div", { class: "jam-besar angka" + (run ? "" : " diam"), text: "00:00:00" });
  const info = h("p", { class: "redup kecil" });
  const catatan = h("input", { maxlength: 300, placeholder: "Apa yang sedang dikerjakan", value: run ? run.catatan || "" : "" });
  const perbarui = () => {
    if (!run) { info.textContent = "Timer belum berjalan."; return; }
    const d = Math.min(Date.now() - run.mulai, MAKS_JAM), s = Math.floor(d / 1000);
    jam.textContent = p2(Math.floor(s / 3600)) + ":" + p2(Math.floor(s / 60) % 60) + ":" + p2(s % 60);
    info.textContent = "Berjalan sejak " + jamMenit(run.mulai) + " WIB, " + tgl(run.mulai) + (Date.now() - run.mulai > 12 * J ? ". Sudah lebih dari 12 jam, jangan lupa dihentikan." : "");
  };
  perbarui(); detak = setInterval(perbarui, 1000);
  const tombol = h("button", { class: run ? "hentikan" : "utama", style: "font-size:17px;padding:14px 28px", text: run ? "Berhenti" : "Mulai", onclick: async () => {
    tombol.disabled = true;
    try {
      if (run) { const lewat = Date.now() - run.mulai > MAKS_JAM; await D.jam.hentikan(run.id, lewat ? run.mulai + MAKS_JAM : Date.now(), catatan.value.trim(), lewat); toast("Tercatat " + durasi(Math.min(Date.now() - run.mulai, MAKS_JAM)) + "."); }
      else { await D.jam.mulai(catatan.value.trim()); toast("Timer dimulai."); }
    } catch (e) { toast(pesanGalat(e)); }
    clearInterval(detak); render();
  } });
  return h("div", { class: "kotak" }, h("div", { class: "baris antara" }, h("div", null, jam, info), tombol), h("label", null, "Catatan pekerjaan", catatan));
}

function panelMinggu(S, list, render) {
  const ws = S.minggu;
  const dalam = list.filter(e => irisan(e, ws, ws + 7 * H) > 0 || (!e.selesai && e.mulai >= ws));
  const perHari = HARI.map((_, i) => dalam.reduce((t, e) => t + irisan(e, ws + i * H, ws + (i + 1) * H), 0));
  const galat = h("p", { class: "galat", hidden: true });
  const form = h("form", { class: "kotak formulir", style: "background:var(--latar)", hidden: true, onsubmit: async ev => {
    ev.preventDefault(); const f = new FormData(ev.target);
    let s = dariWIB(f.get("tgl"), f.get("a")), e = dariWIB(f.get("tgl"), f.get("b"));
    if (e <= s) e += H;
    const err = s > Date.now() || e > Date.now() ? "Waktu tidak boleh di masa depan." : e - s > MAKS_JAM ? "Satu catatan maksimal 16 jam." : e - s < 60000 ? "Durasi minimal 1 menit." : list.some(x => x.mulai < e && akhir(x) > s) ? "Bertabrakan dengan catatan lain." : "";
    if (err) { galat.textContent = err; galat.hidden = false; return; }
    await D.jam.tambah({ mulai: s, selesai: e, catatan: f.get("catatan").trim() }); toast("Jam manual ditambahkan."); render();
  } }, h("h3", { text: "Tambah jam manual" }),
    h("div", { class: "dua" }, h("label", null, "Tanggal", h("input", { type: "date", name: "tgl", required: true, value: tglISO(Date.now()), max: tglISO(Date.now()) })), h("label", null, "Mulai (WIB)", h("input", { type: "time", name: "a", required: true })), h("label", null, "Selesai (WIB)", h("input", { type: "time", name: "b", required: true }))),
    h("label", null, "Catatan", h("input", { name: "catatan", maxlength: 300 })), h("p", { class: "kecil redup", text: "Jika jam selesai lebih awal dari jam mulai, dianggap berakhir keesokan harinya. Catatan manual diberi tanda." }), galat,
    h("div", { class: "baris" }, h("button", { class: "utama", text: "Simpan" }), h("button", { type: "button", text: "Batal", onclick: () => (form.hidden = true) })));
  return h("div", { class: "kotak" },
    h("div", { class: "baris antara" }, h("h2", { text: "Catatan per minggu" }), navMinggu(S, render)),
    h("div", { class: "tabelwrap" }, h("table", null, h("tbody", null, h("tr", null, HARI.map((d, i) => h("td", { class: "n" }, h("div", { class: "kecil redup", text: d.slice(0, 3) + " " + w(ws + i * H).getUTCDate() }), h("b", { text: perHari[i] ? (perHari[i] / J).toFixed(1).replace(".", ",") + " j" : "–" }))))))),
    h("div", { class: "baris antara" }, h("span", null, "Total minggu: ", h("b", { class: "angka", text: durasi(perHari.reduce((a, b) => a + b, 0)) })), h("button", { text: "+ Tambah jam manual", onclick: () => (form.hidden = false) })),
    form,
    dalam.length ? h("div", { class: "daftar" }, dalam.map(e => h("div", { class: "butir" },
      h("div", null, h("b", { class: "angka", text: HARI[(w(e.mulai).getUTCDay() + 6) % 7].slice(0, 3) + " " + tgl(e.mulai).replace(/ \d{4}$/, "") + ", " + jamMenit(e.mulai) + " – " + (e.selesai ? jamMenit(e.selesai) : "sekarang") }), " ", !e.selesai ? h("span", { class: "lencana", text: "berjalan" }) : null, e.manual ? h("span", { class: "lencana kuning", text: "manual" }) : null, h("div", { class: "kecil " + (e.catatan ? "" : "redup"), text: e.catatan || "Tanpa catatan" })),
      h("b", { class: "angka", text: durasi(akhir(e) - e.mulai) }),
      e.selesai ? h("div", { class: "aksi" }, h("button", { class: "polos kecil bahaya", text: "Hapus", onclick: async () => { if (confirmHapus()) { await D.jam.hapus(e.id); render(); } } })) : null))) : h("p", { class: "kosong", text: "Belum ada catatan pada minggu ini." }));
}

mulai().catch(e => { $("#app").replaceChildren(h("div", { class: "info peringatan", style: "margin:40px", text: "Aplikasi gagal dimuat: " + pesanGalat(e) })); });
