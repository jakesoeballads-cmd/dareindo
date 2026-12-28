// Lapisan data Ruang Kolaborasi. Memakai proyek Firebase yang sama dengan aplikasi tim (tim/aplikasi/konfigurasi.js).
//  - Daftar divisi bisa dilihat tanpa akun. Untuk ikut, orang mengajukan akses (membuat akun email + kata sandi)
//    dengan pilihan relawan / kontributor berbayar / keduanya, lalu memverifikasi email.
//  - kolaborator/{uid}: divisi = yang diajukan, akses = yang sudah disetujui admin (hanya admin yang mengisi).
//  - Papan diskusi ruang/{divisi}/pesan/{id} terbuka bila divisi itu ada di divisi DAN akses.
//  - Akun kolaborator TIDAK punya dokumen anggota/{uid}, jadi tidak bisa membaca data internal tim (lihat tim/firestore.rules).
// Tambahkan ?demo=1 pada alamat untuk mode demo (data hanya di browser ini, tanpa Firebase).
import { FIREBASE } from "/tim/aplikasi/konfigurasi.js?v=2026122803";

export const MAKS_PESAN = 2000;

// Pemberitahuan email ke Dareindo setiap ada pengajuan akses, lewat FormSubmit (formsubmit.co, gratis, tanpa server).
// Kiriman pertama memicu email aktivasi ke alamat ini; klik "Activate Form" sekali, setelah itu pemberitahuan masuk.
export const EMAIL_PEMBERITAHUAN = "contribute@dareindo.com";
export async function beritahuPengajuan(isi) {
  if (/[?&]demo=1/.test(location.search)) return;
  try {
    await fetch("https://formsubmit.co/ajax/" + EMAIL_PEMBERITAHUAN, {
      method: "POST", referrerPolicy: "origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ _subject: "Pengajuan akses Ruang Kolaborasi: " + isi.Nama, _template: "table", _captcha: "false", ...isi }),
    });
  } catch { /* pemberitahuan gagal tidak boleh menggagalkan pengajuan */ }
}

export async function buatData() {
  if (FIREBASE.apiKey && !/[?&]demo=1/.test(location.search)) return dataFirebase();
  return dataDemo();
}

async function dataFirebase() {
  const F = await import("/tim/aplikasi/firebase-sdk.js?v=2026122803");
  const app = F.initializeApp(FIREBASE);
  const auth = F.getAuth(app);
  const db = F.initializeFirestore(app, {});
  const ref = (...p) => F.doc(db, ...p);
  const col = (...p) => F.collection(db, ...p);
  await new Promise(ok => { const henti = F.onAuthStateChanged(auth, () => { henti(); ok(); }); });
  const balik = { verifikasi: { url: location.origin + "/ruang/" } };

  async function sesi() {
    const u = auth.currentUser;
    if (!u) return null;
    const [p, a] = await Promise.all([F.getDoc(ref("kolaborator", u.uid)).catch(() => null), F.getDoc(ref("anggota", u.uid)).catch(() => null)]);
    const tim = a && a.exists() && a.data().aktif === true ? a.data() : null;
    return { uid: u.uid, email: u.email, terverifikasi: u.emailVerified, tim, profil: p && p.exists() ? p.data() : null };
  }
  return {
    demo: false,
    sesi,
    async daftar(nama, email, sandi, { divisi, minat, pesan }) {
      const { user } = await F.createUserWithEmailAndPassword(auth, email, sandi);
      await F.setDoc(ref("kolaborator", user.uid), { nama, email: user.email, divisi, minat, pesan, dibuat: F.serverTimestamp() });
      await F.sendEmailVerification(user, balik.verifikasi).catch(() => {});
      return sesi();
    },
    async masuk(email, sandi) { await F.signInWithEmailAndPassword(auth, email, sandi); return sesi(); },
    async keluar() { await F.signOut(auth); },
    async lupaSandi(email) { await F.sendPasswordResetEmail(auth, email, { url: location.origin + "/ruang/#/masuk" }); },
    async kirimVerifikasi() { await F.sendEmailVerification(auth.currentUser, balik.verifikasi); },
    // Setelah pengguna mengeklik tautan di email: muat ulang akun dan token agar aturan database melihat email_verified.
    async cekVerifikasi() { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); return sesi(); },
    async ajukan(s, { divisi, minat, pesan }) {
      if (s.profil) await F.updateDoc(ref("kolaborator", s.uid), { divisi, minat, pesan });
      else await F.setDoc(ref("kolaborator", s.uid), { nama: (s.tim && s.tim.nama) || s.email.split("@")[0], email: s.email, divisi, minat, pesan, dibuat: F.serverTimestamp() });
    },
    async keluarDivisi(s, kunci) { await F.updateDoc(ref("kolaborator", s.uid), { divisi: s.profil.divisi.filter(k => k !== kunci) }); },
    async ubahNama(nama) { await F.updateDoc(ref("kolaborator", auth.currentUser.uid), { nama }); },
    pesan: {
      daftar: async (divisi) => (await F.getDocs(F.query(col("ruang", divisi, "pesan"), F.orderBy("dibuat", "desc"), F.limit(50))))
        .docs.map(d => { const x = d.data(); return { id: d.id, ...x, dibuat: x.dibuat ? x.dibuat.toMillis() : Date.now() }; }),
      kirim: async (s, divisi, isi) => F.addDoc(col("ruang", divisi, "pesan"), { uid: s.uid, nama: s.tim ? s.tim.nama : s.profil.nama, isi, tim: !!s.tim, dibuat: F.serverTimestamp() }),
      hapus: async (divisi, id) => F.deleteDoc(ref("ruang", divisi, "pesan", id)),
    },
  };
}

