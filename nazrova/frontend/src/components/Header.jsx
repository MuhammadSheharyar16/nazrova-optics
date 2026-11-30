import { useState } from "react";
import { NavLink, Link, useNavigate, useLocation } from "react-router-dom";
import Logo from "./Logo.jsx";
import { useStore } from "../context/StoreContext.jsx";
import { SearchIcon, BagIcon, HeartIcon, UserIcon, MenuIcon } from "./Icons.jsx";

const LINKS = [
  ["/shop/eyeglasses", "Eyeglasses"],
  ["/shop/sunglasses", "Sunglasses"],
  ["/shop/computer", "Computer"],
  ["/shop/kids", "Kids"],
  ["/try-on", "AI Try-On"],
  ["/eye-test", "Eye Test"],
];

export default function Header() {
  const { meta, cartCount, user } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <>
      {meta?.settings?.announcement && <div className="announce">{meta.settings.announcement}</div>}
      <header className="header">
        <div className="wrap">
          <Logo />
          <nav className={"nav" + (open ? " open" : "")} onClick={() => setOpen(false)}>
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to}>
                {label} {to === "/try-on" && <span className="badge badge-ai">AI</span>}
              </NavLink>
            ))}
          </nav>
          <div className="spacer" />
          <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); nav(`/shop?q=${encodeURIComponent(q)}`); }}>
            <SearchIcon />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search frames, colours…" aria-label="Search" />
          </form>
          <Link className="icon-btn" to="/account?tab=wishlist" aria-label="Wishlist"><HeartIcon /></Link>
          <Link className="icon-btn" to="/account" aria-label={user ? "My account" : "Log in"} state={{ from: loc.pathname }}><UserIcon /></Link>
          <Link className="icon-btn" to="/cart" aria-label={`Cart, ${cartCount} items`}>
            <BagIcon />
            {cartCount > 0 && <span className="count">{cartCount}</span>}
          </Link>
          <button className="icon-btn menu-btn" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}><MenuIcon /></button>
        </div>
      </header>
    </>
  );
}
