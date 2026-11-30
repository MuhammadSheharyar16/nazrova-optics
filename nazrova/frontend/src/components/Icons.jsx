// Simple line icons (inline SVG, currentColor).
const I = ({ d, ...p }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {d}
  </svg>
);

export const SearchIcon = (p) => <I {...p} d={<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>} />;
export const BagIcon = (p) => <I {...p} d={<><path d="M5 8h14l-1.2 12H6.2L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>} />;
export const HeartIcon = ({ filled, ...p }) => <I {...p} fill={filled ? "currentColor" : "none"} d={<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />} />;
export const UserIcon = (p) => <I {...p} d={<><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>} />;
export const MenuIcon = (p) => <I {...p} d={<path d="M4 7h16M4 12h16M4 17h16" />} />;
export const CameraIcon = (p) => <I {...p} d={<><path d="M4 8h3l2-3h6l2 3h3v11H4V8Z" /><circle cx="12" cy="13" r="3.5" /></>} />;
export const CubeIcon = (p) => <I {...p} d={<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>} />;
export const SparkIcon = (p) => <I {...p} d={<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />} />;
export const TruckIcon = (p) => <I {...p} d={<><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>} />;
export const ReturnIcon = (p) => <I {...p} d={<><path d="M4 9h11a5 5 0 0 1 0 10H8" /><path d="m8 5-4 4 4 4" /></>} />;
export const ShieldIcon = (p) => <I {...p} d={<><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>} />;
export const EyeIcon = (p) => <I {...p} d={<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>} />;
export const CheckIcon = (p) => <I {...p} d={<path d="m5 12 5 5 9-10" />} />;
export const UploadIcon = (p) => <I {...p} d={<><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></>} />;
export const TrashIcon = (p) => <I {...p} d={<><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>} />;
