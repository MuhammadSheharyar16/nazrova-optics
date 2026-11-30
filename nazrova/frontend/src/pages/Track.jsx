import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TruckIcon } from "../components/Icons.jsx";

export default function Track() {
  const nav = useNavigate();
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  return (
    <div className="wrap" style={{ maxWidth: 520, padding: "60px 20px" }}>
      <div className="card pad stack">
        <div style={{ color: "var(--violet)" }}><TruckIcon width={40} /></div>
        <h1 style={{ fontSize: "2rem" }}>Track your order</h1>
        <p className="muted" style={{ margin: 0 }}>Enter your order number (like NZ10023) and the mobile number you ordered with.</p>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); nav(`/order/${number.trim().toUpperCase()}?phone=${encodeURIComponent(phone)}`); }}>
          <label className="field"><span>Order number</span><input className="input" required value={number} onChange={(e) => setNumber(e.target.value)} placeholder="NZ10023" /></label>
          <label className="field"><span>Mobile number</span><input className="input" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx xxxxxxx" inputMode="tel" /></label>
          <button className="btn btn-dark btn-block">Track order</button>
        </form>
      </div>
    </div>
  );
}
