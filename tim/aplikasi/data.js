// Lapisan data. Dua pelaksana dengan bentuk yang sama:
//  - Firebase (jika konfigurasi.js terisi): login email + sandi (Firebase Auth) dan database Firestore.
//    Foto laporan disimpan di Firestore dalam ukuran kecil agar tetap di paket gratis (tanpa Storage).
//  - Demo (jika kosong): semua disimpan di localStorage browser ini, untuk pratinjau saja.
import { FIREBASE } from "./konfigurasi.js?v=2026122802";

export const PERAN = ["Web Developer", "Koordinator Lapangan", "HR", "Marketing"];
export const MAKS_JAM = 16 * 3600e3;

export async function buatData() {
  if (FIREBASE.apiKey) return dataFirebase();
  return dataDemo();
}

/* ------------------------------------------------------------------ Firebase */
async function dataFirebase() {
  const F = await import("./firebase-sdk.js?v=2026122802");
  const app = F.initializeApp(FIREBASE);
  const auth = F.getAuth(app);
  const db = F.initializeFirestore(app, {});
  const col = (...p) => F.collection(db, ...p);
  const ref = (...p) => F.doc(db, ...p);
  const semua = async q => (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
  let profil = null;
  await new Promise(ok => { const henti = F.onAuthStateChanged(auth, () => { henti(); ok(); }); });
  async function muatProfil() {
    const u = auth.currentUser;
    if (!u) return (profil = null);
    const s = await F.getDoc(ref("anggota", u.uid)).catch(() => null);
    profil = s && s.exists() ? { id: u.uid, ...s.data() } : null;
    return profil;
  }
  const urut = (k, turun = true) => (a, b) => (a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0) * (turun ? 1 : -1);
  const sekarangISO = () => new Date().toISOString();
  return {
    demo: false,
    async sesi() { return muatProfil(); },
    async masuk(email, sandi) {
      await F.signInWithEmailAndPassword(auth, email, sandi);
      const p = await muatProfil();
      if (!p) { await F.signOut(auth); throw new Error("Email ini belum didaftarkan admin sebagai anggota tim."); }
      if (p.aktif === false) { await F.signOut(auth); throw new Error("Akun ini sudah dinonaktifkan. Hubungi admin."); }
      return p;
    },
    async keluar() { await F.signOut(auth); profil = null; },
    async lupaSandi(email) { await F.sendPasswordResetEmail(auth, email, { url: location.origin + "/tim/#/masuk" }); },
    async gantiSandi(baru) { await F.updatePassword(auth.currentUser, baru); },
    async ubahProfil(u) { await F.updateDoc(ref("anggota", profil.id), { nama: u.nama, telepon: u.telepon }); return muatProfil(); },
    anggota: {
      daftar: async () => (await semua(col("anggota"))).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id")),
      // Akun dibuat lewat instans Firebase kedua agar sesi admin tidak tergantikan, lalu anggota
      // menerima email untuk membuat kata sandinya sendiri. Admin tidak pernah tahu sandinya.
      undang: async ({ email, nama, peran }) => {
        const kedua = F.initializeApp(FIREBASE, "buat-akun-" + Date.now());
        try {
          const a2 = F.getAuth(kedua);
          const sandiAcak = crypto.getRandomValues(new Uint32Array(4)).join("-") + "Aa!";
          let uid;
          try { uid = (await F.createUserWithEmailAndPassword(a2, email, sandiAcak)).user.uid; }
          catch (e) { if (e.code === "auth/email-already-in-use") throw new Error("Email ini sudah punya akun. Jika belum muncul di daftar, hubungi pengelola Firebase."); throw e; }
          await F.signOut(a2);
          await F.setDoc(ref("anggota", uid), { email, nama, peran, admin: false, aktif: true, telepon: "", dibuat: sekarangISO() });
          await F.sendPasswordResetEmail(auth, email, { url: location.origin + "/tim/#/masuk" });
          return { emailTerkirim: true };
        } finally { F.deleteApp(kedua); }
      },
      ubah: async (id, u) => F.updateDoc(ref("anggota", id), u),
      aturUlangSandi: async (id) => { const s = await F.getDoc(ref("anggota", id)); await F.sendPasswordResetEmail(auth, s.data().email, { url: location.origin + "/tim/#/masuk" }); return { emailTerkirim: true }; },
    },
    kolaborator: {
      daftar: async () => (await semua(col("kolaborator"))).map(k => ({ ...k, dibuat: k.dibuat && k.dibuat.toMillis ? k.dibuat.toMillis() : null })).sort((a, b) => (b.dibuat || 0) - (a.dibuat || 0)),
      ubah: async (id, u) => F.updateDoc(ref("kolaborator", id), u),
    },
    jam: {
      // Jam disimpan per anggota (anggota/{uid}/jam) agar kueri rentang waktu tidak butuh indeks gabungan.
      daftar: async ({ userId, dari, sampai }) => {
        const ids = userId ? [userId] : (await semua(col("anggota"))).map(a => a.id);
        const hasil = await Promise.all(ids.map(async u => (await semua(F.query(col("anggota", u, "jam"), F.where("mulai", ">=", dari - MAKS_JAM), F.where("mulai", "<", sampai)))).map(e => ({ ...e, user_id: u }))));
        return hasil.flat().sort(urut("mulai"));
      },
      berjalan: async () => (await semua(F.query(col("anggota", profil.id, "jam"), F.where("selesai", "==", null))))[0] || null,
      mulai: async (catatan) => F.addDoc(col("anggota", profil.id, "jam"), { mulai: Date.now(), selesai: null, catatan, manual: false }),
      hentikan: async (id, selesai, catatan, manual) => F.updateDoc(ref("anggota", profil.id, "jam", id), { selesai, catatan, manual }),
      tambah: async ({ mulai, selesai, catatan }) => F.addDoc(col("anggota", profil.id, "jam"), { mulai, selesai, catatan, manual: true }),
      hapus: async (id) => F.deleteDoc(ref("anggota", profil.id, "jam", id)),
    },
    tugas: {
      daftar: async () => {
        if (profil.admin) return (await semua(col("tugas"))).sort(urut("dibuat"));
        const [a, b] = await Promise.all([semua(F.query(col("tugas"), F.where("untuk", "==", profil.id))), semua(F.query(col("tugas"), F.where("dibuat_oleh", "==", profil.id)))]);
        return [...new Map([...a, ...b].map(t => [t.id, t])).values()].sort(urut("dibuat"));
      },
      tambah: async (t) => F.addDoc(col("tugas"), { ...t, dibuat_oleh: profil.id, dibuat: sekarangISO() }),
      ubah: async (id, u) => F.updateDoc(ref("tugas", id), u),
      hapus: async (id) => F.deleteDoc(ref("tugas", id)),
    },
    laporan: {
      daftar: async () => (await semua(profil.admin ? col("laporan") : F.query(col("laporan"), F.where("user_id", "==", profil.id)))).sort((a, b) => (b.tanggal + b.dibuat).localeCompare(a.tanggal + a.dibuat)),
      tambah: async ({ tanggal, lokasi, isi, berkas }) => {
        const foto = [];
        for (const f of berkas) foto.push(await keDataURL(await kecilkanFoto(f, 1280, 0.75)));
        const lap = await F.addDoc(col("laporan"), { user_id: profil.id, tanggal, lokasi, isi, jumlah_foto: foto.length, dibuat: sekarangISO() });
        for (let i = 0; i < foto.length; i++) await F.setDoc(ref("laporan", lap.id, "foto", String(i)), { data: foto[i] });
      },
      // Untuk Firebase, "paths" berisi id laporan; foto diambil dari subkoleksi laporan/{id}/foto.
      urlFoto: async (idLaporan) => (await semua(col("laporan", idLaporan, "foto"))).sort((a, b) => a.id - b.id).map(f => f.data),
      hapus: async (id) => {
        const fotos = await F.getDocs(col("laporan", id, "foto"));
        const b = F.writeBatch(db); fotos.docs.forEach(d => b.delete(d.ref)); await b.commit();
        await F.deleteDoc(ref("laporan", id));
      },
    },
    // Kontributor: data lengkap di "kontributor" (hanya admin). Yang ditampilkan di situs disalin
    // ke "kontributor_publik" (dibaca halaman Kontribusi) tanpa email, HP, atau catatan internal.
    kontributor: {
      daftar: async () => (await semua(col("kontributor"))).sort(urut("dibuat")),
      simpan: async (id, k) => {
        const isi = { ...k, diubah: sekarangISO() };
        const b = F.writeBatch(db);
        if (!id) { const baru = F.doc(col("kontributor")); id = baru.id; b.set(baru, { ...isi, dibuat: sekarangISO(), dibuat_oleh: profil.id }); }
        else b.update(ref("kontributor", id), isi);
        if (bolehTampil(k)) b.set(ref("kontributor_publik", id), dataPublik(k, id)); else b.delete(ref("kontributor_publik", id));
        await b.commit();
        return id;
      },
      hapus: async (id) => { const b = F.writeBatch(db); b.delete(ref("kontributor_publik", id)); b.delete(ref("kontributor", id)); await b.commit(); },
    },
    pengumuman: {
      daftar: async () => (await semua(col("pengumuman"))).sort(urut("dibuat")).slice(0, 50),
      tambah: async ({ judul, isi }) => F.addDoc(col("pengumuman"), { judul, isi, dibuat_oleh: profil.id, dibuat: sekarangISO() }),
      hapus: async (id) => F.deleteDoc(ref("pengumuman", id)),
    },
  };
}
// Hanya kontributor dengan izin tertulis yang boleh tampil di situs.
export const bolehTampil = k => !!(k.tampil && k.izin && k.nama);
const tigaBahasa = v => ({ id: (v && v.id) || "", en: (v && v.en) || "", de: (v && v.de) || "" });
// Kolom yang boleh dilihat publik. Jangan tambahkan email, HP, domisili, atau catatan di sini.
export const dataPublik = (k, id) => ({
  jenis: k.jenis === "badan" ? "badan" : "perorangan", nama: k.nama, peran: tigaBahasa(k.peran), cerita: tigaBahasa(k.cerita),
  tautan: k.jenis === "badan" && /^https?:\/\//.test(k.tautan || "") ? k.tautan : "", foto: k.foto || "", urutan: k.urutan || 0,
  keahlian: Array.isArray(k.keahlian) ? k.keahlian.filter(x => typeof x === "string").slice(0, 20) : [],
});
const keDataURL = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

// Foto/logo kontributor: diperkecil ke 320 px agar daftar publik tetap ringan. Foto perorangan dipotong persegi.
export async function fotoKontributor(file, persegi) {
  const bmp = await createImageBitmap(file);
  const sisi = 320, c = document.createElement("canvas");
  if (persegi) {
    const m = Math.min(bmp.width, bmp.height), u = Math.min(sisi, m);
    c.width = c.height = u;
    c.getContext("2d").drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, u, u);
    return keDataURL(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.82)));
  }
  const s = Math.min(1, sisi / Math.max(bmp.width, bmp.height));
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  // Logo tetap PNG agar latar transparan tidak berubah hitam. Jika terlalu besar, pakai JPEG berlatar putih.
  const png = await keDataURL(await new Promise(ok => c.toBlob(ok, "image/png")));
  if (png.length < 280000) return png;
  const g = c.getContext("2d"); g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  return keDataURL(await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.85)));
}

