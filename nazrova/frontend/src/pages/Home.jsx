import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { CREW } from "@nazrova/shared";
import { api } from "../api.js";
import ProductCard from "../components/ProductCard.jsx";
import { CameraIcon, CubeIcon, TruckIcon, ReturnIcon, ShieldIcon, EyeIcon, SparkIcon } from "../components/Icons.jsx";

const CrewScene = lazy(() => import("../components/CrewScene.jsx"));
const GlassesViewer = lazy(() => import("@nazrova/shared/viewer"));

const TILES = [
  { id: "eyeglasses", label: "Eyeglasses", bg: "#EFE6FA", model: { shape: "wayfarer", material: "acetate" }, color: "#3A1D4A", note: "From Rs 3,490" },
  { id: "sunglasses", label: "Sunglasses", bg: "#FDEBCB", model: { shape: "aviator", material: "metal", tint: "green" }, color: "#C9A54C", note: "UV400 protection" },
  { id: "computer", label: "Computer", bg: "#E3ECFB", model: { shape: "rectangle", material: "acetate", tint: "bluecut" }, color: "#1F2A5C", note: "Blue-cut lenses" },
  { id: "kids", label: "Kids", bg: "#FFE3DF", model: { shape: "round", material: "tr90", rimThickness: 0.05 }, color: "#FF6B5B", note: "Bend-proof TR90" },
];

const SHOWCASE = [
  { label: "Cat-eye", model: { shape: "cateye", material: "acetate" }, color: "#6B3FA0" },
  { label: "Aviator", model: { shape: "aviator", material: "metal", tint: "green" }, color: "#C9A54C" },
  { label: "Clubmaster", model: { shape: "clubmaster", material: "acetate" }, color: "tortoise" },
  { label: "Hexagon", model: { shape: "hexagon", material: "metal", tint: "mirror" }, color: "#B8BCC4" },
];

