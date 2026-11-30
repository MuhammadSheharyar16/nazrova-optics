import { Suspense, lazy, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { formatPrice, lensPackagesFor, TINTS } from "@nazrova/shared";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import ProductCard, { Price, Stars, swatchStyle } from "../components/ProductCard.jsx";
import LensPicker from "../components/LensPicker.jsx";
import { CameraIcon, HeartIcon, TruckIcon, ReturnIcon, ShieldIcon } from "../components/Icons.jsx";

const GlassesViewer = lazy(() => import("@nazrova/shared/viewer"));

const POWERS = ["", ...Array.from({ length: 49 }, (_, i) => { const v = (i - 32) * 0.25; return (v > 0 ? "+" : "") + v.toFixed(2); })];
const CYLS = ["", ...Array.from({ length: 25 }, (_, i) => (i ? "-" : "") + (i * 0.25).toFixed(2))];
const emptyEye = { sph: "", cyl: "", axis: "", add: "" };

export default function Product() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { addToCart, wishlist, toggleWish } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [vi, setVi] = useState(0);
  const [lensId, setLensId] = useState(null);
  const [rx, setRx] = useState({ later: true, right: emptyEye, left: emptyEye, pd: "" });
  const [qty, setQty] = useState(1);
  const [view, setView] = useState("angle");
  const [fold, setFold] = useState(0);
  const [media, setMedia] = useState("3d"); // "3d" or a photo URL shown in the big box
  const [tint, setTint] = useState(null); // lens previewed on the 3D frame (null = the frame's own lens)

  useEffect(() => {
    setData(null);
    setError("");
    api(`/products/${slug}`).then((d) => {
      setData(d);
      const first = d.product.variants.findIndex((v) => v.stock > 0);
      setVi(first < 0 ? 0 : first);
      setLensId(lensPackagesFor(d.product.category)[0]?.id);
      setTint(null);
      setMedia("3d");
    }).catch((e) => setError(e.message));
  }, [slug]);

  if (error) return <div className="wrap empty"><h2>{error}</h2><Link to="/shop" className="btn btn-dark">Back to shop</Link></div>;
  if (!data) return <div className="spinner" />;

  const p = data.product;
  const v = p.variants[vi];
  const lenses = lensPackagesFor(p.category);
  const lens = lenses.find((l) => l.id === lensId) ?? lenses[0];
  const unit = p.price + (lens?.price ?? 0);
  const stockNote = !v.stock ? ["out", "Out of stock in this colour"] : v.stock <= v.lowStock ? ["low", `Hurry, only ${v.stock} left`] : ["ok", "In stock, ships in 48 hours"];
  const wished = wishlist.includes(p.id);
  const shownTint = tint ?? p.model.tint ?? "clear";
  const photoList = [p.photos?.main, ...(p.photos?.gallery ?? []), p.photos?.top].filter(Boolean);
  const pickLens = (l) => { setLensId(l.id); if (l.tint) setTint(l.tint); };
  const setEye = (side, k, val) => setRx((r) => ({ ...r, [side]: { ...r[side], [k]: val } }));

  const add = (goCheckout) => {
    addToCart({
      key: `${v.id}:${lens.id}:${lens.power && !rx.later ? JSON.stringify(rx) : "later"}`,
      productId: p.id, slug: p.slug, name: p.name, category: p.category,
      variantId: v.id, colorName: v.colorName, colorHex: v.colorHex, model: p.model,
      framePrice: p.price, lens: { id: lens.id, label: lens.label, price: lens.price, power: lens.power },
      prescription: lens.power ? (rx.later ? { later: true } : { right: rx.right, left: rx.left, pd: rx.pd }) : null,
      qty,
    });
    if (goCheckout) nav("/cart");
  };

  return (
    <div className="wrap">
      <div className="breadcrumb">
        <Link to="/">Home</Link> / <Link to={`/shop/${p.category}`}>{p.category[0].toUpperCase() + p.category.slice(1)}</Link> / {p.name}
      </div>
      <div className="pdp">
        <div className="viewer-box">
          <div className="viewer">
            {media !== "3d" ? <img className="viewer-photo" src={media} alt={p.name} /> : <>
            <Suspense fallback={<div className="spinner" />}>
              <GlassesViewer model={p.model} photos={p.photos} size={p.size} color={v.colorHex} tint={shownTint} view={view} fold={fold} />
            </Suspense>
            <div className="tools">
              {[["front", "Front"], ["angle", "Angle"], ["side", "Side"], ["top", "Top"]].map(([id, label]) => (
                <button key={id} className={"chip" + (view === id ? " on" : "")} onClick={() => setView(id)}>{label}</button>
              ))}
              <button className={"chip" + (fold ? " on" : "")} onClick={() => setFold((f) => (f ? 0 : 1))}>{fold ? "Open temples" : "Fold temples"}</button>
            </div>
            <span className="hint">Drag to spin · scroll to zoom</span>
            </>}
          </div>
          {photoList.length > 0 && (
            <div className="media-strip" role="tablist" aria-label="Photos">
              <button role="tab" aria-selected={media === "3d"} className={media === "3d" ? "on" : ""} onClick={() => setMedia("3d")}><b>3D</b></button>
              {photoList.map((u, i) => (
                <button key={u} role="tab" aria-selected={media === u} className={media === u ? "on" : ""} onClick={() => setMedia(u)}>
                  <img src={u} alt={`${p.name} photo ${i + 1}`} loading="lazy" />
                </button>
              ))}
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            <b className="small">Try different lenses on this frame</b>
            <LensPicker value={shownTint} onChange={(t) => { setTint(t); setMedia("3d"); }} />
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <Link to={`/try-on?p=${p.slug}&c=${vi}&t=${shownTint}`} className="btn btn-dark" style={{ flex: 1 }}><CameraIcon width={18} /> Try on with AI</Link>
            <button className="btn btn-ghost" onClick={() => toggleWish(p.id)} aria-pressed={wished}>
              <HeartIcon width={18} filled={wished} /> {wished ? "Saved" : "Save"}
            </button>
          </div>
        </div>

        <div className="stack">
          <div>
            <span className="badge badge-soft">{p.size.label} · {p.gender === "unisex" ? "Unisex" : p.gender[0].toUpperCase() + p.gender.slice(1)}</span>
            <h1 style={{ fontSize: "2.4rem", margin: "10px 0 6px" }}>{p.name}</h1>
            <Stars rating={p.rating} reviews={p.reviews} />
          </div>
          <div style={{ fontSize: "1.4rem" }}><Price price={p.price} compare={p.comparePrice} /> <span className="muted small">frame price</span></div>
          <p className="muted" style={{ margin: 0 }}>{p.description}</p>

          <div>
            <b>Colour: </b><span className="muted">{v.colorName}</span>
            <div className="swatches" style={{ marginTop: 10, gap: 10 }} role="radiogroup" aria-label="Colour">
              {p.variants.map((x, i) => (
                <button key={x.id} role="radio" aria-checked={i === vi} aria-label={x.colorName + (x.stock ? "" : " (out of stock)")} title={x.colorName}
                  className={"swatch lg" + (i === vi ? " on" : "") + (x.stock ? "" : " out")} style={swatchStyle(x.colorHex)} onClick={() => setVi(i)} />
              ))}
            </div>
            <div className={"stock-note " + stockNote[0]} style={{ marginTop: 8 }}>{stockNote[1]}</div>
          </div>

          <div>
            <b>Choose lenses</b>
            <div className="opt-cards" style={{ marginTop: 10 }}>
              {lenses.map((l) => (
                <button key={l.id} className={"opt-card" + (l.id === lens.id ? " on" : "")} onClick={() => pickLens(l)}>
                  <span className="dot" />
                  <span style={{ flex: 1 }}><b>{l.label}</b><span className="muted small">{l.desc}</span></span>
                  <b>{l.price ? "+ " + formatPrice(l.price) : "Free"}</b>
                </button>
              ))}
            </div>
          </div>

          {lens.power && (
            <div className="card pad" style={{ boxShadow: "none", border: "1px solid var(--line)" }}>
              <b>Your prescription (power)</b>
              <div className="row" style={{ margin: "10px 0" }}>
                <button className={"chip" + (rx.later ? " on" : "")} onClick={() => setRx((r) => ({ ...r, later: true }))}>Send it later on WhatsApp</button>
                <button className={"chip" + (!rx.later ? " on" : "")} onClick={() => setRx((r) => ({ ...r, later: false }))}>Enter now</button>
              </div>
              {!rx.later && (
                <table className="rx-table">
                  <thead><tr><th></th><th>SPH</th><th>CYL</th><th>Axis</th>{lens.id === "progressive" && <th>ADD</th>}</tr></thead>
                  <tbody>
                    {[["right", "Right (OD)"], ["left", "Left (OS)"]].map(([side, label]) => (
                      <tr key={side}>
                        <td className="small"><b>{label}</b></td>
                        <td><select className="input" value={rx[side].sph} onChange={(e) => setEye(side, "sph", e.target.value)} aria-label={`${label} SPH`}>{POWERS.map((x) => <option key={x}>{x}</option>)}</select></td>
                        <td><select className="input" value={rx[side].cyl} onChange={(e) => setEye(side, "cyl", e.target.value)} aria-label={`${label} CYL`}>{CYLS.map((x) => <option key={x}>{x}</option>)}</select></td>
                        <td><input className="input" inputMode="numeric" maxLength={3} value={rx[side].axis} onChange={(e) => setEye(side, "axis", e.target.value.replace(/\D/g, ""))} aria-label={`${label} axis`} placeholder="0-180" /></td>
                        {lens.id === "progressive" && <td><input className="input" value={rx[side].add} onChange={(e) => setEye(side, "add", e.target.value)} aria-label={`${label} ADD`} placeholder="+1.50" /></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {!rx.later && (
                <label className="field" style={{ marginTop: 10, maxWidth: 200 }}>
                  <span>PD (pupil distance, mm)</span>
                  <input className="input" inputMode="numeric" value={rx.pd} onChange={(e) => setRx((r) => ({ ...r, pd: e.target.value.replace(/[^\d.]/g, "") }))} placeholder="e.g. 62" />
                </label>
              )}
            </div>
          )}

          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="qty" aria-label="Quantity">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Less">−</button>
              <span>{qty}</span>
              <button onClick={() => setQty((q) => Math.min(10, q + 1))} aria-label="More">+</button>
            </div>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={!v.stock} onClick={() => add(false)}>
              Add to cart · {formatPrice(unit * qty)}
            </button>
            <button className="btn btn-dark" disabled={!v.stock} onClick={() => add(true)}>Buy now</button>
          </div>

          <div className="values" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            <div className="small row"><TruckIcon width={20} /> Free delivery over Rs 5,000</div>
            <div className="small row"><ReturnIcon width={20} /> 7-day returns</div>
            <div className="small row"><ShieldIcon width={20} /> 1-year warranty</div>
          </div>

          <div>
            <b>Frame details</b>
            <div className="specs" style={{ marginTop: 10 }}>
              <div><b>Shape</b>{p.shape[0].toUpperCase() + p.shape.slice(1)}</div>
              <div><b>Material</b>{p.material === "tr90" ? "TR90 (flexible)" : p.material[0].toUpperCase() + p.material.slice(1)}</div>
              <div><b>Frame width</b>{p.size.frameWidth ?? "-"} mm</div>
              <div><b>Lens · Bridge · Temple</b>{p.size.lensWidth ?? "-"} · {p.size.bridge ?? "-"} · {p.size.temple ?? "-"} mm</div>
              <div><b>Rim</b>{p.rim === "full" ? "Full rim" : p.rim === "half" ? "Half rim" : "Rimless"}</div>
              <div><b>Lens tint</b>{TINTS[p.model.tint ?? "clear"]?.label}</div>
            </div>
          </div>
        </div>
      </div>

      {data.related.length > 0 && (
        <section style={{ paddingBottom: 60 }}>
          <h2>You may also like</h2>
          <div className="products">{data.related.slice(0, 4).map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </div>
  );
}
