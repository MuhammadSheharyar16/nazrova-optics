import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { formatPrice } from "@nazrova/shared";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import ProductCard from "../components/ProductCard.jsx";
import { OrderView } from "./Order.jsx";

function AuthForms() {
  const { login } = useStore();
  const nav = useNavigate();
  const { state } = useLocation();
  const [tab, setTab] = useState("login");
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api(tab === "login" ? "/auth/login" : "/auth/register", { method: "POST", body: f });
      login(r.token, r.user);
      if (state?.from) nav(state.from);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap" style={{ maxWidth: 460, padding: "50px 20px" }}>
      <div className="card pad">
        <div className="tabs">
          <button className={tab === "login" ? "on" : ""} onClick={() => setTab("login")}>Log in</button>
          <button className={tab === "register" ? "on" : ""} onClick={() => setTab("register")}>Create account</button>
        </div>
        <form className="stack" onSubmit={submit}>
          {tab === "register" && (
            <>
              <label className="field"><span>Full name</span><input className="input" required value={f.name} onChange={set("name")} autoComplete="name" /></label>
              <label className="field"><span>Mobile (optional)</span><input className="input" value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" /></label>
            </>
          )}
          <label className="field"><span>Email</span><input className="input" type="email" required value={f.email} onChange={set("email")} autoComplete="email" /></label>
          <label className="field"><span>Password</span><input className="input" type="password" required minLength={tab === "register" ? 8 : 1} value={f.password} onChange={set("password")} autoComplete={tab === "login" ? "current-password" : "new-password"} /></label>
          {error && <div className="error-box" role="alert">{error}</div>}
          <button className="btn btn-dark btn-block" disabled={busy}>{busy ? "Please wait…" : tab === "login" ? "Log in" : "Create account"}</button>
        </form>
      </div>
    </div>
  );
}

export default function Account() {
  const { user, logout, meta, wishlist } = useStore();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("tab") || "orders";
  const [orders, setOrders] = useState(null);
  const [wish, setWish] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (!user) return;
    if (tab === "orders") api("/account/orders").then(setOrders).catch(() => setOrders([]));
    if (tab === "wishlist") api("/account/wishlist").then(setWish).catch(() => setWish([]));
  }, [user, tab, wishlist.length]);

  if (!user) return <AuthForms />;

  return (
    <div className="wrap" style={{ paddingBottom: 60 }}>
      <div className="page-head row" style={{ flexWrap: "wrap" }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: "2.2rem" }}>Hi, {user.name.split(" ")[0]}</h1>
          <p className="muted" style={{ margin: 0 }}>{user.email}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={logout}>Log out</button>
      </div>
      <div className="tabs">
        <button className={tab === "orders" ? "on" : ""} onClick={() => setSp({ tab: "orders" })}>My orders</button>
        <button className={tab === "wishlist" ? "on" : ""} onClick={() => setSp({ tab: "wishlist" })}>Wishlist</button>
      </div>
      {tab === "orders" && (!orders ? <div className="spinner" /> : !orders.length ? (
        <div className="empty"><h3>No orders yet</h3><Link className="btn btn-primary" to="/shop">Start shopping</Link></div>
      ) : (
        <div className="stack">
          {orders.map((o) => (
            <div key={o.number} className="card">
              <button className="pad row" style={{ width: "100%", border: 0, background: "none", textAlign: "left" }} onClick={() => setOpen(open === o.number ? null : o.number)} aria-expanded={open === o.number}>
                <b style={{ flex: 1 }}>{o.number}</b>
                <span className="muted small">{new Date(o.createdAt + "Z").toLocaleDateString()}</span>
                <span className="badge badge-soft">{meta?.orderStatuses.find((s) => s.id === o.status)?.label}</span>
                <b>{formatPrice(o.total)}</b>
              </button>
              {open === o.number && <div className="pad" style={{ paddingTop: 0 }}><OrderView order={o} statuses={meta?.orderStatuses} /></div>}
            </div>
          ))}
        </div>
      ))}
      {tab === "wishlist" && (!wish ? <div className="spinner" /> : !wish.length ? (
        <div className="empty"><h3>Your wishlist is empty</h3><p className="muted">Tap the heart on any frame to save it here.</p></div>
      ) : <div className="products">{wish.map((p) => <ProductCard key={p.id} p={p} />)}</div>)}
    </div>
  );
}
