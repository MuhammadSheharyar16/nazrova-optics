import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { formatPrice } from "@nazrova/shared";
import { api } from "../api.js";
import { useStore } from "../context/StoreContext.jsx";
import { CheckIcon } from "../components/Icons.jsx";

const FLOW = ["pending", "confirmed", "processing", "shipped", "delivered"];

export function OrderView({ order, statuses }) {
  const label = (id) => statuses?.find((s) => s.id === id)?.label ?? id;
  const reached = order.status === "cancelled" ? [] : FLOW.slice(0, FLOW.indexOf(order.status) + 1);
  const when = (id) => order.events.find((e) => e.status === id)?.created_at;
  return (
    <div className="cart-layout" style={{ paddingTop: 0 }}>
      <div className="card">
        {order.items.map((i, k) => (
          <div className="line" key={k}>
            <Link to={i.slug ? `/p/${i.slug}` : "#"} className="thumb"><FrameThumb model={i.model ?? {}} color={i.colorHex} fill={0.85} /></Link>
            <div>
              <b>{i.name}</b> <span className="muted">× {i.qty}</span>
              <div className="muted small">{i.colorName} · {i.lensLabel}</div>
              {i.prescription?.later && <div className="small" style={{ color: "var(--violet)" }}>Please send your prescription on WhatsApp</div>}
            </div>
            <b>{formatPrice((i.framePrice + i.lensPrice) * i.qty)}</b>
          </div>
        ))}
        <div className="pad" style={{ borderTop: "1px solid var(--line)" }}>
          <div className="small muted">Delivering to</div>
          <b>{order.customerName}</b> · {order.phone}<br />{order.address}, {order.city}
        </div>
      </div>
      <div className="stack">
        <div className="card pad">
          <h3>Status</h3>
          {order.status === "cancelled" ? <div className="error-box">This order was cancelled.</div> : (
            <ul className="timeline">
              {FLOW.map((s) => (
                <li key={s} className={reached.includes(s) ? "done" : ""}>
                  <span className="pt" />
                  <b>{label(s)}</b>
                  {when(s) && <div className="small muted">{new Date(when(s) + "Z").toLocaleString()}</div>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card pad summary" style={{ position: "static" }}>
          <div className="r"><span>Subtotal</span><span>{formatPrice(order.subtotal)}</span></div>
          {order.discount > 0 && <div className="r"><span>Discount</span><span>− {formatPrice(order.discount)}</span></div>}
          <div className="r"><span>Delivery</span><span>{order.shipping ? formatPrice(order.shipping) : "Free"}</span></div>
          <div className="r total"><span>Total</span><span>{formatPrice(order.total)}</span></div>
          <div className="small muted">Payment: {order.paymentMethod === "cod" ? "Cash on Delivery" : order.paymentMethod} ({order.paymentStatus})</div>
        </div>
      </div>
    </div>
  );
}

export default function Order() {
  const { number } = useParams();
  const [sp] = useSearchParams();
  const { state } = useLocation();
  const { meta } = useStore();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/orders/${number}`, { query: { phone: sp.get("phone") } }).then(setOrder).catch((e) => setError(e.message));
  }, [number]);

  if (error) return <div className="wrap empty"><h2>{error}</h2><Link className="btn btn-dark" to="/track">Track another order</Link></div>;
  if (!order) return <div className="spinner" />;

  return (
    <div className="wrap" style={{ paddingBottom: 40 }}>
      {state?.justPlaced ? (
        <div className="center" style={{ padding: "40px 0 24px" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--lilac)", color: "var(--violet)", display: "grid", placeItems: "center", margin: "0 auto 14px" }}><CheckIcon width={32} /></div>
          <h1 style={{ fontSize: "2.2rem" }}>Thank you, {order.customerName.split(" ")[0]}!</h1>
          <p className="muted">Your order <b>{order.number}</b> is placed. We'll call you on {order.phone} to confirm.</p>
          {state.paymentError && <div className="error-box" style={{ maxWidth: 520, margin: "0 auto" }}>{state.paymentError}</div>}
        </div>
      ) : (
        <div className="page-head"><h1 style={{ fontSize: "2.2rem" }}>Order {order.number}</h1><p className="muted">Placed {new Date(order.createdAt + "Z").toLocaleDateString()}</p></div>
      )}
      <OrderView order={order} statuses={meta?.orderStatuses} />
    </div>
  );
}
