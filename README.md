# Tomodachi Society

Website komunitas & arsip cosplay Indonesia: direktori event & gathering,
komunitas, rental kostum, serta MUA & fotografer, plus panduan cosplay
pertama, etika event, dan kamus istilah cosplay.

**Live:** https://tomodachi-society.pages.dev

## Struktur

Repo ini berisi versi single-file dari website-nya:

- `index.html` — seluruh website dalam satu file (HTML/CSS/JS, gambar
  ter-inline sebagai data URI). Satu-satunya referensi eksternal adalah
  Google Fonts. Tinggal buka di browser, langsung jalan.

## Deploy ke Cloudflare Pages

Versi live di-hosting di Cloudflare Pages (project `tomodachi-society`,
production branch `main`) dengan direct upload:

1. Siapkan folder berisi `index.html` (dan folder `assets/` kalau pakai
   versi multi-file).
2. Upload ke project Pages lewat dashboard Cloudflare
   (Workers & Pages → project → Create deployment → Upload assets),
   atau via API `pages/projects/<project>/deployments`.
3. Selesai — situs terbit di `https://tomodachi-society.pages.dev`.

Catatan: versi live saat ini adalah versi multi-file
(`index.html` + `assets/*.webp`); file di repo ini adalah salinan
single-file yang setara untuk penyimpanan source.
