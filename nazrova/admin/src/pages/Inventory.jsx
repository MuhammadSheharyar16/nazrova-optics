import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CATEGORIES } from "@nazrova/shared";
import { FrameThumb } from "@nazrova/shared/react";
import { api, download, money, dateTime } from "../api.js";
import { useAdmin } from "../App.jsx";
import { Modal, SearchBox, StockCell, swatchStyle } from "../components/ui.jsx";

const REASONS = [
  ["restock", "New stock arrived"],
  ["count", "Stock count correction"],
  ["return", "Customer return"],
  ["damage", "Damaged / lost"],
  ["adjust", "Other adjustment"],
];
const REASON_LABEL = { ...Object.fromEntries(REASONS), sale: "Sold", cancel: "Order cancelled" };

function AdjustModal({ row, onClose, onDone }) {
  const [mode, setMode] = useState("add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("restock");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const n = Math.abs(Math.round(Number(qty) || 0));
  const change = mode === "add" ? n : mode === "remove" ? -n : n - row.stock;

  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      const r = await api(`/admin/inventory/${row.id}/adjust`, { method: "POST", body: { change, reason: mode === "set" ? "count" : reason, note } });
      onDone(r.stock);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <Modal title={`Update stock · ${row.name}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="row"><span className="sw" style={swatchStyle(row.color_hex)} /> {row.color_name} · <code>{row.sku}</code> · now <b>{row.stock}</b></div>
        <div className="seg">
          {[["add", "Add"], ["remove", "Remove"], ["set", "Set exact count"]].map(([id, l]) => (
            <button type="button" key={id} className={mode === id ? "on" : ""} onClick={() => { setMode(id); setReason(id === "add" ? "restock" : id === "remove" ? "damage" : "count"); }}>{l}</button>
          ))}
        </div>
        <label className="f"><span>{mode === "set" ? "Units on the shelf" : "Units"}</span><input className="input" type="number" min="0" required autoFocus value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        {mode !== "set" && (
          <label className="f"><span>Reason</span>
            <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.filter(([id]) => (mode === "add" ? ["restock", "return", "count", "adjust"] : ["damage", "count", "adjust"]).includes(id)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select>
          </label>
        )}
        <label className="f"><span>Note (optional)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. supplier invoice #" /></label>
        <div className="muted">New stock will be <b>{Math.max(0, row.stock + change)}</b> ({change >= 0 ? "+" : ""}{change})</div>
        {error && <div className="err">{error}</div>}
        <button className="btn" disabled={!change}>Save</button>
      </form>
    </Modal>
  );
}

function HistoryModal({ row, onClose }) {
  const [list, setList] = useState(null);
  useEffect(() => { api("/admin/inventory/movements", { query: { variantId: row.id } }).then(setList); }, [row.id]);
  return (
    <Modal title={`Stock history · ${row.sku}`} onClose={onClose}>
      {!list ? <div className="spinner" /> : !list.length ? <div className="muted">No movements yet.</div> : (
        <table className="t">
          <thead><tr><th>When</th><th>Change</th><th>Reason</th><th className="num">After</th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id}>
                <td className="small">{dateTime(m.created_at)}{m.user_name && <div className="muted">{m.user_name}</div>}</td>
                <td><b style={{ color: m.change > 0 ? "var(--ok)" : "var(--bad)" }}>{m.change > 0 ? "+" : ""}{m.change}</b></td>
                <td className="small">{REASON_LABEL[m.reason] ?? m.reason}{m.ref && <div className="muted">{m.ref}</div>}</td>
                <td className="num">{m.stock_after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

export default function Inventory() {
  const { notify } = useAdmin();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get("filter") || "";
  const [q, setQ] = useState(sp.get("q") || "");
  const [category, setCategory] = useState("");
  const [rows, setRows] = useState(null);
  const [adjust, setAdjust] = useState(null);
  const [history, setHistory] = useState(null);

  const load = () => api("/admin/inventory", { query: { q, filter, category } }).then(setRows);
  useEffect(() => { load(); }, [q, filter, category]);

  const units = rows?.reduce((s, r) => s + r.stock, 0) ?? 0;
  const value = rows?.reduce((s, r) => s + r.stock * r.price, 0) ?? 0;

  return (
    <>
      <div className="page-head">
        <div><h1>Stock</h1><div className="muted">{rows ? `${rows.length} SKUs · ${units} units · ${money(value)} at retail` : "…"}</div></div>
        <span className="spacer" />
        <button className="btn ghost" onClick={() => download("/admin/inventory/export.csv", "nazrova-stock.csv").catch((e) => notify(e.message))}>Export CSV</button>
      </div>
      <div className="row wrap-row" style={{ marginBottom: 14 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search product, SKU, colour…" />
        <div className="seg">
          {[["", "All"], ["low", "Low stock"], ["out", "Sold out"]].map(([id, l]) => (
            <button key={id} className={filter === id ? "on" : ""} onClick={() => setSp(id ? { filter: id } : {})}>{l}</button>
          ))}
        </div>
        <select className="input" style={{ width: 180 }} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : (
          <table className="t">
            <thead><tr><th></th><th>Product / colour</th><th>SKU</th><th className="num">In stock</th><th className="num">Alert at</th><th className="num">Sold 30d</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><div className="thumb"><FrameThumb model={{ ...JSON.parse(r.model_json || "{}"), shape: r.shape, material: r.material, rim: r.rim }} color={r.color_hex} fill={0.95} /></div></td>
                  <td><b>{r.name}</b><div className="muted small"><span className="sw" style={{ ...swatchStyle(r.color_hex), width: 10, height: 10 }} /> {r.color_name}{!r.active && " · hidden"}</div></td>
                  <td><code>{r.sku}</code></td>
                  <td className="num"><StockCell stock={r.stock} low={r.low_stock} /></td>
                  <td className="num">
                    <input className="input" type="number" min="0" defaultValue={r.low_stock} style={{ width: 64, padding: "4px 6px" }} aria-label={`Low stock alert for ${r.sku}`}
                      onBlur={(e) => { const v = Number(e.target.value); if (v !== r.low_stock) api(`/admin/inventory/${r.id}`, { method: "PATCH", body: { lowStock: v } }).then(() => { notify("Alert level saved"); load(); }); }} />
                  </td>
                  <td className="num">{r.sold30}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn sm" onClick={() => setAdjust(r)}>Update</button>{" "}
                    <button className="btn sm ghost" onClick={() => setHistory(r)}>History</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {adjust && <AdjustModal row={adjust} onClose={() => setAdjust(null)} onDone={(stock) => { notify(`${adjust.sku} is now ${stock}`); setAdjust(null); load(); }} />}
      {history && <HistoryModal row={history} onClose={() => setHistory(null)} />}
    </>
  );
}
