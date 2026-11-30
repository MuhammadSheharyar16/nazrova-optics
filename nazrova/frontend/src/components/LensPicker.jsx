// Lets a shopper preview different lenses (clear, blue-cut, photochromic, sun tints…) on a frame.
// Preview only: the lens package picked on the product page is what gets ordered.
import { TINTS } from "@nazrova/shared";

const GROUPS = [
  ["clear", "Everyday lenses"],
  ["sun", "Sun lenses"],
];

export default function LensPicker({ value, onChange, compact = false }) {
  return (
    <div className="lens-picker" role="radiogroup" aria-label="Preview lens">
      {GROUPS.map(([kind, title]) => (
        <div key={kind} className="lens-group">
          {!compact && <span className="small muted">{title}</span>}
          <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
            {Object.entries(TINTS).filter(([, t]) => t.kind === kind).map(([id, t]) => (
              <button key={id} type="button" role="radio" aria-checked={value === id}
                className={"chip lens-chip" + (value === id ? " on" : "")} onClick={() => onChange(id)}>
                <span className="lens-dot" style={{ background: t.swatch }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
