// Procedural 3D glasses (three.js), built from the same lens outlines as the 2D drawings,
// so every product in the catalogue has a real 3D model without any model files.
//
// Scene convention: the front of the frame lies in the XY plane facing +Z (towards the
// camera), y is up, the temples point back along -Z. Total frame width = `width`.

import * as THREE from "three";
import { lensOutline, topArc } from "../lensShapes.js";
import { normalizeModel, hingeY, TINTS } from "../frame2d.js";

const WRAP = 0.07; // radians each lens is turned back (face-form wrap)

let tortoiseTex = null;
function tortoiseTexture() {
  if (tortoiseTex || typeof document === "undefined") return tortoiseTex;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#3f220e";
  g.fillRect(0, 0, 256, 256);
  let seed = 11;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = ["#8a5a22", "#22120a", "#b07a33", "#5e3816", "#c48a3e"][i % 5];
    g.globalAlpha = 0.4 + rnd() * 0.5;
    g.beginPath();
    g.ellipse(rnd() * 256, rnd() * 256, 6 + rnd() * 26, 4 + rnd() * 12, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  tortoiseTex = new THREE.CanvasTexture(c);
  tortoiseTex.wrapS = tortoiseTex.wrapT = THREE.RepeatWrapping;
  tortoiseTex.repeat.set(6, 6);
  tortoiseTex.colorSpace = THREE.SRGBColorSpace;
  return tortoiseTex;
}

/** Material for the frame body. */
export function frameMaterial(color, material) {
  if (material === "metal") {
    return new THREE.MeshStandardMaterial({
      color: color === "tortoise" ? "#8a5a22" : color === "crystal" ? "#d9dde3" : color,
      metalness: 1, roughness: 0.22,
    });
  }
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  if (color === "tortoise") {
    m.map = tortoiseTexture();
    m.color.set("#ffffff");
  } else if (color === "crystal") {
    m.color.set("#e8eef5");
    m.transparent = true;
    m.opacity = 0.55;
    m.roughness = 0.08;
  } else {
    m.color.set(color);
  }
  return m;
}

function lensMaterial(tintId) {
  const t = (TINTS[tintId] ?? TINTS.clear).three;
  return new THREE.MeshPhysicalMaterial({
    color: t.color, transparent: true, opacity: t.opacity,
    roughness: 0.04, metalness: t.mirror ? 0.7 : 0, clearcoat: 1,
    side: THREE.DoubleSide, depthWrite: false,
  });
}

/** Outward offset of a closed (counter-clockwise) outline by distance d. */
function offset(pts, d) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b[0] - a[0], ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    return [p[0] + (ty / len) * d, p[1] - (tx / len) * d];
  });
}

const toShape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const tube = (points3, radius, closed, mat, segs = 96) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points3, closed), segs, radius, 10, closed), mat);

/**
 * Build a glasses model.
 * @param model   product 3D model fields (shape, material, rim, lensWidth, ...)
 * @param color   "#hex", "tortoise" or "crystal"
 * @param opts    { width = 1.4, tint, templeLength }
 * @returns THREE.Group with userData.setFold(0..1) and userData.dispose()
 */
