import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ORDER_STATUSES } from "@nazrova/shared";
import { FrameThumb } from "@nazrova/shared/react";
import { api, money, dateTime } from "../api.js";
import { useAdmin } from "../App.jsx";
import { PayBadge, StatusBadge } from "../components/ui.jsx";

const NEXT = { pending: "confirmed", confirmed: "processing", processing: "shipped", shipped: "delivered" };

function Rx({ rx }) {
  if (!rx) return null;
  if (rx.later) return <div className="small" style={{ color: "var(--warn)", fontWeight: 700 }}>Prescription: customer will send on WhatsApp</div>;
  const eye = (e) => `SPH ${e.sph || "0"} · CYL ${e.cyl || "0"} · Axis ${e.axis || "-"}${e.add ? " · ADD " + e.add : ""}`;
  return <div className="small" style={{ background: "var(--lilac-2)", padding: "6px 10px", borderRadius: 8, marginTop: 4 }}>R: {eye(rx.right)}<br />L: {eye(rx.left)}{rx.pd && <><br />PD {rx.pd} mm</>}</div>;
}

export default function OrderDetail() {
  const { id } = useParams();
  const { notify } = useAdmin();
  const [o, setO] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { api(`/admin/orders/${id}`).then(setO).catch((e) => setError(e.message)); }, [id]);
  if (error && !o) return <div className="err">{error}</div>;
  if (!o) return <div className="spinner" />;

  async function update(body, msg) {
    if (body.status === "cancelled" && !window.confirm("Cancel this order? Its items will go back into stock.")) return;
    setBusy(true);
    setError("");
    try {
      setO(await api(`/admin/orders/${id}`, { method: "PATCH", body }));
      setNote("");
      notify(msg);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const next = NEXT[o.status];
  const label = (s) => ORDER_STATUSES.find((x) => x.id === s)?.label ?? s;
  const wa = "https://wa.me/" + o.phone.replace(/\D/g, "").replace(/^0/, "92");

  return (
    <>
      <div className="page-head">
        <div><div className="small muted"><Link to="/orders">Orders</Link> /</div><h1>{o.number}</h1></div>
        <StatusBadge status={o.status} /><PayBadge status={o.payment_status} />
        <span className="spacer" />
        {next && <button className="btn alt" disabled={busy} onClick={() => update({ status: next, note }, `Marked as ${label(next)}`)}>Mark as {label(next)} →</button>}
        {!["cancelled", "delivered"].includes(o.status) && <button className="btn danger" disabled={busy} onClick={() => update({ status: "cancelled", note }, "Order cancelled, stock returned")}>Cancel order</button>}
      </div>
      {error && <div className="err" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="grid g21">
        <div className="stack">
          <div className="card flush">
            <table className="t">
              <thead><tr><th></th><th>Item</th><th>Lens</th><th className="num">Qty</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td><div className="thumb"><FrameThumb model={i.model ?? {}} color={i.colorHex} fill={0.95} /></div></td>
                    <td><b>{i.name}</b><div className="muted small">{i.color_name} · <code>{i.sku}</code></div></td>
                    <td>{i.lens_label}{i.lens_price ? <span className="muted small"> (+{money(i.lens_price)})</span> : null}<Rx rx={i.prescription} /></td>
                    <td className="num">{i.qty}</td>
                    <td className="num">{money((i.frame_price + i.lens_price) * i.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ padding: "12px 18px", borderTop: "1px solid var(--line)" }}>
              {[["Subtotal", money(o.subtotal)], o.discount ? [`Discount (${o.coupon_code})`, "− " + money(o.discount)] : null, ["Delivery", o.shipping ? money(o.shipping) : "Free"]].filter(Boolean).map(([k, v]) => (
                <div key={k} className="row"><span className="muted">{k}</span><span className="spacer" />{v}</div>
              ))}
              <div className="row" style={{ fontSize: "1.1rem", marginTop: 6 }}><b>Total</b><span className="spacer" /><b>{money(o.total)}</b></div>
            </div>
          </div>
          <div className="card">
            <h2>Timeline</h2>
            {o.events.map((e, k) => (
              <div key={k} className="row" style={{ alignItems: "flex-start", padding: "6px 0" }}>
                <StatusBadge status={e.status} />
                <div style={{ flex: 1 }}>{e.note}</div>
                <span className="muted small">{dateTime(e.created_at)}</span>
              </div>
            ))}
            <div className="row" style={{ marginTop: 10 }}>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (e.g. courier tracking number)" />
              <button className="btn ghost" disabled={!note || busy} onClick={() => update({ note }, "Note added")}>Add note</button>
            </div>
          </div>
        </div>
        <div className="stack">
          <div className="card">
            <h2>Customer</h2>
            <b>{o.customer_name}</b>
            <div>{o.phone}{o.email && <> · {o.email}</>}</div>
            <div className="muted" style={{ marginTop: 6 }}>{o.address}<br />{o.city}</div>
            {o.notes && <div className="okmsg" style={{ marginTop: 10 }}>Note: {o.notes}</div>}
            <div className="row" style={{ marginTop: 12 }}>
              <a className="btn sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
              <a className="btn sm ghost" href={`tel:${o.phone}`}>Call</a>
            </div>
          </div>
          <div className="card stack">
            <h2>Payment</h2>
            <div>{o.payment_method === "cod" ? "Cash on Delivery" : o.payment_method} · <PayBadge status={o.payment_status} /></div>
            <label className="f"><span>Change payment status</span>
              <select className="input" value={o.payment_status} onChange={(e) => update({ paymentStatus: e.target.value }, "Payment status updated")}>
                {["unpaid", "pending", "paid", "refunded", "failed"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <div className="muted small">Placed {dateTime(o.created_at)}</div>
          </div>
        </div>
      </div>
    </>
  );
}
