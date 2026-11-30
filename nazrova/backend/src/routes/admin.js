// Admin dashboard API. Every route needs a staff or admin login.
import express, { Router } from "express";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { UPLOADS_DIR } from "../lib/config.js";
import { all, get, run, httpError, moveStock, getSettings, saveSettings } from "../db.js";
import { requireStaff, requireAdmin, hashPassword, checkPassword, publicUser } from "../lib/auth.js";
import { listProducts, getProduct, saveProduct } from "../lib/products.js";
import { getOrder, setOrderStatus } from "../lib/orders.js";

const r = Router();
r.use(requireStaff);

// ---------- dashboard ----------
r.get("/stats", (_req, res) => {
  const live = "status != 'cancelled'";
  const money = (where) => get(`SELECT COALESCE(SUM(total),0) AS revenue, COUNT(*) AS orders FROM orders WHERE ${live} AND ${where}`);
  const today = money("date(created_at) = date('now')");
  const month = money("strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')");
  const lastMonth = money("strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now', 'start of month', '-1 month')");
  const allTime = money("1=1");

  // last 30 days, one row per day (days with no orders included)
  const byDay = new Map(all(
    `SELECT date(created_at) AS day, SUM(total) AS revenue, COUNT(*) AS orders FROM orders
     WHERE ${live} AND date(created_at) >= date('now', '-29 days') GROUP BY day`).map((d) => [d.day, d]));
  const daily = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const d = byDay.get(day);
    daily.push({ day, revenue: d?.revenue ?? 0, orders: d?.orders ?? 0 });
  }

  res.json({
    today, month, lastMonth, allTime,
    avgOrder: allTime.orders ? Math.round(allTime.revenue / allTime.orders) : 0,
    customers: get("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").n,
    pendingOrders: get("SELECT COUNT(*) AS n FROM orders WHERE status IN ('pending','confirmed','processing')").n,
    openAppointments: get("SELECT COUNT(*) AS n FROM appointments WHERE status IN ('requested','confirmed') AND date >= date('now')").n,
    stockUnits: get("SELECT COALESCE(SUM(stock),0) AS n FROM variants").n,
    stockValue: get("SELECT COALESCE(SUM(v.stock * p.price),0) AS n FROM variants v JOIN products p ON p.id = v.product_id").n,
    outOfStock: get("SELECT COUNT(*) AS n FROM variants WHERE stock = 0").n,
    lowStock: all(`SELECT v.id, v.sku, v.color_name, v.color_hex, v.stock, v.low_stock, p.name, p.id AS product_id
      FROM variants v JOIN products p ON p.id = v.product_id WHERE v.stock <= v.low_stock ORDER BY v.stock ASC LIMIT 8`),
    statusCounts: all("SELECT status, COUNT(*) AS n FROM orders GROUP BY status"),
    topProducts: all(`SELECT i.product_id, i.name, SUM(i.qty) AS units, SUM((i.frame_price + i.lens_price) * i.qty) AS revenue
      FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.${live}
      GROUP BY i.product_id ORDER BY units DESC LIMIT 5`),
    recentOrders: all("SELECT id, number, customer_name, city, total, status, payment_method, created_at FROM orders ORDER BY id DESC LIMIT 6"),
    daily,
  });
});

// ---------- products ----------
r.get("/products", (req, res) => res.json(listProducts(req.query, { admin: true })));
r.get("/products/:id", (req, res) => {
  const p = getProduct({ id: Number(req.params.id) }, { admin: true });
  if (!p) throw httpError(404, "Product not found");
  res.json(p);
});
// Product photo upload: the image file is the request body. Returns { url }.
const IMAGE_TYPES = {
  png: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
};
r.post("/uploads", express.raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: "10mb" }), (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) throw httpError(400, "Send a PNG, JPG or WebP image (up to 10 MB)");
  const ext = Object.keys(IMAGE_TYPES).find((k) => IMAGE_TYPES[k](buf));
  if (!ext) throw httpError(400, "That file is not a PNG, JPG or WebP image");
  const name = `${randomBytes(16).toString("hex")}.${ext}`;
  writeFileSync(join(UPLOADS_DIR, name), buf);
  res.status(201).json({ url: `/api/uploads/${name}` });
});

r.post("/products", (req, res) => res.status(201).json(saveProduct(req.body, null, req.user.id)));
r.put("/products/:id", (req, res) => res.json(saveProduct(req.body, Number(req.params.id), req.user.id)));
r.delete("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  if (get("SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1", id)) {
    run("UPDATE products SET active = 0, updated_at = datetime('now') WHERE id = ?", id);
    return res.json({ hidden: true, message: "This product has orders, so it was hidden from the website instead of deleted." });
  }
  run("DELETE FROM products WHERE id = ?", id);
  res.json({ deleted: true });
});

