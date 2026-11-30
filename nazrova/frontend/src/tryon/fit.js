// Turns MediaPipe's 478 face landmarks into a "pose" for the glasses:
// where the bridge sits, how wide the frame should be, and how the head is tilted/turned.

// MediaPipe Face Mesh landmark indices
const IDX = {
  rEyeOut: 33, rEyeIn: 133, lEyeOut: 263, lEyeIn: 362,
  bridge: 168, noseTip: 1,
  faceR: 234, faceL: 454, // face edges at temple/cheekbone height
  top: 10, chin: 152,
  jawR: 172, jawL: 397,
  foreR: 103, foreL: 332,
};

function point(lm, i, W, H, mirror) {
  const p = lm[i];
  // z is roughly on the same scale as x (normalised by image width)
  return { x: (mirror ? 1 - p.x : p.x) * W, y: p.y * H, z: p.z * W };
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a) => mul(a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Orthonormal head axes from the left→right direction (3D, so it carries tilt and turn).
 * Y is kept in the picture plane: MediaPipe's forehead/chin depth leans 15-20° even on a
 * straight face, so using it for nodding tips the glasses and drops the temple arms.
 * Z points into the head.
 */
function basis(xRough) {
  const X = norm(xRough);
  const Y = norm({ x: -X.y, y: X.x, z: 0 });
  return { X, Y, Z: cross(X, Y) };
}

/**
 * Head pose for placing the glasses.
 * The frame is drawn in a head-fixed coordinate system (X across the face, Y down the face,
 * Z into the head), so tilt, turn and nodding are all followed, not just tilt.
 *
 * @param lm      landmarks (normalised 0..1)
 * @param W,H     canvas size in px
 * @param mirror  true when the picture is shown mirrored (selfie view)
 */
export function computePose(lm, W, H, mirror) {
  const P = (i) => point(lm, i, W, H, mirror);

  // In the un-mirrored image the person's right eye (33) is on the image's left.
  // After mirroring the sides swap, so pick indices so that "a" is always image-left.
  const eyeA = mid(P(mirror ? IDX.lEyeOut : IDX.rEyeOut), P(mirror ? IDX.lEyeIn : IDX.rEyeIn));
  const eyeB = mid(P(mirror ? IDX.rEyeOut : IDX.lEyeOut), P(mirror ? IDX.rEyeIn : IDX.lEyeIn));
  const edgeA = P(mirror ? IDX.faceL : IDX.faceR);
  const edgeB = P(mirror ? IDX.faceR : IDX.faceL);
  const bridge = P(IDX.bridge);

  // Head axes: X from the face edges + eye line (eyes are steadier)
  const { X, Y, Z } = basis(add(norm(sub(edgeB, edgeA)), norm(sub(eyeB, eyeA))));

  const faceWidth3d = Math.hypot(edgeB.x - edgeA.x, edgeB.y - edgeA.y, edgeB.z - edgeA.z);

  // Origin: centre of the eye line, pushed forward to the depth of the nose bridge
  // (the front of the glasses sits there, a little in front of the eyes).
  const eyeMid = mid(eyeA, eyeB);
  const forward = Math.min(0, dot(sub(bridge, eyeMid), Z)); // negative = towards camera
  const origin = add(eyeMid, mul(Z, forward));

  // Ear anchors in head coordinates: how far behind the front plane the ears are
  const earDepth = (e) => Math.max(0.35 * faceWidth3d, Math.min(0.9 * faceWidth3d, dot(sub(e, origin), Z)));

  return {
    x: origin.x, y: origin.y,
    width: faceWidth3d,
    X, Y, Z,
    roll: Math.atan2(X.y, X.x),
    yaw: Math.asin(Math.max(-1, Math.min(1, X.z))),
    eyeDist: dist2(eyeA, eyeB),
    earDepthA: earDepth(edgeA), earDepthB: earDepth(edgeB),
    nearSide: edgeA.z < edgeB.z ? "a" : "b",
  };
}

/**
 * Smoothing so the frame doesn't jitter. Adaptive: almost no smoothing when the head
 * moves fast (no lag), strong smoothing when it is still (no jitter).
 */
export class PoseSmoother {
  constructor(slow = 0.25, fast = 0.85) { this.slow = slow; this.fast = fast; this.s = null; }
  reset() { this.s = null; }
  push(p) {
    const s = this.s;
    const move = s ? Math.hypot(p.x - s.x, p.y - s.y) / p.width : Infinity;
    // Big jump (new face / re-detection): snap instead of sliding across the screen
    if (!s || move > 0.5) {
      this.s = { ...p };
      return this.s;
    }
    const a = Math.min(this.fast, this.slow + move * 6);
    const lerp = (u, v) => u + (v - u) * a;
    const lerpV = (u, v) => ({ x: lerp(u.x, v.x), y: lerp(u.y, v.y), z: lerp(u.z, v.z) });
    const { X, Y, Z } = basis(lerpV(s.X, p.X));
    this.s = {
      ...p,
      x: lerp(s.x, p.x), y: lerp(s.y, p.y),
      width: lerp(s.width, p.width),
      earDepthA: lerp(s.earDepthA, p.earDepthA), earDepthB: lerp(s.earDepthB, p.earDepthB),
      X, Y, Z,
      roll: Math.atan2(X.y, X.x),
      yaw: Math.asin(Math.max(-1, Math.min(1, X.z))),
    };
    return this.s;
  }
}

/** Rough face-shape measurements from one frame. */
export function faceRatios(lm, W, H) {
  // Convert to pixels first: x and y are normalised by different sides of the image
  const d = (i, j) => Math.hypot((lm[i].x - lm[j].x) * W, (lm[i].y - lm[j].y) * H);
  return {
    lengthToWidth: d(IDX.top, IDX.chin) / d(IDX.faceR, IDX.faceL),
    jawToWidth: d(IDX.jawR, IDX.jawL) / d(IDX.faceR, IDX.faceL),
    foreheadToJaw: d(IDX.foreR, IDX.foreL) / d(IDX.jawR, IDX.jawL),
  };
}

/** Classify using averaged ratios. The thresholds are approximate. */
export function classifyFace(r) {
  if (r.lengthToWidth >= 1.4) return "long";
  if (r.jawToWidth >= 0.84 && r.lengthToWidth < 1.25) return "square";
  if (r.lengthToWidth < 1.18) return "round";
  if (r.foreheadToJaw >= 1.12) return "heart";
  return "oval";
}

/** Averages ratios over many frames (live mode) for a steadier answer. */
export class FaceShapeEstimator {
  constructor(n = 45) { this.n = n; this.list = []; }
  reset() { this.list = []; }
  push(lm, W, H) {
    this.list.push(faceRatios(lm, W, H));
    if (this.list.length > this.n) this.list.shift();
  }
  get ready() { return this.list.length >= 10; }
  result() {
    if (!this.list.length) return null;
    const avg = (k) => this.list.reduce((s, r) => s + r[k], 0) / this.list.length;
    return classifyFace({ lengthToWidth: avg("lengthToWidth"), jawToWidth: avg("jawToWidth"), foreheadToJaw: avg("foreheadToJaw") });
  }
}
