#!/usr/bin/env python3
"""Menyusun halaman dareindo.com dalam tiga bahasa (ID, EN, DE).

Jalankan setelah mengubah apa pun di folder _src:

    python3 _src/build.py

Hasilnya ditulis ke index.html, <halaman>/index.html, en/... dan de/...
File hasil itu yang di-commit dan ditayangkan GitHub Pages. Jangan edit
langsung, karena akan tertimpa saat build berikutnya.

Isi setiap halaman ada di _src/pages/<halaman>/<bahasa>.html:
    title: Judul halaman
    description: Satu kalimat untuk mesin pencari
    ---
    <section>...</section>
Gunakan {{base}} di depan tautan internal, misalnya href="{{base}}/benih/",
agar tautan tetap di bahasa yang sama. Gaya dan skrip khusus halaman ada di
style.css dan script.js di folder yang sama (dipakai semua bahasa).
Teks menu, footer, dan teks di skrip ada di _src/teks.json dan assets/situs.js.
Daftar "Kontributor kami" di halaman Kontribusi diisi dari _src/kontributor.json
(petunjuk ada di dalam file itu) dan dari kontributor yang admin tampilkan lewat
menu Data kontributor di aplikasi tim (dareindo.com/tim/), dimuat langsung oleh halaman.
Pilihan bidang, bentuk kontribusi, dan minat di formulir kontributor juga ditulis
ke tim/aplikasi/bidang.js agar aplikasi tim memakai daftar yang sama.

Mode Segera Hadir: selama SEGERA_HADIR = True, dareindo.com hanya menampilkan
_src/segera-hadir.html (di / dan sebagai 404.html) dan semua halaman lain tidak
ditayangkan. Untuk membuka situs lengkap, ubah ke False lalu jalankan build lagi.
"""
import html
import json
import pathlib

SRC = pathlib.Path(__file__).resolve().parent
ROOT = SRC.parent
BAHASA = ["id", "en", "de"]  # bahasa pertama tampil di akar situs (/)
DASAR = {"id": "", "en": "/en", "de": "/de"}
HALAMAN = ["beranda", "akar-bambu", "benih", "transparansi", "kontribusi", "kontak", "privasi", "syarat"]
# Halaman internal untuk tim: hanya bahasa Indonesia, tidak ada di menu/footer,
# dan diberi noindex agar tidak muncul di Google. Tetap bisa dibuka siapa pun yang
# tahu alamatnya (GitHub Pages tidak bisa memakai kata sandi), jadi jangan taruh
# data rahasia di sini.
HALAMAN_INTERNAL = ["tim/jam-kerja"]
DOMAIN = "https://dareindo.com"
SEGERA_HADIR = False  # True: situs publik hanya menampilkan halaman Segera Hadir


def jalur(halaman):
    return "/" if halaman == "beranda" else f"/{halaman}/"


def baca_halaman(halaman, bahasa):
    teks = (SRC / "pages" / halaman / f"{bahasa}.html").read_text()
    kepala, isi = teks.split("\n---\n", 1)
    meta = dict(baris.split(": ", 1) for baris in kepala.strip().splitlines())
    return meta, isi.strip("\n")


# Bidang di dropdown tombol Kontribusi. Label ada di teks.json ("bidang"),
# kotak centangnya di formulir kontributor (data-bidang).
BIDANG = ["reforestasi", "agroforestri", "keberlanjutan", "teknologi", "pemetaan", "riset", "hukum", "keuangan", "komunikasi", "masyarakat", "kemitraan", "lapangan", "lainnya"]


def menu(t, bahasa, halaman):
    base = DASAR[bahasa]
    butir = []
    for kunci, slug in [("akar_bambu", "akar-bambu"), ("benih", "benih"), ("transparansi", "transparansi"), ("kontak", "kontak")]:
        cur = ' aria-current="page"' if halaman == slug else ""
        butir.append(f'      <li><a href="{base}/{slug}/"{cur}>{t["menu"][kunci]}</a></li>')
    cur = ' aria-current="page"' if halaman == "kontribusi" else ""
    bd = t["bidang"]
    pilihan_bidang = "".join(
        f'<li><a href="{base}/kontribusi/?bidang={k}#kontributor">{bd[k]}</a></li>'
        for k in BIDANG
    )
    butir.append(
        f'      <li class="tarik"><button type="button" class="btn btn-utama" aria-expanded="false" aria-controls="tarik-bidang"{cur}>'
        f'{t["menu"]["kontribusi"]}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>'
        f'<ul class="tarik-isi" id="tarik-bidang" aria-label="{bd["judul"]}"><li class="tarik-judul" aria-hidden="true">{bd["judul"]}</li>{pilihan_bidang}'
        f'<li class="tarik-semua"><a href="{base}/kontribusi/">{bd["semua"]}</a></li></ul></li>'
    )
    pilih = []
    for b in BAHASA:
        cur = ' aria-current="true"' if b == bahasa else ""
        tuju = jalur(halaman) if halaman not in HALAMAN_INTERNAL or b == "id" else "/"
        pilih.append(f'<a href="{DASAR[b]}{tuju}" hreflang="{b}" lang="{b}"{cur} title="{TEKS[b]["nama_bahasa"]}">{b.upper()}</a>')
    butir.append(f'      <li class="bahasa" aria-label="{t["pilih_bahasa"]}">{"".join(pilih)}</li>')
    return "\n".join(butir)


