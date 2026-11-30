import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { formatPrice } from "@nazrova/shared";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import { TrashIcon } from "../components/Icons.jsx";

export const cartItemsForApi = (cart) =>
  cart.map((l) => ({ variantId: l.variantId, qty: l.qty, lensId: l.lens.id, prescription: l.prescription }));

/** Server-side price check for the cart (+ coupon). */
export function useQuote(cart, coupon) {
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!cart.length) { setQuote(null); return; }
    let live = true;
    api("/cart/quote", { method: "POST", body: { items: cartItemsForApi(cart), couponCode: coupon || null } })
      .then((q) => { if (live) { setQuote(q); setError(""); } })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [JSON.stringify(cartItemsForApi(cart)), coupon]);
  return { quote, error };
}

export function Summary({ quote, children }) {
  if (!quote) return <div className="card pad summary"><div className="spinner" style={{ margin: 20 }} /></div>;
  return (
    <div className="card pad summary">
      <h3>Order summary</h3>
      <div className="r"><span>Subtotal</span><span>{formatPrice(quote.subtotal)}</span></div>
      {quote.discount > 0 && <div className="r" style={{ color: "var(--ok)" }}><span>Discount ({quote.coupon.code})</span><span>− {formatPrice(quote.discount)}</span></div>}
      <div className="r"><span>Delivery</span><span>{quote.shipping ? formatPrice(quote.shipping) : "Free"}</span></div>
      <div className="r total"><span>Total</span><span>{formatPrice(quote.total)}</span></div>
      {children}
    </div>
  );
}

export default function Cart() {
  const { cart, setQty, removeLine, meta } = useStore();
  const nav = useNavigate();
  const [coupon, setCoupon] = useState(() => sessionStorage.getItem("nazrova_coupon") || "");
  const [code, setCode] = useState(coupon);
  const { quote, error } = useQuote(cart, coupon);
  const couponError = coupon && error && /coupon|Add items/i.test(error) ? error : "";

  useEffect(() => {
    if (couponError) { setCoupon(""); sessionStorage.removeItem("nazrova_coupon"); }
  }, [couponError]);

  if (!cart.length) {
    return (
      <div className="wrap empty">
        <div className="thumb"><FrameThumb model={{ shape: "round" }} color="#B9A2DA" /></div>
        <h2>Your cart is empty</h2>
        <p className="muted">Find a frame you love, or try some on with AI first.</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link to="/shop" className="btn btn-primary">Shop frames</Link>
          <Link to="/try-on" className="btn btn-ghost">AI try-on</Link>
        </div>
      </div>
    );
  }

  const free = meta?.settings?.freeShippingOver;
  const toFree = quote && free ? free - (quote.subtotal - quote.discount) : 0;

  return (
    <div className="wrap">
      <div className="page-head"><h1 style={{ fontSize: "2.4rem" }}>Your cart</h1></div>
      <div className="cart-layout">
        <div className="card">
          {cart.map((l) => (
            <div className="line" key={l.key}>
              <Link to={`/p/${l.slug}`} className="thumb"><FrameThumb model={l.model} color={l.colorHex} fill={0.85} /></Link>
              <div>
                <Link to={`/p/${l.slug}`}><b>{l.name}</b></Link>
                <div className="muted small">{l.colorName} · {l.lens.label}{l.lens.price ? ` (+${formatPrice(l.lens.price)})` : ""}</div>
                {l.prescription && <div className="small" style={{ color: "var(--violet)" }}>{l.prescription.later ? "Prescription: send later on WhatsApp" : `Rx R ${l.prescription.right.sph || "0"} / L ${l.prescription.left.sph || "0"}`}</div>}
                <div className="row" style={{ marginTop: 8 }}>
                  <div className="qty">
                    <button onClick={() => setQty(l.key, l.qty - 1)} aria-label="Less">−</button>
                    <span>{l.qty}</span>
                    <button onClick={() => setQty(l.key, l.qty + 1)} aria-label="More">+</button>
                  </div>
                  <button className="icon-btn" onClick={() => removeLine(l.key)} aria-label={`Remove ${l.name}`}><TrashIcon width={18} /></button>
                </div>
              </div>
              <b>{formatPrice((l.framePrice + l.lens.price) * l.qty)}</b>
            </div>
          ))}
        </div>
        <div className="stack">
          {error && !couponError && <div className="error-box">{error}</div>}
          {toFree > 0 && <div className="ok-box">Add {formatPrice(toFree)} more for free delivery</div>}
          <Summary quote={quote}>
            <form className="row" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); setCoupon(code.trim()); sessionStorage.setItem("nazrova_coupon", code.trim()); }}>
              <input className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" aria-label="Coupon code" />
              <button className="btn btn-ghost btn-sm" type="submit">Apply</button>
            </form>
            {couponError && <div className="small" style={{ color: "var(--bad)", marginTop: 6 }}>{couponError}</div>}
            <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={() => nav("/checkout")} disabled={!quote}>Checkout</button>
            <p className="small muted center" style={{ marginBottom: 0 }}>Cash on Delivery available</p>
          </Summary>
        </div>
      </div>
    </div>
  );
}
