import { useEffect, useState } from "react";
import { api, date, dateTime } from "../api.js";
import { useAdmin } from "../App.jsx";

const ST = { requested: ["Requested", "#B7791F"], confirmed: ["Confirmed", "#6B3FA0"], done: ["Done", "#2F855A"], cancelled: ["Cancelled", "#C53030"] };

export default function Appointments() {
  const { notify } = useAdmin();
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const load = () => api("/admin/appointments", { query: { status } }).then(setRows);
  useEffect(() => { load(); }, [status]);

  const set = (id, s) => api(`/admin/appointments/${id}`, { method: "PATCH", body: { status: s } }).then(() => { notify("Updated"); load(); });

  return (
    <>
      <div className="page-head"><div><h1>Eye test bookings</h1><div className="muted">Home visits and store appointments</div></div></div>
      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={!status ? "on" : ""} onClick={() => setStatus("")}>All</button>
        {Object.entries(ST).map(([id, [l]]) => <button key={id} className={status === id ? "on" : ""} onClick={() => setStatus(id)}>{l}</button>)}
      </div>
      <div className="card flush table-scroll">
        {!rows ? <div className="spinner" /> : !rows.length ? <div className="muted" style={{ padding: 20 }}>No bookings.</div> : (
          <table className="t">
            <thead><tr><th>Date</th><th>Customer</th><th>Where</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td><b>{date(a.date)}</b><div className="muted small">{a.slot}</div></td>
                  <td>{a.name}<div className="muted small">{a.phone}</div></td>
                  <td>{a.type === "home" ? "Home visit" : "In store"} · {a.city}<div className="muted small">{a.address}</div></td>
                  <td><span className="badge" style={{ color: ST[a.status][1], background: ST[a.status][1] + "18" }}>{ST[a.status][0]}</span><div className="muted small">booked {dateTime(a.created_at)}</div></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {a.status === "requested" && <button className="btn sm" onClick={() => set(a.id, "confirmed")}>Confirm</button>}{" "}
                    {["requested", "confirmed"].includes(a.status) && <button className="btn sm ghost" onClick={() => set(a.id, "done")}>Done</button>}{" "}
                    {["requested", "confirmed"].includes(a.status) && <button className="btn sm danger" onClick={() => set(a.id, "cancelled")}>Cancel</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
