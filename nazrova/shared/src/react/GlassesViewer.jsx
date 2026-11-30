// Interactive 3D viewer for one frame: drag to spin, scroll to zoom, temples can fold.
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Environment, Lightformer, Float } from "@react-three/drei";
import { buildGlasses } from "../three/glasses3d.js";
import { buildPhotoGlasses } from "../three/photoGlasses3d.js";
import { hasPhotoModel, preparePhotoFrame } from "../photoFrame.js";

function Glasses({ model, color, tint, fold, float }) {
  const obj = useMemo(() => buildGlasses(model, color, { width: 1.4, tint }), [JSON.stringify(model), color, tint]);
  return <Spin obj={obj} fold={fold} float={float} />;
}

/** 3D frame built from the product's own front + side photos. */
function PhotoGlasses({ photos, tint, templeRatio, size, fold, float, onError }) {
  const [prepared, setPrepared] = useState(null);
  useEffect(() => {
    let live = true;
    setPrepared(null);
    preparePhotoFrame(photos).then((p) => live && setPrepared(p)).catch((e) => live && onError?.(e));
    return () => { live = false; };
  }, [photos.front, photos.side, photos.sideFacing]);
  const tuneKey = JSON.stringify(photos.tune ?? {});
  const sizeKey = JSON.stringify(size ?? {});
  const obj = useMemo(() => prepared && buildPhotoGlasses(prepared, { width: 1.4, tint, templeRatio, size, tune: photos.tune }), [prepared, tint, templeRatio, tuneKey, sizeKey]);
  return obj ? <Spin obj={obj} fold={fold} float={float} /> : null;
}

function Spin({ obj, fold, float }) {
  useEffect(() => () => obj.userData.dispose(), [obj]);
  const f = useRef(fold);
  useFrame(() => {
    f.current += (fold - f.current) * 0.12;
    obj.userData.setFold(f.current);
  });
  const content = <primitive object={obj} position={[0, 0, 0.35]} />;
  return float ? <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.4}>{content}</Float> : content;
}

const VIEWS = {
  front: [0, 0.05, 2.7],
  angle: [1.85, 0.6, 2.2],
  side: [2.8, 0.1, -0.2],
  top: [0, 2.7, 0.6],
};

function CameraRig({ view, controls }) {
  const { camera } = useThree();
  const target = useRef(null);
  useEffect(() => {
    if (view && VIEWS[view]) target.current = VIEWS[view];
  }, [view]);
  useFrame(() => {
    if (!target.current) return;
    const [x, y, z] = target.current;
    camera.position.x += (x - camera.position.x) * 0.1;
    camera.position.y += (y - camera.position.y) * 0.1;
    camera.position.z += (z - camera.position.z) * 0.1;
    camera.lookAt(0, 0, 0);
    controls.current?.update();
    if (Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z) < 0.01) target.current = null;
  });
  return null;
}

/**
 * @param model      frame model (shape, material, rim, ...)
 * @param color      "#hex" | "tortoise" | "crystal"
 * @param tint       lens tint id (optional, model.tint by default)
 * @param fold       0 = open, 1 = temples folded
 * @param view       "front" | "angle" | "side" | "top" (camera glides there when it changes)
 * @param autoRotate slowly spin
 * @param photos     product.photos: when it has a front photo, the 3D frame is built from the photos
 * @param size       product.size (mm), used to get the temple length right for photo frames
 */
export default function GlassesViewer({
  model, color, tint, fold = 0, view = "angle", autoRotate = false, float = true, zoom = true, style, className, photos, size,
}) {
  const controls = useRef(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  useEffect(() => setPhotoFailed(false), [photos?.front, photos?.side]);
  const usePhotos = hasPhotoModel(photos) && !photoFailed;
  const templeRatio = size?.temple && size?.frameWidth ? size.temple / size.frameWidth : undefined;
  return (
    <div className={className} style={{ width: "100%", height: "100%", touchAction: "none", ...style }}>
      <Canvas camera={{ position: VIEWS[view] ?? VIEWS.angle, fov: 38 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 4, 5]} intensity={1.6} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} color="#E9DFF7" />
        <Environment resolution={128}>
          <Lightformer form="rect" intensity={3} position={[0, 3, 2]} scale={[6, 1.5, 1]} />
          <Lightformer form="rect" intensity={1.6} color="#F5A623" position={[-4, 0.5, 1]} scale={[2, 4, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#B9A2DA" position={[4, 0.5, -1]} scale={[2, 4, 1]} />
          <Lightformer form="circle" intensity={2} position={[0, -3, 2]} scale={3} />
        </Environment>
        {usePhotos
          ? <PhotoGlasses photos={photos} tint={tint ?? model?.tint} templeRatio={templeRatio} size={size} fold={fold} float={float}
              onError={(e) => { console.warn(e); setPhotoFailed(true); }} />
          : <Glasses model={model} color={color} tint={tint} fold={fold} float={float} />}
        <ContactShadows position={[0, -0.55, 0]} opacity={0.35} scale={4} blur={2.4} far={1.2} />
        <OrbitControls ref={controls} enablePan={false} enableZoom={zoom} minDistance={1.3} maxDistance={4.2}
          autoRotate={autoRotate} autoRotateSpeed={1.4} />
        <CameraRig view={view} controls={controls} />
      </Canvas>
    </div>
  );
}
