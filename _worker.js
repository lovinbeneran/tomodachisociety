// Tomodachi Society — Pages Functions (advanced mode _worker.js)
// API publik + admin, data di D1 (binding: DB), password admin di secret ADMIN_PASSWORD.
const TABLES = { event: "event", komunitas: "komunitas", rental: "rental", mua: "mua_fotografer" };
const FIELDS = ["nama","kota","kategori","tanggal","venue","harga","info","deskripsi","link","status","contoh","foto"];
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
  if (out.foto !== undefined && !/^[a-f0-9]{32}$/.test(out.foto)) out.foto = "";
  return out;
}

// ---- Foto listing: disimpan sebagai blob di D1 (tabel foto), key acak 32 hex.
// Browser mengompres dulu (maks 800px WebP/JPEG); server validasi tipe+ukuran+magic bytes.
const FOTO_MAX = 700 * 1024;
async function simpanFoto(env, dataUrl) {
  const m = String(dataUrl || "").match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error("Format foto tidak didukung (pakai JPG/PNG/WebP)");
  const bin = atob(m[2]);
  if (bin.length > FOTO_MAX) throw new Error("Foto terlalu besar (maks ±700KB setelah kompres)");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const magicOk =
    (m[1] === "jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) ||
    (m[1] === "png" && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    (m[1] === "webp" && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP");
  if (!magicOk) throw new Error("File bukan gambar yang valid");
  const key = [...crypto.getRandomValues(new Uint8Array(16))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT INTO foto (key,mime,data) VALUES (?,?,?)")
    .bind(key, "image/" + m[1], bytes).run();
  return key;
}
async function bersihkanFoto(env, key) {
  if (!key || !/^[a-f0-9]{32}$/.test(key)) return;
  let refs = 0;
  for (const t of [...Object.values(TABLES), "kontribusi"]) {
    const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE foto=?`).bind(key).first();
    refs += r?.n || 0;
  }
  if (!refs) await env.DB.prepare("DELETE FROM foto WHERE key=?").bind(key).run();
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
    const mFoto = path.match(/^\/api\/foto\/([a-f0-9]{32})$/);
    if (mFoto && req.method === "GET") {
      if (!env.DB) return json({ error: "Database belum terhubung" }, 503);
      const row = await env.DB.prepare("SELECT mime,data FROM foto WHERE key=?").bind(mFoto[1]).first();
      if (!row) return json({ error: "Foto tidak ditemukan" }, 404);
      const data = row.data instanceof ArrayBuffer ? new Uint8Array(row.data)
        : Array.isArray(row.data) ? new Uint8Array(row.data) : row.data;
      return new Response(data, { headers: {
        "content-type": row.mime, "cache-control": "public, max-age=86400, immutable",
        "x-content-type-options": "nosniff" } });
    }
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
        let fotoKey = "";
        if (body.foto_data) {
          try { fotoKey = await simpanFoto(env, body.foto_data); }
          catch (e) { return json({ error: e.message }, 400); }
        }
        await env.DB.prepare(
          `INSERT INTO kontribusi (kategori_tujuan,nama,kota,kategori,tanggal,venue,harga,info,deskripsi,link,pengirim,kontak,foto,status)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'pending')`)
          .bind(tujuan, nama, kota, clean(body.kategori), clean(body.tanggal, 100), clean(body.venue),
            clean(body.harga), clean(body.info), clean(body.deskripsi, 2000), clean(body.link),
            clean(body.pengirim, 200), clean(body.kontak, 200), fotoKey).run();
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

        if (path === "/api/admin/foto" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          try {
            const key = await simpanFoto(env, body.data);
            return json({ ok: true, key, url: "/api/foto/" + key }, 201);
          } catch (e) { return json({ error: e.message }, 400); }
        }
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
              `INSERT INTO ${table} (nama,kota,kategori,tanggal,venue,harga,info,deskripsi,link,foto,status,contoh)
               VALUES (?,?,?,?,?,?,?,?,?,?,'approved',0)`)
              .bind(row.nama, row.kota, row.kategori, row.tanggal, row.venue, row.harga,
                row.info, row.deskripsi, row.link, row.foto || "").run();
          }
          await env.DB.prepare("UPDATE kontribusi SET status=?, foto='' WHERE id=?")
            .bind(action === "approve" ? "approved" : "rejected", id).run();
          if (action === "reject") await bersihkanFoto(env, row.foto);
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
            const lama = data.foto !== undefined
              ? await env.DB.prepare(`SELECT foto FROM ${table} WHERE id=?`).bind(id).first() : null;
            await env.DB.prepare(
              `UPDATE ${table} SET ${cols.map(c => c + "=?").join(",")}, updated_at=datetime('now') WHERE id=?`)
              .bind(...cols.map(c => data[c]), id).run();
            if (lama && lama.foto && lama.foto !== data.foto) await bersihkanFoto(env, lama.foto);
            return json({ ok: true });
          }
          if (req.method === "DELETE" && id) {
            const lama = await env.DB.prepare(`SELECT foto FROM ${table} WHERE id=?`).bind(id).first();
            await env.DB.prepare(`DELETE FROM ${table} WHERE id=?`).bind(id).run();
            if (lama) await bersihkanFoto(env, lama.foto);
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
