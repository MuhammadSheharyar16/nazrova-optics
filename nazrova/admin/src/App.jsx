import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { api, session } from "./api.js";
import Layout from "./components/Layout.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Products from "./pages/Products.jsx";
import ProductEdit from "./pages/ProductEdit.jsx";
import Inventory from "./pages/Inventory.jsx";
import Orders from "./pages/Orders.jsx";
import OrderDetail from "./pages/OrderDetail.jsx";
import Customers from "./pages/Customers.jsx";
import Appointments from "./pages/Appointments.jsx";
import Coupons from "./pages/Coupons.jsx";
import Settings from "./pages/Settings.jsx";

const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = checking, null = logged out
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!session.token) { setUser(null); return; }
    api("/auth/me")
      .then((r) => setUser(["admin", "staff"].includes(r.user.role) ? r.user : null))
      .catch(() => setUser(null));
  }, []);
  useEffect(() => {
    const out = () => { session.token = null; setUser(null); };
    window.addEventListener("admin-logout", out);
    return () => window.removeEventListener("admin-logout", out);
  }, []);

  const notify = useCallback((msg) => {
    const id = Date.now();
    setToast({ msg, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2800);
  }, []);

  if (user === undefined) return <div className="spinner" />;
  if (!user) return <Login onLogin={(token, u) => { session.token = token; setUser(u); }} />;

  const ctx = { user, notify, logout: () => { session.token = null; setUser(null); } };
  return (
    <AdminCtx.Provider value={ctx}>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/new" element={<ProductEdit />} />
          <Route path="/products/:id" element={<ProductEdit />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/appointments" element={<Appointments />} />
          <Route path="/coupons" element={<Coupons />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      {toast && <div className="toast" role="status">{toast.msg}</div>}
    </AdminCtx.Provider>
  );
}
