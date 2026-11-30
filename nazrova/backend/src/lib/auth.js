// Passwords (scrypt) and signed login tokens (HMAC-SHA256). No extra packages needed.
import { scryptSync, randomBytes, timingSafeEqual, createHmac } from "node:crypto";
import { config } from "./config.js";
import { get } from "../db.js";

export function hashPassword(pw) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(pw, salt, 64).toString("hex");
}

export function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex"), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

const b64 = (s) => Buffer.from(s).toString("base64url");
const sign = (data) => createHmac("sha256", config.tokenSecret).update(data).digest("base64url");

export function makeToken(user) {
  const payload = b64(JSON.stringify({ uid: user.id, role: user.role, exp: Date.now() + config.tokenDays * 864e5 }));
  return payload + "." + sign(payload);
}

function readToken(token) {
  const [payload, sig] = String(token || "").split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString());
  return data.exp > Date.now() ? data : null;
}

export const publicUser = (u) => u && { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role };

/** Adds req.user when a valid "Authorization: Bearer <token>" header is sent. */
export function attachUser(req, _res, next) {
  const h = req.headers.authorization || "";
  const data = h.startsWith("Bearer ") ? readToken(h.slice(7)) : null;
  if (data) req.user = get("SELECT id, name, email, phone, role FROM users WHERE id = ?", data.uid) || undefined;
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please log in" });
  next();
}

export function requireStaff(req, res, next) {
  if (!req.user || !["admin", "staff"].includes(req.user.role)) return res.status(403).json({ error: "Admin access only" });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") return res.status(403).json({ error: "Only the owner/admin can do this" });
  next();
}
