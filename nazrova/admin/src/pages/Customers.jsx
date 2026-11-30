import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, money, date } from "../api.js";
import { SearchBox } from "../components/ui.jsx";

export default function Customers() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(null);
  useEffect(() => { api("/admin/customers", { query: { q } }).then(setRows); }, [q]);
  return (
    <>
      <div className="page-head"><div><h1>Customers</h1><div className="muted">{rows ? `${rows.length} registered customers` : "…"}</div></div></div>
      <div style={{ marginBottom: 14 }}><SearchBox value={q} onChange={setQ} placeholder="Name, email or phone…" /></div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : (
          <table className="t">
            <thead><tr><th>Customer</th><th>Phone</th><th className="num">Orders</th><th className="num">Spent</th><th>Last order</th><th>Joined</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="click" onClick={() => nav(`/orders?q=${encodeURIComponent(c.phone || c.name)}`)}>
                  <td><b>{c.name}</b><div className="muted small">{c.email}</div></td>
                  <td>{c.phone}</td>
                  <td className="num">{c.orders}</td>
                  <td className="num"><b>{money(c.spent)}</b></td>
                  <td>{date(c.last_order)}</td>
                  <td>{date(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="muted small">Guests who order without an account appear on the Orders page only.</p>
    </>
  );
}
