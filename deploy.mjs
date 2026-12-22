// Deploy Tomodachi Society ke Cloudflare Pages (direct upload API).
// Pakai: CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node deploy.mjs [folder]
// Folder default: ../tomodachi-deploy (index.html, admin.html, _worker.js, assets/*.webp)
// Aturan penting (penyebab insiden 22 Des 2026):
// 1. Manifest HARUS lengkap semua file statis, key diawali "/".
// 2. Setiap aset di-upload dengan metadata contentType yang benar
//    (text/html untuk .html, image/webp untuk .webp) — octet-stream bikin browser men-download halaman.
// 3. _worker.js dikirim sebagai file part "_worker.js" di form deployment (bundle), bukan aset statis.
// 4. manifest dikirim sebagai field teks biasa, bukan file part.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, extname, relative } from "node:path";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const PROJECT = process.env.PAGES_PROJECT || "tomodachi-society";
const DIR = process.argv[2] || new URL("../tomodachi-deploy", import.meta.url).pathname;
if (!ACCOUNT || !TOKEN) { console.error("Set CLOUDFLARE_ACCOUNT_ID dan CLOUDFLARE_API_TOKEN dulu."); process.exit(1); }

const TYPES = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8" };

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(DIR).filter(p => !p.endsWith("_worker.js"));
const assets = files.map(p => {
  const bytes = readFileSync(p);
  const ext = extname(p).slice(1);
  const hash = createHash("md5").update(bytes).update(ext).digest("hex").slice(0, 32);
  return { path: "/" + relative(DIR, p), hash, bytes,
           contentType: TYPES[extname(p)] || "application/octet-stream" };
});
const manifest = Object.fromEntries(assets.map(a => [a.path, a.hash]));
console.log("Manifest:", manifest);

const api = async (path, init = {}) => {
  const r = await fetch("https://api.cloudflare.com/client/v4" + path, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(path + " " + r.status + " " + JSON.stringify(j.errors || j));
  return j;
};

// 1. Upload token (JWT) untuk /pages/assets/*
const { result: { jwt } } = await api(`/accounts/${ACCOUNT}/pages/projects/${PROJECT}/upload-token`,
  { headers: { Authorization: `Bearer ${TOKEN}` } });
const jwtHeaders = { Authorization: `Bearer ${jwt}`, "content-type": "application/json" };

// 2. Upload semua aset dengan contentType benar, lalu upsert hashes
const upload = await api("/pages/assets/upload", { method: "POST", headers: jwtHeaders,
  body: JSON.stringify(assets.map(a => ({ key: a.hash, value: a.bytes.toString("base64"),
    metadata: { contentType: a.contentType }, base64: true }))) });
console.log("Upload:", upload.result);
if (upload.result?.unsuccessful_keys?.length) throw new Error("Aset gagal upload: " + upload.result.unsuccessful_keys);
await api("/pages/assets/upsert-hashes", { method: "POST", headers: jwtHeaders,
  body: JSON.stringify({ hashes: assets.map(a => a.hash) }) });

// 3. Buat deployment: manifest field teks + _worker.js file part + branch main
const form = new FormData();
form.append("manifest", JSON.stringify(manifest));
form.append("branch", "main");
form.append("_worker.js", new Blob([readFileSync(join(DIR, "_worker.js"))],
  { type: "application/javascript+module" }), "_worker.js");
const dep = await api(`/accounts/${ACCOUNT}/pages/projects/${PROJECT}/deployments`,
  { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
console.log("Deployment:", dep.result.id, dep.result.url, dep.result.environment);
console.log("Live: https://" + PROJECT + ".pages.dev");
