// Placing orders, coupons and order status changes (with stock kept in sync).
import { all, get, run, tx, httpError, moveStock, getSettings } from "../db.js";
import { LENS_PACKAGES, ORDER_STATUSES, PAYMENT_METHODS } from "@nazrova/shared";
import { enabledPaymentMethods } from "./payments.js";

/** Check a coupon against a subtotal. Returns { code, discount, label } or throws. */
export function checkCoupon(code, subtotal) {
  const c = get("SELECT * FROM coupons WHERE code = ?", String(code || "").trim());
  if (!c || !c.active) throw httpError(404, "This coupon code is not valid");
  if (c.expires_at && new Date(c.expires_at) < new Date()) throw httpError(400, "This coupon has expired");
  if (c.max_uses && c.uses >= c.max_uses) throw httpError(400, "This coupon has been fully used");
  if (subtotal < c.min_total) throw httpError(400, `Add items worth Rs ${c.min_total.toLocaleString()} to use this coupon`);
  const discount = c.type === "percent" ? Math.round((subtotal * c.value) / 100) : Math.min(c.value, subtotal);
  return { code: c.code, discount, label: c.type === "percent" ? `${c.value}% off` : `Rs ${c.value} off` };
}

const clean = (s, max = 300) => String(s ?? "").trim().slice(0, max);

function cleanPrescription(rx) {
  if (!rx || typeof rx !== "object") return null;
  if (rx.later) return { later: true };
  const eye = (e = {}) => ({ sph: clean(e.sph, 8), cyl: clean(e.cyl, 8), axis: clean(e.axis, 5), add: clean(e.add, 8) });
  return { right: eye(rx.right), left: eye(rx.left), pd: clean(rx.pd, 6) };
}

/** Work out prices on the server (never trust prices from the browser). */
export function priceCart(items, couponCode) {
  if (!Array.isArray(items) || !items.length) throw httpError(400, "Your cart is empty");
  const lines = items.map((it) => {
    const v = get(
      `SELECT v.*, p.name, p.price, p.category, p.active, p.id AS pid FROM variants v
       JOIN products p ON p.id = v.product_id WHERE v.id = ?`, Number(it.variantId));
    if (!v || !v.active) throw httpError(400, "An item in your cart is no longer available");
    const qty = Math.max(1, Math.min(10, Math.round(Number(it.qty) || 1)));
    const lens = LENS_PACKAGES.find((l) => l.id === it.lensId && l.for.includes(v.category))
      ?? LENS_PACKAGES.find((l) => l.for.includes(v.category));
    return {
      variant: v, qty, lens,
      prescription: lens.power ? cleanPrescription(it.prescription) ?? { later: true } : null,
      lineTotal: (v.price + lens.price) * qty,
    };
  });
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  let coupon = null;
  if (couponCode) coupon = checkCoupon(couponCode, subtotal);
  const discount = coupon?.discount ?? 0;
  const settings = getSettings();
  const shipping = subtotal - discount >= settings.freeShippingOver ? 0 : settings.shippingFee;
  return { lines, subtotal, discount, shipping, total: subtotal - discount + shipping, coupon };
}

export function placeOrder(body, user) {
  const c = body.customer || {};
  const customer = {
    name: clean(c.name, 80), phone: clean(c.phone, 20), email: clean(c.email, 120),
    city: clean(c.city, 60), address: clean(c.address, 400), notes: clean(c.notes, 500),
  };
  if (!customer.name || !customer.city || !customer.address) throw httpError(400, "Please fill in your name, city and address");
  if (!/^[0-9+\-\s]{10,16}$/.test(customer.phone)) throw httpError(400, "Please enter a valid phone number");

  const method = PAYMENT_METHODS.some((m) => m.id === body.paymentMethod) ? body.paymentMethod : "cod";
  if (!enabledPaymentMethods()[method]) throw httpError(400, "This payment method is not available yet. Please choose Cash on Delivery.");

  return tx(() => {
    const priced = priceCart(body.items, body.couponCode);
    const r = run(
      `INSERT INTO orders(number, user_id, customer_name, phone, email, city, address, notes, subtotal, discount, shipping, total,
        coupon_code, payment_method, payment_status, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      "TMP-" + Date.now() + Math.random(), user?.id ?? null, customer.name, customer.phone, customer.email || null,
      customer.city, customer.address, customer.notes || null, priced.subtotal, priced.discount, priced.shipping, priced.total,
      priced.coupon?.code ?? null, method, method === "cod" ? "unpaid" : "pending", "pending");
    const id = Number(r.lastInsertRowid);
    const number = "NZ" + (10000 + id);
    run("UPDATE orders SET number = ? WHERE id = ?", number, id);

    for (const l of priced.lines) {
      run(`INSERT INTO order_items(order_id, product_id, variant_id, name, color_name, sku, qty, frame_price, lens_id, lens_label, lens_price, prescription_json)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, l.variant.pid, l.variant.id, l.variant.name, l.variant.color_name, l.variant.sku, l.qty, l.variant.price,
        l.lens.id, l.lens.label, l.lens.price, l.prescription ? JSON.stringify(l.prescription) : null);
      moveStock(l.variant.id, -l.qty, "sale", number, user?.id ?? null);
    }
    if (priced.coupon) run("UPDATE coupons SET uses = uses + 1 WHERE code = ?", priced.coupon.code);
    run("INSERT INTO order_events(order_id, status, note) VALUES (?, 'pending', 'Order placed')", id);
    return getOrder(id);
  });
}

export function getOrder(id) {
  const o = get("SELECT * FROM orders WHERE id = ?", id);
  if (!o) return null;
  const items = all("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", id).map((i) => ({
    ...i, prescription: i.prescription_json ? JSON.parse(i.prescription_json) : null,
    colorHex: get("SELECT color_hex FROM variants WHERE id = ?", i.variant_id)?.color_hex ?? null,
    model: modelFor(i.product_id),
    slug: get("SELECT slug FROM products WHERE id = ?", i.product_id)?.slug ?? null,
  }));
  const events = all("SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id", id);
  return { ...o, items, events };
}

function modelFor(productId) {
  const p = get("SELECT shape, material, rim, model_json FROM products WHERE id = ?", productId);
  return p ? { ...JSON.parse(p.model_json || "{}"), shape: p.shape, material: p.material, rim: p.rim } : null;
}

/** Change status. Cancelling puts the stock back. */
export function setOrderStatus(id, status, note, userId) {
  if (!ORDER_STATUSES.some((s) => s.id === status)) throw httpError(400, "Unknown status");
  return tx(() => {
    const o = get("SELECT * FROM orders WHERE id = ?", id);
    if (!o) throw httpError(404, "Order not found");
    if (o.status === status) return getOrder(id);
    if (o.status === "cancelled") throw httpError(409, "A cancelled order can't be reopened. Ask the customer to order again.");
    if (status === "cancelled") {
      for (const it of all("SELECT variant_id, qty FROM order_items WHERE order_id = ?", id)) {
        if (it.variant_id && get("SELECT id FROM variants WHERE id = ?", it.variant_id)) {
          moveStock(it.variant_id, it.qty, "cancel", o.number, userId);
        }
      }
    }
    let payment = o.payment_status;
    if (status === "delivered" && o.payment_method === "cod") payment = "paid";
    run("UPDATE orders SET status = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?", status, payment, id);
    run("INSERT INTO order_events(order_id, status, note) VALUES (?,?,?)", id, status, note || null);
    return getOrder(id);
  });
}
