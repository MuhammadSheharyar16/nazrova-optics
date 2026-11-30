import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import { cartItemsForApi, useQuote, Summary } from "./Cart.jsx";

const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala", "Hyderabad", "Other"];

/** Sends the browser to a payment gateway's hosted page (form POST). */
function goToGateway({ url, fields }) {
  const f = document.createElement("form");
  f.method = "POST";
  f.action = url;
  for (const [k, v] of Object.entries(fields)) {
    const i = document.createElement("input");
    i.type = "hidden"; i.name = k; i.value = v;
    f.appendChild(i);
  }
  document.body.appendChild(f);
  f.submit();
}

export default function Checkout() {
  const { cart, clearCart, user, meta } = useStore();
  const nav = useNavigate();
  const coupon = sessionStorage.getItem("nazrova_coupon") || "";
  const { quote, error: quoteError } = useQuote(cart, coupon);
  const [form, setForm] = useState({ name: user?.name || "", phone: user?.phone || "", email: user?.email || "", city: "Lahore", address: "", notes: "" });
  const [pay, setPay] = useState("cod");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const placed = useRef(false); // stops the empty-cart redirect after a successful order

  if (!cart.length && !placed.current) return <Navigate to="/cart" replace />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/orders", { method: "POST", body: { customer: form, items: cartItemsForApi(cart), couponCode: coupon || null, paymentMethod: pay } });
      placed.current = true;
      sessionStorage.removeItem("nazrova_coupon");
      clearCart();
      if (r.payment?.url) return goToGateway(r.payment);
      nav(`/order/${r.order.number}?phone=${encodeURIComponent(form.phone)}`, { state: { justPlaced: true, paymentError: r.payment?.error } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <div className="page-head">
        <div className="breadcrumb"><Link to="/cart">Cart</Link> / Checkout</div>
        <h1 style={{ fontSize: "2.4rem", marginTop: 8 }}>Checkout</h1>
      </div>
      <form className="cart-layout" onSubmit={submit}>
        <div className="stack">
          <div className="card pad stack">
            <h3>Delivery details</h3>
            {!user && <p className="small muted" style={{ margin: 0 }}>Have an account? <Link className="link" to="/account" state={{ from: "/checkout" }}>Log in</Link> to see this order later.</p>}
            <div className="grid-2">
              <label className="field"><span>Full name</span><input className="input" required value={form.name} onChange={set("name")} autoComplete="name" /></label>
              <label className="field"><span>Mobile number</span><input className="input" required value={form.phone} onChange={set("phone")} placeholder="03xx xxxxxxx" inputMode="tel" autoComplete="tel" /></label>
            </div>
            <div className="grid-2">
              <label className="field"><span>Email (optional)</span><input className="input" type="email" value={form.email} onChange={set("email")} autoComplete="email" /></label>
              <label className="field"><span>City</span>
                <select className="input" value={form.city} onChange={set("city")}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
            </div>
            <label className="field"><span>Full address</span><textarea className="input" required value={form.address} onChange={set("address")} placeholder="House, street, area" autoComplete="street-address" /></label>
            <label className="field"><span>Note for us (optional)</span><input className="input" value={form.notes} onChange={set("notes")} placeholder="e.g. call before delivery" /></label>
          </div>
          <div className="card pad stack">
            <h3>Payment</h3>
            {meta?.paymentMethods.map((m) => (
              <button type="button" key={m.id} className={"pay-opt" + (pay === m.id ? " on" : "")} disabled={!m.enabled} onClick={() => setPay(m.id)}>
                <span className="dot" style={{ width: 18, height: 18, borderRadius: "50%", border: pay === m.id ? "5px solid var(--violet)" : "2px solid var(--line)" }} />
                <b style={{ flex: 1 }}>{m.label}</b>
                {!m.enabled && <span className="badge badge-soft">Coming soon</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="stack">
          {(error || quoteError) && <div className="error-box" role="alert">{error || quoteError}</div>}
          <Summary quote={quote}>
            <div className="small muted" style={{ marginTop: 10 }}>{cart.reduce((s, l) => s + l.qty, 0)} item(s)</div>
            <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={busy || !quote}>
              {busy ? "Placing order…" : pay === "cod" ? "Place order (Cash on Delivery)" : "Continue to payment"}
            </button>
            <p className="small muted center" style={{ marginBottom: 0 }}>By ordering you agree to our 7-day return policy.</p>
          </Summary>
        </div>
      </form>
    </div>
  );
}
