// Customer accounts: sign up, log in, my orders, wishlist. Admin users log in here too.
import { Router } from "express";
import { all, get, run, httpError } from "../db.js";
import { hashPassword, checkPassword, makeToken, publicUser, requireUser } from "../lib/auth.js";
import { listProducts } from "../lib/products.js";
import { getOrder } from "../lib/orders.js";
import { publicOrder } from "./store.js";

const r = Router();

r.post("/auth/register", (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!String(name || "").trim()) throw httpError(400, "Please enter your name");
  if (!/^\S+@\S+\.\S+$/.test(email || "")) throw httpError(400, "Please enter a valid email");
  if (String(password || "").length < 8) throw httpError(400, "Password must be at least 8 characters");
  if (get("SELECT id FROM users WHERE email = ?", email)) throw httpError(409, "An account with this email already exists");
  const id = run("INSERT INTO users(name, email, phone, password_hash) VALUES (?,?,?,?)",
    String(name).trim().slice(0, 80), String(email).trim(), String(phone || "").slice(0, 20), hashPassword(password)).lastInsertRowid;
  const user = get("SELECT * FROM users WHERE id = ?", id);
  res.status(201).json({ token: makeToken(user), user: publicUser(user) });
});

r.post("/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = get("SELECT * FROM users WHERE email = ?", String(email || "").trim());
  if (!user || !checkPassword(String(password || ""), user.password_hash)) throw httpError(401, "Wrong email or password");
  res.json({ token: makeToken(user), user: publicUser(user) });
});

r.get("/auth/me", requireUser, (req, res) => res.json({ user: publicUser(req.user) }));

r.get("/account/orders", requireUser, (req, res) => {
  const ids = all("SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC", req.user.id);
  res.json(ids.map(({ id }) => publicOrder(getOrder(id))));
});

r.get("/account/wishlist", requireUser, (req, res) => {
  const ids = all("SELECT product_id FROM wishlist WHERE user_id = ?", req.user.id).map((x) => x.product_id);
  res.json(ids.length ? listProducts({ ids: ids.join(",") }) : []);
});

r.post("/account/wishlist/:productId", requireUser, (req, res) => {
  run("INSERT OR IGNORE INTO wishlist(user_id, product_id) VALUES (?, ?)", req.user.id, Number(req.params.productId));
  res.json({ ok: true });
});

r.delete("/account/wishlist/:productId", requireUser, (req, res) => {
  run("DELETE FROM wishlist WHERE user_id = ? AND product_id = ?", req.user.id, Number(req.params.productId));
  res.json({ ok: true });
});

export default r;
