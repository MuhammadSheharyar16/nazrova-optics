// Settings from environment variables (.env in the project root or backend/).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

export const BACKEND_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ROOT_DIR = join(BACKEND_DIR, "..");
export const DATA_DIR = join(BACKEND_DIR, "data");
mkdirSync(DATA_DIR, { recursive: true });
export const UPLOADS_DIR = join(DATA_DIR, "uploads"); // product photos, served at /api/uploads/<file>
mkdirSync(UPLOADS_DIR, { recursive: true });

for (const f of [join(ROOT_DIR, ".env"), join(BACKEND_DIR, ".env")]) {
  if (existsSync(f)) process.loadEnvFile(f);
}

// A secret for signing login tokens. Generated once and kept in backend/data/.secret.
function tokenSecret() {
  if (process.env.TOKEN_SECRET) return process.env.TOKEN_SECRET;
  const f = join(DATA_DIR, ".secret");
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString("hex"));
  return readFileSync(f, "utf8").trim();
}

export const config = {
  port: Number(process.env.PORT || 4000),
  dbFile: process.env.DB_FILE || join(DATA_DIR, "nazrova.db"),
  tokenSecret: tokenSecret(),
  tokenDays: 14,
  isProd: process.env.NODE_ENV === "production",
  // Online payments: switched on only when the merchant keys are present
  jazzcash: {
    merchantId: process.env.JAZZCASH_MERCHANT_ID,
    password: process.env.JAZZCASH_PASSWORD,
    salt: process.env.JAZZCASH_INTEGRITY_SALT,
    url: process.env.JAZZCASH_URL || "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/",
  },
  easypaisa: {
    storeId: process.env.EASYPAISA_STORE_ID,
    hashKey: process.env.EASYPAISA_HASH_KEY,
    url: process.env.EASYPAISA_URL || "https://easypaystg.easypaisa.com.pk/easypay/Index.jsf",
  },
  card: { provider: process.env.CARD_PROVIDER, key: process.env.CARD_SECRET_KEY },
  publicUrl: process.env.PUBLIC_URL || "http://localhost:5180",
};
