// Real product photos → cut-outs for the 3D viewer and the AI try-on.
// Browser only (uses <canvas>); nothing here runs at import time, so the backend can import the package safely.
//
// Photos must be shot on a plain, light, even background (white paper or a light box works best).
//   front photo: straight-on, temples open, camera at lens height
//   side photo:  exact side view, temple fully open
//
// product.photos = { main, front, side, sideFacing: "left" | "right", gallery: [url, …] }
//   front / side are already-cut-out PNGs (the admin cuts them out before upload).

const MAX_SIDE = 1400;

/**
 * Fine-tuning for the photo 3D model and the try-on (photos.tune). Every value has a safe range and a group;
 * the admin sets them with sliders. Lengths are fractions of the frame width unless said otherwise.
 * templeLength 0 = worked out from the photo and the mm sizes (lens width, temple length).
 */
export const PHOTO_TUNE = {
  wrap: { group: "Front", label: "Front curve", min: 0, max: 0.16, step: 0.005, value: 0.06 },
  thickness: { group: "Front", label: "Front thickness", min: 0.005, max: 0.07, step: 0.001, value: 0.028 },
  panto: { group: "Front", label: "Front tilt (°)", min: -15, max: 15, step: 0.5, value: 0 },
  lensDepth: { group: "Lenses", label: "Lens set back", min: 0, max: 0.04, step: 0.001, value: 0.014 },
  lensBulge: { group: "Lenses", label: "Lens bulge", min: 0, max: 0.05, step: 0.001, value: 0.008 },
  templeLength: { group: "Temples", label: "Temple length", min: 0, max: 1.5, step: 0.01, value: 0 },
  templeThickness: { group: "Temples", label: "Temple thickness", min: 0.001, max: 0.03, step: 0.001, value: 0.006 },
  hinge: { group: "Temples", label: "Hinge height", min: -0.4, max: 0.4, step: 0.01, value: 0 },
  inset: { group: "Temples", label: "Hinge in / out", min: -0.06, max: 0.06, step: 0.002, value: 0.01 },
  joint: { group: "Temples", label: "Temple joint (− back, + into the front)", min: -0.03, max: 0.05, step: 0.001, value: 0 },
  tilt: { group: "Temples", label: "Temple tilt (°)", min: -20, max: 20, step: 0.5, value: 0 },
  spread: { group: "Temples", label: "Temple spread (°)", min: -10, max: 20, step: 0.5, value: 0 },
  brightness: { group: "Colour & finish", label: "Brightness", min: 0.6, max: 1.5, step: 0.01, value: 1 },
  contrast: { group: "Colour & finish", label: "Contrast", min: 0.6, max: 1.6, step: 0.01, value: 1 },
  saturation: { group: "Colour & finish", label: "Colour strength", min: 0, max: 2, step: 0.01, value: 1 },
  warmth: { group: "Colour & finish", label: "Warmth (− cooler, + warmer)", min: -1, max: 1, step: 0.01, value: 0 },
  photoLight: { group: "Colour & finish", label: "True photo colours", min: 0, max: 1, step: 0.01, value: 0.6 },
  finish: { group: "Colour & finish", label: "Finish (matte → metal)", min: 0, max: 1, step: 0.01, value: 0.2 },
  tryonScale: { group: "AI try-on", label: "Try-on size", min: 0.8, max: 1.25, step: 0.01, value: 1 },
  tryonLift: { group: "AI try-on", label: "Try-on height (− up, + down)", min: -0.12, max: 0.12, step: 0.005, value: 0 },
};

/** Temple length as a fraction of the front photo's width, from the real sizes (lens width + temple length in mm). */
export function calibratedTempleLength(front, size) {
  const lensMm = Number(size?.lensWidth), templeMm = Number(size?.temple), frameMm = Number(size?.frameWidth);
  if (front?.lensPx && lensMm > 0 && templeMm > 0) {
    const frontMm = (front.canvas.width / front.lensPx) * lensMm; // how wide the front photo is in mm
    return Math.min(1.5, Math.max(0.5, templeMm / frontMm));
  }
  if (templeMm > 0 && frameMm > 0) return Math.min(1.5, Math.max(0.5, templeMm / frameMm));
  return 145 / 140;
}

/** Fill in and clamp tuning values. */
export function photoTune(t = {}) {
  const out = {};
  for (const [k, d] of Object.entries(PHOTO_TUNE)) {
    const n = Number(t[k]);
    out[k] = Number.isFinite(n) ? Math.min(d.max, Math.max(d.min, n)) : d.value;
  }
  return out;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image " + src));
    img.src = src;
  });
}

function sizeOf(src) {
  return { w: src.naturalWidth || src.videoWidth || src.width, h: src.naturalHeight || src.videoHeight || src.height };
}