export async function kecilkanFoto(file, sisi = 1600, mutu = 0.82) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, sisi / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", mutu));
}

/* ------------------------------------------------------------------ Demo */
function dataDemo() {
  const KUNCI = "dareindo-tim-demo-v1";
  const H = 864e5, sekarang = Date.now();
  const awal = () => ({
    anggota: [
      { id: "a1", email: "admin@dareindo.com", nama: "Jake Soe", peran: "Admin", admin: true, aktif: true, telepon: "" },
      { id: "a2", email: "sunardi@contoh.id", nama: "S Sunardi", peran: "Web Developer", admin: false, aktif: true, telepon: "" },
      { id: "a3", email: "lapangan@contoh.id", nama: "Rina Lestari", peran: "Koordinator Lapangan", admin: false, aktif: true, telepon: "" },
    ],
    jam: [
      { id: "j1", user_id: "a2", mulai: sekarang - H - 5 * 3600e3, selesai: sekarang - H - 1 * 3600e3, catatan: "Halaman internal tim", manual: false },
      { id: "j2", user_id: "a3", mulai: sekarang - 2 * H - 6 * 3600e3, selesai: sekarang - 2 * H - 2 * 3600e3, catatan: "Survei lahan Cianjur", manual: true },
    ],
    tugas: [
      { id: "t1", judul: "Foto titik tanam blok A", deskripsi: "Ambil foto dari empat sudut.", untuk: "a3", dibuat_oleh: "a1", tenggat: new Date(sekarang + 3 * H).toISOString().slice(0, 10), status: "baru", dibuat: new Date(sekarang - H).toISOString() },
      { id: "t2", judul: "Perbaiki formulir Kontribusi", deskripsi: "", untuk: "a2", dibuat_oleh: "a1", tenggat: null, status: "dikerjakan", dibuat: new Date(sekarang - 2 * H).toISOString() },
    ],
    laporan: [
      { id: "l1", user_id: "a3", tanggal: new Date(sekarang - 2 * H).toISOString().slice(0, 10), lokasi: "Desa contoh, Cianjur", isi: "Lahan miring sekitar 30 derajat, tanah liat. Warga setuju bertemu minggu depan.", foto: [], dibuat: new Date(sekarang - 2 * H).toISOString() },
    ],
    pengumuman: [
      { id: "p1", judul: "Selamat datang di aplikasi tim", isi: "Ini mode demo. Data hanya tersimpan di browser ini.", dibuat_oleh: "a1", dibuat: new Date(sekarang - H).toISOString() },
    ],
    kontributor: [
      { id: "k1", jenis: "perorangan", nama: "Dewi Anggraini", email: "dewi@contoh.id", telepon: "", domisili: "Bandung, Jawa Barat", keahlian: ["reforestasi", "komunikasi"], bentuk: ["Menanam dan merawat bibit", "Foto dan video"], minat: "sukarelawan", pesan: "Pernah ikut penanaman mangrove.", status: "baru", catatan: "", izin: false, izin_bukti: "", tampil: false, foto: "", peran: {}, cerita: {}, tautan: "", sumber: "email", dibuat: new Date(sekarang - H).toISOString() },
    ],
    sesi: null,
  });
  let db; try { db = JSON.parse(localStorage.getItem(KUNCI)) || awal(); } catch { db = awal(); }
  const simpan = () => localStorage.setItem(KUNCI, JSON.stringify(db));
  const id = () => Math.random().toString(36).slice(2, 10);
  const saya = () => db.anggota.find(a => a.id === db.sesi) || null;
  const lihatSemua = () => saya() && saya().admin;
  const tunda = v => new Promise(ok => setTimeout(() => ok(v), 80));
  return {
    demo: true,
    async sesi() { return tunda(saya()); },
    async masuk(email, sandi) {
      const a = db.anggota.find(x => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!a || sandi !== "demo1234") throw new Error("Email atau kata sandi salah.");
      if (!a.aktif) throw new Error("Akun ini sudah dinonaktifkan. Hubungi admin.");
      db.sesi = a.id; simpan(); return tunda(a);
    },
    async keluar() { db.sesi = null; simpan(); },
    async lupaSandi() { return tunda(); },
    async gantiSandi() { return tunda(); },
    async ubahProfil(u) { Object.assign(saya(), { nama: u.nama, telepon: u.telepon }); simpan(); return tunda(saya()); },
    anggota: {
      daftar: async () => tunda([...db.anggota].sort((a, b) => a.nama.localeCompare(b.nama, "id"))),
      undang: async ({ email, nama, peran }) => { if (db.anggota.some(a => a.email === email)) throw new Error("Email ini sudah terdaftar."); db.anggota.push({ id: id(), email, nama, peran, admin: false, aktif: true, dibuat: new Date().toISOString() }); simpan(); return tunda({ emailTerkirim: true, demo: true }); },
      ubah: async (i, u) => { Object.assign(db.anggota.find(a => a.id === i), u); simpan(); return tunda(); },
      aturUlangSandi: async () => tunda({ emailTerkirim: true, demo: true }),
    },
    kolaborator: {
      daftar: async () => tunda((db.kolaborator_ruang ||= [{ id: "k1", nama: "Dewi Anggraini", email: "dewi@contoh.id", divisi: ["restorasi", "komunikasi"], akses: ["restorasi"], minat: "relawan", pesan: "Pernah ikut penanaman mangrove.", dibuat: Date.now() - 864e5 }])),
      ubah: async (i, u) => { Object.assign(db.kolaborator_ruang.find(k => k.id === i), u); simpan(); return tunda(); },
    },
    jam: {
      daftar: async ({ userId, dari, sampai }) => tunda(db.jam.filter(j => (lihatSemua() || j.user_id === db.sesi) && (!userId || j.user_id === userId) && j.mulai >= dari - MAKS_JAM && j.mulai < sampai).sort((a, b) => b.mulai - a.mulai)),
      berjalan: async () => tunda(db.jam.find(j => j.user_id === db.sesi && !j.selesai) || null),
      mulai: async (catatan) => { db.jam.push({ id: id(), user_id: db.sesi, mulai: Date.now(), selesai: null, catatan, manual: false }); simpan(); return tunda(); },
      hentikan: async (i, selesai, catatan, manual) => { Object.assign(db.jam.find(j => j.id === i), { selesai, catatan, manual }); simpan(); return tunda(); },
      tambah: async ({ mulai, selesai, catatan }) => { db.jam.push({ id: id(), user_id: db.sesi, mulai, selesai, catatan, manual: true }); simpan(); return tunda(); },
      hapus: async (i) => { db.jam = db.jam.filter(j => j.id !== i); simpan(); return tunda(); },
    },
    tugas: {
      daftar: async () => tunda(db.tugas.filter(t => lihatSemua() || t.untuk === db.sesi || t.dibuat_oleh === db.sesi)),
      tambah: async (t) => { db.tugas.unshift({ id: id(), ...t, dibuat_oleh: db.sesi, dibuat: new Date().toISOString() }); simpan(); return tunda(); },
      ubah: async (i, u) => { Object.assign(db.tugas.find(t => t.id === i), u); simpan(); return tunda(); },
      hapus: async (i) => { db.tugas = db.tugas.filter(t => t.id !== i); simpan(); return tunda(); },
    },
    laporan: {
      daftar: async () => tunda(db.laporan.filter(l => lihatSemua() || l.user_id === db.sesi).sort((a, b) => b.tanggal.localeCompare(a.tanggal))),
      tambah: async ({ tanggal, lokasi, isi, berkas }) => {
        const foto = [];
        for (const f of berkas) { const b = await kecilkanFoto(f, 480); foto.push(await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); })); }
        db.laporan.unshift({ id: id(), user_id: db.sesi, tanggal, lokasi, isi, foto, jumlah_foto: foto.length, dibuat: new Date().toISOString() });
        try { simpan(); } catch { db.laporan.shift(); throw new Error("Penyimpanan demo penuh. Kurangi foto."); }
        return tunda();
      },
      urlFoto: async (idLaporan) => (db.laporan.find(l => l.id === idLaporan) || {}).foto || [],
      hapus: async (i) => { db.laporan = db.laporan.filter(l => l.id !== i); simpan(); return tunda(); },
    },
    kontributor: {
      daftar: async () => tunda([...(db.kontributor ||= [])].sort((a, b) => b.dibuat.localeCompare(a.dibuat))),
      simpan: async (i, k) => {
        db.kontributor ||= [];
        if (!i) { i = id(); db.kontributor.push({ id: i, ...k, dibuat: new Date().toISOString(), dibuat_oleh: db.sesi }); }
        else Object.assign(db.kontributor.find(x => x.id === i), k, { diubah: new Date().toISOString() });
        try { simpan(); } catch { throw new Error("Penyimpanan demo penuh. Hapus beberapa foto."); }
        return tunda(i);
      },
      hapus: async (i) => { db.kontributor = db.kontributor.filter(k => k.id !== i); simpan(); return tunda(); },
    },
    pengumuman: {
      daftar: async () => tunda([...db.pengumuman].sort((a, b) => b.dibuat.localeCompare(a.dibuat))),
      tambah: async ({ judul, isi }) => { db.pengumuman.push({ id: id(), judul, isi, dibuat_oleh: db.sesi, dibuat: new Date().toISOString() }); simpan(); return tunda(); },
      hapus: async (i) => { db.pengumuman = db.pengumuman.filter(p => p.id !== i); simpan(); return tunda(); },
    },
    aturUlangDemo() { localStorage.removeItem(KUNCI); location.reload(); },
  };
}