def daftar_kontributor(bahasa):
    """Kartu kontributor dari _src/kontributor.json untuk penanda {{kontributor}}."""
    t = TEKS[bahasa]["kontributor"]
    data = json.loads((SRC / "kontributor.json").read_text())
    e = lambda teks: html.escape(teks or "", quote=True)
    alih = lambda kolom: (kolom or {}).get(bahasa) or (kolom or {}).get("id", "") if isinstance(kolom, dict) else (kolom or "")

    def gambar(jalur_berkas, kelas):
        return f'<img class="{kelas}" src="/{e(jalur_berkas.lstrip("/"))}" alt="" loading="lazy">'

    def kelompok(jenis, ajak_href):
        butir = []
        for k in data.get(jenis, []):
            if jenis == "perorangan":
                media = gambar(k["foto"], "foto") if k.get("foto") else '<span class="foto inisial" aria-hidden="true">' + e("".join(w[0] for w in k["nama"].split()[:2]).upper()) + "</span>"
            else:
                media = f'<div class="logo-badan">{gambar(k["logo"], "logo")}</div>' if k.get("logo") else ""
            peran = f'<p class="peran-k">{e(alih(k.get("peran")))}</p>' if alih(k.get("peran")) else ""
            cerita = f'<p class="cerita">{e(alih(k.get("cerita")))}</p>' if alih(k.get("cerita")) else ""
            tautan = f'<a class="tautan" href="{e(k["tautan"])}" rel="noopener" target="_blank">{t["kunjungi"]}</a>' if k.get("tautan") else ""
            butir.append(f'      <li class="kartu-k">{media}<div><h4>{e(k["nama"])}</h4>{peran}{cerita}{tautan}</div></li>')
        if not butir:
            butir.append(f'      <li class="kosong-info kosong-k">{t["kosong_" + jenis]} <a class="tautan" href="{ajak_href}">{t["ajak_" + jenis]}</a></li>')
        return (f'  <h3>{t[jenis]}</h3>\n  <ul class="daftar-k daftar-{jenis}" data-jenis="{jenis}" data-kunjungi="{e(t["kunjungi"])}">\n' + "\n".join(butir) + "\n  </ul>")

    return kelompok("perorangan", "#kontributor") + "\n" + kelompok("badan", "#kemitraan")


def susun(halaman, bahasa):
    t = TEKS[bahasa]
    base = DASAR[bahasa]
    meta, isi = baca_halaman(halaman, bahasa)
    folder = SRC / "pages" / halaman
    gaya = (folder / "style.css").read_text().strip("\n") if (folder / "style.css").exists() else ""
    skrip = (folder / "script.js").read_text().strip("\n") if (folder / "script.js").exists() else ""
    judul = meta["title"] if halaman == "beranda" else f'{meta["title"]} · Daya Reforestasi Indonesia'
    url = DOMAIN + base + jalur(halaman)
    alternatif = "\n".join(
        f'<link rel="alternate" hreflang="{b}" href="{DOMAIN}{DASAR[b]}{jalur(halaman)}">' for b in BAHASA
    ) + f'\n<link rel="alternate" hreflang="x-default" href="{DOMAIN}{jalur(halaman)}">'
    if halaman in HALAMAN_INTERNAL:
        alternatif = '<meta name="robots" content="noindex, nofollow">'

    keluaran = (SRC / "layout.html").read_text()
    pengganti = {
        "{{lang}}": bahasa,
        "{{judul}}": html.escape(judul, quote=True),
        "{{deskripsi}}": html.escape(meta["description"], quote=True),
        "{{url}}": url,
        "{{alternatif}}": alternatif,
        "{{gaya}}": f"<style>\n{gaya}\n</style>\n" if gaya else "",
        "{{menu}}": menu(t, bahasa, halaman),
        "{{isi}}": isi.replace("{{kontributor}}", daftar_kontributor(bahasa)) if "{{kontributor}}" in isi else isi,
        "{{skrip}}": f"<script>\n{skrip}\n</script>\n" if skrip else "",
    }
    for kunci, nilai in t["tata_letak"].items():
        pengganti["{{t." + kunci + "}}"] = nilai
    for kunci, nilai in pengganti.items():
        keluaran = keluaran.replace(kunci, nilai)
    keluaran = keluaran.replace("{{base}}", base)
    if "{{" in keluaran:
        sisa = keluaran[keluaran.index("{{"):][:40]
        raise SystemExit(f"Penanda belum terisi di {bahasa}/{halaman}: {sisa}")
    return keluaran


