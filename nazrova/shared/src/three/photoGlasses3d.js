// 3D glasses made from real product photos: the front photo becomes the front of the frame
// (stacked a few times for thickness, with a gentle face-form curve) and the side photo becomes
// the two temple arms, which fold at the hinges just like the drawn 3D frames.
// Same interface as buildGlasses(): returns a THREE.Group with userData.setFold / dispose / size.

import * as THREE from "three";
import { TINTS } from "../frame2d.js";
import { adjustColours, calibratedTempleLength, photoTune } from "../photoFrame.js";

const LAYERS = 14; // copies of the front photo, stacked for thickness

/** The photo with the tuning's colour settings applied. */
const adjusted = (canvas, tune) => adjustColours(canvas, tune);

/**
 * Material for a photo layer. `photoLight` mixes in the photo's own colours (emissive) so the 3D looks like the
 * photo instead of being re-lit; `finish` goes from matte plastic to shiny metal.
 */
function photoMaterial(tex, tune, shade = 1) {
  const pl = tune.photoLight;
  return new THREE.MeshStandardMaterial({
    map: tex, alphaTest: 0.45, side: THREE.DoubleSide,
    color: new THREE.Color().setScalar(shade * (1 - 0.65 * pl)),
    emissive: new THREE.Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: shade * 0.75 * pl,
    roughness: 0.6 - 0.45 * tune.finish, metalness: 0.6 * tune.finish,
  });
}

function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A plane bent back at the sides (face-form wrap), optionally bulging forward in the middle of each lens. */
function curvedPlane(w, h, wrap, bulge = 0) {
  const geo = new THREE.PlaneGeometry(w, h, 40, bulge ? 16 : 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / (w / 2), v = pos.getY(i) / (h / 2);
    // each lens is centred at about ±0.5 of the half width
    const lu = (Math.abs(u) - 0.5) / 0.5;
    pos.setZ(i, -u * u * wrap + bulge * Math.max(0, 1 - lu * lu) * Math.max(0, 1 - v * v));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * @param prepared  result of preparePhotoFrame()
 * @param opts      { width = 1.4, tint, size (product size in mm, for the temple length), templeRatio, tune (photos.tune) }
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

  // the front (frame + lenses) tilts as one piece around the hinge line (pantoscopic tilt)
  const frontGroup = new THREE.Group();
  root.add(frontGroup);

  // front: several copies, darker towards the back, so it looks solid when turned
  const frontTex = keep(texture(adjusted(front.canvas, tune)));
  const frontGeo = keep(curvedPlane(W, H, wrap));
  for (let i = 0; i < LAYERS; i++) {
    const mesh = new THREE.Mesh(frontGeo, keep(photoMaterial(frontTex, tune, 1 - 0.45 * (i / (LAYERS - 1)))));
    mesh.position.z = -(i / (LAYERS - 1)) * depth;
    frontGroup.add(mesh);
  }

  // lenses: the openings found in the photo, filled with the chosen tint
  if (front.lensMask) {
    const t = (TINTS[opts.tint] ?? TINTS.clear).three;
    const lensMat = keep(new THREE.MeshPhysicalMaterial({
      color: t.color, transparent: true, opacity: t.opacity, alphaMap: keep(new THREE.CanvasTexture(front.lensMask)),
      roughness: 0.04, metalness: t.mirror ? 0.7 : 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false,
    }));
    const lens = new THREE.Mesh(keep(curvedPlane(W, H, wrap, W * tune.lensBulge)), lensMat);
    lens.position.z = -W * tune.lensDepth;
    lens.renderOrder = 2;
    frontGroup.add(lens);
  }

  // temples, pivoting at the hinges
  const hingeY = H / 2 - front.hinge * H + tune.hinge * H;
  const hingeZ = -wrap - depth * 0.5;
  // front tilt: turn the front around the hinge line
  frontGroup.position.set(0, hingeY, hingeZ);
  frontGroup.rotation.x = -tune.panto * deg;
  for (const child of frontGroup.children) child.position.add(new THREE.Vector3(0, -hingeY, -hingeZ));
  const temples = [];
  const OVERLAP = W * 0.012; // temples start a little inside the front so the joint is closed
  const jointAt = (s) => {
    const edge = s === 1 ? (front.hingeR ?? 1) * 2 - 1 : 1 - (front.hingeL ?? 0) * 2; // 0..1 from the middle
    return new THREE.Vector3(s * (edge * W / 2 - W * tune.inset), hingeY, -edge * edge * wrap - depth * 0.5 + W * tune.joint);
  };
  const L = W * (tune.templeLength || (opts.size ? calibratedTempleLength(front, opts.size) : opts.templeRatio) || 145 / 140);
  if (side) {
    const Hs = L * side.aspect;
    const sideTex = keep(texture(adjusted(side.canvas, tune)));
    const sideMat = keep(photoMaterial(sideTex, tune));
    for (const s of [-1, 1]) {
      const geo = keep(new THREE.PlaneGeometry(L, Hs));
      // turned to face outwards; the image end that is the frame front must sit at the hinge
      // (right arm: image left = front; left arm: image right = front), so flip the picture when needed
      const frontAtLeft = side.facing !== "right";
      if (frontAtLeft !== (s === 1)) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      // pivot (fold + spread) → tilt (up/down) → arm (3 layers across its thickness)
      const tilt = new THREE.Group();
      tilt.rotation.x = tune.tilt * deg;
      for (const k of [-1, 0, 1]) {
        const arm = new THREE.Mesh(geo, sideMat);
        arm.rotation.y = s * (Math.PI / 2);
        arm.position.set(s * (0.004 + (k * W * tune.templeThickness) / 2), side.temple * Hs - Hs / 2, -L / 2 + OVERLAP);
        tilt.add(arm);
      }
      const pivot = new THREE.Group();
      pivot.position.copy(jointAt(s));
      pivot.userData.z = pivot.position.z;
      pivot.add(tilt);
      pivot.userData.side = s;
      root.add(pivot);
      temples.push(pivot);
    }
  } else {
    // no side photo yet: simple drawn temples in the frame's colour, so the 3D still has arms that fold
    const mat = keep(new THREE.MeshStandardMaterial({ color: front.hingeColor ?? "#1e1028", roughness: 0.35, metalness: 0.3 }));
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, OVERLAP),
        new THREE.Vector3(0, 0, -L * 0.45),
        new THREE.Vector3(0, -L * 0.02, -L * 0.82),
        new THREE.Vector3(0, -L * 0.13, -L),
      ]);
      const arm = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 48, W * Math.max(0.006, tune.templeThickness * 1.6), 10, false)), mat);
      arm.scale.set(0.7, 1.5, 1);
      const tilt = new THREE.Group();
      tilt.rotation.x = tune.tilt * deg;
      tilt.add(arm);
      const pivot = new THREE.Group();
      pivot.position.copy(jointAt(s));
      pivot.userData.z = pivot.position.z;
      pivot.add(tilt);
      pivot.userData.side = s;
      root.add(pivot);
      temples.push(pivot);
    }
  }

  root.userData.setFold = (f) => {
    const spread = tune.spread * deg;
    for (const p of temples) {
      p.rotation.y = p.userData.side * (f * (Math.PI / 2 - 0.1) - (1 - f) * spread);
      p.position.z = p.userData.z - (p.userData.side === -1 ? f * W * 0.012 : 0);
    }
  };
  root.userData.dispose = () => disposables.forEach((x) => x.dispose());
  root.userData.size = { width: W, lensHeight: H, hingeY };
  return root;
}
