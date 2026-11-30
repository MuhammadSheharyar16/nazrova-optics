// Small 2D drawing of a frame (fast: no 3D). Redraws when its size changes.
import { useEffect, useRef } from "react";
import { drawThumb } from "../frame2d.js";

export default function FrameThumb({ model, color, tint, fill, className, style }) {
  const ref = useRef(null);
  const key = JSON.stringify(model) + color + tint;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => drawThumb(c, model, color, { tint, fill });
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [key, fill]);
  return <canvas ref={ref} className={className} style={{ width: "100%", height: "100%", display: "block", ...style }} aria-hidden="true" />;
}
