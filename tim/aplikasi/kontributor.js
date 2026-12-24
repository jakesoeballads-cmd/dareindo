// Menu admin "Data kontributor": daftar kontributor yang dipilih admin, tambah/ubah data, dan
// pilihan menampilkannya di bagian "Kontributor kami" (dareindo.com/kontribusi/#kontributor-kami).
// Pendaftaran masuk lewat email. Admin memilih siapa yang dimasukkan; isi email bisa ditempel
// agar kolom terisi sendiri.
import { PILIHAN } from "./bidang.js?v=2026122402";
import { bolehTampil, fotoKontributor } from "./data.js?v=2026122402";

export const STATUS = [["baru", "Baru masuk"], ["dihubungi", "Sudah dihubungi"], ["aktif", "Aktif"], ["tidak_aktif", "Tidak aktif"]];
const labelStatus = s => (STATUS.find(x => x[0] === s) || [, s || "–"])[1];
const labelKeahlian = slug => (PILIHAN.keahlian.find(k => k.slug === slug) || {}).id || slug;
const labelMinat = slug => (PILIHAN.minat.find(k => k.slug === slug) || {}).id || "";

/* Baca isi email dari formulir Kontribusi (bahasa apa pun) menjadi isian. */
export function uraiEmail(teks) {
  const kunciDari = label => Object.keys(PILIHAN.label_email).find(k => PILIHAN.label_email[k].some(l => l.toLowerCase() === label.toLowerCase()));
  const hasil = {};
  let kini = null;
  for (const baris of teks.replace(/\r/g, "").split("\n")) {
    const m = baris.match(/^\s*([^:]{2,60}?)\s*:\s?(.*)$/);
    const kunci = m && kunciDari(m[1].trim());
    if (kunci) { kini = kunci; hasil[kunci] = m[2]; }
    else if (m && !kini && PILIHAN.judul_email.some(j => j.toLowerCase() === m[1].trim().toLowerCase())) hasil.nama ||= m[2];
    else if (kini) hasil[kini] += "\n" + baris;
  }
  for (const k in hasil) hasil[k] = hasil[k].trim();
  // Nilai pilihan digabung dengan ", " dan sebagian mengandung koma, jadi dicocokkan utuh.
  const ada = (gabung, nilai) => (", " + (gabung || "") + ", ").includes(", " + nilai + ", ");
  const bahasaSemua = o => ["id", "en", "de"].map(b => o[b]);
  return {
    nama: hasil.nama || "", email: hasil.email || "", telepon: hasil.telepon || "", domisili: hasil.domisili || "", pesan: hasil.pesan || "",
    keahlian: PILIHAN.keahlian.filter(k => bahasaSemua(k).some(v => ada(hasil.keahlian, v))).map(k => k.slug),
    bentuk: [...new Set(PILIHAN.bentuk.filter(k => bahasaSemua(k).some(v => ada(hasil.bentuk, v))).map(k => k.id))],
    minat: (PILIHAN.minat.find(k => bahasaSemua(k).includes((hasil.minat || "").trim())) || {}).slug || "",
    dikenali: Object.keys(hasil).length,
  };
}

