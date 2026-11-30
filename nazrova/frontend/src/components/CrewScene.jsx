// The Nazrova Crew in 3D: original characters wearing our frames. Their heads follow the mouse;
// clicking a character opens the frame they are wearing.
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import { CREW, buildCharacter } from "@nazrova/shared/three";

// Mouse position over the whole window, -1..1
const pointer = { x: 0, y: 0 };
if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });
}

function Character({ def, position, rotationY, onPick }) {
  const obj = useMemo(() => buildCharacter(def), [def]);
  useEffect(() => () => obj.userData.dispose(), [obj]);
  const [hover, setHover] = useState(false);
  const group = useRef();
  useFrame((state) => {
    obj.userData.update(state.clock.elapsedTime, pointer);
    const s = hover ? 1.05 : 1;
    group.current.scale.x += (s - group.current.scale.x) * 0.15;
    group.current.scale.y = group.current.scale.z = group.current.scale.x;
  });
  return (
    <group ref={group} position={position} rotation={[0, rotationY, 0]}>
      <primitive
        object={obj}
        onClick={(e) => { e.stopPropagation(); onPick(def); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      />
    </group>
  );
}

/**
 * @param ids     which crew members to show (default: everyone)
 * @param labels  show name tags
 */
export default function CrewScene({ ids, labels = true, style }) {
  const nav = useNavigate();
  const crew = ids ? ids.map((id) => CREW.find((c) => c.id === id)).filter(Boolean) : CREW;
  const n = crew.length;
  const gap = n > 3 ? 1.45 : 1.6;
  return (
    <div style={{ width: "100%", height: "100%", position: "relative", ...style }}>
      <Canvas camera={{ position: [0, 0.1, n > 3 ? 7.4 : 6.2], fov: 36 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[3, 5, 6]} intensity={1.7} />
        <directionalLight position={[-5, 2, 2]} intensity={0.5} color="#F5A623" />
        <Environment resolution={128}>
          <Lightformer form="rect" intensity={2.5} position={[0, 4, 3]} scale={[8, 2, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#B9A2DA" position={[5, 1, 0]} scale={[2, 5, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#F5A623" position={[-5, 1, 0]} scale={[2, 5, 1]} />
        </Environment>
        <group position={[0, 0.75, 0]}>
          {crew.map((def, i) => {
            const x = (i - (n - 1) / 2) * gap;
            return (
              <Character key={def.id} def={def}
                position={[x, def.kid ? -0.2 : 0, -Math.abs(x) * 0.25]} rotationY={-x * 0.12}
                onPick={(d) => nav(`/p/${d.productSlug}`)} />
            );
          })}
        </group>
        <ContactShadows position={[0, -1.08, 0]} opacity={0.3} scale={12} blur={2.6} far={2} />
      </Canvas>
      {labels && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: "6%", display: "flex", justifyContent: "space-evenly", pointerEvents: "none" }}>
          {crew.map((d) => (
            <div key={d.id} className="crew-tag" style={{ position: "static", transform: "none", textAlign: "center" }}>{d.name}<small>{d.role}</small></div>
          ))}
        </div>
      )}
    </div>
  );
}