function dataDemo() {
  const KUNCI = "dareindo-ruang-demo-v1", H = 864e5, kini = Date.now();
  const awal = () => ({
    akun: [{ uid: "u1", email: "demo@contoh.id", sandi: "demo1234", terverifikasi: true, profil: { nama: "Dewi Anggraini", divisi: ["restorasi", "komunikasi"], akses: ["restorasi"], minat: "relawan", pesan: "" } }],
    pesan: {
      restorasi: [
        { id: "m2", uid: "t1", nama: "Jake Soe", tim: true, isi: "Selamat datang di divisi Restorasi. Minggu ini kita menyusun daftar tumbuhan asli setempat untuk blok A.", dibuat: kini - 3 * 3600e3 },
        { id: "m1", uid: "u1", nama: "Dewi Anggraini", tim: false, isi: "Saya bisa bantu mendata jenis bambu yang cocok untuk tanah liat.", dibuat: kini - H },
      ],
    },
    sesi: null,
  });
  let db; try { db = JSON.parse(localStorage.getItem(KUNCI)) || awal(); } catch { db = awal(); }
  const simpan = () => localStorage.setItem(KUNCI, JSON.stringify(db));
  const tunda = v => new Promise(ok => setTimeout(() => ok(v), 60));
  const akun = () => db.akun.find(a => a.uid === db.sesi);
  const sesi = async () => { const a = akun(); return tunda(a ? { uid: a.uid, email: a.email, terverifikasi: a.terverifikasi, tim: null, profil: a.profil } : null); };
  return {
    demo: true,
    sesi,
    async daftar(nama, email, sandi, { divisi, minat, pesan }) {
      if (db.akun.some(a => a.email === email)) throw { code: "auth/email-already-in-use" };
      const a = { uid: Math.random().toString(36).slice(2, 10), email, sandi, terverifikasi: false, profil: { nama, divisi, minat, pesan } };
      db.akun.push(a); db.sesi = a.uid; simpan(); return sesi();
    },
    async masuk(email, sandi) { const a = db.akun.find(x => x.email === email && x.sandi === sandi); if (!a) throw { code: "auth/invalid-credential" }; db.sesi = a.uid; simpan(); return sesi(); },
    async keluar() { db.sesi = null; simpan(); },
    async lupaSandi() { return tunda(); },
    async kirimVerifikasi() { return tunda(); },
    async cekVerifikasi() { akun().terverifikasi = true; simpan(); return sesi(); },
    async ajukan(s, u) { Object.assign(akun().profil, u); simpan(); return tunda(); },
    async keluarDivisi(s, k) { akun().profil.divisi = akun().profil.divisi.filter(x => x !== k); simpan(); return tunda(); },
    // Hanya di demo: anggap admin langsung menyetujui, agar papan diskusi bisa dicoba.
    async setujuiDemo() { akun().profil.akses = [...akun().profil.divisi]; simpan(); return tunda(); },
    async ubahNama(nama) { akun().profil.nama = nama; simpan(); return tunda(); },
    pesan: {
      daftar: async (d) => tunda([...(db.pesan[d] || [])].sort((a, b) => b.dibuat - a.dibuat)),
      kirim: async (s, d, isi) => { (db.pesan[d] ||= []).push({ id: Math.random().toString(36).slice(2), uid: s.uid, nama: s.profil.nama, tim: false, isi, dibuat: Date.now() }); simpan(); return tunda(); },
      hapus: async (d, id) => { db.pesan[d] = (db.pesan[d] || []).filter(p => p.id !== id); simpan(); return tunda(); },
    },
    aturUlang() { localStorage.removeItem(KUNCI); location.reload(); },
  };
}
