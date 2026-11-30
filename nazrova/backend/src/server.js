// Nazrova API server.
//   development: http://localhost:4000/api  (the website and admin dev servers forward /api here)
//   production:  also serves the built website at /  and the admin dashboard at /admin
import express from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { config, ROOT_DIR, UPLOADS_DIR } from "./lib/config.js";
import { get } from "./db.js";
import { attachUser } from "./lib/auth.js";
import { seedIfEmpty } from "./seed.js";
import storeRoutes from "./routes/store.js";
import accountRoutes from "./routes/account.js";
import adminRoutes from "./routes/admin.js";

seedIfEmpty();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
app.use("/api", attachUser);

// Uploaded product photos (file names are random, so they can be cached for a long time)
app.use("/api/uploads", express.static(UPLOADS_DIR, { maxAge: "365d", immutable: true, index: false, fallthrough: false }));

app.get("/api/health", (_req, res) => res.json({ ok: true, products: get("SELECT COUNT(*) AS n FROM products").n }));
app.use("/api", storeRoutes);
app.use("/api", accountRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// Built apps (after `npm run build`)
const adminDist = join(ROOT_DIR, "admin", "dist");
const siteDist = join(ROOT_DIR, "frontend", "dist");
if (existsSync(adminDist)) {
  app.use("/admin", express.static(adminDist));
  app.get(/^\/admin(\/.*)?$/, (_req, res) => res.sendFile(join(adminDist, "index.html")));
}
if (existsSync(siteDist)) {
  app.use(express.static(siteDist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(siteDist, "index.html")));
}

// Errors → JSON { error }
app.use((err, _req, res, _next) => {
  const status = err.status || (err.type === "entity.parse.failed" ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Something went wrong on our side. Please try again." : err.message });
});

app.listen(config.port, () => console.log(`Nazrova API running on http://localhost:${config.port}`));
