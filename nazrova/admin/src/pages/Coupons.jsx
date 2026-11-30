import { useEffect, useState } from "react";
import { api, money, date } from "../api.js";
import { useAdmin } from "../App.jsx";
import { Modal } from "../components/ui.jsx";

const EMPTY = { code: "", type: "percent", value: 10, minTotal: 0, maxUses: "", expiresAt: "", active: true };

function CouponForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  async function submit(e) {
    e.preventDefault();
    try {
      await api(f.id ? `/admin/coupons/${f.id}` : "/admin/coupons", { method: f.id ? "PUT" : "POST", body: f });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <Modal title={f.id ? "Edit coupon" : "New coupon"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="f"><span>Code</span><input className="input" required value={f.code} onChange={(e) => setF((x) => ({ ...x, code: e.target.value.toUpperCase() }))} placeholder="EID20" /></label>
        <div className="grid g2">
          <label className="f"><span>Type</span><select className="input" value={f.type} onChange={set("type")}><option value="percent">Percent off</option><option value="flat">Rupees off</option></select></label>
          <label className="f"><span>{f.type === "percent" ? "Percent" : "Rupees"}</span><input className="input" type="number" min="1" required value={f.value} onChange={set("value")} /></label>
        </div>
        <div className="grid g2">
          <label className="f"><span>Minimum cart (Rs)</span><input className="input" type="number" min="0" value={f.minTotal} onChange={set("minTotal")} /></label>
          <label className="f"><span>Max uses (blank = unlimited)</span><input className="input" type="number" min="1" value={f.maxUses ?? ""} onChange={set("maxUses")} /></label>
        </div>
        <label className="f"><span>Expires on (optional)</span><input className="input" type="date" value={f.expiresAt ?? ""} onChange={set("expiresAt")} /></label>
        <label className="check"><input type="checkbox" checked={f.active} onChange={set("active")} /> Active</label>
        {error && <div className="err">{error}</div>}
        <button className="btn">Save coupon</button>
      </form>
    </Modal>
  );
}

export default function Coupons() {
  const { notify } = useAdmin();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = () => api("/admin/coupons").then(setRows);
  useEffect(() => { load(); }, []);

  return (
    <>
      <div className="page-head">
        <div><h1>Coupons</h1><div className="muted">Discount codes customers can use at checkout</div></div>
        <span className="spacer" />
        <button className="btn alt" onClick={() => setEdit(EMPTY)}>+ New coupon</button>
      </div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : (
          <table className="t">
            <thead><tr><th>Code</th><th>Discount</th><th>Min. cart</th><th className="num">Used</th><th>Expires</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><code style={{ fontWeight: 800 }}>{c.code}</code></td>
                  <td>{c.type === "percent" ? `${c.value}% off` : `${money(c.value)} off`}</td>
                  <td>{c.min_total ? money(c.min_total) : "-"}</td>
                  <td className="num">{c.uses}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                  <td>{c.expires_at ? date(c.expires_at) : "Never"}</td>
                  <td>{c.active ? <span className="badge" style={{ color: "#2F855A", background: "#2F855A18" }}>Active</span> : <span className="badge" style={{ color: "#6E6478", background: "#6E647818" }}>Off</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn sm ghost" onClick={() => setEdit({ id: c.id, code: c.code, type: c.type, value: c.value, minTotal: c.min_total, maxUses: c.max_uses ?? "", expiresAt: c.expires_at ?? "", active: !!c.active })}>Edit</button>{" "}
                    <button className="btn sm danger" onClick={() => { if (window.confirm(`Delete coupon ${c.code}?`)) api(`/admin/coupons/${c.id}`, { method: "DELETE" }).then(() => { notify("Coupon deleted"); load(); }); }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {edit && <CouponForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); notify("Coupon saved"); load(); }} />}
    </>
  );
}
