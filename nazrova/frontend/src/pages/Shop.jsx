import { useEffect, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import ProductCard from "../components/ProductCard.jsx";

const PRICE = [
  { id: "", label: "Any price" },
  { id: "0-2500", label: "Under Rs 2,500" },
  { id: "2500-4000", label: "Rs 2,500 – 4,000" },
  { id: "4000-99999", label: "Above Rs 4,000" },
];

export default function Shop() {
  const { category } = useParams();
  const [sp, setSp] = useSearchParams();
  const { meta } = useStore();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const f = {
    q: sp.get("q") || "", shape: sp.get("shape") || "", gender: sp.get("gender") || "", material: sp.get("material") || "",
    rim: sp.get("rim") || "", price: sp.get("price") || "", sort: sp.get("sort") || "", face: sp.get("face") || "",
  };
  const faceShapes = (f.face && meta?.faceShapes?.[f.face]?.picks) || null;
  const key = category + sp.toString();

  useEffect(() => {
    setItems(null);
    const [min, max] = f.price ? f.price.split("-") : [];
    api("/products", {
      query: { category, q: f.q, shape: f.shape || faceShapes?.join(","), gender: f.gender, material: f.material, rim: f.rim, min, max, sort: f.sort },
    }).then(setItems).catch((e) => setError(e.message));
  }, [key, meta]);

  const set = (k, v) => {
    const n = new URLSearchParams(sp);
    if (!v || n.get(k) === v) n.delete(k); else n.set(k, v);
    setSp(n, { replace: true });
  };
  const cat = meta?.categories.find((c) => c.id === category);
  const active = ["shape", "gender", "material", "rim", "price", "q", "face"].filter((k) => f[k]).length;

  return (
    <div className="wrap">
      <div className="page-head">
        <div className="breadcrumb"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link>{cat && <> / {cat.label}</>}</div>
        <h1 style={{ fontSize: "2.4rem", marginTop: 8 }}>{f.q ? `Results for “${f.q}”` : cat?.label ?? "All frames"}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {faceShapes ? `Frames that suit a ${meta.faceShapes[f.face].label.toLowerCase()} face. ${meta.faceShapes[f.face].tip}` : cat?.blurb ?? "Every Nazrova frame, with a 3D view and AI try-on."}
        </p>
      </div>
      <div className="shop">
        <aside className="filters" aria-label="Filters">
          <h4>Category</h4>
          <div className="opts">
            <Link className={"chip" + (!category ? " on" : "")} to={{ pathname: "/shop", search: sp.toString() }}>All</Link>
            {meta?.categories.map((c) => (
              <Link key={c.id} className={"chip" + (category === c.id ? " on" : "")} to={{ pathname: `/shop/${c.id}`, search: sp.toString() }}>{c.label}</Link>
            ))}
          </div>
          <h4>Frame shape</h4>
          <div className="opts">
            {meta?.shapes.map((s) => (
              <button key={s.id} className={"chip" + (f.shape === s.id ? " on" : "")} onClick={() => set("shape", s.id)} title={s.label}
                style={{ padding: "4px 10px 4px 6px" }}>
                <span style={{ width: 34, height: 18, display: "inline-block" }}><FrameThumb model={{ shape: s.id, material: "acetate" }} color={f.shape === s.id ? "#ffffff" : "#3A1D4A"} fill={1} /></span>
                {s.label}
              </button>
            ))}
          </div>
          <h4>For</h4>
          <div className="opts">{meta?.genders.map((g) => <button key={g.id} className={"chip" + (f.gender === g.id ? " on" : "")} onClick={() => set("gender", g.id)}>{g.label}</button>)}</div>
          <h4>Material</h4>
          <div className="opts">{meta?.materials.map((m) => <button key={m.id} className={"chip" + (f.material === m.id ? " on" : "")} onClick={() => set("material", m.id)}>{m.label}</button>)}</div>
          <h4>Rim</h4>
          <div className="opts">{meta?.rims.map((m) => <button key={m.id} className={"chip" + (f.rim === m.id ? " on" : "")} onClick={() => set("rim", m.id)}>{m.label}</button>)}</div>
          <h4>Price</h4>
          <div className="opts">{PRICE.slice(1).map((p) => <button key={p.id} className={"chip" + (f.price === p.id ? " on" : "")} onClick={() => set("price", p.id)}>{p.label}</button>)}</div>
          {active > 0 && <button className="link" style={{ marginTop: 18 }} onClick={() => setSp({}, { replace: true })}>Clear all filters</button>}
        </aside>
        <div>
          <div className="shop-top">
            <span className="muted small">{items ? `${items.length} frames` : "Loading…"}</span>
            <span className="spacer" />
            <label className="small" htmlFor="sort">Sort</label>
            <select id="sort" className="input" style={{ width: 200 }} value={f.sort} onChange={(e) => set("sort", e.target.value)}>
              <option value="">Recommended</option>
              <option value="popular">Most popular</option>
              <option value="new">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </div>
          {error && <div className="error-box">{error}</div>}
          {!items ? <div className="spinner" /> : items.length ? (
            <div className="products">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          ) : (
            <div className="empty">
              <div className="thumb"><FrameThumb model={{ shape: "round" }} color="#B9A2DA" /></div>
              <h3>No frames match these filters</h3>
              <button className="btn btn-ghost" onClick={() => setSp({}, { replace: true })}>Clear filters</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
