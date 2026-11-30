// 2D (Canvas) drawing of a frame. Used for product-card thumbnails, the admin list
// and the AI try-on overlay. The 3D version lives in ./three/glasses3d.js.
//
// Local box: origin at the centre of the eye line, total frame width W,
// x to the right, y DOWN (canvas convention).

import { modelOutline, shapeRatio, topArc } from "./lensShapes.js";

// `kind`: "clear" lenses for everyday/computer use, "sun" for sunglasses. `swatch` is the picker dot colour.
export const TINTS = {
  clear:    { label: "Clear",         kind: "clear", swatch: "#f4f6f8", fill: "rgba(255,255,255,0.06)", three: { color: "#ffffff", opacity: 0.12 } },
  bluecut:  { label: "Blue-cut",      kind: "clear", swatch: "#9fc4ff", fill: "rgba(140,185,255,0.22)", three: { color: "#a9caff", opacity: 0.26 } },
  photochromic: { label: "Photochromic (outdoors)", kind: "clear", swatch: "#6b6560", fill: "rgba(70,64,60,0.42)", three: { color: "#4a4440", opacity: 0.55 } },
  nightdrive: { label: "Night-drive yellow", kind: "clear", swatch: "#f2cd4a", fill: "rgba(242,200,60,0.3)", three: { color: "#f2c83c", opacity: 0.38 } },
  grey:     { label: "Sun grey",      kind: "sun", swatch: "#1b1d22", fill: "rgba(20,22,28,0.62)",    three: { color: "#1b1d22", opacity: 0.78 } },
  brown:    { label: "Sun brown",     kind: "sun", swatch: "#5c3414", fill: "rgba(92,52,20,0.58)",    three: { color: "#5c3414", opacity: 0.74 } },
  green:    { label: "G-15 green",    kind: "sun", swatch: "#2a3f2b", fill: "rgba(38,62,40,0.6)",     three: { color: "#2a3f2b", opacity: 0.76 } },
  rose:     { label: "Rose",          kind: "sun", swatch: "#d6788c", fill: "rgba(214,120,140,0.42)", three: { color: "#d6788c", opacity: 0.5 } },
  mirror:   { label: "Violet mirror", kind: "sun", swatch: "#5a3ca0", fill: "rgba(90,60,160,0.6)",    three: { color: "#5a3ca0", opacity: 0.8, mirror: true } },
};

/** Fill in defaults so every model has the full set of fields. */
export function normalizeModel(m = {}) {
  const shape = m.shape ?? "rectangle";
  return {
    shape,
    material: m.material ?? "acetate",
    rim: m.rim ?? "full",
    lensWidth: m.lensWidth ?? 0.4,
    bridge: m.bridge ?? 0.12,
    ratio: m.ratio ?? shapeRatio(shape),
    rimThickness: m.rimThickness ?? (m.material === "metal" ? 0.014 : 0.036),
    tint: m.tint ?? "clear",
    brow: m.brow ?? shape === "clubmaster",
    doubleBridge: m.doubleBridge ?? shape === "aviator",
    outline: Array.isArray(m.outline) && m.outline.length >= 12 ? m.outline : null, // measured from the front photo
  };
}

/** Lens sizes in pixels for a frame of total width W. */
export function geometry(model, W) {
  const m = normalizeModel(model);
  const lw = W * m.lensWidth;
  const lh = lw * m.ratio;
  const c = (W * m.bridge) / 2 + lw / 2; // lens centre distance from the middle
  return { m, lw, lh, c, t: Math.max(1, W * m.rimThickness), hingeY: -lh * 0.3 };
}

