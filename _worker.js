// Tomodachi Society — Pages Functions (advanced mode _worker.js)
// API publik + admin, data di D1 (binding: DB), password admin di secret ADMIN_PASSWORD.
const TABLES = { event: "event", komunitas: "komunitas", rental: "rental", mua: "mua_fotografer" };
const FIELDS = ["nama","kota","kategori","tanggal","venue","harga","info","deskripsi","link","status","contoh"];
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const clean = (v, max = 500) => String(v ?? "").replace(/[<>]/g, "").trim().slice(0, max);

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function makeToken(env) {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  return exp + "." + await hmac(env.ADMIN_PASSWORD, "admin:" + exp);
}
async function isAdmin(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === await hmac(env.ADMIN_PASSWORD, "admin:" + exp);
}
function pick(body) {
  const out = {};
  for (const f of FIELDS) {
    if (body[f] === undefined) continue;
    out[f] = f === "contoh" ? (body[f] ? 1 : 0) : clean(body[f], f === "deskripsi" ? 2000 : 500);
  }
  if (out.status && !["approved","pending","rejected","draft"].includes(out.status)) out.status = "draft";
  return out;
}

const CONTENT_TYPES = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8" };
async function serveAsset(req, env, pathname) {
  const res = await env.ASSETS.fetch(req);
  const ext = pathname === "/" || pathname === "/admin" || pathname === "/admin/" || !/\.[a-z0-9]+$/i.test(pathname) ? ".html" : pathname.match(/\.[a-z0-9]+$/i)[0].toLowerCase();
  const ct = CONTENT_TYPES[ext];
  if (!ct || res.status >= 300 && res.status < 400) return res;
  const headers = new Headers(res.headers);
  headers.set("content-type", ct);
  return new Response(res.body, { status: res.status, headers });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/favicon.ico") {
      return serveAsset(new URL("/assets/logo.webp", url), env, "/assets/logo.webp");
    }
    if (path === "/admin" || path === "/admin/") {
      return serveAsset(new URL("/admin.html", url), env, "/admin.html");
    }
    if (!path.startsWith("/api/")) return serveAsset(req, env, path);
    if (!env.DB) return json({ error: "Database belum terhubung" }, 503);

    try {
      // ---- Publik ----
      if (path === "/api/listings" && req.method === "GET") {
        const kat = url.searchParams.get("kategori") || "";
        const table = TABLES[kat];
        if (!table) return json({ error: "kategori tidak dikenal" }, 400);
        const { results } = await env.DB.prepare(
          `SELECT * FROM ${table} WHERE status='approved' ORDER BY contoh ASC, id ASC`).all();
        return json({ kategori: kat, data: results });
      }
      if (path === "/api/kontribusi" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const tujuan = clean(body.kategori_tujuan, 30);
        if (!TABLES[tujuan]) return json({ error: "Kategori tujuan tidak valid" }, 400);
        const nama = clean(body.nama, 200), kota = clean(body.kota, 100);
        if (!nama || !kota) return json({ error: "Nama dan kota wajib diisi" }, 400);
        await env.DB.prepare(
          `INSERT INTO kontribusi (kategori_tujuan,nama,kota,kategori,tanggal,venue,harga,info,deskripsi,link,pengirim,kontak,status)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'pending')`)
          .bind(tujuan, nama, kota, clean(body.kategori), clean(body.tanggal, 100), clean(body.venue),
            clean(body.harga), clean(body.info), clean(body.deskripsi, 2000), clean(body.link),
            clean(body.pengirim, 200), clean(body.kontak, 200)).run();
        return json({ ok: true, pesan: "Makasih! Kontribusimu masuk antrian review admin." }, 201);
      }

      // ---- Admin ----
      if (path === "/api/admin/login" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        if (!env.ADMIN_PASSWORD || String(body.password || "") !== env.ADMIN_PASSWORD)
          return json({ error: "Password salah" }, 401);
        return json({ ok: true, token: await makeToken(env) });
      }
      if (path.startsWith("/api/admin/")) {
        if (!(await isAdmin(req, env))) return json({ error: "Tidak terotorisasi" }, 401);

        if (path === "/api/admin/data" && req.method === "GET") {
          const out = {};
          for (const [kat, table] of Object.entries(TABLES)) {
            out[kat] = (await env.DB.prepare(`SELECT * FROM ${table} ORDER BY id DESC`).all()).results;
          }
          out.kontribusi = (await env.DB.prepare(
            "SELECT * FROM kontribusi ORDER BY status='pending' DESC, id DESC").all()).results;
          return json(out);
        }

        const mApprove = path.match(/^\/api\/admin\/kontribusi\/(\d+)\/(approve|reject)$/);
        if (mApprove && req.method === "POST") {
          const [, id, action] = mApprove;
          const row = await env.DB.prepare("SELECT * FROM kontribusi WHERE id=?").bind(id).first();
          if (!row) return json({ error: "Kontribusi tidak ditemukan" }, 404);
          if (action === "approve") {
            const table = TABLES[row.kategori_tujuan];
            await env.DB.prepare(
              `INSERT INTO ${table} (nama,kota,kategori,tanggal,venue,harga,info,deskripsi,link,status,contoh)
               VALUES (?,?,?,?,?,?,?,?,?,'approved',0)`)
              .bind(row.nama, row.kota, row.kategori, row.tanggal, row.venue, row.harga,
                row.info, row.deskripsi, row.link).run();
          }
          await env.DB.prepare("UPDATE kontribusi SET status=? WHERE id=?")
            .bind(action === "approve" ? "approved" : "rejected", id).run();
          return json({ ok: true });
        }

        const m = path.match(/^\/api\/admin\/(event|komunitas|rental|mua)(?:\/(\d+))?$/);
        if (m) {
          const table = TABLES[m[1]], id = m[2];
          if (req.method === "POST" && !id) {
            const data = pick(await req.json().catch(() => ({})));
            if (!data.nama || !data.kota) return json({ error: "Nama dan kota wajib" }, 400);
            data.status = data.status || "approved"; data.contoh = data.contoh ?? 0;
            const cols = Object.keys(data);
            const r = await env.DB.prepare(
              `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
              .bind(...cols.map(c => data[c])).run();
            return json({ ok: true, id: r.meta.last_row_id }, 201);
          }
          if (req.method === "PUT" && id) {
            const data = pick(await req.json().catch(() => ({})));
            const cols = Object.keys(data);
            if (!cols.length) return json({ error: "Tidak ada perubahan" }, 400);
            await env.DB.prepare(
              `UPDATE ${table} SET ${cols.map(c => c + "=?").join(",")}, updated_at=datetime('now') WHERE id=?`)
              .bind(...cols.map(c => data[c]), id).run();
            return json({ ok: true });
          }
          if (req.method === "DELETE" && id) {
            await env.DB.prepare(`DELETE FROM ${table} WHERE id=?`).bind(id).run();
            return json({ ok: true });
          }
        }
        return json({ error: "Endpoint tidak ditemukan" }, 404);
      }
      return json({ error: "Endpoint tidak ditemukan" }, 404);
    } catch (e) {
      return json({ error: "Server error: " + (e.message || e) }, 500);
    }
  }
};
