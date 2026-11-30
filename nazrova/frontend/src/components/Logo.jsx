import { Link } from "react-router-dom";

/** Nazrova mark: two saffron lenses on a plum tile, with a lilac glint. */
export function LogoMark(props) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" {...props}>
      <rect width="64" height="64" rx="18" fill="#3A1D4A" />
      <circle cx="21" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" />
      <circle cx="43" cy="34" r="11" fill="none" stroke="#F5A623" strokeWidth="5" />
      <path d="M30 31q2-4 4 0" fill="none" stroke="#F5A623" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24.5" cy="30.5" r="3" fill="#E9DFF7" />
      <circle cx="46.5" cy="30.5" r="3" fill="#E9DFF7" />
    </svg>
  );
}

export default function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Nazrova home">
      <LogoMark />
      nazrova
    </Link>
  );
}