export async function halamanKontributor({ D, h, kepala, toast, pesanGalat, tglTeks, confirmHapus, tampil }) {
  const list = await D.kontributor.daftar();
  const S = { cari: "", status: "", bidang: "" };
  const wadah = h("div", { style: "display:grid;gap:14px" });
  const tempatForm = h("div");

  const cocok = k => (!S.status || k.status === S.status) && (!S.bidang || (k.keahlian || []).includes(S.bidang))
    && (!S.cari || [k.nama, k.email, k.domisili, k.telepon].join(" ").toLowerCase().includes(S.cari.toLowerCase()));

  const csv = () => {
    const q = v => { const s = String(v ?? ""); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"' : s; };
    const rows = [["Nama", "Jenis", "Email", "Nomor HP", "Domisili", "Bidang keahlian", "Bentuk kontribusi", "Minat", "Status", "Tampil di situs", "Bukti izin", "Catatan", "Ditambahkan"]];
    for (const k of list.filter(cocok)) rows.push([k.nama, k.jenis === "badan" ? "Badan" : "Perorangan", k.email, k.telepon, k.domisili, (k.keahlian || []).map(labelKeahlian).join("; "), (k.bentuk || []).join("; "), labelMinat(k.minat), labelStatus(k.status), bolehTampil(k) ? "ya" : "tidak", k.izin_bukti, k.catatan, (k.dibuat || "").slice(0, 10)]);
    const a = h("a", { href: URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv" })), download: "kontributor-dareindo.csv" }); a.click();
  };

  const render = () => {
    const tampak = list.filter(cocok);
    const hitung = s => list.filter(k => k.status === s).length;
    wadah.replaceChildren(
      h("div", { class: "kartu-kartu" },
        h("div", { class: "kartu" }, h("span", { class: "redup kecil", text: "Semua kontributor" }), h("span", { class: "besar angka", text: String(list.length) })),
        h("div", { class: "kartu" }, h("span", { class: "redup kecil", text: "Baru masuk, belum dihubungi" }), h("span", { class: "besar angka", text: String(hitung("baru")) })),
        h("div", { class: "kartu" }, h("span", { class: "redup kecil", text: "Tampil di situs" }), h("span", { class: "besar angka", text: String(list.filter(bolehTampil).length) }))),
      h("div", { class: "baris" },
        h("input", { type: "search", placeholder: "Cari nama, email, domisili", style: "flex:1 1 220px;width:auto", value: S.cari, oninput: ev => { S.cari = ev.target.value; isiTabel(); } }),
        h("select", { style: "width:auto", "aria-label": "Saring status", onchange: ev => { S.status = ev.target.value; isiTabel(); } }, h("option", { value: "", text: "Semua status" }), STATUS.map(([v, l]) => h("option", { value: v, text: l, selected: v === S.status }))),
        h("select", { style: "width:auto", "aria-label": "Saring bidang", onchange: ev => { S.bidang = ev.target.value; isiTabel(); } }, h("option", { value: "", text: "Semua bidang" }), PILIHAN.keahlian.map(k => h("option", { value: k.slug, text: k.id, selected: k.slug === S.bidang }))),
        h("button", { text: "Unduh CSV", onclick: csv })),
      tabel);
    isiTabel();
    function isiTabel() {
      const t = list.filter(cocok);
      tabel.querySelector("tbody").replaceChildren(...(t.length ? t.map(baris) : [h("tr", null, h("td", { colspan: 5, class: "redup", style: "text-align:center;padding:20px;white-space:normal", text: list.length ? "Tidak ada kontributor yang cocok dengan saringan." : "Belum ada kontributor. Tekan \"+ Tambah kontributor\" untuk memasukkan pendaftar yang Anda pilih dari email." }))]));
    }
    return tampak;
  };
  const tabel = h("div", { class: "tabelwrap" }, h("table", null,
    h("thead", null, h("tr", null, h("th", { text: "Kontributor" }), h("th", { text: "Bidang" }), h("th", { text: "Minat" }), h("th", { text: "Status" }), h("th", { class: "n", text: "Aksi" }))), h("tbody")));
  const baris = k => h("tr", null,
    h("td", null, h("b", { text: k.nama || "–" }), " ", h("span", { class: "lencana", text: k.jenis === "badan" ? "badan" : "perorangan" }), bolehTampil(k) ? [" ", h("span", { class: "lencana", text: "tampil di situs" })] : null,
      h("div", { class: "kecil redup", text: [k.email, k.telepon, k.domisili].filter(Boolean).join(" · ") })),
    h("td", { style: "white-space:normal;min-width:180px", class: "kecil", text: (k.keahlian || []).map(labelKeahlian).join(", ") || "–" }),
    h("td", { class: "kecil", style: "white-space:normal;min-width:120px", text: labelMinat(k.minat) || "–" }),
    h("td", null, h("select", { style: "width:auto", "aria-label": "Status " + k.nama, onchange: async ev => {
      try { await D.kontributor.simpan(k.id, { ...k, status: ev.target.value }); k.status = ev.target.value; toast("Status diubah."); render(); } catch (e) { toast(pesanGalat(e)); }
    } }, STATUS.map(([v, l]) => h("option", { value: v, text: l, selected: v === k.status })))),
    h("td", { class: "n" }, h("button", { class: "polos kecil", text: "Ubah", onclick: () => bukaForm(k) })));

  function bukaForm(k) {
    tempatForm.replaceChildren(formKontributor(k || null));
    tempatForm.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function formKontributor(lama) {
    const k = lama ? structuredClone(lama) : { jenis: "perorangan", keahlian: [], bentuk: [], minat: "", status: "baru", peran: {}, cerita: {}, foto: "", izin: false, tampil: false, sumber: "email" };
    const galat = h("p", { class: "galat", hidden: true });
    const inp = (nama, label, props = {}) => h("label", null, label, h("input", { name: nama, value: k[nama] || "", ...props }));
    const radio = (nama, nilai, label) => h("label", { class: "pilih" }, h("input", { type: "radio", name: nama, value: nilai, checked: k[nama] === nilai }), label);

    // Bidang keahlian dan bentuk kontribusi, sama dengan formulir di situs.
    const kotakKeahlian = PILIHAN.keahlian.map(b => h("label", { class: "pilih" }, h("input", { type: "checkbox", name: "keahlian", value: b.slug, checked: (k.keahlian || []).includes(b.slug), onchange: aturBentuk }), b.id));
    const sudah = new Set();
    const kotakBentuk = PILIHAN.bentuk.filter(b => !sudah.has(b.id) && sudah.add(b.id)).map(b => {
      const untuk = PILIHAN.bentuk.filter(x => x.id === b.id).map(x => x.untuk);
      return h("label", { class: "pilih", "data-untuk": untuk.join(" ") }, h("input", { type: "checkbox", name: "bentuk", value: b.id, checked: (k.bentuk || []).includes(b.id) }), b.id);
    });
    const bentukKosong = h("p", { class: "kecil redup", text: "Centang bidang keahlian dulu, lalu bentuk kontribusinya muncul di sini." });
    function aturBentuk() {
      const dipilih = new Set(kotakKeahlian.map(l => l.querySelector("input")).filter(i => i.checked).map(i => i.value));
      let n = 0;
      for (const l of kotakBentuk) { const muncul = l.dataset.untuk.split(" ").some(u => dipilih.has(u)); l.hidden = !muncul; if (!muncul) l.querySelector("input").checked = false; n += muncul; }
      bentukKosong.hidden = n > 0;
    }

    // Foto atau logo untuk situs.
    const pratinjau = h("img", { alt: "", class: "foto-k", hidden: !k.foto, src: k.foto || null });
    const hapusFoto = h("button", { type: "button", class: "polos kecil bahaya", text: "Hapus gambar", hidden: !k.foto, onclick: () => { k.foto = ""; pratinjau.hidden = true; hapusFoto.hidden = true; } });
    const berkasFoto = h("input", { type: "file", accept: "image/*", onchange: async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try { k.foto = await fotoKontributor(f, form.elements.jenis.value !== "badan"); pratinjau.src = k.foto; pratinjau.hidden = false; hapusFoto.hidden = false; }
      catch { toast("Gambar tidak bisa dibaca. Coba file JPG atau PNG."); }
      ev.target.value = "";
    } });
    const labelFoto = h("span");
    const kolomTautan = inp("tautan", "Situs web organisasi (opsional)", { type: "url", placeholder: "https://" });
    const aturJenis = () => { const badan = form.elements.jenis.value === "badan"; labelFoto.textContent = badan ? "Logo (SVG tidak bisa; pakai PNG berlatar transparan)" : "Foto (otomatis dipotong persegi)"; kolomTautan.hidden = !badan; };

    const izin = h("input", { type: "checkbox", name: "izin", checked: !!k.izin, onchange: () => aturIzin() });
    const tampilKotak = h("input", { type: "checkbox", name: "tampil", checked: !!k.tampil });
    const aturIzin = () => { tampilKotak.disabled = !izin.checked; if (!izin.checked) tampilKotak.checked = false; };
    const tiga = (kunci, label, tag) => h("div", { class: "dua" }, [["id", "Indonesia"], ["en", "Inggris"], ["de", "Jerman"]].map(([b, nb]) =>
      h("label", null, label + " (" + nb + (b === "id" ? "" : ", opsional") + ")", tag === "textarea"
        ? h("textarea", { name: kunci + "-" + b, maxlength: 600, style: "min-height:80px" }, (k[kunci] || {})[b] || "")
        : h("input", { name: kunci + "-" + b, maxlength: 120, value: (k[kunci] || {})[b] || "" }))));

    const tempel = h("textarea", { placeholder: "Tempel seluruh isi email pendaftaran di sini, lalu tekan Isi otomatis.", style: "min-height:90px" });
    const isiOtomatis = () => {
      const u = uraiEmail(tempel.value);
      if (!u.dikenali) { toast("Format email tidak dikenali. Isi kolom secara manual."); return; }
      const el = form.elements;
      for (const n of ["nama", "email", "telepon", "domisili", "pesan"]) if (u[n]) el[n].value = u[n];
      for (const i of form.querySelectorAll("[name=keahlian]")) i.checked = u.keahlian.includes(i.value);
      aturBentuk();
      for (const i of form.querySelectorAll("[name=bentuk]")) i.checked = u.bentuk.includes(i.value);
      for (const i of form.querySelectorAll("[name=minat]")) i.checked = i.value === u.minat;
      toast("Kolom terisi dari email. Periksa sebelum menyimpan.");
    };

    const tombol = h("button", { class: "utama", text: lama ? "Simpan perubahan" : "Simpan kontributor" });
    const form = h("form", { class: "kotak formulir", onsubmit: async ev => {
      ev.preventDefault(); galat.hidden = true;
      const f = new FormData(form), ambil = n => (f.get(n) || "").toString().trim();
      const baru = {
        jenis: ambil("jenis") || "perorangan", nama: ambil("nama"), email: ambil("email").toLowerCase(), telepon: ambil("telepon"), domisili: ambil("domisili"),
        keahlian: f.getAll("keahlian"), bentuk: f.getAll("bentuk"), minat: ambil("minat"), pesan: ambil("pesan"),
        status: ambil("status") || "baru", catatan: ambil("catatan"), sumber: k.sumber || "email",
        izin: izin.checked, izin_bukti: ambil("izin_bukti"), tampil: izin.checked && tampilKotak.checked,
        foto: k.foto || "", tautan: ambil("tautan"), urutan: k.urutan || Date.now(),
        peran: { id: ambil("peran-id"), en: ambil("peran-en"), de: ambil("peran-de") },
        cerita: { id: ambil("cerita-id"), en: ambil("cerita-en"), de: ambil("cerita-de") },
      };
      if (!baru.nama) { galat.textContent = "Nama wajib diisi."; galat.hidden = false; return; }
      if (baru.tampil && !baru.izin_bukti) { galat.textContent = "Tulis bukti izin tertulis (misalnya \"email 24 Des 2026\") sebelum menampilkan di situs."; galat.hidden = false; return; }
      if (baru.tautan && !/^https?:\/\//.test(baru.tautan)) { galat.textContent = "Alamat situs harus diawali https://"; galat.hidden = false; return; }
      tombol.disabled = true;
      try { await D.kontributor.simpan(lama && lama.id, baru); toast(baru.tampil ? "Tersimpan dan tampil di halaman Kontribusi." : "Kontributor tersimpan."); tampil(); }
      catch (e) { galat.textContent = pesanGalat(e); galat.hidden = false; tombol.disabled = false; }
    } },
      h("div", { class: "baris antara" }, h("h2", { text: lama ? "Ubah kontributor" : "Tambah kontributor" }), lama && lama.dibuat ? h("span", { class: "kecil redup", text: "Ditambahkan " + tglTeks(lama.dibuat.slice(0, 10)) }) : null),
      lama ? null : h("details", { class: "info" }, h("summary", { style: "cursor:pointer;font-weight:600", text: "Isi dari email pendaftaran" }),
        h("div", { style: "display:grid;gap:10px;margin-top:10px" }, h("p", { class: "kecil", text: "Salin seluruh isi email dari formulir Kontribusi (bahasa Indonesia, Inggris, atau Jerman) dan tempel di bawah." }), tempel, h("div", null, h("button", { type: "button", text: "Isi otomatis", onclick: isiOtomatis })))),
      h("div", { class: "baris" }, radio("jenis", "perorangan", "Perorangan"), radio("jenis", "badan", "Badan atau organisasi")),
      h("div", { class: "dua" }, inp("nama", "Nama", { required: true, maxlength: 120 }), inp("email", "Email", { type: "email", maxlength: 200 }), inp("telepon", "Nomor HP / WhatsApp", { type: "tel", maxlength: 40 }), inp("domisili", "Domisili", { maxlength: 200 })),
      h("fieldset", null, h("legend", { text: "Bidang keahlian" }), h("div", { class: "pilihan-k" }, kotakKeahlian)),
      h("fieldset", null, h("legend", { text: "Bentuk kontribusi" }), bentukKosong, h("div", { class: "pilihan-k" }, kotakBentuk)),
      h("fieldset", null, h("legend", { text: "Tertarik sebagai" }), h("div", { class: "baris" }, PILIHAN.minat.map(m => radio("minat", m.slug, m.id)))),
      h("label", null, "Cerita dari pendaftar", h("textarea", { name: "pesan", maxlength: 4000 }, k.pesan || "")),
      h("div", { class: "dua" }, h("label", null, "Status", h("select", { name: "status" }, STATUS.map(([v, l]) => h("option", { value: v, text: l, selected: v === k.status })))),
        h("label", null, "Catatan internal (tidak pernah tampil di situs)", h("textarea", { name: "catatan", maxlength: 4000, style: "min-height:44px" }, k.catatan || ""))),
      h("fieldset", { class: "kotak", style: "background:var(--latar)" }, h("legend", { text: "Tampil di situs (bagian Kontributor kami)" }),
        h("p", { class: "kecil redup", text: "Situs hanya menerima nama, gambar, peran, cerita, bidang keahlian, dan situs web organisasi. Email, nomor HP, domisili, bentuk kontribusi, minat, dan catatan tidak pernah dikirim ke situs. Pengunjung bisa mengetuk kartu untuk membaca cerita lengkap." }),
        h("label", { class: "pilih" }, izin, "Sudah ada izin tertulis dari kontributor untuk menampilkan nama, gambar, bidang, dan ceritanya"),
        inp("izin_bukti", "Bukti izin", { maxlength: 200, placeholder: "Misalnya: email 24 Des 2026, atau formulir izin yang ditandatangani" }),
        h("label", { class: "pilih" }, tampilKotak, "Tampilkan di halaman Kontribusi"),
        h("div", { class: "baris" }, pratinjau, h("label", null, labelFoto, berkasFoto), hapusFoto),
        tiga("peran", "Peran singkat", "input"), tiga("cerita", "Cerita kontribusi", "textarea"), kolomTautan),
      galat,
      h("div", { class: "baris antara" }, h("div", { class: "baris" }, tombol, h("button", { type: "button", text: "Batal", onclick: () => tempatForm.replaceChildren() })),
        lama ? h("button", { type: "button", class: "polos bahaya", text: "Hapus kontributor", onclick: async () => {
          if (!confirmHapus()) return;
          try { await D.kontributor.hapus(lama.id); toast("Kontributor dihapus" + (bolehTampil(lama) ? " dan tidak tampil lagi di situs." : ".")); tampil(); } catch (e) { toast(pesanGalat(e)); }
        } }) : null));
    form.addEventListener("change", ev => { if (ev.target.name === "jenis") aturJenis(); });
    aturBentuk(); aturJenis(); aturIzin();
    return form;
  }

  render();
  return [kepala("Data kontributor", "Pendaftar yang Anda pilih dari email, beserta bidang, minat, dan statusnya. Hanya admin yang bisa melihat menu ini.", h("button", { class: "utama", text: "+ Tambah kontributor", onclick: () => bukaForm(null) })), tempatForm, wadah];
}
