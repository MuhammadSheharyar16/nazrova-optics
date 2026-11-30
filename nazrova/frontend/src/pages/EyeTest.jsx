import { useState } from "react";
import { api } from "../api.js";
import { EyeIcon, CheckIcon } from "../components/Icons.jsx";

const SLOTS = ["Morning (10am-1pm)", "Afternoon (2pm-5pm)", "Evening (5pm-8pm)"];
const today = () => new Date().toISOString().slice(0, 10);

export default function EyeTest() {
  const [f, setF] = useState({ type: "home", name: "", phone: "", city: "Lahore", address: "", date: today(), slot: SLOTS[0], notes: "" });
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/appointments", { method: "POST", body: f });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 30, padding: "40px 20px 70px" }}>
      <div>
        <div className="eyebrow">Free eye test</div>
        <h1>Know your power, <em className="accent">for free.</em></h1>
        <p className="muted">A certified optometrist checks your eyes at home or in our store in about 20 minutes, with computerised equipment.</p>
        <div className="values" style={{ gridTemplateColumns: "1fr", marginTop: 20 }}>
          {["Free at home in Lahore, Karachi and Islamabad", "Computerised eye test + frame try-on kit", "Your power is saved to your Nazrova account"].map((t) => (
            <div key={t} className="value row" style={{ padding: 14 }}><div className="ic" style={{ margin: 0, width: 36, height: 36 }}><CheckIcon width={18} /></div>{t}</div>
          ))}
        </div>
      </div>
      <div className="card pad">
        {done ? (
          <div className="center" style={{ padding: 30 }}>
            <div style={{ color: "var(--violet)" }}><EyeIcon width={48} /></div>
            <h2>Booking received!</h2>
            <p className="muted">We'll call you on {f.phone} to confirm your {f.type === "home" ? "home visit" : "store visit"} on {f.date}.</p>
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            <h3>Book your eye test</h3>
            <div className="row">
              <button type="button" className={"chip" + (f.type === "home" ? " on" : "")} onClick={() => setF((x) => ({ ...x, type: "home" }))}>At my home</button>
              <button type="button" className={"chip" + (f.type === "store" ? " on" : "")} onClick={() => setF((x) => ({ ...x, type: "store" }))}>In store</button>
            </div>
            <div className="grid-2">
              <label className="field"><span>Name</span><input className="input" required value={f.name} onChange={set("name")} autoComplete="name" /></label>
              <label className="field"><span>Mobile</span><input className="input" required value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="03xx xxxxxxx" /></label>
            </div>
            <label className="field"><span>City</span>
              <select className="input" value={f.city} onChange={set("city")}>{["Lahore", "Karachi", "Islamabad", "Rawalpindi"].map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            {f.type === "home" && <label className="field"><span>Address</span><input className="input" required value={f.address} onChange={set("address")} /></label>}
            <div className="grid-2">
              <label className="field"><span>Date</span><input className="input" type="date" required min={today()} value={f.date} onChange={set("date")} /></label>
              <label className="field"><span>Time</span><select className="input" value={f.slot} onChange={set("slot")}>{SLOTS.map((s) => <option key={s}>{s}</option>)}</select></label>
            </div>
            {error && <div className="error-box" role="alert">{error}</div>}
            <button className="btn btn-dark btn-block" disabled={busy}>{busy ? "Booking…" : "Book free eye test"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
