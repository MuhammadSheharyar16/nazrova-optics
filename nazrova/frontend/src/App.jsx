import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation, Link } from "react-router-dom";
import Header from "./components/Header.jsx";
import Footer from "./components/Footer.jsx";
import { useStore } from "./context/StoreContext.jsx";
import Home from "./pages/Home.jsx";
import Shop from "./pages/Shop.jsx";

// Heavier pages load on demand
const Product = lazy(() => import("./pages/Product.jsx"));
const TryOn = lazy(() => import("./pages/TryOn.jsx"));
const Cart = lazy(() => import("./pages/Cart.jsx"));
const Checkout = lazy(() => import("./pages/Checkout.jsx"));
const Order = lazy(() => import("./pages/Order.jsx"));
const Track = lazy(() => import("./pages/Track.jsx"));
const Account = lazy(() => import("./pages/Account.jsx"));
const EyeTest = lazy(() => import("./pages/EyeTest.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));

export default function App() {
  const { pathname } = useLocation();
  const { toast } = useStore();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); // braces: newer browsers return a Promise here

  return (
    <>
      <Header />
      <main>
        <Suspense fallback={<div className="spinner" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/shop/:category" element={<Shop />} />
            <Route path="/p/:slug" element={<Product />} />
            <Route path="/try-on" element={<TryOn />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order/:number" element={<Order />} />
            <Route path="/track" element={<Track />} />
            <Route path="/account" element={<Account />} />
            <Route path="/eye-test" element={<EyeTest />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          {toast.msg}
          {toast.link && <Link to={toast.link.to}>{toast.link.label}</Link>}
        </div>
      )}
    </>
  );
}
