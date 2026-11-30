// Copies MediaPipe's WebAssembly files into frontend/public/mediapipe so the
// AI try-on doesn't depend on a CDN for them. Runs after `npm install`.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [
  join(root, "node_modules/@mediapipe/tasks-vision/wasm"),
  join(root, "frontend/node_modules/@mediapipe/tasks-vision/wasm"),
];
const src = candidates.find(existsSync);
const dest = join(root, "frontend/public/mediapipe/wasm");
if (src) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log("MediaPipe wasm copied to frontend/public/mediapipe/wasm");
}
