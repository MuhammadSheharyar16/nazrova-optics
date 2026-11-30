import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ORDER_STATUSES } from "@nazrova/shared";
import { api, money, dateTime } from "../api.js";
import { PayBadge, SearchBox, StatusBadge } from "../components/ui.jsx";

export default function Orders() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const status = sp.get("status") || "";
  const [q, setQ] = useState(sp.get("q") || "");
  const [rows, setRows] = useState(null);

  useEffect(() => { setRows(null); api("/admin/orders", { query: { status, q } }).then(setRows); }, [status, q]);

  return (
    <>
      <div className="page-head"><div><h1>Orders</h1><div className="muted">{rows ? `${rows.length} orders` : "…"}</div></div></div>
      <div className="row wrap-row" style={{ marginBottom: 14 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Order #, name, phone, city…" />
        <div className="seg" style={{ flexWrap: "wrap" }}>
          <button className={!status ? "on" : ""} onClick={() => setSp({})}>All</button>
          {ORDER_STATUSES.map((s) => <button key={s.id} className={status === s.id ? "on" : ""} onClick={() => setSp({ status: s.id })}>{s.label}</button>)}
        </div>
      </div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : !rows.length ? <div className="muted" style={{ padding: 20 }}>No orders found.</div> : (
          <table className="t">
            <thead><tr><th>Order</th><th>Customer</th><th>City</th><th className="num">Items</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="click" onClick={() => nav(`/orders/${o.id}`)}>
                  <td><b>{o.number}</b><div className="muted small">{dateTime(o.created_at)}</div></td>
                  <td>{o.customer_name}<div className="muted small">{o.phone}</div></td>
                  <td>{o.city}</td>
                  <td className="num">{o.units}</td>
                  <td className="num"><b>{money(o.total)}</b></td>
                  <td><div className="small">{o.payment_method === "cod" ? "COD" : o.payment_method}</div><PayBadge status={o.payment_status} /></td>
                  <td><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
