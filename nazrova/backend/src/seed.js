// Starter data: products, the first admin account, coupons and (optionally) demo orders.
//   automatic: runs on first start when the database is empty
//   manual:    npm run seed            (wipes and re-creates everything, with demo orders)
//              npm run seed -- --no-demo   (products + admin only, no demo orders)
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { db, get, run, saveSettings, DEFAULT_SETTINGS } from "./db.js";
import { ROOT_DIR } from "./lib/config.js";
import { hashPassword } from "./lib/auth.js";
import { saveProduct } from "./lib/products.js";
import { placeOrder, setOrderStatus } from "./lib/orders.js";

const C = {
  black: ["Jet Black", "#141018"], tortoise: ["Havana Tortoise", "tortoise"], navy: ["Midnight Navy", "#1F2A5C"],
  plum: ["Royal Plum", "#6B3FA0"], gold: ["Gold", "#C9A54C"], silver: ["Silver", "#B8BCC4"], gunmetal: ["Gunmetal", "#4A4D55"],
  rosegold: ["Rose Gold", "#D4A08A"], crystal: ["Crystal Clear", "crystal"], olive: ["Olive", "#5B6B3A"], wine: ["Wine", "#7A1F2B"],
  rose: ["Blush Rose", "#E8A0B4"], sky: ["Sky Blue", "#5DADE2"], lime: ["Lime", "#9BCB3C"], coral: ["Coral", "#FF6B5B"],
  sand: ["Desert Sand", "#C8B08A"], grey: ["Smoke Grey", "#8A8F98"], pink: ["Bubblegum Pink", "#F48FB1"], purple: ["Grape", "#8E44AD"],
  yellow: ["Sunflower", "#F5C518"], blue: ["Ocean Blue", "#2E6FD8"], red: ["Cherry Red", "#D63031"], saffron: ["Saffron", "#F5A623"],
};

// [name, category, gender, shape, material, rim, price, comparePrice, colours, model extras, description]
const PRODUCTS = [
  ["Mehr Round", "eyeglasses", "women", "round", "metal", "full", 3490, 4290, ["gold", "silver", "black"], {}, "Thin metal round frame with soft nose pads. Light enough to forget you are wearing it."],
  ["Kohsar Wayfarer", "eyeglasses", "unisex", "wayfarer", "acetate", "full", 3990, 4990, ["black", "tortoise", "navy"], {}, "A bold hand-polished acetate wayfarer. Our everyday bestseller."],
  ["Noor Cat-Eye", "eyeglasses", "women", "cateye", "acetate", "full", 4290, 5290, ["plum", "black", "rose"], {}, "Lifted cat-eye corners that frame the face beautifully."],
  ["Raunaq Clubmaster", "eyeglasses", "men", "clubmaster", "acetate", "full", 4590, 5490, ["tortoise", "black"], {}, "Classic browline with a gold metal lower rim. Smart for office and weddings alike."],
  ["Zaviya Hexa", "eyeglasses", "unisex", "hexagon", "metal", "full", 3790, null, ["gold", "gunmetal"], {}, "Six-sided metal frame for a modern, geometric look."],
  ["Saba Rimless Oval", "eyeglasses", "unisex", "oval", "metal", "rimless", 5490, 6490, ["silver", "gold"], { lensWidth: 0.4 }, "Rimless and almost invisible. Only the lenses, the bridge and the temples."],
  ["Darya Square", "eyeglasses", "unisex", "square", "acetate", "full", 3690, null, ["crystal", "navy", "olive"], {}, "Chunky square acetate in see-through and deep colours."],
  ["Taaj Geometric", "eyeglasses", "women", "geometric", "metal", "full", 4190, null, ["rosegold", "silver"], {}, "Eight-sided fine metal frame with a jewellery-like finish."],
  ["Sitara Half-Rim", "eyeglasses", "men", "rectangle", "metal", "half", 3890, 4590, ["black", "silver"], {}, "Half-rim rectangle for a clean, professional look."],
  ["Gulnar Round", "eyeglasses", "women", "round", "acetate", "full", 3590, null, ["rose", "tortoise", "crystal"], {}, "Soft round acetate frame in warm, friendly colours."],
  ["Saahil Aviator", "sunglasses", "men", "aviator", "metal", "full", 4990, 5990, ["gold", "silver"], { tint: "green" }, "Teardrop aviator with UV400 G-15 lenses. Built for long drives."],
  ["Dhoop Wayfarer", "sunglasses", "unisex", "wayfarer", "acetate", "full", 4490, null, ["black", "tortoise"], { tint: "grey" }, "The wayfarer, made for the sun. UV400 smoke lenses."],
  ["Shahzadi Cat-Eye", "sunglasses", "women", "cateye", "acetate", "full", 4790, 5690, ["black", "wine"], { tint: "brown" }, "Dramatic cat-eye sunglasses with warm brown lenses."],
  ["Registan Square", "sunglasses", "unisex", "square", "acetate", "full", 4290, null, ["tortoise", "sand"], { tint: "brown" }, "Desert-toned square sunglasses with UV400 protection."],
  ["Badal Round Sun", "sunglasses", "women", "round", "metal", "full", 3990, null, ["rosegold", "gunmetal"], { tint: "rose" }, "Fine metal round sunglasses with rose-tinted lenses."],
  ["Chandni Hexa Sun", "sunglasses", "unisex", "hexagon", "metal", "full", 4590, 5290, ["silver", "gold"], { tint: "mirror" }, "Hexagon sunglasses with violet mirror lenses."],
  ["Sukoon Blue-Cut", "computer", "unisex", "rectangle", "acetate", "full", 2990, 3790, ["black", "navy", "grey"], { tint: "bluecut" }, "Blue-cut lenses that cut screen glare. Made for long workdays."],
  ["Pixel Round Blue", "computer", "unisex", "round", "tr90", "full", 2790, null, ["crystal", "black"], { tint: "bluecut" }, "Feather-light TR90 round frame with blue-cut lenses."],
  ["Dastak Square Blue", "computer", "unisex", "square", "tr90", "full", 3190, null, ["plum", "black"], { tint: "bluecut" }, "Square flexible frame with blue-cut lenses, for students and gamers."],
  ["Roshni Half-Rim Blue", "computer", "men", "rectangle", "metal", "half", 3390, null, ["gunmetal", "silver"], { tint: "bluecut" }, "Smart half-rim with blue-cut lenses for office screens."],
  ["Dhanak Kids", "kids", "kids", "round", "tr90", "full", 1990, 2490, ["coral", "sky", "lime"], { rimThickness: 0.05 }, "Rainbow colours, bendable TR90. Survives playtime."],
  ["Titli Kids Cat-Eye", "kids", "kids", "cateye", "tr90", "full", 2190, null, ["pink", "purple"], { rimThickness: 0.05 }, "Butterfly-wing cat-eye for little ones."],
  ["Chotu Square Kids", "kids", "kids", "square", "tr90", "full", 1990, null, ["blue", "red"], { rimThickness: 0.05 }, "Tough square kids frame with spring hinges."],
  ["Sunny Kids Shades", "kids", "kids", "wayfarer", "tr90", "full", 1790, null, ["yellow", "blue"], { tint: "grey", rimThickness: 0.05 }, "UV400 kids sunglasses for school trips and beach days."],
];

