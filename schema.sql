-- Tomodachi Society D1 schema (database: tomodachi-db, binding: DB)
-- Kolom listing sama di 4 tabel kategori; "kategori" = tipe/fokus/kategori/spesialisasi,
-- "info" = anggota/ukuran/spesialisasi, "contoh"=1 untuk data contoh.
CREATE TABLE IF NOT EXISTS event (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, kota TEXT NOT NULL,
  kategori TEXT DEFAULT '', tanggal TEXT DEFAULT '', venue TEXT DEFAULT '', harga TEXT DEFAULT '',
  info TEXT DEFAULT '', deskripsi TEXT DEFAULT '', link TEXT DEFAULT '', foto TEXT DEFAULT '',
  status TEXT DEFAULT 'approved', contoh INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS komunitas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, kota TEXT NOT NULL,
  kategori TEXT DEFAULT '', tanggal TEXT DEFAULT '', venue TEXT DEFAULT '', harga TEXT DEFAULT '',
  info TEXT DEFAULT '', deskripsi TEXT DEFAULT '', link TEXT DEFAULT '', foto TEXT DEFAULT '',
  status TEXT DEFAULT 'approved', contoh INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS rental (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, kota TEXT NOT NULL,
  kategori TEXT DEFAULT '', tanggal TEXT DEFAULT '', venue TEXT DEFAULT '', harga TEXT DEFAULT '',
  info TEXT DEFAULT '', deskripsi TEXT DEFAULT '', link TEXT DEFAULT '', foto TEXT DEFAULT '',
  status TEXT DEFAULT 'approved', contoh INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS mua_fotografer (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL, kota TEXT NOT NULL,
  kategori TEXT DEFAULT '', tanggal TEXT DEFAULT '', venue TEXT DEFAULT '', harga TEXT DEFAULT '',
  info TEXT DEFAULT '', deskripsi TEXT DEFAULT '', link TEXT DEFAULT '', foto TEXT DEFAULT '',
  status TEXT DEFAULT 'approved', contoh INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS kontribusi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kategori_tujuan TEXT NOT NULL,
  nama TEXT NOT NULL, kota TEXT NOT NULL, kategori TEXT DEFAULT '', tanggal TEXT DEFAULT '',
  venue TEXT DEFAULT '', harga TEXT DEFAULT '', info TEXT DEFAULT '', deskripsi TEXT DEFAULT '',
  link TEXT DEFAULT '', pengirim TEXT DEFAULT '', kontak TEXT DEFAULT '', foto TEXT DEFAULT '',
  status TEXT DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')));
-- Foto listing: blob terkompresi (browser maks 800px WebP/JPEG), key acak 32 hex,
-- disajikan worker di /api/foto/<key>. Kolom foto di tabel listing/kontribusi = key ini.
CREATE TABLE IF NOT EXISTS foto (
  key TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL,
  created_at TEXT DEFAULT (datetime('now')));
