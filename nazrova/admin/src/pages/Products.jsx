import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CATEGORIES } from "@nazrova/shared";
import { FrameThumb } from "@nazrova/shared/react";
import { api, money } from "../api.js";
import { SearchBox, swatchStyle } from "../components/ui.jsx";

export default function Products() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);

  useEffect(() => { api("/admin/products", { query: { q, category, status } }).then(setRows); }, [q, category, status]);

  return (
    <>
      <div className="page-head">
        <div><h1>Products</h1><div className="muted">{rows ? `${rows.length} frames` : "…"}</div></div>
        <span className="spacer" />
        <Link to="/products/new" className="btn alt">+ Add product</Link>
      </div>
      <div className="row wrap-row" style={{ marginBottom: 14 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, SKU, colour…" />
        <select className="input" style={{ width: 180 }} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <div className="seg">
          {[["", "All"], ["active", "On website"], ["hidden", "Hidden"]].map(([id, label]) => (
            <button key={id} className={status === id ? "on" : ""} onClick={() => setStatus(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : (
          <table className="t">
            <thead><tr><th></th><th>Product</th><th>Category</th><th>Colours</th><th className="num">Price</th><th className="num">Stock</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((p) => {
                const low = p.variants.some((v) => v.stock <= v.lowStock);
                return (
                  <tr key={p.id} className="click" onClick={() => nav(`/products/${p.id}`)}>
                    <td><div className="thumb">{p.photos?.main || p.photos?.front ? <img src={p.photos.main || p.photos.front} alt="" /> : <FrameThumb model={p.model} color={p.variants[0]?.colorHex} fill={0.95} />}</div></td>
                    <td><b>{p.name}</b><div className="muted small">{p.shape} · {p.material} · {p.rim} rim</div></td>
                    <td>{CATEGORIES.find((c) => c.id === p.category)?.label}</td>
                    <td>{p.variants.map((v) => <span key={v.id} className="sw" title={`${v.colorName}: ${v.stock}`} style={{ ...swatchStyle(v.colorHex), marginRight: 4 }} />)}</td>
                    <td className="num">{money(p.price)}{p.comparePrice ? <div className="muted small"><s>{money(p.comparePrice)}</s></div> : null}</td>
                    <td className="num"><span className={"stock " + (p.stock === 0 ? "out" : low ? "low" : "")}>{p.stock}</span></td>
                    <td>{p.active ? <span className="badge" style={{ color: "#2F855A", background: "#2F855A18" }}>On website</span> : <span className="badge" style={{ color: "#6E6478", background: "#6E647818" }}>Hidden</span>}
                      {p.featured && <span className="badge plain" style={{ background: "#F5A62333", color: "#8a5a00", marginLeft: 4 }}>★ Featured</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