let tortoiseCanvas = null;
function tortoise(ctx) {
  if (!tortoiseCanvas && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "#4a2a12";
    g.fillRect(0, 0, 64, 64);
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = ["#8a5a22", "#2a160a", "#b07a33", "#5e3816"][i % 4];
      g.globalAlpha = 0.55 + rnd() * 0.4;
      g.beginPath();
      g.ellipse(rnd() * 64, rnd() * 64, 3 + rnd() * 9, 2 + rnd() * 5, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    tortoiseCanvas = c;
  }
  return tortoiseCanvas ? ctx.createPattern(tortoiseCanvas, "repeat") : "#4a2a12";
}

/** Canvas paint for a colour value ("#hex", "tortoise" or "crystal"). */
export function paintFor(ctx, color) {
  if (color === "tortoise") return tortoise(ctx);
  if (color === "crystal") return "rgba(225,232,240,0.65)";
  return color || "#1E1028";
}

/** Trace one lens outline. s = -1 left lens, +1 right lens. part: "all" | "top". */
function lensPath(ctx, g, s, part = "all") {
  const pts = modelOutline(g.m);
  const P = ([x, y]) => [s * (g.c + x * g.lw), -y * g.lh];
  if (part === "top") {
    // the upper part as one continuous run
    topArc(pts).forEach((p, i) => (i ? ctx.lineTo(...P(p)) : ctx.moveTo(...P(p))));
    return;
  }
  pts.forEach((p, i) => (i ? ctx.lineTo(...P(p)) : ctx.moveTo(...P(p))));
  ctx.closePath();
}

/** Point on the outer edge of the lens at height y (local px), used for the hinges. */
function outerX(g) {
  return g.c + g.lw / 2;
}

/**
 * Draw the frame at the current canvas transform.
 * opts: { tint, shadow (default true), gloss (default true) }
 */
export function drawFrame2D(ctx, model, color, W, opts = {}) {
  const g = geometry(model, W);
  const m = g.m;
  const rim = paintFor(ctx, color);
  const tint = (TINTS[opts.tint ?? m.tint] ?? TINTS.clear).fill;
  const metal = m.material === "metal";
  const rimColor = m.brow ? paintFor(ctx, "#c9a54c") : rim;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. lenses: tint + soft reflection
  for (const s of [-1, 1]) {
    ctx.beginPath();
    lensPath(ctx, g, s);
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const gr = ctx.createLinearGradient(s * g.c - g.lw / 2, -g.lh / 2, s * g.c + g.lw * 0.1, g.lh * 0.2);
    gr.addColorStop(0, "rgba(255,255,255,0.3)");
    gr.addColorStop(0.45, "rgba(255,255,255,0.06)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(s * g.c - g.lw, -g.lh, g.lw * 2, g.lh * 2);
    ctx.restore();
  }

  const rimPath = () => {
    ctx.beginPath();
    for (const s of [-1, 1]) lensPath(ctx, g, s, m.rim === "half" ? "top" : "all");
  };

  // 2. soft shadow on the face
  if (opts.shadow !== false && m.rim !== "rimless") {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = W * 0.025;
    ctx.shadowOffsetY = W * 0.014;
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.lineWidth = g.t;
    rimPath();
    ctx.stroke();
    ctx.restore();
  }

  // 3. rims
  if (m.rim === "rimless") {
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = Math.max(0.8, W * 0.004);
    rimPath();
    ctx.stroke();
  } else {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = m.rim === "half" ? g.t * 1.3 : g.t;
    rimPath();
    ctx.stroke();
  }

  // 4. bridge + end pieces
  ctx.strokeStyle = metal || m.brow ? rimColor : rim;
  ctx.lineWidth = Math.max(1, metal ? g.t * 1.1 : g.t * 0.85);
  const inner = g.c - g.lw / 2;
  const by = -g.lh * (m.shape === "aviator" ? 0.24 : 0.26);
  ctx.beginPath();
  ctx.moveTo(-inner - g.t * 0.3, by);
  ctx.quadraticCurveTo(0, by - g.lh * 0.3, inner + g.t * 0.3, by);
  if (m.doubleBridge) {
    ctx.moveTo(-inner - g.lw * 0.05, -g.lh * 0.45);
    ctx.lineTo(inner + g.lw * 0.05, -g.lh * 0.45);
  }
  const hy = hingeY(model, W);
  for (const s of [-1, 1]) {
    ctx.moveTo(s * (outerX(g) - g.t), hy);
    ctx.lineTo((s * W) / 2, hy);
  }
  ctx.stroke();

  // 5. browline bar
  if (m.brow) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = W * 0.038;
    ctx.beginPath();
    for (const s of [-1, 1]) lensPath(ctx, g, s, "top");
    ctx.stroke();
  }

  // 6. gloss highlight
  if (opts.gloss !== false && m.rim !== "rimless") {
    ctx.save();
    ctx.translate(0, -g.t * 0.22);
    ctx.strokeStyle = metal ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.22)";
    ctx.lineWidth = Math.max(0.6, g.t * 0.28);
    ctx.beginPath();
    for (const s of [-1, 1]) lensPath(ctx, g, s, "top");
    ctx.stroke();
    ctx.restore();
  }

  // 7. nose pads on metal frames
  if (metal) {
    ctx.fillStyle = "rgba(240,245,250,0.5)";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * (inner + g.lw * 0.06), g.lh * 0.12, W * 0.012, W * 0.022, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Height of the hinge (where the temple arm starts), local px, y down. */
export function hingeY(model, W) {
  const g = geometry(model, W);
  const pts = modelOutline(g.m);
  // highest point on the outer quarter of the lens, a little below the top
  const outer = pts.filter(([x]) => x > 0.3);
  const top = Math.max(...outer.map(([, y]) => y));
  return -g.lh * Math.max(0.15, top - 0.12);
}

/** Temple arm in screen space, tapering from hinge to ear. */
export function drawTemple2D(ctx, from, to, model, color, W, alpha = 1) {
  const m = normalizeModel(model);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  if (len < 2) return;
  const nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
  const w0 = Math.max(1.5, W * (m.material === "metal" ? 0.014 : 0.034)) / 2;
  const w1 = w0 * 0.6;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = m.brow ? paintFor(ctx, "#c9a54c") : paintFor(ctx, color);
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = W * 0.02;
  ctx.beginPath();
  ctx.moveTo(from.x + nx * w0, from.y + ny * w0);
  ctx.lineTo(to.x + nx * w1, to.y + ny * w1);
  ctx.arc(to.x, to.y, w1, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(from.x - nx * w0, from.y - ny * w0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Draw a centred thumbnail into a <canvas> element (crisp on high-DPI screens). */
export function drawThumb(canvas, model, color, opts = {}) {
  const dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
  const w = canvas.clientWidth || 160, h = canvas.clientHeight || 80;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const g = geometry(model, 1);
  // fit both width and height
  const W = Math.min(w * (opts.fill ?? 0.86), (h * 0.8) / Math.max(0.2, g.lh * 1.25));
  ctx.translate(w / 2, h / 2 + W * g.lh * 0.05);
  drawFrame2D(ctx, model, color, W, { shadow: false, ...opts });
}
