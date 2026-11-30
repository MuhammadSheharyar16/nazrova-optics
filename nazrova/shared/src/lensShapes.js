// Lens outlines, shared by the 2D drawings (cards, try-on) and the 3D models.
//
// Every outline is a list of points in a unit box: x and y both run from -0.5 to 0.5,
// y points UP, and +x is the OUTER (temple) side of the lens. The left lens is the
// same outline with x flipped.

const TAU = Math.PI * 2;

/** Superellipse: n=2 is an ellipse, higher n gets closer to a rounded rectangle. */
function superellipse(n, count) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count) * TAU;
    const c = Math.cos(t), s = Math.sin(t);
    pts.push([0.5 * Math.sign(c) * Math.abs(c) ** (2 / n), 0.5 * Math.sign(s) * Math.abs(s) ** (2 / n)]);
  }
  return pts;
}

/** Regular polygon smoothed with Chaikin corner cutting (hexagon, octagon). */
function softPolygon(sides, rotation, count) {
  let pts = [];
  for (let i = 0; i < sides; i++) {
    const t = rotation + (i / sides) * TAU;
    pts.push([0.5 * Math.cos(t), 0.5 * Math.sin(t)]);
  }
  for (let k = 0; k < 3; k++) {
    const next = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      next.push([p[0] * 0.8 + q[0] * 0.2, p[1] * 0.8 + q[1] * 0.2]);
      next.push([p[0] * 0.2 + q[0] * 0.8, p[1] * 0.2 + q[1] * 0.8]);
    }
    pts = next;
  }
  return resample(pts, count);
}

/** Evenly re-space points along a closed outline. */
function resample(pts, count) {
  const seg = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const total = seg.reduce((a, b) => a + b, 0);
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (acc + seg[i] < target) { acc += seg[i]; i++; }
    const f = (target - acc) / (seg[i] || 1);
    const p = pts[i], q = pts[(i + 1) % pts.length];
    out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
  }
  return out;
}

/**
 * Shape recipes. Warps (all optional):
 *  taper     narrows the bottom of the lens (negative widens it)
 *  lift      raises the outer-top corner (cat-eye wing)
 *  drop      deepens the inner-bottom (aviator teardrop)
 *  flatTop   flattens the top edge
 */
export const SHAPES = {
  round:     { label: "Round",     n: 2,   ratio: 0.92 },
  oval:      { label: "Oval",      n: 2.3, ratio: 0.68 },
  rectangle: { label: "Rectangle", n: 5,   ratio: 0.5 },
  square:    { label: "Square",    n: 4.2, ratio: 0.82 },
  wayfarer:  { label: "Wayfarer",  n: 4,   ratio: 0.64, taper: 0.2, lift: 0.1 },
  cateye:    { label: "Cat-eye",   n: 3,   ratio: 0.6, taper: 0.22, lift: 0.34, flatTop: 0.3 },
  aviator:   { label: "Aviator",   n: 2.6, ratio: 0.86, taper: -0.05, drop: 0.22, flatTop: 0.5 },
  clubmaster:{ label: "Clubmaster", n: 3.4, ratio: 0.7, taper: 0.14, lift: 0.04 },
  hexagon:   { label: "Hexagon",   polygon: 6, rotation: 0, ratio: 0.86 },
  geometric: { label: "Geometric", polygon: 8, rotation: Math.PI / 8, ratio: 0.84 },
};

export const SHAPE_IDS = Object.keys(SHAPES);

const cache = new Map();

/** Unit-box outline for a shape id (cached). */
export function lensOutline(shapeId, count = 96) {
  const key = shapeId + ":" + count;
  if (cache.has(key)) return cache.get(key);
  const sh = SHAPES[shapeId] ?? SHAPES.rectangle;
  let pts = sh.polygon ? softPolygon(sh.polygon, sh.rotation ?? 0, count) : superellipse(sh.n, count);

  pts = pts.map(([x, y]) => {
    if (sh.flatTop && y > 0) y = 0.5 * (y * 2) ** (1 - sh.flatTop * 0.7); // pushes the top edge outwards = flatter
    if (sh.taper && y < 0) x *= 1 - sh.taper * (-y * 2);
    if (sh.lift && y > 0 && x > 0) y += sh.lift * (x * 2) ** 2 * (y * 2) * 0.5;
    if (sh.drop && y < 0) y *= 1 + sh.drop * Math.max(0, 0.5 - x);
    return [x, y];
  });

  // Fit back into the unit box so lens width/height stay exact
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  pts = pts.map(([x, y]) => [(x - minX) / (maxX - minX) - 0.5, (y - minY) / (maxY - minY) - 0.5]);
  cache.set(key, pts);
  return pts;
}

/**
 * The upper part of an outline as one continuous run of points, ordered from the
 * outer side to the inner side. Used for half-rims and browline bars.
 */
export function topArc(pts, cutoff = -0.05) {
  const n = pts.length;
  let top = 0;
  for (let i = 1; i < n; i++) if (pts[i][1] > pts[top][1]) top = i;
  let a = top, b = top;
  while (a - 1 > top - n && pts[(a - 1 + n) % n][1] >= cutoff) a--;
  while (b + 1 < top + n && pts[(b + 1) % n][1] >= cutoff) b++;
  const out = [];
  for (let i = a; i <= b; i++) out.push(pts[((i % n) + n) % n]);
  return out;
}

const outlineCache = new WeakMap();

/**
 * The lens outline for a model: its own measured outline (model.outline, from the front photo) when it has one,
 * otherwise the outline of its shape. Same unit box and orientation as lensOutline().
 */
export function modelOutline(model, count = 96) {
  const own = model?.outline;
  if (!Array.isArray(own) || own.length < 12) return lensOutline(model?.shape, count);
  let byCount = outlineCache.get(own);
  if (!byCount) outlineCache.set(own, (byCount = new Map()));
  if (!byCount.has(count)) byCount.set(count, resample(own, count));
  return byCount.get(count);
}

/** Default lens height/width ratio for a shape. */
export const shapeRatio = (shapeId) => (SHAPES[shapeId] ?? SHAPES.rectangle).ratio;