/** Copy any image source into a new canvas, scaled so the longest side is at most `max`. */
export function toCanvas(src, max = MAX_SIDE) {
  const { w, h } = sizeOf(src);
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const pixels = (c) => c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

/** Flood fill over cells where mask[p] is 1, starting from every such cell on the border. */
function floodFromBorder(mask, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (p) => { if (mask[p] && !seen[p]) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop();
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  return seen;
}

/** Connected regions of `mask` that `exclude` does not cover. Calls fn(list of pixel indexes) for each. */
function eachRegion(mask, exclude, w, h, fn) {
  const seen = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || exclude[start] || seen[start]) continue;
    const region = [], stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      region.push(p);
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < w * (h - 1) ? p + w : -1]) {
        if (q >= 0 && mask[q] && !exclude[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    fn(region);
  }
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
}

/**
 * Remove a plain background from a product photo and crop to the frame.
 * @param src         image / canvas / ImageBitmap
 * @param tolerance   how far (0-255 colour distance) a pixel may be from the background colour and still be removed
 * @param clearLenses also clear background seen through the lens openings
 * @returns canvas with a transparent background (export it as PNG)
 */
export function cutOutFrame(src, { tolerance = 42, clearLenses = true, throughLens = clearLenses, crop = true } = {}) {
  const c = toCanvas(src);
  const { width: w, height: h } = c;
  const img = pixels(c);
  const d = img.data;

  // already cut out (transparent edges)? keep it and only tidy it up
  let seeThrough = 0, border = 0;
  for (let x = 0; x < w; x += 4) { border += 2; if (d[x * 4 + 3] < 20) seeThrough++; if (d[((h - 1) * w + x) * 4 + 3] < 20) seeThrough++; }
  if (seeThrough > border * 0.5) {
    despeckle(c);
    if (throughLens) clearThroughLens(c);
    return crop ? cropToContent(c) : c;
  }

  // background colour = median of the border pixels
  const rs = [], gs = [], bs = [];
  const sample = (p) => { rs.push(d[p * 4]); gs.push(d[p * 4 + 1]); bs.push(d[p * 4 + 2]); };
  for (let x = 0; x < w; x += 2) { sample(x); sample((h - 1) * w + x); }
  for (let y = 0; y < h; y += 2) { sample(y * w); sample(y * w + w - 1); }
  const bg = [median(rs), median(gs), median(bs)];

  const dist = new Float32Array(w * h);
  const near = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    dist[p] = Math.hypot(d[p * 4] - bg[0], d[p * 4 + 1] - bg[1], d[p * 4 + 2] - bg[2]);
    near[p] = dist[p] < tolerance ? 1 : 0;
  }
  const clear = floodFromBorder(near, w, h);

  // background showing through the lenses: big enclosed regions (small ones are shine on the frame, keep those)
  if (clearLenses) {
    const minArea = w * h * 0.0015;
    eachRegion(near, clear, w, h, (region) => {
      if (region.length >= minArea) for (const p of region) clear[p] = 1;
    });
  }

  // soft shadows and creases in the surface: grow the background into neighbours that change only gently and are
  // not far from the background colour. A frame's edge is a sharp change, so the growth stops there.
  {
    const bgLum = (bg[0] + bg[1] + bg[2]) / 3;
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    for (let p = 0; p < w * h; p++) if (clear[p]) queue[tail++] = p;
    const STEP = 6.5, FAR = tolerance * 2.4;
    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < w * (h - 1) ? p + w : -1]) {
        if (q < 0 || clear[q] || dist[q] > FAR) continue;
        const i = p * 4, j = q * 4;
        if (Math.hypot(d[i] - d[j], d[i + 1] - d[j + 1], d[i + 2] - d[j + 2]) > STEP) continue;
        if ((d[j] + d[j + 1] + d[j + 2]) / 3 < bgLum * 0.55) continue;
        clear[q] = 1;
        queue[tail++] = q;
      }
    }
  }
  for (let p = 0; p < w * h; p++) {
    if (clear[p]) { d[p * 4 + 3] = 0; continue; }
    // soften the edge: pixels touching the background and still close to its colour fade out a little
    const x = p % w;
    const edge = (x > 0 && clear[p - 1]) || (x < w - 1 && clear[p + 1]) || (p >= w && clear[p - w]) || (p < w * (h - 1) && clear[p + w]);
    if (edge && dist[p] < tolerance * 1.8) d[p * 4 + 3] = Math.round(255 * Math.min(1, (dist[p] - tolerance) / (tolerance * 0.8) + 0.25));
  }
  c.getContext("2d").putImageData(img, 0, 0);
  despeckle(c);
  if (throughLens) clearThroughLens(c);
  return crop ? cropToContent(c) : c; // crop: false keeps the picture size (the live camera draws the outline in place)
}

/** A cut-out placed in the middle of a white picture, with some white space around it. */
export function onWhite(cut, pad = 0.08) {
  const m = Math.round(Math.max(cut.width, cut.height) * pad);
  const out = document.createElement("canvas");
  out.width = cut.width + m * 2;
  out.height = cut.height + m * 2;
  const g = out.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(cut, m, m);
  return out;
}

/** Remove small loose bits (dust, shadow spots) so only the frame itself is left. Changes `c`. */
export function despeckle(c) {
  const { width: w, height: h } = c;
  const img = pixels(c);
  const d = img.data;
  const solid = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) solid[p] = d[p * 4 + 3] >= 40 ? 1 : 0;
  const regions = [];
  eachRegion(solid, new Uint8Array(w * h), w, h, (r) => regions.push(r));
  if (regions.length < 2) return c;
  const largest = regions.reduce((a, r) => (r.length > a.length ? r : a));
  const keep = Math.max(w * h * 0.0015, largest.length * 0.04);
  const boxOf = (r) => {
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const p of r) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1 };
  };
  // pieces away from the frame (marks on the surface) go, even big ones
  const L = boxOf(largest), m = Math.max(w, h) * 0.03;
  const nearFrame = (b) => b.x1 >= L.x0 - m && b.x0 <= L.x1 + m && b.y1 >= L.y0 - m && b.y0 <= L.y1 + m;
  let changed = false;
  for (const r of regions) {
    if (r === largest) continue;
    if (r.length >= keep && (r.length >= largest.length * 0.3 || nearFrame(boxOf(r)))) continue;
    for (const p of r) d[p * 4 + 3] = 0;
    changed = true;
  }
  // faint pixels left around removed bits
  for (let p = 0; p < w * h; p++) if (!solid[p] && d[p * 4 + 3]) { d[p * 4 + 3] = 0; changed = true; }
  if (changed) c.getContext("2d").putImageData(img, 0, 0);
  return c;
}

/** Fill every row (dir = "row") or column of a mask between its first and last set cell. */
function spanFill(m, w, h, dir) {
  const [outer, inner, at] = dir === "row" ? [h, w, (o, i) => o * w + i] : [w, h, (o, i) => i * w + o];
  for (let o = 0; o < outer; o++) {
    let a = -1, b = -1;
    for (let i = 0; i < inner; i++) if (m[at(o, i)]) { if (a < 0) a = i; b = i; }
    for (let i = a + 1; i < b; i++) m[at(o, i)] = 1;
  }
}

/**
 * Find the two lens openings and clear whatever shows through them (temple arms behind the lens, shine).
 * Returns a mask (Uint8Array, 1 = lens) the size of `c`. Changes `c`.
 */
