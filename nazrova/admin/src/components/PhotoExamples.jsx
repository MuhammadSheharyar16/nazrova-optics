// Small example drawings that show which photo goes in which upload slot.
const INK = "#2b2f4a", LENS = "#eaf1fb", ARM = "#3a4d8f";

const Svg = ({ children, label }) => (
  <svg viewBox="0 0 200 100" role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }}>
    <rect width="200" height="100" rx="8" fill="#fff" />
    {children}
  </svg>
);

export const FrontExample = () => (
  <Svg label="Example: frame photographed straight from the front">
    <path d="M14 40 l8 -3 v8 l-8 1z" fill={ARM} />
    <path d="M186 40 l-8 -3 v8 l8 1z" fill={ARM} />
    <ellipse cx="60" cy="52" rx="38" ry="25" fill={LENS} stroke={INK} strokeWidth="6" />
    <ellipse cx="140" cy="52" rx="38" ry="25" fill={LENS} stroke={INK} strokeWidth="6" />
    <path d="M95 44 Q100 37 105 44" fill="none" stroke={INK} strokeWidth="5" />
  </Svg>
);

export const FrontTurnedExample = () => (
  <Svg label="Wrong: frame turned, one lens looks smaller">
    <path d="M14 42 l8 -3 v8 l-8 1z" fill={ARM} />
    <ellipse cx="66" cy="52" rx="42" ry="26" fill={LENS} stroke={INK} strokeWidth="6" />
    <ellipse cx="146" cy="51" rx="26" ry="23" fill={LENS} stroke={INK} strokeWidth="5" />
    <path d="M106 44 Q113 38 120 45" fill="none" stroke={INK} strokeWidth="5" />
    <path d="M60 30 L140 75 M140 30 L60 75" stroke="#c53030" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
  </Svg>
);

export const SideExample = () => (
  <Svg label="Example: exact side view, one temple arm visible">
    <rect x="166" y="22" width="9" height="56" rx="4" fill={INK} />
    <rect x="152" y="30" width="16" height="7" rx="2" fill="#b9bcc4" />
    <path d="M154 33 L42 36 Q24 37 16 62" fill="none" stroke={ARM} strokeWidth="6" strokeLinecap="round" />
  </Svg>
);

export const SideWrongExample = () => (
  <Svg label="Wrong: angled side photo, both arms and the lens visible">
    <path d="M150 22 L40 18 Q26 18 20 36" fill="none" stroke={ARM} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
    <path d="M150 50 L42 56 Q24 58 16 80" fill="none" stroke={ARM} strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="168" cy="38" rx="12" ry="22" fill={LENS} stroke={INK} strokeWidth="5" />
    <ellipse cx="176" cy="66" rx="13" ry="24" fill={LENS} stroke={INK} strokeWidth="5" />
    <path d="M60 30 L140 75 M140 30 L60 75" stroke="#c53030" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
  </Svg>
);

export const AngleExample = () => (
  <Svg label="Example: 45 degree view for the main photo">
    <path d="M150 42 L186 22" stroke={ARM} strokeWidth="5" strokeLinecap="round" />
    <path d="M32 46 L60 24" stroke={ARM} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
    <ellipse cx="66" cy="58" rx="40" ry="26" fill={LENS} stroke={INK} strokeWidth="6" />
    <ellipse cx="140" cy="54" rx="27" ry="24" fill={LENS} stroke={INK} strokeWidth="5" />
    <path d="M104 50 Q109 44 114 50" fill="none" stroke={INK} strokeWidth="5" />
  </Svg>
);

export const TopExample = () => (
  <Svg label="Example: top view">
    <path d="M30 30 Q100 18 170 30" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
    <path d="M32 32 L38 88 M168 32 L162 88" stroke={ARM} strokeWidth="5" strokeLinecap="round" />
  </Svg>
);

const FoldedExample = () => (
  <Svg label="Example: folded">
    <path d="M30 40 L168 50 M170 40 L32 50" stroke={ARM} strokeWidth="5" strokeLinecap="round" />
    <ellipse cx="62" cy="58" rx="34" ry="22" fill={LENS} stroke={INK} strokeWidth="6" />
    <ellipse cx="138" cy="58" rx="34" ry="22" fill={LENS} stroke={INK} strokeWidth="6" />
  </Svg>
);

const WornExample = () => (
  <Svg label="Example: worn on a face">
    <ellipse cx="100" cy="58" rx="46" ry="56" fill="#f1d9c4" />
    <ellipse cx="80" cy="50" rx="17" ry="11" fill={LENS} stroke={INK} strokeWidth="4" />
    <ellipse cx="120" cy="50" rx="17" ry="11" fill={LENS} stroke={INK} strokeWidth="4" />
    <path d="M96 48 Q100 44 104 48" fill="none" stroke={INK} strokeWidth="3" />
    <path d="M86 78 Q100 86 114 78" fill="none" stroke="#a0624a" strokeWidth="3" strokeLinecap="round" />
  </Svg>
);

const HingeExample = () => (
  <Svg label="Example: close-up of the hinge and logo">
    <circle cx="100" cy="50" r="40" fill="#f6f2fb" stroke="#cfc2e2" strokeWidth="2" />
    <rect x="52" y="40" width="40" height="20" rx="4" fill={INK} />
    <rect x="92" y="44" width="22" height="12" rx="2" fill="#b9bcc4" />
    <path d="M114 50 L150 50" stroke={ARM} strokeWidth="9" strokeLinecap="round" />
  </Svg>
);

export const GALLERY_EXAMPLES = [
  ["45° left / right", AngleExample],
  ["Top view", TopExample],
  ["Folded", FoldedExample],
  ["Worn on a face", WornExample],
  ["Hinge / logo", HingeExample],
];

/** A small labelled example box. ok = true shows a green tick, false a red cross. */
export function Example({ children, caption, ok = true }) {
  return (
    <figure className={"photo-example" + (ok ? "" : " bad")}>
      <div className="pic">{children}</div>
      <figcaption><b>{ok ? "✓" : "✗"}</b> {caption}</figcaption>
    </figure>
  );
}
