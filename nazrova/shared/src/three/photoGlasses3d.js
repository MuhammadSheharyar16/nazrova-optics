// 3D glasses made from real product photos: the front photo becomes the front of the frame
// (stacked a few times for thickness, with a gentle face-form curve) and the side photo becomes
// the two temple arms, which fold at the hinges just like the drawn 3D frames.
// Same interface as buildGlasses(): returns a THREE.Group with userData.setFold / dispose / size.

import * as THREE from "three";
import { TINTS } from "../frame2d.js";
import { photoTune } from "../photoFrame.js";

const LAYERS = 14; // copies of the front photo, stacked for thickness

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A plane bent back at the sides (face-form wrap). */
function curvedPlane(w, h, wrap) {
  const geo = new THREE.PlaneGeometry(w, h, 40, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2);
    pos.setZ(i, -u * u * wrap);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * @param prepared  result of preparePhotoFrame()
 * @param opts      { width = 1.4, tint, templeRatio (temple length / frame width, default 145/140), tune (photos.tune) }
 */
export function buildPhotoGlasses(prepared, opts = {}) {
  const { front, side } = prepared;
  const tune = photoTune(opts.tune);
  const W = opts.width ?? 1.4;
  const H = W * front.aspect;
  const wrap = W * tune.wrap;
  const depth = W * tune.thickness;
  const deg = Math.PI / 180;
  const root = new THREE.Group();
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);

  // front: several copies, darker towards the back, so it looks solid when turned
  const frontTex = keep(texture(front.canvas));
  const frontGeo = keep(curvedPlane(W, H, wrap));
  for (let i = 0; i < LAYERS; i++) {
    const shade = 1 - 0.45 * (i / (LAYERS - 1));
    const mat = keep(new THREE.MeshStandardMaterial({
      map: frontTex, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 0.38, metalness: 0.05, color: new THREE.Color(shade, shade, shade),
    }));
    const mesh = new THREE.Mesh(frontGeo, mat);
    mesh.position.z = -(i / (LAYERS - 1)) * depth;
    root.add(mesh);
  }

  // lenses: the openings found in the photo, filled with the chosen tint
  if (front.lensMask) {
    const t = (TINTS[opts.tint] ?? TINTS.clear).three;
    const lensMat = keep(new THREE.MeshPhysicalMaterial({
      color: t.color, transparent: true, opacity: t.opacity, alphaMap: keep(new THREE.CanvasTexture(front.lensMask)),
      roughness: 0.04, metalness: t.mirror ? 0.7 : 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false,
    }));
    const lens = new THREE.Mesh(frontGeo, lensMat);
    lens.position.z = -depth * 0.5;
    lens.renderOrder = 2;
    root.add(lens);
  }

  // temples, pivoting at the hinges
  const hingeY = H / 2 - front.hinge * H + tune.hinge * H;
  const hingeZ = -wrap - depth * 0.5;
  const temples = [];
  if (side) {
    const L = W * (tune.templeLength || opts.templeRatio || 145 / 140);
    const Hs = L * side.aspect;
    const sideTex = keep(texture(side.canvas));
    const sideMat = keep(new THREE.MeshStandardMaterial({ map: sideTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.4 }));
    for (const s of [-1, 1]) {
      const geo = keep(new THREE.PlaneGeometry(L, Hs));
      // turned to face outwards; the image end that is the frame front must sit at the hinge
      // (right arm: image left = front; left arm: image right = front), so flip the picture when needed
      const frontAtLeft = side.facing !== "right";
      if (frontAtLeft !== (s === 1)) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      const arm = new THREE.Mesh(geo, sideMat);
      arm.rotation.y = s * (Math.PI / 2);
      arm.position.set(s * 0.004, side.temple * Hs - Hs / 2, -L / 2);
      // pivot (fold + spread) → tilt (up/down) → arm
      const tilt = new THREE.Group();
      tilt.rotation.x = tune.tilt * deg;
      tilt.add(arm);
      const pivot = new THREE.Group();
      pivot.position.set((s * W) / 2 - s * W * tune.inset, hingeY, hingeZ - (s === 1 ? 0 : W * 0.012));
      pivot.add(tilt);
      pivot.userData.side = s;
      root.add(pivot);
      temples.push(pivot);
    }
  } else {
    // no side photo yet: simple drawn temples in the frame's colour, so the 3D still has arms that fold
    const L = W * (tune.templeLength || opts.templeRatio || 145 / 140);
    const mat = keep(new THREE.MeshStandardMaterial({ color: front.hingeColor ?? "#1e1028", roughness: 0.35, metalness: 0.3 }));
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -L * 0.45),
        new THREE.Vector3(0, -L * 0.02, -L * 0.82),
        new THREE.Vector3(0, -L * 0.13, -L),
      ]);
      const arm = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 48, W * 0.011, 10, false)), mat);
      arm.scale.set(0.7, 1.5, 1);
      const tilt = new THREE.Group();
      tilt.rotation.x = tune.tilt * deg;
      tilt.add(arm);
      const pivot = new THREE.Group();
      pivot.position.set((s * W) / 2 - s * W * tune.inset, hingeY, hingeZ - (s === 1 ? 0 : W * 0.012));
      pivot.add(tilt);
      pivot.userData.side = s;
      root.add(pivot);
      temples.push(pivot);
    }
  }

  root.userData.setFold = (f) => {
    const spread = tune.spread * deg;
    for (const p of temples) p.rotation.y = p.userData.side * (f * (Math.PI / 2 - 0.1) - (1 - f) * spread);
  };
  root.userData.dispose = () => disposables.forEach((x) => x.dispose());
  root.userData.size = { width: W, lensHeight: H, hingeY };
  return root;
}