export function clearThroughLens(c) {
  const { width: w, height: h } = c;
  const img = pixels(c);
  const d = img.data;
  const empty = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) empty[p] = d[p * 4 + 3] < 40 ? 1 : 0;
  const outside = floodFromBorder(empty, w, h);
  // see-through areas the frame surrounds, grouped into the left and the right lens
  const groups = [[], []];
  const minArea = w * h * 0.002;
  eachRegion(empty, outside, w, h, (r) => {
    if (r.length < minArea) return;
    let sx = 0;
    for (const p of r) sx += p % w;
    groups[sx / r.length < w / 2 ? 0 : 1].push(r);
  });
  const lens = new Uint8Array(w * h);
  for (const g of groups) {
    if (!g.length) continue;
    const m = new Uint8Array(w * h);
    for (const r of g) for (const p of r) m[p] = 1;
    // pieces split by an arm seen through the lens join up again
    spanFill(m, w, h, "row");
    spanFill(m, w, h, "col");
    spanFill(m, w, h, "row");
    for (let p = 0; p < w * h; p++) if (m[p]) lens[p] = 1;
  }
  let changed = false;
  for (let p = 0; p < w * h; p++) if (lens[p] && d[p * 4 + 3]) { d[p * 4 + 3] = 0; changed = true; }
  if (changed) c.getContext("2d").putImageData(img, 0, 0);
  return lens;
}

/** Cut a part out of a canvas. rect = { x, y, w, h } as fractions (0-1) of the size. */
export function cropCanvas(c, rect) {
  const x = Math.round(rect.x * c.width), y = Math.round(rect.y * c.height);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(rect.w * c.width));
  out.height = Math.max(1, Math.round(rect.h * c.height));
  out.getContext("2d").drawImage(c, x, y, out.width, out.height, 0, 0, out.width, out.height);
  return cropToContent(despeckle(out));
}

/** Crop a transparent canvas to the visible pixels (+ a small margin). */
export function cropToContent(c, margin = 0.003) {
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return c; // nothing found, keep as is
  const m = Math.round(Math.max(w, h) * margin);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
  x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/** Guess which end of a side photo is the front of the frame (the end with the tallest outline). */
export function guessSideFacing(c) {
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  const span = (x) => {
    let top = -1, bottom = -1;
    for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 40) { if (top < 0) top = y; bottom = y; }
    return top < 0 ? 0 : bottom - top;
  };
  const band = Math.max(1, Math.round(w * 0.12));
  let left = 0, right = 0;
  for (let x = 0; x < band; x++) { left = Math.max(left, span(x)); right = Math.max(right, span(w - 1 - x)); }
  return left >= right ? "left" : "right";
}

/** Look at a front cut-out: lens openings (as a mask canvas), hinge height and eye-line height. */
function analyseFront(c) {
  const { width: w, height: h } = c;
  const lens = clearThroughLens(c);
  const d = pixels(c).data;

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d");
  const md = mctx.createImageData(w, h);
  let sumY = 0, count = 0;
  const lx = [w, -1, w, -1]; // left lens x0/x1, right lens x0/x1
  for (let p = 0; p < w * h; p++) {
    if (!lens[p]) continue;
    md.data[p * 4] = md.data[p * 4 + 1] = md.data[p * 4 + 2] = md.data[p * 4 + 3] = 255;
    sumY += Math.floor(p / w);
    count++;
    const x = p % w, k = x < w / 2 ? 0 : 2;
    if (x < lx[k]) lx[k] = x;
    if (x > lx[k + 1]) lx[k + 1] = x;
  }
  const lensPx = lx[1] > lx[0] && lx[3] > lx[2] ? ((lx[1] - lx[0]) + (lx[3] - lx[2])) / 2 : 0;
  mctx.putImageData(md, 0, 0);
  // grow the mask a few pixels so the tint tucks under the rim
  const grown = document.createElement("canvas");
  grown.width = w;
  grown.height = h;
  const g = grown.getContext("2d");
  const r = Math.max(1, Math.round(w * 0.004));
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) g.drawImage(mask, dx, dy);

  // hinge height: the frame at its outer edges, upper part only (arm tips can show lower down in some photos)
  const ys = [], rs = [], gs = [], bs = [];
  const band = Math.max(1, Math.round(w * 0.06));
  for (const x0 of [0, w - band]) {
    for (let x = x0; x < x0 + band; x++) for (let y = 0; y < h * 0.6; y++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 120) { ys.push(y); rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
    }
  }
  const hx = (v) => Math.round(v).toString(16).padStart(2, "0");
  return {
    aspect: h / w,
    lensMask: count ? grown : null,
    eyeLine: count ? sumY / count / h : 0.5, // fraction of the height, from the top
    hinge: ys.length ? median(ys) / h : 0.35,
    ...hingeEnds(d, w, h, ys.length ? median(ys) : h * 0.35),
    lensPx, // average lens width in pixels (0 = no clear lens openings, e.g. sunglasses)
    hingeColor: rs.length ? `#${hx(median(rs))}${hx(median(gs))}${hx(median(bs))}` : "#1e1028", // for drawn temples
  };
}

/**
 * A side photo of one temple often still shows a slice of the lens at its front end.
 * Cut off the columns at the front end that are much taller than the arm itself.
 */
export function trimLensEnd(c, facing) {
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  const tall = new Array(w).fill(0);
  for (let x = 0; x < w; x++) {
    let top = -1, bottom = -1;
    for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 60) { if (top < 0) top = y; bottom = y; }
    tall[x] = top < 0 ? 0 : bottom - top + 1;
  }
  const arm = median(tall.slice(Math.round(w * 0.3), Math.round(w * 0.7)).filter(Boolean));
  if (!arm) return c;
  let cut = 0;
  for (let i = 0; i < w * 0.25; i++) {
    const x = facing === "right" ? w - 1 - i : i;
    if (tall[x] > arm * 2.2) cut = i + 1;
  }
  if (!cut) return c;
  const out = document.createElement("canvas");
  out.width = w - cut;
  out.height = h;
  out.getContext("2d").drawImage(c, facing === "right" ? 0 : cut, 0, out.width, h, 0, 0, out.width, h);
  return cropToContent(despeckle(out), 0.005);
}

/**
 * Where the frame ends on the left and right at hinge height (fractions of the width). The front photo can be
 * wider than the hinges (e.g. arm tips showing lower down), so the temples are joined here, not at the photo edge.
 */
function hingeEnds(d, w, h, hy) {
  let left = w, right = -1;
  for (let y = Math.max(0, Math.round(hy - h * 0.06)); y <= Math.min(h - 1, Math.round(hy + h * 0.06)); y++) {
    for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 120) { if (x < left) left = x; break; }
    for (let x = w - 1; x >= 0; x--) if (d[(y * w + x) * 4 + 3] > 120) { if (x > right) right = x; break; }
  }
  return right < 0 ? { hingeL: 0, hingeR: 1 } : { hingeL: left / w, hingeR: (right + 1) / w };
}

