// Reading and saving products with their colour variants.
import { all, get, run, tx, httpError, moveStock } from "../db.js";
import { CATEGORIES, GENDERS, MATERIALS, RIMS, SHAPES, PHOTO_TUNE, photoTune } from "@nazrova/shared";

function variantsOf(productIds) {
  if (!productIds.length) return new Map();
  const rows = all(
    `SELECT * FROM variants WHERE product_id IN (${productIds.map(() => "?").join(",")}) ORDER BY sort, id`,
    ...productIds
  );
  const map = new Map();
  for (const v of rows) {
    if (!map.has(v.product_id)) map.set(v.product_id, []);
    map.get(v.product_id).push({
      id: v.id, colorName: v.color_name, colorHex: v.color_hex, sku: v.sku,
      stock: v.stock, lowStock: v.low_stock,
    });
  }
  return map;
}

export function shapeProduct(p, variants = []) {
  const stock = variants.reduce((s, v) => s + v.stock, 0);
  return {
    id: p.id, slug: p.slug, name: p.name, category: p.category, gender: p.gender,
    shape: p.shape, material: p.material, rim: p.rim,
    price: p.price, comparePrice: p.compare_price, description: p.description,
    model: { ...JSON.parse(p.model_json || "{}"), shape: p.shape, material: p.material, rim: p.rim },
    photos: JSON.parse(p.photos_json || "{}"),
    size: { label: p.size_label, frameWidth: p.frame_width_mm, lensWidth: p.lens_width_mm, bridge: p.bridge_mm, temple: p.temple_mm },
    rating: p.rating, reviews: p.reviews, featured: !!p.featured, active: !!p.active,
    createdAt: p.created_at, updatedAt: p.updated_at,
    variants, stock, inStock: stock > 0,
  };
}

const SORTS = {
  new: "p.created_at DESC, p.id DESC",
  "price-asc": "p.price ASC",
  "price-desc": "p.price DESC",
  popular: "p.reviews DESC, p.rating DESC",
};

/** Product list with filters. Used by the website (active only) and the admin. */
export function listProducts(q = {}, { admin = false } = {}) {
  const where = [], params = [];
  if (!admin) where.push("p.active = 1");
  if (admin && q.status === "active") where.push("p.active = 1");
  if (admin && q.status === "hidden") where.push("p.active = 0");
  for (const key of ["category", "gender", "shape", "material", "rim"]) {
    if (q[key]) {
      const vals = String(q[key]).split(",").filter(Boolean);
      // "kids" gender also covers unisex kids frames; unisex shows for men & women
      if (key === "gender" && (vals.includes("men") || vals.includes("women"))) vals.push("unisex");
      where.push(`p.${key} IN (${vals.map(() => "?").join(",")})`);
      params.push(...vals);
    }
  }
  if (q.q) {
    where.push("(p.name LIKE ? OR p.description LIKE ? OR p.shape LIKE ? OR EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND (v.sku LIKE ? OR v.color_name LIKE ?)))");
    const like = `%${q.q}%`;
    params.push(like, like, like, like, like);
  }
  if (q.color) {
    where.push("EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.color_name LIKE ?)");
    params.push(`%${q.color}%`);
  }
  if (q.min) { where.push("p.price >= ?"); params.push(Number(q.min)); }
  if (q.max) { where.push("p.price <= ?"); params.push(Number(q.max)); }
  if (q.featured) where.push("p.featured = 1");
  if (q.ids) {
    const ids = String(q.ids).split(",").map(Number).filter(Boolean);
    where.push(`p.id IN (${ids.map(() => "?").join(",") || "NULL"})`);
    params.push(...ids);
  }
  if (q.exclude) { where.push("p.id != ?"); params.push(Number(q.exclude)); }
  const sql = `SELECT p.* FROM products p ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY ${SORTS[q.sort] || "p.featured DESC, p.id DESC"} LIMIT ?`;
  params.push(Math.min(Number(q.limit) || 200, 500));
  const rows = all(sql, ...params);
  const vmap = variantsOf(rows.map((r) => r.id));
  return rows.map((r) => shapeProduct(r, vmap.get(r.id) || []));
}

