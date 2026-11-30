// "The Nazrova Crew": original stylised 3D characters built from simple shapes,
// each wearing one of the store's own 3D frames. No outside models or artwork.

import * as THREE from "three";
import { buildGlasses } from "./glasses3d.js";
import { CREW } from "../crew.js";

export { CREW };

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

function hairFor(def, R) {
  const g = new THREE.Group();
  const hm = mat(def.hairColor, { roughness: 0.85 });
  const cap = (scale = 1.06, cut = 0.42, tilt = -0.35) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(R * scale, 40, 24, 0, Math.PI * 2, 0, Math.PI * cut), hm);
    m.rotation.x = tilt; // hairline higher at the front
    return m;
  };
  switch (def.hair) {
    case "short": {
      g.add(cap(1.05, 0.4, -0.3));
      break;
    }
    case "long": {
      g.add(cap(1.07, 0.45, -0.3));
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.92, R * 1.1, 8, 24), hm);
      back.position.set(0, -R * 0.55, -R * 0.32);
      back.scale.set(1.08, 1, 0.6);
      g.add(back);
      for (const s of [-1, 1]) {
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.2, R * 1.1, 6, 12), hm);
        lock.position.set(s * R * 0.86, -R * 0.45, R * 0.12);
        lock.rotation.z = s * 0.12;
        g.add(lock);
      }
      break;
    }
    case "hijab": {
      // wrap with an opening for the face
      const open = 0.95;
      const wrap = new THREE.Mesh(
        new THREE.SphereGeometry(R * 1.14, 48, 32, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.78),
        mat(def.hairColor, { roughness: 0.9, side: THREE.DoubleSide })
      );
      wrap.position.y = R * 0.04;
      g.add(wrap);
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 1.35, R * 1.3, 40, 1, true), mat(def.hairColor, { roughness: 0.9, side: THREE.DoubleSide }));
      drape.position.y = -R * 1.25;
      g.add(drape);
      const band = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, R * 0.05, 8, 48, Math.PI * 0.7), mat(shade(def.hairColor, 0.82)));
      band.rotation.set(-0.25, 0, Math.PI * 0.15);
      band.position.set(0, R * 0.18, R * 0.12);
      g.add(band);
      break;
    }
    case "sides": {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, R * 0.16, 12, 40, Math.PI * 1.25), hm);
      ring.rotation.set(Math.PI / 2, 0, Math.PI * 1.12);
      ring.position.set(0, R * 0.12, -R * 0.08);
      g.add(ring);
      break;
    }
    case "buns": {
      g.add(cap(1.06, 0.45, -0.25));
      for (const s of [-1, 1]) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(R * 0.32, 24, 16), hm);
        bun.position.set(s * R * 0.72, R * 0.78, -R * 0.1);
        g.add(bun);
      }
      break;
    }
    default:
      g.add(cap());
  }
  return g;
}

/**
 * Build one character. Returns a Group with userData.update(time, pointer)
 * where pointer is {x, y} in -1..1 (the head follows it).
 */
