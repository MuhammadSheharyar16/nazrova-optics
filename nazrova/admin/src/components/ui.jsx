// Small shared admin UI pieces.
import { useState } from "react";
import { ORDER_STATUSES } from "@nazrova/shared";

export const swatchStyle = (hex) =>
  hex === "tortoise" ? { background: "radial-gradient(circle at 30% 30%, #b07a33, #4a2a12 60%, #2a160a)" }
  : hex === "crystal" ? { background: "linear-gradient(135deg, #f4f7fb, #cfd8e3)" }
  : { background: hex };

export function StatusBadge({ status }) {
  const s = ORDER_STATUSES.find((x) => x.id === status) ?? { label: status, color: "#6E6478" };
  return <span className="badge" style={{ color: s.color, background: s.color + "18" }}>{s.label}</span>;
}

const PAY = { unpaid: ["Unpaid", "#B7791F"], pending: ["Awaiting payment", "#3867D6"], paid: ["Paid", "#2F855A"], refunded: ["Refunded", "#6E6478"], failed: ["Failed", "#C53030"] };
export function PayBadge({ status }) {
  const [label, color] = PAY[status] ?? [status, "#6E6478"];
  return <span className="badge" style={{ color, background: color + "18" }}>{label}</span>;
}

export function StockCell({ stock, low }) {
  const cls = stock === 0 ? "out" : stock <= low ? "low" : "";
  return <span className={"stock " + cls}>{stock}{stock === 0 ? " · out" : stock <= low ? " · low" : ""}</span>;
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0, flex: 1 }}>{title}</h2>
          <button className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Search box that reports its value after typing stops. */
export function SearchBox({ value, onChange, placeholder = "Search…" }) {
  const [v, setV] = useState(value || "");
  const [t, setT] = useState(null);
  return (
    <input className="input" style={{ maxWidth: 280 }} value={v} placeholder={placeholder} aria-label={placeholder}
      onChange={(e) => {
        setV(e.target.value);
        clearTimeout(t);
        const val = e.target.value;
        setT(setTimeout(() => onChange(val), 300));
      }} />
  );
}
