import { useState } from "react";
import { Link } from "react-router-dom";
import { FrameThumb } from "@nazrova/shared/react";
import { formatPrice } from "@nazrova/shared";
import { useStore } from "../context/StoreContext.jsx";
import { HeartIcon } from "./Icons.jsx";

export const swatchStyle = (hex) =>
  hex === "tortoise" ? { background: "radial-gradient(circle at 30% 30%, #b07a33, #4a2a12 60%, #2a160a)" }
  : hex === "crystal" ? { background: "linear-gradient(135deg, #f4f7fb, #cfd8e3)" }
  : { background: hex };

export function Stars({ rating, reviews }) {
  const full = Math.round(rating);
  return (
    <span className="stars" aria-label={`Rated ${rating} out of 5`}>
      {"★".repeat(full)}{"☆".repeat(5 - full)}
      {reviews != null && <span>{rating} ({reviews})</span>}
    </span>
  );
}

export function Price({ price, compare }) {
  return (
    <span className="price">
      {formatPrice(price)}
      {compare > price && <><s>{formatPrice(compare)}</s><span className="off">{Math.round((1 - price / compare) * 100)}% off</span></>}
    </span>
  );
}

export default function ProductCard({ p, badge }) {
  const { wishlist, toggleWish } = useStore();
  const [vi, setVi] = useState(0);
  const v = p.variants[vi] ?? p.variants[0];
  const wished = wishlist.includes(p.id);
  return (
    <article className="pcard">
      <button className={"icon-btn heart" + (wished ? " on" : "")} onClick={() => toggleWish(p.id)} aria-label={wished ? "Remove from wishlist" : "Save to wishlist"} aria-pressed={wished}>
        <HeartIcon filled={wished} />
      </button>
      <Link to={`/p/${p.slug}`} className="media" aria-label={p.name}>
        {p.photos?.main ? <img className="media-img" src={p.photos.main} alt="" loading="lazy" />
          : p.photos?.front ? <img className="media-img cut" src={p.photos.front} alt="" loading="lazy" />
          : <FrameThumb model={p.model} color={v?.colorHex} fill={0.82} />}
        <div className="flags">
          {badge && <span className="badge badge-soft">{badge}</span>}
          {p.comparePrice > p.price && <span className="badge badge-sale">Sale</span>}
          {!p.inStock && <span className="badge" style={{ background: "#eee", color: "#555" }}>Sold out</span>}
        </div>
      </Link>
      <div className="info">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="swatches" role="radiogroup" aria-label="Colours">
            {p.variants.map((x, i) => (
              <button key={x.id} className={"swatch" + (x.stock ? "" : " out")} style={{ ...swatchStyle(x.colorHex), cursor: "pointer", boxShadow: i === vi ? "0 0 0 2px #6B3FA0" : undefined }}
                onMouseEnter={() => setVi(i)} onClick={() => setVi(i)} aria-label={x.colorName} title={x.colorName} />
            ))}
          </div>
          <Stars rating={p.rating} />
        </div>
        <Link to={`/p/${p.slug}`} className="name">{p.name}</Link>
        <div className="meta">{cap(p.shape)} · {cap(p.material === "tr90" ? "TR90" : p.material)} · {p.size?.label}</div>
        <div className="bottom">
          <Price price={p.price} compare={p.comparePrice} />
          <Link to={`/try-on?p=${p.slug}`} className="link small">Try on</Link>
        </div>
      </div>
    </article>
  );
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
