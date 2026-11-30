// Lightweight SVG charts (no chart library). One series each, single brand hue,
// hover tooltips, recessive grid.
import { useEffect, useRef, useState } from "react";
import { money } from "../api.js";

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
}
const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n));

/** Daily revenue bars with a hover tooltip (date, revenue, orders). */
export function DailyBars({ data, height = 220 }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 40, r: 6, t: 10, b: 24 };
  const iw = W - pad.l - pad.r, ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(...data.map((d) => d.revenue)));
  const band = iw / data.length;
  const bw = Math.max(3, Math.min(22, band - 2)); // ≥2px gap between bars
  const y = (v) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * max);
  const fmtDay = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-PK", { day: "numeric", month: "short" });

  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} role="img" aria-label="Revenue per day, last 30 days">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis" x={pad.l - 6} y={y(t) + 4} textAnchor="end">{short(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * band + (band - bw) / 2;
          const h = Math.max(d.revenue ? 2 : 0, ih - (y(d.revenue) - pad.t));
          const r = Math.min(4, bw / 2, h);
          const top = pad.t + ih - h;
          return (
            <g key={d.day}>
              {h > 0 && (
                <path className={"bar" + (hover === i ? " hl" : "")}
                  d={`M${x},${pad.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${pad.t + ih} Z`} />
              )}
              {(i % 5 === 4 || i === data.length - 1) && <text className="axis" x={x + bw / 2} y={height - 6} textAnchor="middle">{fmtDay(d.day)}</text>}
              <rect x={pad.l + i * band} y={pad.t} width={band} height={ih} fill="transparent"
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="tip" style={{ left: pad.l + hover * band + band / 2, top: y(data[hover].revenue) }}>
          <b>{money(data[hover].revenue)}</b>
          {fmtDay(data[hover].day)} · {data[hover].orders} order{data[hover].orders === 1 ? "" : "s"}
        </div>
      )}
    </div>
  );
}

/** Horizontal bars: rows of { label, value, display, color? }. */
export function HBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      {rows.map((r) => (
        <div className="hbar" key={r.label} title={`${r.label}: ${r.display ?? r.value}`}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></div>
          <b style={{ fontVariantNumeric: "tabular-nums" }}>{r.display ?? r.value}</b>
        </div>
      ))}
    </div>
  );
}