/** Height of the temple arm in a side cut-out (fraction from the top), measured along its middle. */
function analyseSide(c, facing) {
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  const ys = [];
  for (let x = Math.round(w * 0.3); x < Math.round(w * 0.7); x++) {
    for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 120) ys.push(y);
  }
  return { aspect: h / w, temple: ys.length ? median(ys) / h : 0.3, facing: facing === "right" ? "right" : "left" };
}

const cache = new Map();
async function asCanvas(src) {
  if (typeof src !== "string") return src instanceof HTMLCanvasElement ? src : toCanvas(src);
  if (!cache.has(src)) cache.set(src, loadImage(src).then((img) => toCanvas(img)).catch((e) => { cache.delete(src); throw e; }));
  return cache.get(src);
}

/** True when a product has the photos needed for the photo 3D model / try-on. */
export const hasPhotoModel = (photos) => !!(photos && photos.front);

/**
 * Load and measure the photos used for the 3D model and the try-on.
 * front / side may be URLs or canvases (the admin previews cut-outs before uploading them).
 * Returns { front: { canvas, aspect, lensMask, eyeLine, hinge }, side: { canvas, aspect, temple, facing } | null }
 */
export async function preparePhotoFrame(photos) {
  // work on copies: older uploads get the same clean-up as new ones (loose bits, arms seen through the lens)
  const frontCanvas = cropToContent(despeckle(toCanvas(await asCanvas(photos.front))));
  const front = { canvas: frontCanvas, ...analyseFront(frontCanvas) };
  let side = null;
  if (photos.side) {
    const facing = photos.sideFacing === "right" ? "right" : "left";
    const sideCanvas = trimLensEnd(cropToContent(despeckle(toCanvas(await asCanvas(photos.side)))), facing);
    side = { canvas: sideCanvas, ...analyseSide(sideCanvas, photos.sideFacing) };
  }
  return { front, side };
}

/** The lens mask filled with a tint colour (for the 2D try-on). Cached per tint. */
export function tintedLens(front, fill) {
  if (!front.lensMask) return null;
  front._tints ??= {};
  if (!front._tints[fill]) {
    const c = document.createElement("canvas");
    c.width = front.lensMask.width;
    c.height = front.lensMask.height;
    const g = c.getContext("2d");
    g.drawImage(front.lensMask, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.height);
    front._tints[fill] = c;
  }
  return front._tints[fill];
}

// ---------------------------------------------------------------------------------------------
// Measuring the front photo: lens openings, the drawn design that matches the photo, and checks
// that a photo is the kind the guide asks for.

/** Lens openings of a front cut-out: { left, right } each { area, x0, x1, y0, y1, cx, cy } or null, plus the mask. */
export function lensStats(cut) {
  const work = toCanvas(cut);
  const { width: w, height: h } = work;
  const mask = clearThroughLens(work);
  const stat = () => ({ area: 0, x0: w, x1: -1, y0: h, y1: -1, sx: 0, sy: 0 });
  const L = stat(), R = stat();
  for (let p = 0; p < w * h; p++) {
    if (!mask[p]) continue;
    const x = p % w, y = (p / w) | 0;
    const s = x < w / 2 ? L : R;
    s.area++; s.sx += x; s.sy += y;
    if (x < s.x0) s.x0 = x;
    if (x > s.x1) s.x1 = x;
    if (y < s.y0) s.y0 = y;
    if (y > s.y1) s.y1 = y;
  }
  // a real lens opening is big; small enclosed gaps (e.g. between a double bridge) don't count
  const done = (s) => (s.area > w * h * 0.04 ? { ...s, cx: s.sx / s.area, cy: s.sy / s.area } : null);
  return { w, h, mask, left: done(L), right: done(R) };
}

const hex = (v) => Math.round(v).toString(16).padStart(2, "0");

/**
 * Work out the drawn design (model fields) from a front cut-out, so the drawn 3D and thumbnails match the real frame:
 * the lens outline, lens width, lens height, bridge gap, rim thickness, and the frame colour.
 * Returns null when the lenses can't be found.
 */
export function designFromPhoto(cut) {
  const st = lensStats(cut);
  const { w, h, mask, left, right } = st;
  if (!left || !right) return null;
  const d = pixels(toCanvas(cut)).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] >= 40;
  const inLens = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x];

  // radial outline of each lens (left one mirrored, so +x is the temple side), averaged
  const N = 96, radii = new Float64Array(N), thick = [];
  for (const [lens, mirror] of [[right, 1], [left, -1]]) {
    for (let k = 0; k < N; k++) {
      const t = (k / N) * Math.PI * 2;
      const dx = mirror * Math.cos(t), dy = -Math.sin(t); // image y points down
      let r = 0;
      while (inLens(Math.round(lens.cx + dx * (r + 1)), Math.round(lens.cy + dy * (r + 1)))) r++;
      radii[k] += r / 2;
      // rim thickness along the top half: from the lens edge out to the end of the frame
      if (t > Math.PI * 0.2 && t < Math.PI * 0.8) {
        let e = r + 1;
        while (e < r + w * 0.08 && solid(Math.round(lens.cx + dx * e), Math.round(lens.cy + dy * e))) e++;
        if (e > r + 1) thick.push(e - r - 1);
      }
    }
  }
  // light smoothing, then fit into the unit box like the built-in shapes
  const pts = [];
  for (let k = 0; k < N; k++) {
    const r = (radii[(k + N - 1) % N] + 2 * radii[k] + radii[(k + 1) % N]) / 4;
    const t = (k / N) * Math.PI * 2;
    pts.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const outline = pts.map(([x, y]) => [
    Math.round(((x - minX) / (maxX - minX) - 0.5) * 1000) / 1000,
    Math.round(((y - minY) / (maxY - minY) - 0.5) * 1000) / 1000,
  ]);

  const lensW = ((right.x1 - right.x0) + (left.x1 - left.x0)) / 2;
  const lensH = ((right.y1 - right.y0) + (left.y1 - left.y0)) / 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rim = thick.length ? median(thick) : w * 0.03;

  // frame colour: the solid pixels just above the lenses (the top rim)
  const rs = [], gs = [], bs = [];
  for (const lens of [left, right]) {
    for (let x = Math.round(lens.x0 + (lens.x1 - lens.x0) * 0.25); x < lens.x0 + (lens.x1 - lens.x0) * 0.75; x += 2) {
      for (let y = Math.max(0, Math.round(lens.y0 - rim)); y < lens.y0; y++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] > 200) { rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      }
    }
  }
  const color = rs.length ? `#${hex(median(rs))}${hex(median(gs))}${hex(median(bs))}` : null;

  return {
    model: {
      outline,
      lensWidth: clamp(lensW / w, 0.3, 0.48),
      ratio: clamp(lensH / lensW, 0.35, 1.1),
      bridge: clamp((right.x0 - left.x1) / w, 0.04, 0.22),
      rimThickness: clamp(rim / w, 0.008, 0.06),
    },
    color,
  };
}