export default function Home() {
  const [featured, setFeatured] = useState(null);
  const [show, setShow] = useState(0);
  useEffect(() => { api("/products", { query: { featured: 1, limit: 8 } }).then(setFeatured).catch(() => setFeatured([])); }, []);

  return (
    <>
      {/* ---------- hero ---------- */}
      <section className="hero">
        <div className="wrap">
          <div>
            <div className="eyebrow">Eyewear, reimagined</div>
            <h1>See the world <em className="accent">your</em> way.</h1>
            <p className="lead">
              Hand-finished frames, lenses fitted in 48 hours, and an AI mirror that shows how every frame looks on <b>your</b> face, right in your browser.
            </p>
            <div className="ctas">
              <Link to="/try-on" className="btn btn-dark"><CameraIcon width={18} /> Try on with AI</Link>
              <Link to="/shop" className="btn btn-primary">Shop all frames</Link>
            </div>
            <div className="hero-stats">
              <div><b>24+</b><span>frame styles</span></div>
              <div><b>3D</b><span>view of every frame</span></div>
              <div><b>Free</b><span>home eye test</span></div>
            </div>
          </div>
          <div className="hero-stage">
            <Suspense fallback={<div className="spinner" />}>
              <CrewScene ids={["zara", "rayan", "amna"]} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ---------- categories ---------- */}
      <section className="block">
        <div className="wrap">
          <div className="section-head">
            <div><div className="eyebrow">Shop by category</div><h2>Find your pair</h2></div>
            <Link to="/shop" className="link">View all frames →</Link>
          </div>
          <div className="cat-grid">
            {TILES.map((t) => (
              <Link key={t.id} to={`/shop/${t.id}`} className="cat-tile" style={{ background: t.bg }}>
                <h3>{t.label}</h3>
                <div className="thumb"><FrameThumb model={t.model} color={t.color} fill={0.9} /></div>
                <div className="row"><span className="muted small">{t.note}</span><span className="spacer" /><span className="go">Shop →</span></div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- AI try-on band ---------- */}
      <section className="wrap">
        <div className="band">
          <div className="inner">
            <div>
              <span className="badge badge-ai">AI POWERED</span>
              <h2 style={{ marginTop: 14 }}>Your face. Every frame. <em style={{ color: "var(--saffron)" }}>Instantly.</em></h2>
              <p>Our AI maps 478 points on your face to fit each frame to your size, tilt and turn, then tells you which shapes suit your face best.</p>
              <ul className="feature-list">
                <li>Live mirror with your camera, or upload a selfie</li>
                <li>Face-shape finder with personal frame picks</li>
                <li>Private by design: your photo never leaves your phone</li>
              </ul>
              <Link to="/try-on" className="btn btn-primary"><SparkIcon width={18} /> Start AI try-on</Link>
            </div>
            <div style={{ height: 380 }}>
              <Suspense fallback={null}>
                <CrewScene ids={["dadaji", "mini"]} labels={false} />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- bestsellers ---------- */}
      <section className="block">
        <div className="wrap">
          <div className="section-head">
            <div><div className="eyebrow">Loved in Pakistan</div><h2>Bestsellers</h2></div>
            <p>Our most-tried frames this month. Tap any colour to preview it.</p>
          </div>
          {!featured ? <div className="spinner" /> : (
            <div className="products">{featured.map((p) => <ProductCard key={p.id} p={p} badge="Bestseller" />)}</div>
          )}
        </div>
      </section>

      {/* ---------- 3D showcase ---------- */}
      <section className="block" style={{ background: "var(--sand)" }}>
        <div className="wrap" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.2fr)", gap: 30, alignItems: "center" }}>
          <div>
            <div className="eyebrow"><CubeIcon width={16} /> Every frame in 3D</div>
            <h2>Spin it. Zoom it. Fold it.</h2>
            <p className="muted">Every Nazrova frame has a real 3D model. Look at the hinges, the bridge and the lens shape from every angle before you buy.</p>
            <div className="row" style={{ flexWrap: "wrap", marginTop: 18 }}>
              {SHOWCASE.map((s, i) => (
                <button key={s.label} className={"chip" + (i === show ? " on" : "")} onClick={() => setShow(i)}>{s.label}</button>
              ))}
            </div>
          </div>
          <div className="viewer" style={{ height: 420 }}>
            <Suspense fallback={<div className="spinner" />}>
              <GlassesViewer model={SHOWCASE[show].model} color={SHOWCASE[show].color} autoRotate zoom={false} />
            </Suspense>
            <span className="badge-3d">3D</span>
            <span className="hint">Drag to spin</span>
          </div>
        </div>
      </section>

      {/* ---------- crew ---------- */}
      <section className="block">
        <div className="wrap">
          <div className="section-head">
            <div><div className="eyebrow">The Nazrova Crew</div><h2>Real lives. Right frames.</h2></div>
            <p>Five people, five ways of seeing. Click anyone in the hero to shop their look.</p>
          </div>
          <div className="crew-grid">
            {CREW.map((c) => (
              <Link key={c.id} to={`/p/${c.productSlug}`} className="crew-card">
                <div className="stage" style={{ display: "grid", placeItems: "center", padding: 14 }}>
                  <FrameThumb model={c.frame.model} color={c.frame.color} fill={0.85} style={{ height: 90 }} />
                </div>
                <div className="body">
                  <b>{c.name}</b>
                  <div className="muted small">{c.role}</div>
                  <q>{c.quote}</q>
                  <span className="link small">Shop {c.name}'s frame →</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- promises ---------- */}
      <section className="block" style={{ paddingTop: 10 }}>
        <div className="wrap">
          <div className="values">
            <div className="value"><div className="ic"><EyeIcon /></div><b>Free home eye test</b><span className="muted small">A certified optometrist visits you. Book in a minute.</span></div>
            <div className="value"><div className="ic"><TruckIcon /></div><b>Fast delivery</b><span className="muted small">Lenses fitted in 48 hours. Cash on Delivery nationwide.</span></div>
            <div className="value"><div className="ic"><ReturnIcon /></div><b>7-day easy returns</b><span className="muted small">Not in love? Send it back, no questions asked.</span></div>
            <div className="value"><div className="ic"><ShieldIcon /></div><b>1-year warranty</b><span className="muted small">On every frame against manufacturing defects.</span></div>
          </div>
          <div className="card pad" style={{ marginTop: 26, display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap", background: "var(--lilac-2)", boxShadow: "none" }}>
            <div style={{ flex: 1, minWidth: 240 }}>
              <h3 style={{ fontSize: "1.5rem" }}>Not sure about your power?</h3>
              <p className="muted" style={{ margin: 0 }}>Book a free eye test at home or in store, in Lahore, Karachi and Islamabad.</p>
            </div>
            <Link to="/eye-test" className="btn btn-dark">Book eye test</Link>
          </div>
        </div>
      </section>
    </>
  );
}
