import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ORDER_STATUSES } from "@nazrova/shared";
import { api, money, dateTime } from "../api.js";
import { DailyBars, HBars } from "../components/Charts.jsx";
import { StatusBadge, swatchStyle } from "../components/ui.jsx";

function Kpi({ label, value, sub }) {
  return <div className="card kpi"><div className="label">{label}</div><div className="value">{value}</div><div className="sub">{sub}</div></div>;
}

export default function Dashboard() {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  const nav = useNavigate();
  useEffect(() => { api("/admin/stats").then(setS).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="err">{error}</div>;
  if (!s) return <div className="spinner" />;

  const change = s.lastMonth.revenue ? Math.round(((s.month.revenue - s.lastMonth.revenue) / s.lastMonth.revenue) * 100) : null;
  const last30 = s.daily.reduce((a, d) => a + d.revenue, 0);

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><div className="muted">How the store is doing today</div></div>
        <span className="spacer" />
        <Link to="/products/new" className="btn alt">+ Add product</Link>
      </div>

      <div className="grid g4">
        <Kpi label="Revenue this month" value={money(s.month.revenue)}
          sub={change == null ? `${s.month.orders} orders` : <><span className={change >= 0 ? "up" : "down"}>{change >= 0 ? "▲" : "▼"} {Math.abs(change)}%</span> vs last month</>} />
        <Kpi label="Today" value={money(s.today.revenue)} sub={`${s.today.orders} order${s.today.orders === 1 ? "" : "s"}`} />
        <Kpi label="To process" value={s.pendingOrders} sub={<Link to="/orders?status=pending" style={{ color: "var(--violet)", fontWeight: 700 }}>Open orders →</Link>} />
        <Kpi label="Stock on hand" value={s.stockUnits.toLocaleString()} sub={`${money(s.stockValue)} at retail · ${s.outOfStock} sold out`} />
      </div>

      <div className="grid g21" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="row"><h2 style={{ margin: 0 }}>Revenue, last 30 days</h2><span className="spacer" /><b>{money(last30)}</b></div>
          <div className="muted small" style={{ marginBottom: 10 }}>Cancelled orders not counted · average order {money(s.avgOrder)}</div>
          <DailyBars data={s.daily} />
        </div>
        <div className="card">
          <h2>Orders by status</h2>
          <HBars rows={ORDER_STATUSES.map((st) => ({ label: st.label, value: s.statusCounts.find((x) => x.status === st.id)?.n ?? 0, color: st.color }))} />
          <div className="muted small" style={{ marginTop: 14 }}>{s.customers} registered customers · {s.openAppointments} upcoming eye tests</div>
        </div>
      </div>

      <div className="grid g3" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Best sellers</h2>
          {s.topProducts.length ? <HBars rows={s.topProducts.map((p) => ({ label: p.name, value: p.units, display: `${p.units} sold` }))} /> : <div className="muted">No sales yet.</div>}
        </div>
        <div className="card flush">
          <div className="row" style={{ padding: "16px 18px 6px" }}><h2 style={{ margin: 0 }}>Low stock</h2><span className="spacer" /><Link className="small" style={{ color: "var(--violet)", fontWeight: 700 }} to="/inventory?filter=low">Restock →</Link></div>
          <table className="t">
            <tbody>
              {s.lowStock.length ? s.lowStock.map((v) => (
                <tr key={v.id} className="click" onClick={() => nav(`/inventory?q=${encodeURIComponent(v.sku)}`)}>
                  <td><span className="sw" style={swatchStyle(v.color_hex)} /> {v.name}<div className="muted small">{v.color_name} · {v.sku}</div></td>
                  <td className="num"><span className={"stock " + (v.stock ? "low" : "out")}>{v.stock}</span></td>
                </tr>
              )) : <tr><td className="muted">All stock levels are healthy.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card flush">
          <div className="row" style={{ padding: "16px 18px 6px" }}><h2 style={{ margin: 0 }}>Latest orders</h2><span className="spacer" /><Link className="small" style={{ color: "var(--violet)", fontWeight: 700 }} to="/orders">All →</Link></div>
          <table className="t">
            <tbody>
              {s.recentOrders.map((o) => (
                <tr key={o.id} className="click" onClick={() => nav(`/orders/${o.id}`)}>
                  <td><b>{o.number}</b><div className="muted small">{o.customer_name} · {dateTime(o.created_at)}</div></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="num"><b>{money(o.total)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