def pilihan_formulir():
    """Ambil pilihan formulir kontributor (ketiga bahasa) untuk tim/aplikasi/bidang.js."""
    import re
    lbl = lambda s: re.sub(r"\s*\(.*\)\s*$", "", html.unescape(s)).strip()
    per = {}
    for b in BAHASA:
        isi = (SRC / "pages" / "kontribusi" / f"{b}.html").read_text()
        isi = isi[isi.index('id="form-kontributor"'):]
        isi = isi[:isi.index("</form>")]
        per[b] = {
            "judul": html.unescape(re.search(r'data-judul="([^"]+)"', isi).group(1)),
            "keahlian": re.findall(r'name="keahlian" value="([^"]+)" data-bidang="([^"]+)"', isi),
            "bentuk": re.findall(r'data-untuk="([^"]+)" hidden><input type="checkbox" name="bidang" value="([^"]+)"', isi),
            "minat": re.findall(r'name="status" value="([^"]+)" data-status="([^"]+)"', isi),
            "label": {k: lbl(re.search(r'<label for="k-' + k + r'">([^<]+)</label>', isi).group(1)) for k in ["nama", "email", "telepon", "domisili", "pesan"]}
                     | {k: html.unescape(re.search(r'id="judul-' + j + r'">([^<]+)<', isi).group(1)) for k, j in [("keahlian", "keahlian"), ("bentuk", "bidang"), ("minat", "status")]},
        }
    ref = per[BAHASA[0]]
    for b in BAHASA:
        if [k for _, k in per[b]["keahlian"]] != [k for _, k in ref["keahlian"]] or [u for u, _ in per[b]["bentuk"]] != [u for u, _ in ref["bentuk"]] or [k for _, k in per[b]["minat"]] != [k for _, k in ref["minat"]]:
            raise SystemExit(f"Pilihan formulir kontributor {b} tidak sejajar dengan {BAHASA[0]} (urutan bidang/bentuk/minat harus sama).")
    data = {
        "keahlian": [{"slug": k, **{b: per[b]["keahlian"][i][0] for b in BAHASA}} for i, (_, k) in enumerate(ref["keahlian"])],
        "bentuk": [{"untuk": u, **{b: per[b]["bentuk"][i][1] for b in BAHASA}} for i, (u, _) in enumerate(ref["bentuk"])],
        "minat": [{"slug": k, **{b: per[b]["minat"][i][0] for b in BAHASA}} for i, (_, k) in enumerate(ref["minat"])],
        "label_email": {k: sorted({per[b]["label"][k] for b in BAHASA}) for k in ref["label"]},
        "judul_email": sorted({per[b]["judul"] for b in BAHASA}),
    }
    return ("// DIBUAT OTOMATIS oleh _src/build.py dari formulir kontributor di _src/pages/kontribusi/.\n"
            "// Jangan edit langsung. Ubah formulirnya, lalu jalankan: python3 _src/build.py\n"
            "export const PILIHAN = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")


TEKS = json.loads((SRC / "teks.json").read_text())

def tujuan(halaman, bahasa):
    return ROOT / DASAR[bahasa].lstrip("/") / jalur(halaman).lstrip("/") / "index.html"


if __name__ == "__main__":
    segera = (SRC / "segera-hadir.html").read_text()
    for bahasa in BAHASA:
        for halaman in HALAMAN:
            berkas = tujuan(halaman, bahasa)
            if SEGERA_HADIR:
                if berkas.exists() and berkas != ROOT / "index.html":
                    berkas.unlink()
                    print("dihapus", berkas.relative_to(ROOT))
                    for folder in (berkas.parent, berkas.parent.parent):
                        if folder != ROOT and folder.is_dir() and not any(folder.iterdir()):
                            folder.rmdir()
                continue
            berkas.parent.mkdir(parents=True, exist_ok=True)
            berkas.write_text(susun(halaman, bahasa))
            print("ditulis", berkas.relative_to(ROOT))
    for halaman in HALAMAN_INTERNAL:
        berkas = tujuan(halaman, "id")
        if SEGERA_HADIR:
            if berkas.exists():
                berkas.unlink()
            continue
        berkas.parent.mkdir(parents=True, exist_ok=True)
        berkas.write_text(susun(halaman, "id"))
        print("ditulis", berkas.relative_to(ROOT), "(internal, noindex)")
    berkas = ROOT / "tim" / "aplikasi" / "bidang.js"
    berkas.write_text(pilihan_formulir())
    print("ditulis", berkas.relative_to(ROOT), "(pilihan formulir untuk aplikasi tim)")
    halaman_404 = ROOT / "404.html"
    if SEGERA_HADIR:
        for berkas in (ROOT / "index.html", halaman_404):
            berkas.write_text(segera)
            print("ditulis", berkas.relative_to(ROOT), "(Segera Hadir)")
    elif halaman_404.exists():
        halaman_404.unlink()
        print("dihapus 404.html")