export function buildCharacter(def) {
  const R = 0.5;
  const root = new THREE.Group();
  const skin = mat(def.skin, { roughness: 0.6 });

  // body
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.78, R * 0.9, 10, 32), mat(def.top, { roughness: 0.8 }));
  torso.scale.set(1.15, 1, 0.72);
  torso.position.y = -R * 2.35;
  body.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.26, R * 0.3, R * 0.6, 20), skin);
  neck.position.y = -R * 1.15;
  body.add(neck);

  // head (pivot at the neck so nodding looks natural)
  const headPivot = new THREE.Group();
  headPivot.position.y = -R * 0.9;
  body.add(headPivot);
  const head = new THREE.Group();
  head.position.y = R * 0.9;
  headPivot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), skin);
  skull.scale.set(0.92, 1.05, 0.95);
  head.add(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(R * 0.2, 16, 12), skin);
    ear.scale.set(0.5, 1, 0.75);
    ear.position.set(s * R * 0.92, R * 0.0, 0);
    head.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(R * 0.11, 20, 14), mat(shade(def.skin, 0.93), { roughness: 0.6 }));
  nose.scale.set(0.9, 1.1, 1);
  nose.position.set(0, -R * 0.12, R * 0.93);
  head.add(nose);

  // eyes (blink by scaling the group)
  const eyes = new THREE.Group();
  eyes.position.set(0, R * 0.08, 0);
  head.add(eyes);
  const white = mat("#ffffff", { roughness: 0.3 });
  const pupilM = mat("#1a1210", { roughness: 0.2 });
  const pupils = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(R * 0.15, 24, 16), white);
    eye.scale.set(1, 1.1, 0.6);
    eye.position.set(s * R * 0.32, 0, R * 0.83);
    eyes.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(R * 0.085, 20, 14), pupilM);
    pupil.position.set(s * R * 0.32, 0, R * 0.9);
    pupil.scale.set(1, 1, 0.6);
    eyes.add(pupil);
    pupils.push(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(R * 0.025, 8, 6), mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.6 }));
    shine.position.set(s * R * 0.32 + R * 0.03, R * 0.04, R * 0.95);
    eyes.add(shine);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.035, R * 0.2, 4, 8), mat(def.brow));
    brow.rotation.z = Math.PI / 2 + s * 0.12;
    brow.position.set(s * R * 0.32, R * 0.36, R * 0.85);
    head.add(brow);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(R * 0.11, 16, 12), mat("#E4766F", { transparent: true, opacity: 0.35 }));
    cheek.scale.set(1, 0.6, 0.3);
    cheek.position.set(s * R * 0.5, -R * 0.22, R * 0.78);
    head.add(cheek);
  }

  // smile
  // with a beard the smile sits on top of it (lighter lips so it reads against dark hair)
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(R * 0.15, R * 0.03, 8, 24, Math.PI), mat(def.beard ? "#C96B6B" : "#6B2B2B"));
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -R * 0.38, def.beard ? R * 0.97 : R * 0.86);
  head.add(mouth);

  if (def.beard) {
    // short beard along the jaw and chin
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.0, 40, 24, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.26),
      mat(def.beard, { roughness: 0.95 })
    );
    beard.scale.set(0.94, 1.05, 0.97);
    head.add(beard);
    const moustache = new THREE.Mesh(new THREE.CapsuleGeometry(R * 0.045, R * 0.2, 4, 8), mat(def.beard, { roughness: 0.95 }));
    moustache.rotation.z = Math.PI / 2;
    moustache.position.set(0, -R * 0.27, R * 0.95);
    head.add(moustache);
  }

  head.add(hairFor(def, R));

  // glasses sit on the nose, in front of the eyes; temples reach the ears
  const glasses = buildGlasses(def.frame.model, def.frame.color, { width: R * 2.02, templeLength: R * 0.98 });
  glasses.position.set(0, R * 0.08, R * 0.98);
  head.add(glasses);

  if (def.kid) root.scale.setScalar(0.82);

  const phase = Math.random() * 10;
  let nextBlink = 1 + Math.random() * 3;
  root.userData.def = def;
  root.userData.update = (time, pointer = { x: 0, y: 0 }) => {
    body.position.y = Math.sin(time * 1.6 + phase) * 0.025;
    const targetY = pointer.x * 0.5 + Math.sin(time * 0.5 + phase) * 0.08;
    const targetX = -pointer.y * 0.22 + Math.sin(time * 0.7 + phase) * 0.03;
    headPivot.rotation.y += (targetY - headPivot.rotation.y) * 0.08;
    headPivot.rotation.x += (targetX - headPivot.rotation.x) * 0.08;
    headPivot.rotation.z = Math.sin(time * 0.9 + phase) * 0.04;
    // blink
    const tb = time - nextBlink;
    eyes.scale.y = tb > 0 && tb < 0.14 ? 0.1 : 1;
    if (tb >= 0.14) nextBlink = time + 2 + Math.random() * 4;
    for (const p of pupils) p.position.y = pointer.y * R * 0.03;
  };
  root.userData.dispose = () => {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  };
  return root;
}
