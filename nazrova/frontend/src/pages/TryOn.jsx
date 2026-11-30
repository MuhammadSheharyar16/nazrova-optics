import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { formatPrice } from "@nazrova/shared";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import TryOnStage from "../tryon/TryOnStage.jsx";
import { swatchStyle } from "../components/ProductCard.jsx";
import LensPicker from "../components/LensPicker.jsx";
import { TINTS } from "@nazrova/shared";

export default function TryOn() {
  const [sp, setSp] = useSearchParams();
  const { meta } = useStore();
  const [products, setProducts] = useState(null);
  const [cat, setCat] = useState("");
  const [vi, setVi] = useState(Number(sp.get("c")) || 0);
  const [size, setSize] = useState(1);
  const [lift, setLift] = useState(0);
  const [tint, setTint] = useState(TINTS[sp.get("t")] ? sp.get("t") : null); // null = the frame's own lens
  const [face, setFace] = useState(null);
  const [looks, setLooks] = useState([]);

  useEffect(() => { api("/products", { query: { sort: "popular" } }).then(setProducts).catch(() => setProducts([])); }, []);

  const current = products?.find((p) => p.slug === sp.get("p")) ?? products?.[0];
  const variant = current?.variants[vi] ?? current?.variants[0];
  const picks = face ? meta?.faceShapes?.[face]?.picks ?? [] : [];
  const list = useMemo(() => (products ?? []).filter((p) => !cat || p.category === cat)
    .sort((a, b) => picks.includes(b.shape) - picks.includes(a.shape)), [products, cat, face]);

  const choose = (p) => { setSp({ p: p.slug }, { replace: true }); setVi(0); };
  const shownTint = tint ?? current?.model.tint ?? "clear";
  const settings = useMemo(() => current && { model: current.model, photos: current.photos, frameMm: current.size?.frameWidth, color: variant.colorHex, tint: shownTint, size, lift },
    [current, variant, shownTint, size, lift]);

  return (
    <div className="wrap">
      <div className="page-head">
        <span className="badge badge-ai">AI VIRTUAL TRY-ON</span>
        <h1 style={{ fontSize: "2.4rem", marginTop: 10 }}>The Nazrova mirror</h1>
        <p className="muted" style={{ margin: 0 }}>The AI finds 478 points on your face and fits each frame to your size, tilt and turn.</p>
      </div>
      <div className="tryon">
        <div>
          {settings ? <TryOnStage settings={settings} onFaceShape={setFace}
            onSnapshot={(url) => setLooks((l) => [{ url, name: current.name, color: `${variant.colorName} · ${TINTS[shownTint].label} lens`, slug: current.slug }, ...l].slice(0, 6))} /> : <div className="spinner" />}
          {looks.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <h3>Your saved looks</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
                {looks.map((l, i) => (
                  <figure key={i} className="card" style={{ margin: 0, overflow: "hidden" }}>
                    <img src={l.url} alt={`${l.name} in ${l.color}`} style={{ display: "block", aspectRatio: "4/3", objectFit: "cover", width: "100%" }} />
                    <figcaption className="small" style={{ padding: "8px 10px" }}>
                      <b>{l.name}</b> · {l.color}
                      <div className="row" style={{ gap: 10 }}>
                        <Link className="link" to={`/p/${l.slug}`}>Buy</Link>
                        <a className="link" href={l.url} download={`nazrova-${l.slug}.jpg`}>Download</a>
                      </div>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="stack">
          <div className="face-card">
            <div className="small" style={{ opacity: 0.8, fontWeight: 700, letterSpacing: "0.1em" }}>YOUR FACE SHAPE</div>
            {face ? (
              <>
                <h3>{meta?.faceShapes[face].label}</h3>
                <p>{meta?.faceShapes[face].tip}</p>
                <p className="small">Frames that suit you are marked ✦ and shown first.</p>
                <Link to={`/shop?face=${face}`} className="btn btn-primary btn-sm" style={{ marginTop: 8 }}>Shop frames for my face</Link>
              </>
            ) : <p>Start the camera or upload a photo and our AI will read your face shape.</p>}
          </div>

          {current && (
            <div className="card pad">
              <div className="row">
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: "1.1rem" }}>{current.name}</b>
                  <div className="muted small">{variant.colorName} · {formatPrice(current.price)}</div>
                </div>
                <Link to={`/p/${current.slug}`} className="btn btn-primary btn-sm">Choose lenses & buy</Link>
              </div>
              <div className="swatches" style={{ marginTop: 12, gap: 10 }}>
                {current.variants.map((x, i) => (
                  <button key={x.id} className={"swatch lg" + (i === vi ? " on" : "")} style={swatchStyle(x.colorHex)} onClick={() => setVi(i)} aria-label={x.colorName} title={x.colorName} />
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <b className="small">Lens</b>
                <LensPicker value={shownTint} onChange={setTint} />
              </div>
              <div className="grid-2" style={{ marginTop: 14 }}>
                <label className="field small"><span>Size {Math.round(size * 100)}%</span>
                  <input type="range" min="0.8" max="1.25" step="0.01" value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: "100%" }} /></label>
                <label className="field small"><span>Height {lift > 0 ? "lower" : lift < 0 ? "higher" : "auto"}</span>
                  <input type="range" min="-0.12" max="0.12" step="0.005" value={lift} onChange={(e) => setLift(Number(e.target.value))} style={{ width: "100%" }} /></label>
              </div>
            </div>
          )}

          <div className="card pad">
            <div className="row" style={{ flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
              <button className={"chip" + (!cat ? " on" : "")} onClick={() => setCat("")}>All</button>
              {meta?.categories.map((c) => <button key={c.id} className={"chip" + (cat === c.id ? " on" : "")} onClick={() => setCat(c.id)}>{c.label}</button>)}
            </div>
            <div className="frame-pick">
              {list.map((p) => (
                <button key={p.id} className={p.id === current?.id ? "on" : ""} onClick={() => choose(p)} title={p.name}>
                  <div className="t">{p.photos?.front ? <img src={p.photos.front} alt="" loading="lazy" /> : <FrameThumb model={p.model} color={p.variants[0]?.colorHex} fill={0.92} />}</div>
                  {picks.includes(p.shape) && <span style={{ color: "var(--saffron-2)" }}>✦ </span>}{p.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