/** Plain, light, even background? Looks at the border of the original photo. */
export function backgroundCheck(src) {
  const c = toCanvas(src, 600);
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  const px = [];
  const take = (p) => px.push([d[p * 4], d[p * 4 + 1], d[p * 4 + 2], d[p * 4 + 3]]);
  for (let x = 0; x < w; x += 3) { take(x); take((h - 1) * w + x); }
  for (let y = 0; y < h; y += 3) { take(y * w); take(y * w + w - 1); }
  if (px.filter((p) => p[3] < 20).length > px.length * 0.5) return { transparent: true, ok: true };
  const med = [0, 1, 2].map((i) => median(px.map((p) => p[i])));
  // 3 out of 4 border pixels must be close to the background colour (busy / patterned surfaces fail)
  const dist = px.map((p) => Math.hypot(p[0] - med[0], p[1] - med[1], p[2] - med[2])).sort((a, b) => a - b);
  const spread = dist[Math.floor(dist.length * 0.75)];
  const brightness = (med[0] + med[1] + med[2]) / 3;
  return { ok: spread <= 30, brightness, spread, color: med };
}

const check = (ok, text, fix) => ({ ok: !!ok, text, fix });
const SIZE_FIX = "Use the phone camera's normal photo size, not a screenshot or thumbnail.";
const BG_FIX = "Put the frame on a plain surface of one colour (white paper, a table, a cloth) in even light, with nothing else around it. It is turned white automatically.";

/** Solid-pixel mask of a cut-out. */
function solidMask(c) {
  const { width: w, height: h } = c;
  const d = pixels(c).data;
  const m = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) m[p] = d[p * 4 + 3] >= 40 ? 1 : 0;
  return { w, h, m };
}

/** Solid runs along one row (axis "row") or column ("col"); gaps shorter than minGap are joined. */
function runsAt({ w, h, m }, axis, i, minGap = 2) {
  const n = axis === "row" ? w : h;
  const at = axis === "row" ? (k) => m[i * w + k] : (k) => m[k * w + i];
  const out = [];
  let start = -1, lastEnd = -1e9;
  for (let k = 0; k <= n; k++) {
    const on = k < n && at(k);
    if (on && start < 0) start = k;
    if (!on && start >= 0) {
      if (out.length && start - lastEnd <= minGap) out[out.length - 1][1] = k - 1;
      else out.push([start, k - 1]);
      lastEnd = k - 1;
      start = -1;
    }
  }
  return out;
}

