import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAdmin } from "../App.jsx";
import { api } from "../api.js";

const I = ({ d }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const ICONS = {
  dash: <I d={<><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>} />,
  orders: <I d={<><path d="M5 8h14l-1.2 12H6.2L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>} />,
  products: <I d={<><circle cx="7" cy="13" r="4" /><circle cx="17" cy="13" r="4" /><path d="M11 12q1-2 2 0M3 12 2 9M21 12l1-3" /></>} />,
  stock: <I d={<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>} />,
  customers: <I d={<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3 2.3 3.5 5" /></>} />,
  eye: <I d={<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>} />,
  coupon: <I d={<><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2V8Z" /><path d="M9 9h.01M15 15h.01M15 9l-6 6" /></>} />,
  settings: <I d={<><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12a7 7 0 0 0 .1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z" /></>} />,
};

export default function Layout({ children }) {
  const { user, logout } = useAdmin();
  const loc = useLocation();
  const [counts, setCounts] = useState({});
  useEffect(() => {
    api("/admin/stats").then((s) => setCounts({ orders: s.pendingOrders, stock: s.lowStock.length, eye: s.openAppointments })).catch(() => {});
  }, [loc.pathname]);

  const links = [
    ["/", "Dashboard", "dash"],
    ["/orders", "Orders", "orders", counts.orders],
    ["/products", "Products", "products"],
    ["/inventory", "Stock", "stock", counts.stock],
    ["/customers", "Customers", "customers"],
    ["/appointments", "Eye tests", "eye", counts.eye],
    ["/coupons", "Coupons", "coupon"],
    ["/settings", "Settings", "settings"],
  ];
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#3A1D4A" /><circle cx="21" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" /><circle cx="43" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" /><path d="M30 31q2-4 4 0" fill="none" stroke="#F5A623" strokeWidth="4" strokeLinecap="round" /></svg>
          nazrova <small>ADMIN</small>
        </div>
        <nav>
          {links.map(([to, label, icon, n]) => (
            <NavLink key={to} to={to} end={to === "/"}>
              {ICONS[icon]} {label} {n > 0 && <span className="n">{n}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="me">
          <b>{user.name}</b>
          {user.email} · {user.role}
          <div className="row" style={{ marginTop: 10 }}>
            <a className="btn sm ghost" href={import.meta.env.DEV ? "http://localhost:5180/" : "/"} target="_blank" rel="noreferrer" style={{ background: "transparent", color: "#fff", borderColor: "#4a3a58" }}>View shop ↗</a>
            <button className="btn sm ghost" onClick={logout} style={{ background: "transparent", color: "#fff", borderColor: "#4a3a58" }}>Log out</button>
          </div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
