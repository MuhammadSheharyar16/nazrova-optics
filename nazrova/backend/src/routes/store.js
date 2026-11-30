// Public API used by the customer website.
import { Router } from "express";
import { CATEGORIES, GENDERS, MATERIALS, RIMS, SHAPES, LENS_PACKAGES, FACE_SHAPES, PAYMENT_METHODS, ORDER_STATUSES } from "@nazrova/shared";
import { get, run, getSettings, httpError } from "../db.js";
import { listProducts, getProduct } from "../lib/products.js";
import { checkCoupon, placeOrder, getOrder, priceCart } from "../lib/orders.js";
import { enabledPaymentMethods, startPayment } from "../lib/payments.js";

const r = Router();

r.get("/meta", (_req, res) => {
  const s = getSettings();
  const enabled = enabledPaymentMethods();
  res.json({
    settings: {
      storeName: s.storeName, tagline: s.tagline, phone: s.phone, whatsapp: s.whatsapp, email: s.email,
      address: s.address, shippingFee: s.shippingFee, freeShippingOver: s.freeShippingOver, announcement: s.announcement,
    },
    categories: CATEGORIES, genders: GENDERS, materials: MATERIALS, rims: RIMS,
    shapes: Object.entries(SHAPES).map(([id, v]) => ({ id, label: v.label })),
    lensPackages: LENS_PACKAGES, faceShapes: FACE_SHAPES, orderStatuses: ORDER_STATUSES,
    paymentMethods: PAYMENT_METHODS.map((m) => ({ ...m, enabled: enabled[m.id] })),
  });
});

r.get("/products", (req, res) => res.json(listProducts(req.query)));

r.get("/products/:slug", (req, res) => {
  const p = getProduct({ slug: req.params.slug });
  if (!p) throw httpError(404, "Product not found");
  const related = listProducts({ category: p.category, exclude: p.id, limit: 8, sort: "popular" });
  res.json({ product: p, related });
});

// Prices the cart on the server so the totals shown always match the order
r.post("/cart/quote", (req, res) => {
  const q = priceCart(req.body.items, req.body.couponCode || null);
  res.json({ subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, total: q.total, coupon: q.coupon });
});

r.post("/coupons/check", (req, res) => res.json(checkCoupon(req.body.code, Number(req.body.subtotal) || 0)));

r.post("/orders", (req, res) => {
  const order = placeOrder(req.body, req.user);
  let payment = null;
  try {
    payment = startPayment(order);
  } catch (e) {
    payment = { error: e.message };
  }
  res.status(201).json({ order: publicOrder(order), payment });
});

// Order tracking: needs the order number + the phone number used on the order
r.get("/orders/:number", (req, res) => {
  const o = get("SELECT id, phone, user_id FROM orders WHERE number = ?", String(req.params.number).toUpperCase());
  const digits = (s) => String(s || "").replace(/\D/g, "").slice(-10);
  const owner = req.user && o && o.user_id === req.user.id;
  if (!o || (!owner && digits(o.phone) !== digits(req.query.phone))) {
    throw httpError(404, "No order found with that number and phone");
  }
  res.json(publicOrder(getOrder(o.id)));
});

r.post("/appointments", (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim(), phone = String(b.phone || "").trim(), city = String(b.city || "").trim();
  if (!name || !city || !/^[0-9+\-\s]{10,16}$/.test(phone)) throw httpError(400, "Please fill in your name, phone and city");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "") || new Date(b.date) < new Date(new Date().toDateString())) {
    throw httpError(400, "Please choose a date from today onwards");
  }
  const type = b.type === "store" ? "store" : "home";
  const id = run("INSERT INTO appointments(name, phone, city, address, type, date, slot, notes) VALUES (?,?,?,?,?,?,?,?)",
    name.slice(0, 80), phone.slice(0, 20), city.slice(0, 60), String(b.address || "").slice(0, 300), type,
    b.date, String(b.slot || "Morning").slice(0, 30), String(b.notes || "").slice(0, 300)).lastInsertRowid;
  res.status(201).json({ id: Number(id), ok: true });
});

/** What a customer may see about an order. */
export function publicOrder(o) {
  return {
    number: o.number, status: o.status, paymentMethod: o.payment_method, paymentStatus: o.payment_status,
    customerName: o.customer_name, phone: o.phone, city: o.city, address: o.address,
    subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, total: o.total, couponCode: o.coupon_code,
    createdAt: o.created_at,
    items: o.items.map((i) => ({
      name: i.name, colorName: i.color_name, colorHex: i.colorHex, model: i.model, slug: i.slug, qty: i.qty,
      framePrice: i.frame_price, lensLabel: i.lens_label, lensPrice: i.lens_price, prescription: i.prescription,
    })),
    events: o.events,
  };
}

export default r;
