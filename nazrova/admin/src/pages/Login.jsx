import { useState } from "react";
import { api } from "../api.js";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/auth/login", { method: "POST", body: { email, password } });
      if (!["admin", "staff"].includes(r.user.role)) throw new Error("This account doesn't have admin access.");
      onLogin(r.token, r.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card stack" onSubmit={submit}>
        <div className="row">
          <svg viewBox="0 0 64 64" width="40" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#3A1D4A" /><circle cx="21" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" /><circle cx="43" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" /><path d="M30 31q2-4 4 0" fill="none" stroke="#F5A623" strokeWidth="4" strokeLinecap="round" /></svg>
          <div><h1 style={{ fontSize: "1.4rem" }}>Nazrova Admin</h1><div className="muted small">Store management</div></div>
        </div>
        <label className="f"><span>Email</span><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label className="f"><span>Password</span><input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        {error && <div className="err" role="alert">{error}</div>}
        <button className="btn" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="small muted" style={{ margin: 0 }}>First login: the email and password are in the <code>.env</code> file in the project folder.</p>
      </form>
    </div>
  );
}