/** Turn a canvas a quarter turn clockwise. */
export function rotate90(c) {
  const out = document.createElement("canvas");
  out.width = c.height;
  out.height = c.width;
  const g = out.getContext("2d");
  g.translate(out.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(c, 0, 0);
  return out;
}

/** Total area of see-through openings the frame surrounds (lenses), as a fraction of the cut-out. */
function openingShare(cut) {
  const st = lensStats(cut);
  let area = 0;
  for (let p = 0; p < st.w * st.h; p++) area += st.mask[p];
  return area / (st.w * st.h);
}

/**
 * For tinted lenses: the solid frame + lens on each side (left = x < 45%, right = x > 55%), in the same form as
 * lensStats(), so the same front checks can be used.
 */
function halves(cut) {
  const { w, h, m } = solidMask(cut);
  const stat = () => ({ area: 0, x0: w, x1: -1, y0: h, y1: -1, sx: 0, sy: 0 });
  const L = stat(), R = stat();
  for (let p = 0; p < w * h; p++) {
    if (!m[p]) continue;
    const x = p % w, y = (p / w) | 0;
    const s = x < w * 0.45 ? L : x > w * 0.55 ? R : null;
    if (!s) continue;
    s.area++; s.sx += x; s.sy += y;
    if (x < s.x0) s.x0 = x;
    if (x > s.x1) s.x1 = x;
    if (y < s.y0) s.y0 = y;
    if (y > s.y1) s.y1 = y;
  }
  const done = (s) => (s.area > w * h * 0.05 ? { ...s, cx: s.sx / s.area, cy: s.sy / s.area } : null);
  return { w, h, left: done(L), right: done(R) };
}

/** Turn a canvas by `angle` radians around its centre (the canvas grows to fit), then crop to the frame. */
export function rotateCanvas(c, angle) {
  const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  const out = document.createElement("canvas");
  out.width = Math.ceil(c.width * cos + c.height * sin);
  out.height = Math.ceil(c.width * sin + c.height * cos);
  const g = out.getContext("2d");
  g.translate(out.width / 2, out.height / 2);
  g.rotate(angle);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return cropToContent(out);
}

const MAX_AUTO_LEVEL = 8; // degrees of tilt that are straightened automatically

/**
 * Checks for a front photo (src = photo as picked, cut = its cut-out).
 * A small tilt is straightened automatically. Returns { checks: [{ ok, text, fix }], cut } with the cut-out to use;
 * the photo can only be used when every check passes.
 */
export function checkFrontPhoto(src, cut) {
  let st = lensStats(cut);
  // tinted (sun) lenses: no see-through opening, so compare the left and right halves of the frame instead
  const tinted = !(st.left && st.right) && !!halves(cut).left && !!halves(cut).right;
  if (tinted) st = halves(cut);
  let tilt = 0;
  if (st.left && st.right) {
    tilt = (Math.atan2(st.right.cy - st.left.cy, st.right.cx - st.left.cx) * 180) / Math.PI;
    if (Math.abs(tilt) > 0.5 && Math.abs(tilt) <= MAX_AUTO_LEVEL) {
      cut = rotateCanvas(cut, (-tilt * Math.PI) / 180);
      st = tinted ? halves(cut) : lensStats(cut);
    }
  }
  const { w: sw, h: sh } = sizeOf(src);
  const bg = backgroundCheck(src);
  const { left, right } = st;
  const both = left && right;
  const level = both && Math.abs(left.cy - right.cy) < st.h * 0.035;
  const lw = both && (left.x1 - left.x0) / (right.x1 - right.x0);
  const lh = both && (left.y1 - left.y0) / (right.y1 - right.y0);
  const facing = both && Math.min(left.area, right.area) / Math.max(left.area, right.area) > 0.85
    && lw > 0.9 && lw < 1.11 && lh > 0.9 && lh < 1.11;
  const centred = both && Math.abs((left.cx + right.cx) / 2 - st.w / 2) < st.w * 0.04;
  return {
    cut,
    tilt,
    checks: [
      check(Math.max(sw, sh) >= 600, "Photo is sharp enough (at least 600 px)", SIZE_FIX),
      check(bg.ok, bg.transparent ? "Background already removed" : "Plain background (one colour)", BG_FIX),
      check(bg.transparent || cut.width >= sw * 0.45, "Frame fills most of the photo", "Move the camera closer so the frame fills about half of the photo's width or more."),
      check(both, tinted ? "Both lenses found (tinted lenses)" : "Both lenses found", "Take the photo straight from the front with the temples open. Lower the background slider if part of the rim disappears."),
      check(level, Math.abs(tilt) > 0.5 && Math.abs(tilt) <= MAX_AUTO_LEVEL ? `Frame is level (straightened by ${Math.abs(tilt).toFixed(1)}°)` : "Frame is level (not tilted)",
        "The frame is tilted too much. Keep both lenses at the same height."),
      check(facing && centred, "Exactly from the front (not turned)", "Both lenses must look the same size. Move the camera to the middle, straight in front of the bridge."),
      check(cut.width / cut.height >= 1.8 && cut.width / cut.height <= 5, "Looks like a front view", "This looks like a side, top or angled photo. Use the matching slot instead."),
    ],
  };
}

/** Is this an exact side view? (lens edge-on, so no lens opening, and the two arms on top of each other) */
function sideFeatures(cut) {
  const sm = solidMask(cut);
  let multi = 0, cols = 0;
  for (let x = Math.round(sm.w * 0.25); x < sm.w * 0.75; x += 2) {
    const r = runsAt(sm, "col", x, Math.max(2, Math.round(sm.h * 0.02)));
    if (!r.length) continue;
    cols++;
    if (r.length >= 2) multi++;
  }
  return { openings: openingShare(cut), doubleArm: cols ? multi / cols : 1 };
}

/**
 * Checks for the side photo. base = whole cut-out, cut = the part that will be used (boxed temple or the whole
 * cut-out), facing = which end is the hinge.
 */
export function checkSidePhoto(src, base, cut, facing) {
  const { w: sw, h: sh } = sizeOf(src);
  const bg = backgroundCheck(src);
  const f = sideFeatures(base);
  const arm = trimLensEnd(cut, facing);
  const exact = f.openings < 0.006 && f.doubleArm < 0.2;
  return [
    check(Math.max(sw, sh) >= 600, "Photo is sharp enough (at least 600 px)", SIZE_FIX),
    check(bg.ok, bg.transparent ? "Background already removed" : "Plain background (one colour)", BG_FIX),
    check(f.openings < 0.006, "No lens visible (camera exactly side-on)", "Move the camera until the lens is seen edge-on as a thin line, not as an oval."),
    check(f.doubleArm < 0.2, "Only one arm visible (the other is hidden behind it)", "Both arms show, so the photo is angled. Line the camera up exactly with the side of the frame."),
    check(arm.width / arm.height >= 4, "Long, thin temple arm", exact ? "Draw a box around the arm from the hinge to the tip." : "Retake exactly from the side, or draw a box around ONE arm."),
  ];
}

/** Top view features. The front must be the bar at the top or bottom, with the two arms going up or down. */
function topFeatures(cut) {
  const sm = solidMask(cut);
  const { w, h, m } = sm;
  // the front bar (it may be curved): across the middle 80%, the first solid pixel from that side is near that side
  const edgeFrom = (fromTop, x) => {
    for (let k = 0; k < h; k++) { const y = fromTop ? k : h - 1 - k; if (m[y * w + x]) return k; }
    return h;
  };
  const bar = (fromTop) => {
    let near = 0, n = 0;
    for (let x = Math.round(w * 0.1); x < w * 0.9; x += 2) { n++; if (edgeFrom(fromTop, x) < h * 0.3) near++; }
    return n ? near / n : 0;
  };
  const topBar = bar(true), bottomBar = bar(false);
  const fromTop = topBar >= bottomBar;
  let twoArms = 0, rows = 0;
  for (let y = Math.round(h * 0.35); y < h * 0.75; y += 2) {
    const r = runsAt(sm, "row", fromTop ? y : h - 1 - y, Math.round(w * 0.02));
    rows++;
    if (r.length === 2 && r[0][1] < w * 0.35 && r[1][0] > w * 0.65) twoArms++;
  }
  const e1 = edgeFrom(fromTop, Math.round(w * 0.1)), e2 = edgeFrom(fromTop, Math.round(w * 0.9));
  return {
    sm, fromTop, edgeFrom,
    bar: Math.max(topBar, bottomBar) >= 0.9,
    arms: rows ? twoArms / rows : 0,
    square: Math.abs(e1 - e2) < Math.max(4, w * 0.04), // both ends of the front at the same depth
    openings: openingShare(cut),
  };
}

/**
 * Checks for the top photo. If the arms point left/right the photo is turned a quarter turn for you:
 * returns { checks, cut } with the (maybe turned) cut-out to use.
 */
export function checkTopPhoto(src, cut) {
  let f = topFeatures(cut);
  if (!f.bar || f.arms < 0.7) {
    const turned = rotate90(cut);
    const g = topFeatures(turned);
    if (g.bar && g.arms > f.arms) { cut = turned; f = g; }
  }
  const { w: sw, h: sh } = sizeOf(src);
  const bg = backgroundCheck(src);
  return {
    cut,
    checks: [
      check(Math.max(sw, sh) >= 600, "Photo is sharp enough (at least 600 px)", SIZE_FIX),
      check(bg.ok, bg.transparent ? "Background already removed" : "Plain background (one colour)", BG_FIX),
      check(f.bar, "Front of the frame seen from above as one bar", "Hold the camera straight above the frame, temples open, front of the frame at the top or bottom of the photo."),
      check(f.arms >= 0.7, "Both arms visible, one on each side", "Open both temples fully and keep them inside the photo."),
      check(f.openings < 0.006, "No lens seen (camera straight above)", "The lenses should look like thin lines. Raise the camera straight above the frame."),
      check(f.square, "Frame straight under the camera (not turned)", "Line the front of the frame up with the edge of the photo."),
    ],
  };
}

/**
 * From a top cut-out: how much the front curves back (wrap) and how far the arms splay out (spread, degrees),
 * in the units of PHOTO_TUNE. Returns null when it can't measure.
 */
export function measureTop(cut) {
  let f = topFeatures(cut);
  if (!f.bar || f.arms < 0.7) { const g = topFeatures(rotate90(cut)); if (g.bar) f = g; }
  if (!f.bar) return null;
  const { w, h } = f.sm;
  const mid = f.edgeFrom(f.fromTop, Math.round(w / 2));
  const e1 = f.edgeFrom(f.fromTop, Math.round(w * 0.1)), e2 = f.edgeFrom(f.fromTop, Math.round(w * 0.9));
  // how far the ends of the front sit behind its middle
  const wrap = Math.min(0.16, Math.max(0, ((e1 + e2) / 2 - mid) / w));
  // arm angle: centre of each arm near the front and further back
  const armX = (k) => {
    const y = f.fromTop ? Math.round(h * k) : Math.round(h * (1 - k));
    const r = runsAt(f.sm, "row", y, Math.round(w * 0.02));
    return r.length === 2 ? [(r[0][0] + r[0][1]) / 2, (r[1][0] + r[1][1]) / 2] : null;
  };
  const a = armX(0.4), b = armX(0.85);
  let spread = 0;
  if (a && b) {
    const dy = h * 0.45;
    const outL = (a[0] - b[0]) / dy, outR = (b[1] - a[1]) / dy; // + = splaying outwards
    spread = Math.min(20, Math.max(-10, (Math.atan((outL + outR) / 2) * 180) / Math.PI));
  }
  return { wrap: Math.round(wrap * 1000) / 1000, spread: Math.round(spread * 2) / 2 };
}

/**
 * Find the temple arm in a side cut-out automatically: start in the middle and follow the thin band both ways
 * until it ends or suddenly gets much taller (the lens / front). The longest band is the arm.
 * Returns a box { x, y, w, h } in fractions (0-1), or null when no arm is found.
 */
export function autoTempleRect(cut) {
  const sm = solidMask(cut);
  const { w, h } = sm;
  const gap = Math.max(2, Math.round(h * 0.01));
  const colRuns = (x) => runsAt(sm, "col", x, gap);
  let best = null;
  for (const f of [0.4, 0.5, 0.6]) {
    const startX = Math.round(w * f);
    for (const [a0, b0] of colRuns(startX)) {
      const h0 = b0 - a0 + 1;
      if (h0 > h * 0.35) continue; // too tall to be an arm here
      let x0 = startX, x1 = startX, y0 = a0, y1 = b0;
      for (const dir of [-1, 1]) {
        let a = a0, b = b0;
        for (let x = startX + dir; x >= 0 && x < w; x += dir) {
          const next = colRuns(x).find(([c, d]) => c <= b + gap && d >= a - gap);
          if (!next || next[1] - next[0] + 1 > Math.max(h0 * 3, h * 0.05)) break;
          [a, b] = next;
          if (dir < 0) x0 = x; else x1 = x;
          if (a < y0) y0 = a;
          if (b > y1) y1 = b;
        }
      }
      if (!best || x1 - x0 > best.x1 - best.x0) best = { x0, x1, y0, y1 };
    }
  }
  if (!best || best.x1 - best.x0 < w * 0.4) return null;
  const px = Math.round(w * 0.004), py = Math.max(2, Math.round(h * 0.015));
  const X0 = Math.max(0, best.x0 - px), X1 = Math.min(w, best.x1 + 1 + px);
  const Y0 = Math.max(0, best.y0 - py), Y1 = Math.min(h, best.y1 + 1 + py);
  return { x: X0 / w, y: Y0 / h, w: (X1 - X0) / w, h: (Y1 - Y0) / h };
}

/** Checks for main and gallery photos. */
export function checkPlainPhoto(src) {
  const { w, h } = sizeOf(src);
  return [check(Math.max(w, h) >= 600, "Photo is sharp enough (at least 600 px)", SIZE_FIX)];
}

// ---------------------------------------------------------------------------------------------
// Automatic tuning: measure everything that can be measured from the photos and the product's mm sizes,
// so a frame looks right in 3D without touching a slider.

const r3 = (v) => Math.round(v * 1000) / 1000;

/** How wide the front photo is in mm (from the lens width, or the frame width between the hinges). */
export function frontWidthMm(front, size) {
  const lensMm = Number(size?.lensWidth), frameMm = Number(size?.frameWidth);
  if (front?.lensPx && lensMm > 0) return (front.canvas.width / front.lensPx) * lensMm;
  const between = (front?.hingeR ?? 1) - (front?.hingeL ?? 0);
  if (frameMm > 0 && between > 0.3) return frameMm / between;
  return null;
}

/**
 * Light and colour correction from the photo's background. A plain light surface (white paper) should look white:
 * if it came out dim, the photo was taken in low light; if it came out yellow or blue, the light was coloured.
 * Coloured surfaces (a wooden table) are left alone, as are photos whose background was already removed.
 */
function lightFromBackground(bg) {
  if (!bg || bg.transparent || !bg.color) return null;
  const [r, g, b] = bg.color;
  const bright = (r + g + b) / 3;
  const cast = Math.max(r, g, b) - Math.min(r, g, b);
  if (bright < 110 || cast > 90) return null; // not a white-ish surface: nothing to compare with
  return {
    brightness: r3(Math.min(1.35, Math.max(1, 238 / bright))),
    warmth: r3(Math.min(1, Math.max(-1, (-(r - b) / (r + b)) * 5))), // yellow paper → cooler, blue paper → warmer
  };
}

/** Thickness of the front in pixels, seen edge-on at the hinge end of an exact side photo. */
function frontDepthPx(base, facing) {
  const { w, h, m } = solidMask(base);
  const tall = new Array(w).fill(0);
  for (let x = 0; x < w; x++) {
    let top = -1, bottom = -1;
    for (let y = 0; y < h; y++) if (m[y * w + x]) { if (top < 0) top = y; bottom = y; }
    tall[x] = top < 0 ? 0 : bottom - top + 1;
  }
  const arm = median(tall.slice(Math.round(w * 0.3), Math.round(w * 0.7)).filter(Boolean));
  if (!arm) return 0;
  let depth = 0;
  for (let i = 0; i < w * 0.25; i++) {
    const x = facing === "right" ? w - 1 - i : i;
    if (tall[x] > arm * 2.2) depth++;
    else if (depth) break;
  }
  return depth;
}

/**
 * Work out the photo 3D tuning automatically.
 * @param photos  { front, side, sideBase (whole side cut-out, before the arm was picked), sideFacing, top,
 *                  frontBackground (backgroundCheck() of the original front photo) }
 *                each a URL or a canvas; only front is required
 * @param product { size (mm sizes), material }
 * @returns { tune, notes } — tune holds only the measured values; notes says what was measured from what
 */
export async function autoPhotoTune(photos, product = {}) {
  const size = product.size ?? {};
  const prep = await preparePhotoFrame({ front: photos.front });
  const F = prep.front;
  const tune = {}, notes = [];
  const frontMm = frontWidthMm(F, size);

  // temple length from the real sizes
  tune.templeLength = Math.round(calibratedTempleLength(F, size) * 100) / 100;
  notes.push(F.lensPx ? `temple length from the ${size.lensWidth} mm lens width` : "temple length from the frame width");

  // joint: temples meet the frame where it really ends (measured), sitting straight
  Object.assign(tune, { hinge: 0, tilt: 0, inset: 0.004, joint: 0 });

  // front thickness from an exact side photo (the front is seen edge-on at the hinge end)
  if (photos.sideBase && photos.side && frontMm && Number(size.temple) > 0) {
    const base = await asCanvas(photos.sideBase);
    const arm = await asCanvas(photos.side);
    const facing = photos.sideFacing === "right" ? "right" : "left";
    const depthPx = frontDepthPx(base, facing);
    const armPx = trimLensEnd(arm, facing).width;
    if (depthPx && armPx) {
      const depthMm = (depthPx / armPx) * Number(size.temple);
      // real fronts are about 2-9 mm thick; anything else means the photo showed more than the front edge
      if (depthMm >= 2 && depthMm <= 9) {
        tune.thickness = r3(Math.min(0.07, Math.max(0.01, depthMm / frontMm)));
        notes.push(`front thickness ${depthMm.toFixed(1)} mm from the side photo`);
      } else {
        notes.push("front thickness not measured (the side photo isn't exactly side-on at the front)");
      }
    }
  }

  // front curve and temple spread from the top photo
  if (photos.top) {
    const t = measureTop(await asCanvas(photos.top));
    if (t) { tune.wrap = t.wrap; tune.spread = t.spread; notes.push("front curve and temple spread from the top photo"); }
  }

  // light and colour: from the background of the original front photo (white paper should look white)
  const lv = lightFromBackground(photos.frontBackground);
  if (lv) {
    Object.assign(tune, lv);
    if (lv.brightness > 1.01 || Math.abs(lv.warmth) > 0.05) notes.push("light and colour corrected from the white background");
  }

  // finish from the material
  const metal = product.material === "metal";
  tune.finish = metal ? 0.7 : product.material === "tr90" ? 0.15 : 0.25;
  tune.photoLight = metal ? 0.45 : 0.6;
  notes.push(`${metal ? "metal" : "plastic"} finish`);
  return { tune, notes };
}

/**
 * A copy of the picture with brightness / contrast / colour strength / warmth applied
 * (the same canvas when nothing changes). warmth: + = warmer (more red, less blue), − = cooler.
 */
export function adjustColours(canvas, { brightness = 1, contrast = 1, saturation = 1, warmth = 0 } = {}) {
  if (brightness === 1 && contrast === 1 && saturation === 1 && !warmth) return canvas;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext("2d");
  g.filter = `brightness(${brightness}) contrast(${contrast}) saturate(${saturation})`;
  g.drawImage(canvas, 0, 0);
  if (warmth) {
    const img = g.getImageData(0, 0, out.width, out.height);
    const d = img.data, kr = 1 + 0.2 * warmth, kb = 1 - 0.2 * warmth;
    for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, d[i] * kr); d[i + 2] = Math.min(255, d[i + 2] * kb); }
    g.putImageData(img, 0, 0);
  }
  return out;
}

/**
 * Clean up a normal product photo (main / gallery), uploaded or taken with the camera:
 * on a plain background the frame is cut out, light and colour are corrected from that background, and it is
 * placed on white; a photo whose background was already removed is placed on white. Other photos (worn on a
 * face, in a room) are kept as they are, because there is nothing to correct them against.
 * Returns { canvas, cleaned, note }.
 */
export function cleanProductPhoto(src) {
  const bg = backgroundCheck(src);
  if (bg.transparent) return { canvas: onWhite(cropToContent(toCanvas(src, 2400))), cleaned: true, note: "placed on white" };
  if (!bg.ok) return { canvas: toCanvas(src, 2400), cleaned: false, note: "kept as it is (no plain background)" };
  const cut = cutOutFrame(src, { clearLenses: true, throughLens: false });
  const { w, h } = sizeOf(toCanvas(src));
  const share = (cut.width * cut.height) / (w * h);
  if (share > 0.92 || share < 0.01) return { canvas: toCanvas(src, 2400), cleaned: false, note: "kept as it is (frame not found)" };
  const light = lightFromBackground(bg);
  return { canvas: onWhite(light ? adjustColours(cut, light) : cut), cleaned: true, note: light ? "white background, light and colour fixed" : "white background" };
}