// Fixed pseudo-random numbers, so a reset gives the same data every time
let seed = 42;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

function ensureAdmin() {
  const envFile = join(ROOT_DIR, ".env");
  const env = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  let email = process.env.ADMIN_EMAIL || env.match(/^ADMIN_EMAIL=(.*)$/m)?.[1]?.trim();
  let password = process.env.ADMIN_PASSWORD || env.match(/^ADMIN_PASSWORD=(.*)$/m)?.[1]?.trim();
  if (!email || !password) {
    email = email || "admin@nazrova.local";
    password = password || randomBytes(9).toString("base64url");
    appendFileSync(envFile, `${env && !env.endsWith("\n") ? "\n" : ""}# First admin login (change the password from Admin → Settings)\nADMIN_EMAIL=${email}\nADMIN_PASSWORD=${password}\n`);
    console.log(`Admin login written to ${envFile}`);
  }
  const existing = get("SELECT id FROM users WHERE email = ?", email);
  if (existing) run("UPDATE users SET role = 'admin' WHERE id = ?", existing.id);
  else run("INSERT INTO users(name, email, password_hash, role) VALUES (?,?,?, 'admin')", "Store Owner", email, hashPassword(password));
}

function seedProducts() {
  PRODUCTS.forEach(([name, category, gender, shape, material, rim, price, comparePrice, colours, model, description], i) => {
    const kids = category === "kids";
    const code = name.split(" ")[0].slice(0, 4).toUpperCase();
    saveProduct({
      name, category, gender, shape, material, rim, price, comparePrice, description, model,
      featured: [1, 2, 3, 10, 16, 20].includes(i),
      size: kids ? { label: "Kids", frameWidth: 118, lensWidth: 44, bridge: 16, temple: 125 }
        : { label: pick(["Medium", "Medium", "Wide"]), frameWidth: 136 + Math.round(rnd() * 8), lensWidth: 49 + Math.round(rnd() * 5), bridge: 17 + Math.round(rnd() * 3), temple: 140 + Math.round(rnd() * 5) },
      variants: colours.map((c, j) => {
        const r = rnd();
        return {
          colorName: C[c][0], colorHex: C[c][1], sku: `NZ-${code}-${String(i + 1).padStart(2, "0")}-${c.slice(0, 3).toUpperCase()}`,
          stock: r < 0.08 ? 0 : r < 0.2 ? 2 + Math.round(rnd() * 2) : 12 + Math.round(rnd() * 30),
          lowStock: 5,
        };
      }),
    });
    run("UPDATE products SET rating = ?, reviews = ? WHERE slug = ?", (4.2 + rnd() * 0.7).toFixed(1), 20 + Math.round(rnd() * 480),
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  });
}

function seedCoupons() {
  const add = (code, type, value, min) => run("INSERT INTO coupons(code, type, value, min_total) VALUES (?,?,?,?)", code, type, value, min);
  add("NAZAR10", "percent", 10, 3000);
  add("WELCOME500", "flat", 500, 4000);
  add("KIDS15", "percent", 15, 1500);
}

function seedDemo() {
  const people = [
    ["Ayesha Khan", "Lahore"], ["Bilal Ahmed", "Karachi"], ["Fatima Noor", "Islamabad"], ["Hamza Siddiqui", "Lahore"],
    ["Sana Javed", "Rawalpindi"], ["Usman Tariq", "Faisalabad"], ["Mariam Ali", "Karachi"], ["Zain Malik", "Multan"],
  ].map(([name, city], i) => {
    const email = name.toLowerCase().replace(/\s+/g, ".") + "@example.com";
    const id = run("INSERT INTO users(name, email, phone, password_hash) VALUES (?,?,?,?)",
      name, email, `0300${String(1234567 + i * 1111).slice(0, 7)}`, hashPassword(randomBytes(12).toString("hex"))).lastInsertRowid;
    return { id: Number(id), name, city, phone: `0300${String(1234567 + i * 1111).slice(0, 7)}` };
  });
  const variants = db.prepare("SELECT v.id, p.category FROM variants v JOIN products p ON p.id = v.product_id WHERE v.stock > 6").all();
  const lensFor = { eyeglasses: ["frame-only", "single-vision", "sv-bluecut", "progressive"], computer: ["zero-bluecut", "sv-bluecut"], kids: ["single-vision", "frame-only"], sunglasses: ["non-rx-sun", "rx-sun"] };

  for (let k = 0; k < 46; k++) {
    const who = pick(people);
    const items = Array.from({ length: rnd() < 0.25 ? 2 : 1 }, () => {
      const v = pick(variants);
      return { variantId: v.id, qty: 1, lensId: pick(lensFor[v.category]), prescription: { right: { sph: "-1.25" }, left: { sph: "-1.00" }, pd: "62" } };
    });
    let order;
    try {
      order = placeOrder({
        customer: { name: who.name, phone: who.phone, city: who.city, address: `House ${10 + k}, Street ${1 + (k % 9)}, ${who.city}` },
        items, couponCode: rnd() < 0.15 ? "NAZAR10" : null, paymentMethod: "cod",
      }, { id: who.id });
    } catch {
      continue; // e.g. coupon minimum not met
    }
    const daysAgo = Math.floor(rnd() * 30);
    const flow = daysAgo > 6 ? ["confirmed", "processing", "shipped", "delivered"] : daysAgo > 2 ? ["confirmed", "processing", "shipped"] : daysAgo > 0 ? ["confirmed"] : [];
    const cancel = rnd() < 0.08;
    for (const s of cancel ? ["cancelled"] : flow) setOrderStatus(order.id, s, null, null);
    const when = `datetime('now', '-${daysAgo} days', '-${Math.floor(rnd() * 10)} hours')`;
    run(`UPDATE orders SET created_at = ${when}, updated_at = ${when} WHERE id = ?`, order.id);
    run(`UPDATE order_events SET created_at = ${when} WHERE order_id = ?`, order.id);
    run(`UPDATE stock_movements SET created_at = ${when} WHERE ref = ?`, order.number);
  }

  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const appt = db.prepare("INSERT INTO appointments(name, phone, city, address, type, date, slot, status) VALUES (?,?,?,?,?,?,?,?)");
  appt.run("Ayesha Khan", "03001234567", "Lahore", "DHA Phase 5", "home", day(1), "Morning (10am-1pm)", "confirmed");
  appt.run("Hamza Siddiqui", "03004567890", "Lahore", "", "store", day(2), "Evening (5pm-8pm)", "requested");
  appt.run("Mariam Ali", "03007890123", "Karachi", "Gulshan-e-Iqbal Block 7", "home", day(3), "Afternoon (2pm-5pm)", "requested");
}

const TABLES = ["wishlist", "order_events", "order_items", "orders", "stock_movements", "variants", "products", "appointments", "coupons", "users", "settings"];

export function seedAll({ demo = true } = {}) {
  db.exec("PRAGMA foreign_keys = OFF");
  for (const t of TABLES) db.exec(`DELETE FROM ${t}`);
  db.exec("PRAGMA foreign_keys = ON");
  saveSettings(DEFAULT_SETTINGS);
  ensureAdmin();
  seedProducts();
  seedCoupons();
  if (demo) seedDemo();
  console.log(`Seeded ${get("SELECT COUNT(*) AS n FROM products").n} products, ${get("SELECT COUNT(*) AS n FROM orders").n} demo orders.`);
}

export function seedIfEmpty() {
  if (!get("SELECT COUNT(*) AS n FROM products").n) seedAll({ demo: true });
  else ensureAdmin();
}

if (process.argv.includes("--reset")) seedAll({ demo: !process.argv.includes("--no-demo") });
