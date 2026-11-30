// SQLite database (built into Node.js, free, a single file: backend/data/nazrova.db).
import { DatabaseSync } from "node:sqlite";
import { config } from "./lib/config.js";

export const db = new DatabaseSync(config.dbFile);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',          -- customer | staff | admin
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,                          -- eyeglasses | sunglasses | computer | kids
  gender TEXT NOT NULL DEFAULT 'unisex',
  shape TEXT NOT NULL,
  material TEXT NOT NULL,
  rim TEXT NOT NULL DEFAULT 'full',
  price INTEGER NOT NULL,
  compare_price INTEGER,
  description TEXT NOT NULL DEFAULT '',
  model_json TEXT NOT NULL DEFAULT '{}',           -- 3D/2D frame parameters
  photos_json TEXT NOT NULL DEFAULT '{}',          -- uploaded photos: main, front/side cut-outs, gallery
  size_label TEXT NOT NULL DEFAULT 'Medium',
  frame_width_mm INTEGER, lens_width_mm INTEGER, bridge_mm INTEGER, temple_mm INTEGER,
  rating REAL NOT NULL DEFAULT 4.5,
  reviews INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL,                         -- #hex, "tortoise" or "crystal"
  sku TEXT NOT NULL UNIQUE,
  stock INTEGER NOT NULL DEFAULT 0,
  low_stock INTEGER NOT NULL DEFAULT 5,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY,
  variant_id INTEGER NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  change INTEGER NOT NULL,
  stock_after INTEGER NOT NULL,
  reason TEXT NOT NULL,                            -- restock | sale | cancel | adjust | damage | return
  ref TEXT,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  notes TEXT,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  shipping INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  coupon_code TEXT,
  payment_method TEXT NOT NULL DEFAULT 'cod',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',  -- unpaid | pending | paid | refunded | failed
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  variant_id INTEGER,
  name TEXT NOT NULL,
  color_name TEXT,
  sku TEXT,
  qty INTEGER NOT NULL,
  frame_price INTEGER NOT NULL,
  lens_id TEXT,
  lens_label TEXT,
  lens_price INTEGER NOT NULL DEFAULT 0,
  prescription_json TEXT
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT,
  type TEXT NOT NULL DEFAULT 'home',               -- home | store
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',        -- requested | confirmed | done | cancelled
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type TEXT NOT NULL DEFAULT 'percent',            -- percent | flat
  value INTEGER NOT NULL,
  min_total INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER,
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wishlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_moves_variant ON stock_movements(variant_id);
`);

// Columns added after the first release (older databases get them here).
const productCols = new Set(db.prepare("PRAGMA table_info(products)").all().map((c) => c.name));
if (!productCols.has("photos_json")) db.exec("ALTER TABLE products ADD COLUMN photos_json TEXT NOT NULL DEFAULT '{}'");

/** Run fn inside a transaction; rolls back if it throws. */
export function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export const DEFAULT_SETTINGS = {
  storeName: "Nazrova",
  tagline: "See the world your way",
  phone: "+92 300 0000000",
  whatsapp: "+92 300 0000000",
  email: "hello@nazrova.pk",
  address: "Lahore, Pakistan",
  shippingFee: 250,
  freeShippingOver: 5000,
  announcement: "Free delivery over Rs 5,000 · Free home eye test in Lahore, Karachi & Islamabad",
  lowStockDefault: 5,
};

export function getSettings() {
  const rows = all("SELECT key, value FROM settings");
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = JSON.parse(r.value);
  return s;
}

export function saveSettings(patch) {
  const stmt = db.prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  for (const [k, v] of Object.entries(patch)) {
    if (k in DEFAULT_SETTINGS) stmt.run(k, JSON.stringify(v));
  }
  return getSettings();
}

/** Change a variant's stock and log it. Throws if it would go below zero. */
export function moveStock(variantId, change, reason, ref = null, userId = null) {
  const v = get("SELECT id, stock, sku FROM variants WHERE id = ?", variantId);
  if (!v) throw httpError(404, "Variant not found");
  const after = v.stock + change;
  if (after < 0) throw httpError(409, `Not enough stock for ${v.sku} (have ${v.stock})`);
  run("UPDATE variants SET stock = ? WHERE id = ?", after, variantId);
  run("INSERT INTO stock_movements(variant_id, change, stock_after, reason, ref, user_id) VALUES (?,?,?,?,?,?)",
    variantId, change, after, reason, ref, userId);
  return after;
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
