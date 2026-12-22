# Deploy Tomodachi Society — prosedur yang benar

Live: https://tomodachi-society.pages.dev · Admin: /admin · Project Pages: `tomodachi-society`
Database D1: `tomodachi-db` (binding `DB`) · Secret: `ADMIN_PASSWORD`
Source live (multi-file): `~/workspace/tomodachi-deploy/` · Source repo (single-file): folder ini.

## Cara deploy ulang

```bash
CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node deploy.mjs
```

`deploy.mjs` meng-upload semua aset + membuat deployment production.
Alternatif manual: dashboard Cloudflare → Workers & Pages → tomodachi-society →
Create deployment → Upload assets (folder `tomodachi-deploy`).

## Aturan wajib (insiden 22 Des 2026, jangan diulang)

1. **Manifest lengkap.** Deployment direct-upload mengganti seluruh isi situs.
   Kalau `index.html`/`admin.html` tidak ada di manifest → HTTP 500.
   Key manifest diawali `/` (mis. `/index.html`, `/assets/logo.webp`).
2. **Content-type benar per file.** `.html` = `text/html; charset=utf-8`,
   `.webp` = `image/webp`. Kalau `application/octet-stream`, browser
   men-download halaman alih-alih menampilkannya.
3. **`_worker.js` sebagai bundle.** Kirim sebagai file part `_worker.js`
   di form deployment, bukan aset statis di manifest. Worker juga memaksa
   content-type per ekstensi dan menangani `/admin` + `/favicon.ico`.
4. **`manifest` field teks biasa** di form deployment, bukan file part.
5. **Secret tidak ikut deployment.** Ganti `ADMIN_PASSWORD` lewat
   Settings → Variables and secrets, lalu redeploy dengan manifest lengkap.
6. **Verifikasi setelah deploy** (status + content-type):
   `/`, `/admin`, `/assets/logo.webp`, `/api/listings?kategori=event`,
   login admin, dan satu path tak dikenal (harus tampil HTML, bukan download).

## Struktur

- `index.html` — website publik (repo: gambar inline; live: `assets/*.webp`)
- `admin.html` — panel admin
- `_worker.js` — API publik + admin (Pages advanced mode)
- `schema.sql` — skema D1
- `deploy.mjs` — skrip deploy di atas
