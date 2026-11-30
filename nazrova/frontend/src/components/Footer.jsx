import { Link } from "react-router-dom";
import { LogoMark } from "./Logo.jsx";
import { useStore } from "../context/StoreContext.jsx";

export default function Footer() {
  const s = useStore().meta?.settings ?? {};
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="cols">
          <div>
            <div className="logo"><LogoMark style={{ width: 36 }} /> nazrova</div>
            <p style={{ maxWidth: 320, marginTop: 12 }}>
              Eyewear designed for how you see the world. Try any frame on your face with AI, spin it in 3D, and get it delivered to your door.
            </p>
            <p className="small">{s.phone} · {s.email}<br />{s.address}</p>
          </div>
          <div>
            <h4>Shop</h4>
            <Link to="/shop/eyeglasses">Eyeglasses</Link>
            <Link to="/shop/sunglasses">Sunglasses</Link>
            <Link to="/shop/computer">Computer glasses</Link>
            <Link to="/shop/kids">Kids</Link>
            <Link to="/shop">All frames</Link>
          </div>
          <div>
            <h4>Services</h4>
            <Link to="/try-on">AI virtual try-on</Link>
            <Link to="/eye-test">Book a home eye test</Link>
            <Link to="/track">Track your order</Link>
            <Link to="/account">My account</Link>
          </div>
          <div>
            <h4>Promise</h4>
            <a>7-day easy returns</a>
            <a>1-year frame warranty</a>
            <a>Cash on Delivery</a>
            <a>Lenses fitted in 48 hours</a>
          </div>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} {s.storeName || "Nazrova"}. All rights reserved.</span>
          <span>Your try-on camera stays on your device. Nothing is uploaded.</span>
        </div>
      </div>
    </footer>
  );
}
