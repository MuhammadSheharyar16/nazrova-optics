import { Link } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";

export default function NotFound() {
  return (
    <div className="wrap empty">
      <div className="thumb"><FrameThumb model={{ shape: "round", material: "metal" }} color="#C9A54C" /></div>
      <h1 style={{ fontSize: "2.4rem" }}>We can't see that page</h1>
      <p className="muted">Maybe it needs glasses. Let's take you somewhere clearer.</p>
      <Link to="/" className="btn btn-primary">Go home</Link>
    </div>
  );
}
