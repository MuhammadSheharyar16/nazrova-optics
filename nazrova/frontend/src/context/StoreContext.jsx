// Store-wide state: settings/meta from the API, the cart, the logged-in customer and toasts.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, auth } from "../api.js";

const StoreCtx = createContext(null);
export const useStore = () => useContext(StoreCtx);

const CART_KEY = "nazrova_cart";
const loadCart = () => {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
};

export function StoreProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const [cart, setCart] = useState(loadCart);
  const [user, setUser] = useState(null);
  const [wishlist, setWishlist] = useState([]); // product ids
  const [toast, setToast] = useState(null);

  useEffect(() => { api("/meta").then(setMeta).catch(() => setMeta({ error: true })); }, []);
  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  const loadWishlist = useCallback(() => {
    api("/account/wishlist").then((list) => setWishlist(list.map((p) => p.id))).catch(() => {});
  }, []);
  useEffect(() => {
    if (!auth.token) return;
    api("/auth/me").then((r) => { setUser(r.user); loadWishlist(); }).catch(() => { auth.token = null; });
  }, [loadWishlist]);

  const notify = useCallback((msg, link) => {
    const id = Date.now() + Math.random();
    setToast({ msg, link, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 3200);
  }, []);

  const value = useMemo(() => ({
    meta, user, toast, wishlist,
    cart,
    cartCount: cart.reduce((s, l) => s + l.qty, 0),
    /** line: { key, productId, slug, name, category, variantId, colorName, colorHex, model, framePrice, lens, prescription, qty } */
    addToCart(line) {
      setCart((c) => {
        const same = c.find((l) => l.key === line.key);
        if (same) return c.map((l) => (l.key === line.key ? { ...l, qty: Math.min(10, l.qty + line.qty) } : l));
        return [...c, line];
      });
      notify(`${line.name} added to cart`, { to: "/cart", label: "View cart" });
    },
    setQty(key, qty) { setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(10, qty)) } : l))); },
    removeLine(key) { setCart((c) => c.filter((l) => l.key !== key)); },
    clearCart() { setCart([]); },
    login(token, u) { auth.token = token; setUser(u); loadWishlist(); },
    logout() { auth.token = null; setUser(null); setWishlist([]); },
    async toggleWish(productId) {
      if (!user) { notify("Log in to save frames to your wishlist", { to: "/account", label: "Log in" }); return; }
      const on = wishlist.includes(productId);
      setWishlist((w) => (on ? w.filter((x) => x !== productId) : [...w, productId]));
      await api(`/account/wishlist/${productId}`, { method: on ? "DELETE" : "POST" }).catch(() => {});
    },
    notify,
  }), [meta, user, toast, wishlist, cart, notify, loadWishlist]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