// ---------- inventory ----------
const inventoryRows = (q = {}) => {
  const where = [], params = [];
  if (q.filter === "low") where.push("v.stock <= v.low_stock AND v.stock > 0");
  if (q.filter === "out") where.push("v.stock = 0");
  if (q.category) { where.push("p.category = ?"); params.push(q.category); }
  if (q.q) {
    where.push("(p.name LIKE ? OR v.sku LIKE ? OR v.color_name LIKE ?)");
    params.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  return all(`SELECT v.id, v.sku, v.color_name, v.color_hex, v.stock, v.low_stock, p.id AS product_id, p.name, p.category,
      p.price, p.shape, p.material, p.rim, p.model_json, p.active,
      (SELECT COALESCE(SUM(i.qty),0) FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE i.variant_id = v.id AND o.status != 'cancelled' AND o.created_at >= datetime('now','-30 days')) AS sold30
    FROM variants v JOIN products p ON p.id = v.product_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY p.name, v.sort`, ...params);
};

r.get("/inventory", (req, res) => res.json(inventoryRows(req.query)));

r.get("/inventory/export.csv", (_req, res) => {
  const rows = inventoryRows();
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [["SKU", "Product", "Colour", "Category", "Price", "Stock", "Low stock alert", "Sold (30 days)"].map(esc).join(",")];
  for (const x of rows) lines.push([x.sku, x.name, x.color_name, x.category, x.price, x.stock, x.low_stock, x.sold30].map(esc).join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="nazrova-stock-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send("﻿" + lines.join("\n"));
});

r.post("/inventory/:variantId/adjust", (req, res) => {
  const change = Math.round(Number(req.body.change));
  const reasons = ["restock", "adjust", "damage", "return", "count"];
  const reason = reasons.includes(req.body.reason) ? req.body.reason : "adjust";
  if (!change) throw httpError(400, "Enter how many units to add or remove");
  const stock = moveStock(Number(req.params.variantId), change, reason, String(req.body.note || "").slice(0, 200) || null, req.user.id);
  res.json({ stock });
});

r.patch("/inventory/:variantId", (req, res) => {
  const low = Math.max(0, Math.round(Number(req.body.lowStock)));
  run("UPDATE variants SET low_stock = ? WHERE id = ?", low, Number(req.params.variantId));
  res.json({ ok: true });
});

r.get("/inventory/movements", (req, res) => {
  const params = [];
  let where = "";
  if (req.query.variantId) { where = "WHERE m.variant_id = ?"; params.push(Number(req.query.variantId)); }
  res.json(all(`SELECT m.*, v.sku, v.color_name, p.name, u.name AS user_name FROM stock_movements m
    JOIN variants v ON v.id = m.variant_id JOIN products p ON p.id = v.product_id
    LEFT JOIN users u ON u.id = m.user_id ${where} ORDER BY m.id DESC LIMIT ?`, ...params, Math.min(Number(req.query.limit) || 100, 500)));
});

// ---------- orders ----------
r.get("/orders", (req, res) => {
  const where = [], params = [];
  if (req.query.status) { where.push("status = ?"); params.push(req.query.status); }
  if (req.query.q) {
    where.push("(number LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR city LIKE ?)");
    const like = `%${req.query.q}%`;
    params.push(like, like, like, like);
  }
  res.json(all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS units FROM orders o
    ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY o.id DESC LIMIT 300`, ...params));
});

r.get("/orders/:id", (req, res) => {
  const o = getOrder(Number(req.params.id));
  if (!o) throw httpError(404, "Order not found");
  res.json(o);
});

r.patch("/orders/:id", (req, res) => {
  const id = Number(req.params.id);
  if (req.body.paymentStatus) {
    const ok = ["unpaid", "pending", "paid", "refunded", "failed"];
    if (!ok.includes(req.body.paymentStatus)) throw httpError(400, "Unknown payment status");
    run("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?", req.body.paymentStatus, id);
  }
  if (req.body.status) return res.json(setOrderStatus(id, req.body.status, req.body.note, req.user.id));
  if (req.body.note && !req.body.status) {
    const o = get("SELECT status FROM orders WHERE id = ?", id);
    run("INSERT INTO order_events(order_id, status, note) VALUES (?,?,?)", id, o.status, String(req.body.note).slice(0, 300));
  }
  res.json(getOrder(id));
});

// ---------- customers ----------
r.get("/customers", (req, res) => {
  const like = `%${req.query.q || ""}%`;
  res.json(all(`SELECT u.id, u.name, u.email, u.phone, u.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders,
      (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelled') AS spent,
      (SELECT MAX(created_at) FROM orders o WHERE o.user_id = u.id) AS last_order
    FROM users u WHERE u.role = 'customer' AND (u.name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone,'') LIKE ?)
    ORDER BY u.id DESC LIMIT 500`, like, like, like));
});

// ---------- eye-test appointments ----------
r.get("/appointments", (req, res) => {
  const where = req.query.status ? "WHERE status = ?" : "";
  res.json(all(`SELECT * FROM appointments ${where} ORDER BY date DESC, id DESC LIMIT 300`, ...(req.query.status ? [req.query.status] : [])));
});
r.patch("/appointments/:id", (req, res) => {
  const ok = ["requested", "confirmed", "done", "cancelled"];
  if (!ok.includes(req.body.status)) throw httpError(400, "Unknown status");
  run("UPDATE appointments SET status = ? WHERE id = ?", req.body.status, Number(req.params.id));
  res.json(get("SELECT * FROM appointments WHERE id = ?", Number(req.params.id)));
});

// ---------- coupons ----------
const couponFields = (b) => {
  const code = String(b.code || "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw httpError(400, "Code must be 3-20 letters/numbers");
  const type = b.type === "flat" ? "flat" : "percent";
  const value = Math.round(Number(b.value));
  if (!(value > 0) || (type === "percent" && value > 90)) throw httpError(400, "Enter a valid discount value (percent max 90)");
  return [code, type, value, Math.max(0, Math.round(Number(b.minTotal) || 0)), b.maxUses ? Math.round(Number(b.maxUses)) : null,
    b.expiresAt || null, b.active === false ? 0 : 1];
};
r.get("/coupons", (_req, res) => res.json(all("SELECT * FROM coupons ORDER BY id DESC")));
r.post("/coupons", (req, res) => {
  const f = couponFields(req.body);
  if (get("SELECT id FROM coupons WHERE code = ?", f[0])) throw httpError(409, "This code already exists");
  const id = run("INSERT INTO coupons(code, type, value, min_total, max_uses, expires_at, active) VALUES (?,?,?,?,?,?,?)", ...f).lastInsertRowid;
  res.status(201).json(get("SELECT * FROM coupons WHERE id = ?", id));
});
r.put("/coupons/:id", (req, res) => {
  const f = couponFields(req.body);
  run("UPDATE coupons SET code=?, type=?, value=?, min_total=?, max_uses=?, expires_at=?, active=? WHERE id=?", ...f, Number(req.params.id));
  res.json(get("SELECT * FROM coupons WHERE id = ?", Number(req.params.id)));
});
r.delete("/coupons/:id", (req, res) => {
  run("DELETE FROM coupons WHERE id = ?", Number(req.params.id));
  res.json({ ok: true });
});

// ---------- settings & team ----------
r.get("/settings", (_req, res) => res.json(getSettings()));
r.put("/settings", requireAdmin, (req, res) => {
  const b = { ...req.body };
  for (const k of ["shippingFee", "freeShippingOver", "lowStockDefault"]) if (k in b) b[k] = Math.max(0, Math.round(Number(b[k]) || 0));
  res.json(saveSettings(b));
});

r.get("/team", (_req, res) => res.json(all("SELECT id, name, email, phone, role, created_at FROM users WHERE role IN ('admin','staff') ORDER BY id")));
r.post("/team", requireAdmin, (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !/^\S+@\S+\.\S+$/.test(email || "") || String(password || "").length < 8) {
    throw httpError(400, "Name, a valid email and a password of 8+ characters are needed");
  }
  if (get("SELECT id FROM users WHERE email = ?", email)) throw httpError(409, "This email already has an account");
  const id = run("INSERT INTO users(name, email, password_hash, role) VALUES (?,?,?,?)",
    name, email, hashPassword(password), role === "admin" ? "admin" : "staff").lastInsertRowid;
  res.status(201).json(publicUser(get("SELECT * FROM users WHERE id = ?", id)));
});

r.put("/me/password", (req, res) => {
  const u = get("SELECT * FROM users WHERE id = ?", req.user.id);
  if (!checkPassword(String(req.body.current || ""), u.password_hash)) throw httpError(400, "Current password is wrong");
  if (String(req.body.next || "").length < 8) throw httpError(400, "New password must be at least 8 characters");
  run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(req.body.next), u.id);
  res.json({ ok: true });
});

export default r;