export function getProduct({ id, slug }, { admin = false } = {}) {
  const p = id ? get("SELECT * FROM products WHERE id = ?", id) : get("SELECT * FROM products WHERE slug = ?", slug);
  if (!p || (!admin && !p.active)) return null;
  return shapeProduct(p, variantsOf([p.id]).get(p.id) || []);
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const oneOf = (v, list, field) => {
  if (!list.some((x) => x.id === v)) throw httpError(400, `Invalid ${field}: ${v}`);
  return v;
};

/** Create or update a product and its variants (admin). */
export function saveProduct(body, id = null, userId = null) {
  const name = String(body.name || "").trim();
  if (!name) throw httpError(400, "Name is required");
  const price = Math.round(Number(body.price));
  if (!(price > 0)) throw httpError(400, "Price must be more than 0");
  const shape = body.shape in SHAPES ? body.shape : (() => { throw httpError(400, "Invalid shape"); })();
  const fields = {
    slug: slugify(body.slug || name),
    name,
    category: oneOf(body.category, CATEGORIES, "category"),
    gender: oneOf(body.gender || "unisex", GENDERS, "gender"),
    shape,
    material: oneOf(body.material, MATERIALS, "material"),
    rim: oneOf(body.rim || "full", RIMS, "rim"),
    price,
    compare_price: body.comparePrice ? Math.round(Number(body.comparePrice)) : null,
    description: String(body.description || ""),
    model_json: JSON.stringify(cleanModel(body.model || {})),
    photos_json: JSON.stringify(cleanPhotos(body.photos || {})),
    size_label: String(body.size?.label || "Medium"),
    frame_width_mm: num(body.size?.frameWidth), lens_width_mm: num(body.size?.lensWidth),
    bridge_mm: num(body.size?.bridge), temple_mm: num(body.size?.temple),
    featured: body.featured ? 1 : 0,
    active: body.active === false ? 0 : 1,
  };
  const variants = Array.isArray(body.variants) ? body.variants : [];
  if (!variants.length) throw httpError(400, "Add at least one colour");

  return tx(() => {
    const clash = get("SELECT id FROM products WHERE slug = ? AND id IS NOT ?", fields.slug, id);
    if (clash) fields.slug = `${fields.slug}-${Date.now().toString(36).slice(-4)}`;
    const cols = Object.keys(fields);
    if (id) {
      if (!get("SELECT id FROM products WHERE id = ?", id)) throw httpError(404, "Product not found");
      run(`UPDATE products SET ${cols.map((c) => `${c} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`,
        ...cols.map((c) => fields[c]), id);
    } else {
      id = Number(run(`INSERT INTO products(${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`,
        ...cols.map((c) => fields[c])).lastInsertRowid);
    }

    // variants: update existing, add new, remove missing (only if never sold)
    const existing = all("SELECT id FROM variants WHERE product_id = ?", id).map((r) => r.id);
    const keep = new Set();
    variants.forEach((v, i) => {
      const colorName = String(v.colorName || "").trim();
      const sku = String(v.sku || "").trim().toUpperCase();
      if (!colorName || !sku) throw httpError(400, "Every colour needs a name and SKU");
      const skuClash = get("SELECT id FROM variants WHERE sku = ? AND id IS NOT ?", sku, v.id || null);
      if (skuClash) throw httpError(409, `SKU ${sku} is already used`);
      const low = Math.max(0, Math.round(Number(v.lowStock ?? 5)));
      if (v.id && existing.includes(v.id)) {
        run("UPDATE variants SET color_name=?, color_hex=?, sku=?, low_stock=?, sort=? WHERE id=?",
          colorName, v.colorHex || "#1E1028", sku, low, i, v.id);
        keep.add(v.id);
        // stock changes for existing colours go through the inventory log
        const cur = get("SELECT stock FROM variants WHERE id = ?", v.id).stock;
        const want = Math.max(0, Math.round(Number(v.stock ?? cur)));
        if (want !== cur) moveStock(v.id, want - cur, "adjust", "product edit", userId);
      } else {
        const vid = Number(run("INSERT INTO variants(product_id, color_name, color_hex, sku, stock, low_stock, sort) VALUES (?,?,?,?,0,?,?)",
          id, colorName, v.colorHex || "#1E1028", sku, low, i).lastInsertRowid);
        keep.add(vid);
        const start = Math.max(0, Math.round(Number(v.stock || 0)));
        if (start) moveStock(vid, start, "restock", "new colour", userId);
      }
    });
    for (const vid of existing) {
      if (keep.has(vid)) continue;
      const sold = get("SELECT 1 FROM order_items WHERE variant_id = ? LIMIT 1", vid);
      if (sold) throw httpError(409, "A colour that has orders can't be removed. Set its stock to 0 instead.");
      run("DELETE FROM variants WHERE id = ?", vid);
    }
    return getProduct({ id }, { admin: true });
  });
}

function num(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Only accept links to files uploaded through /api/admin/uploads.
const UPLOAD_URL = /^\/api\/uploads\/[a-f0-9]{32}\.(png|jpg|webp)$/;
const photoUrl = (u) => (typeof u === "string" && UPLOAD_URL.test(u) ? u : undefined);

function cleanPhotos(ph) {
  const out = {};
  for (const k of ["main", "front", "side", "top"]) if (photoUrl(ph[k])) out[k] = ph[k];
  if (out.side) out.sideFacing = ph.sideFacing === "right" ? "right" : "left";
  const gallery = (Array.isArray(ph.gallery) ? ph.gallery : []).map(photoUrl).filter(Boolean).slice(0, 12);
  if (gallery.length) out.gallery = gallery;
  // fine-tuning for the photo 3D: keep only values that differ from the defaults
  if (out.front && ph.tune && typeof ph.tune === "object") {
    const t = photoTune(ph.tune), tune = {};
    for (const k of Object.keys(PHOTO_TUNE)) if (t[k] !== PHOTO_TUNE[k].value) tune[k] = t[k];
    if (Object.keys(tune).length) out.tune = tune;
  }
  return out;
}

function cleanModel(m) {
  const out = {};
  for (const k of ["lensWidth", "bridge", "ratio", "rimThickness"]) {
    const n = Number(m[k]);
    if (Number.isFinite(n) && n > 0 && n < 2) out[k] = n;
  }
  if (typeof m.tint === "string") out.tint = m.tint;
  // lens outline measured from the front photo: 24-160 points inside the unit box
  if (Array.isArray(m.outline) && m.outline.length >= 24 && m.outline.length <= 160) {
    const pts = m.outline.map((p) => (Array.isArray(p) ? p.map(Number) : []));
    if (pts.every((p) => p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.6))) {
      out.outline = pts.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
    }
  }
  return out;
}
