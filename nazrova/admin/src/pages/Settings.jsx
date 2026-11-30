import { useEffect, useState } from "react";
import { api, date } from "../api.js";
import { useAdmin } from "../App.jsx";

const FIELDS = [
  ["storeName", "Store name"], ["tagline", "Tagline"], ["phone", "Phone"], ["whatsapp", "WhatsApp"],
  ["email", "Email"], ["address", "Address"],
];

export default function Settings() {
  const { user, notify } = useAdmin();
  const isAdmin = user.role === "admin";
  const [s, setS] = useState(null);
  const [team, setTeam] = useState([]);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [member, setMember] = useState({ name: "", email: "", password: "", role: "staff" });
  const [error, setError] = useState("");

  useEffect(() => {
    api("/admin/settings").then(setS);
    api("/admin/team").then(setTeam);
  }, []);
  if (!s) return <div className="spinner" />;
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.value }));
  const run = (p, msg) => p.then(() => { notify(msg); setError(""); }).catch((e) => setError(e.message));

  return (
    <>
      <div className="page-head"><div><h1>Settings</h1><div className="muted">Store details, delivery charges and your team</div></div></div>
      {error && <div className="err" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="grid g2">
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(api("/admin/settings", { method: "PUT", body: s }).then(setS), "Settings saved"); }}>
          <h2>Store</h2>
          <div className="grid g2">
            {FIELDS.map(([k, l]) => <label key={k} className="f"><span>{l}</span><input className="input" value={s[k] ?? ""} onChange={set(k)} disabled={!isAdmin} /></label>)}
          </div>
          <label className="f"><span>Top announcement bar</span><input className="input" value={s.announcement} onChange={set("announcement")} disabled={!isAdmin} /></label>
          <div className="grid g3">
            <label className="f"><span>Delivery fee (Rs)</span><input className="input" type="number" min="0" value={s.shippingFee} onChange={set("shippingFee")} disabled={!isAdmin} /></label>
            <label className="f"><span>Free delivery over (Rs)</span><input className="input" type="number" min="0" value={s.freeShippingOver} onChange={set("freeShippingOver")} disabled={!isAdmin} /></label>
            <label className="f"><span>Default low-stock alert</span><input className="input" type="number" min="0" value={s.lowStockDefault} onChange={set("lowStockDefault")} disabled={!isAdmin} /></label>
          </div>
          {isAdmin ? <button className="btn">Save settings</button> : <div className="muted small">Only the owner/admin can change these.</div>}
        </form>

        <div className="stack">
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); run(api("/admin/me/password", { method: "PUT", body: pw }).then(() => setPw({ current: "", next: "" })), "Password changed"); }}>
            <h2>Change my password</h2>
            <div className="grid g2">
              <label className="f"><span>Current password</span><input className="input" type="password" required value={pw.current} onChange={(e) => setPw((x) => ({ ...x, current: e.target.value }))} autoComplete="current-password" /></label>
              <label className="f"><span>New password (8+ characters)</span><input className="input" type="password" required minLength={8} value={pw.next} onChange={(e) => setPw((x) => ({ ...x, next: e.target.value }))} autoComplete="new-password" /></label>
            </div>
            <button className="btn ghost">Update password</button>
          </form>

          <div className="card stack">
            <h2>Team</h2>
            <table className="t">
              <tbody>
                {team.map((m) => <tr key={m.id}><td><b>{m.name}</b><div className="muted small">{m.email}</div></td><td>{m.role}</td><td className="muted small">since {date(m.created_at)}</td></tr>)}
              </tbody>
            </table>
            {isAdmin && (
              <form className="stack" onSubmit={(e) => { e.preventDefault(); run(api("/admin/team", { method: "POST", body: member }).then((u) => { setTeam((t) => [...t, { ...u, created_at: new Date().toISOString() }]); setMember({ name: "", email: "", password: "", role: "staff" }); }), "Team member added"); }}>
                <h3>Add a team member</h3>
                <div className="grid g2">
                  <input className="input" required placeholder="Name" value={member.name} onChange={(e) => setMember((x) => ({ ...x, name: e.target.value }))} />
                  <input className="input" required type="email" placeholder="Email" value={member.email} onChange={(e) => setMember((x) => ({ ...x, email: e.target.value }))} />
                  <input className="input" required type="password" minLength={8} placeholder="Password (8+)" value={member.password} onChange={(e) => setMember((x) => ({ ...x, password: e.target.value }))} autoComplete="new-password" />
                  <select className="input" value={member.role} onChange={(e) => setMember((x) => ({ ...x, role: e.target.value }))}>
                    <option value="staff">Staff (orders & stock)</option><option value="admin">Admin (everything)</option>
                  </select>
                </div>
                <button className="btn ghost">Add member</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