export function buildGlasses(model, color = "#1E1028", opts = {}) {
  const m = normalizeModel(model);
  const W = opts.width ?? 1.4;
  const lw = W * m.lensWidth, lh = lw * m.ratio;
  const c = (W * m.bridge) / 2 + lw / 2;
  const t = W * m.rimThickness;
  const depth = m.material === "metal" ? t * 1.2 : W * 0.03;
  const hy = -hingeY(m, W); // y up
  const unit = lensOutline(m.shape, 128);

  const root = new THREE.Group();
  const body = frameMaterial(color, m.material);
  const gold = m.brow ? frameMaterial("#c9a54c", "metal") : null;
  const lensMat = lensMaterial(opts.tint ?? m.tint);
  const temples = [];

  for (const s of [-1, 1]) {
    // lens outline in real units, centred on the lens (x flipped for the left lens)
    const local = unit.map(([x, y]) => [x * lw, y * lh]);
    const flip = (pts) => pts.map(([x, y]) => [s * x, y]);

    const lensGroup = new THREE.Group();
    lensGroup.position.set(s * c, 0, 0);
    lensGroup.rotation.y = s * WRAP;
    root.add(lensGroup);

    // lens with a slight base curve
    const lensGeo = new THREE.ShapeGeometry(toShape(flip(local)), 1);
    const pos = lensGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      pos.setZ(i, -((x * x + y * y) / (lw * lw)) * lw * 0.12);
    }
    lensGeo.computeVertexNormals();
    lensGroup.add(new THREE.Mesh(lensGeo, lensMat));

    const rimMat = m.brow ? gold : body;
    if (m.rim === "full" && m.material !== "metal") {
      // acetate: a solid extruded ring
      const shape = toShape(flip(offset(local, t)));
      shape.holes.push(new THREE.Path(flip(local).map(([x, y]) => new THREE.Vector2(x, y))));
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: t * 0.18, bevelSegments: 3, curveSegments: 1,
      });
      geo.translate(0, 0, -depth / 2);
      lensGroup.add(new THREE.Mesh(geo, rimMat));
    } else if (m.rim === "full") {
      // metal: a round wire around the lens
      const wire = flip(offset(local, t * 0.4)).map(([x, y]) => new THREE.Vector3(x, y, 0));
      lensGroup.add(tube(wire, t * 0.55, true, rimMat, 160));
    } else if (m.rim === "half") {
      const arc = flip(topArc(offset(local, t * 0.4).map(([x, y]) => [x / lw, y / lh]))
        .map(([x, y]) => [x * lw, y * lh]));
      lensGroup.add(tube(arc.map(([x, y]) => new THREE.Vector3(x, y, 0)), t * 0.7, false, rimMat));
    } else {
      // rimless: a thin bright edge so the lens reads
      const edge = flip(local).map(([x, y]) => new THREE.Vector3(x, y, 0));
      lensGroup.add(tube(edge, W * 0.0025, true, new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.6 }), 160));
    }

    if (m.brow) {
      const arc = flip(topArc(unit)).map(([x, y]) => new THREE.Vector3(x * lw, y * lh + t * 0.6, depth * 0.3));
      lensGroup.add(tube(arc, W * 0.022, false, body));
    }

    // end piece from the outer lens edge to the hinge
    const outer = c + lw / 2;
    const hz = -Math.sin(WRAP) * (lw / 2);
    const endLen = Math.max(W / 2 - outer + t, t * 1.5);
    const endPiece = new THREE.Mesh(
      new THREE.BoxGeometry(endLen, m.material === "metal" ? t * 1.6 : t * 2.2, depth * 1.1),
      m.brow ? body : body
    );
    endPiece.position.set(s * (W / 2 - endLen / 2 + t * 0.4), hy, hz);
    root.add(endPiece);

    // temple arm, pivoting at the hinge so it can fold
    const L = opts.templeLength ?? W * 1.0;
    const pivot = new THREE.Group();
    pivot.position.set((s * W) / 2, hy, hz);
    const r = m.material === "metal" ? W * 0.008 : W * 0.014;
    const path = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(s * W * 0.01, 0, -L * 0.45),
      new THREE.Vector3(s * W * 0.012, -L * 0.02, -L * 0.82),
      new THREE.Vector3(s * W * 0.005, -L * 0.13, -L * 1.0),
    ];
    const arm = tube(path, r, false, m.brow ? body : body, 48);
    if (m.material !== "metal") arm.scale.set(0.7, 1.5, 1); // flatter acetate arm
    pivot.add(arm);
    // tip sleeve
    const tip = tube(path.slice(2), r * 1.35, false, frameMaterial(m.material === "metal" ? "#1E1028" : color, "acetate"), 16);
    if (m.material !== "metal") tip.scale.set(0.7, 1.5, 1);
    pivot.add(tip);
    pivot.userData.side = s;
    root.add(pivot);
    temples.push(pivot);
  }

  // bridge
  const inner = c - lw / 2;
  const by = lh * (m.shape === "aviator" ? 0.24 : 0.26);
  const bridgeMat = m.brow ? gold : body;
  root.add(tube([
    new THREE.Vector3(-inner - t * 0.3, by, 0),
    new THREE.Vector3(0, by + lh * 0.14, depth * 0.4),
    new THREE.Vector3(inner + t * 0.3, by, 0),
  ], m.material === "metal" ? t * 0.55 : t * 0.75, false, bridgeMat, 24));
  if (m.doubleBridge) {
    root.add(tube([
      new THREE.Vector3(-inner - lw * 0.08, lh * 0.45, 0),
      new THREE.Vector3(0, lh * 0.47, depth * 0.2),
      new THREE.Vector3(inner + lw * 0.08, lh * 0.45, 0),
    ], t * 0.5, false, bridgeMat, 24));
  }

  // nose pads (metal / rimless / half-rim frames)
  if (m.material === "metal" || m.rim !== "full") {
    const pad = new THREE.MeshPhysicalMaterial({ color: "#f4f6f8", transparent: true, opacity: 0.6, roughness: 0.2 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(W * 0.022, 16, 12), pad);
      p.scale.set(0.45, 1, 0.6);
      p.position.set(s * (inner + lw * 0.05), -lh * 0.12, -W * 0.04);
      p.rotation.z = -s * 0.3;
      root.add(p);
    }
  }

  root.userData.setFold = (f) => {
    for (const p of temples) p.rotation.y = p.userData.side * f * (Math.PI / 2 - 0.12);
  };
  root.userData.dispose = () => {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  };
  root.userData.size = { width: W, lensHeight: lh, hingeY: hy };
  return root;
}
