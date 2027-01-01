'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

// Small, dependency-free SVG charts in the goal-sheet style. Values are dollars unless `format` says otherwise.

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (v: number) => usd0.format(v);
const short = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}K` : `${Math.round(a)}`;
  return `${v < 0 ? '−' : ''}$${s}`;
};

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export type Series = { name: string; color: string; values: (number | null)[]; dashed?: boolean; negColor?: string };

/** Bars and/or lines over shared categories, with an optional reference line and a hover tooltip. */
export function ComboChart({
  categories, bars = [], lines = [], refLine, height = 240, ariaLabel, format = money
}: {
  categories: string[]; bars?: Series[]; lines?: Series[]; refLine?: { value: number; label: string; color?: string };
  height?: number; ariaLabel: string; format?: (v: number) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = [...bars, ...lines].flatMap((s) => s.values.filter((v): v is number => v != null));
  if (refLine) all.push(refLine.value);
  const hi = Math.max(0, ...all), lo = Math.min(0, ...all);
  const step = niceMax((hi - lo || 1) / 4);
  const max = Math.ceil(hi / step) * step || step;
  const min = Math.floor(lo / step) * step;
  const m = { t: 14, r: 12, b: 26, l: 52 };
  const W = Math.max(280, width), H = height;
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const y = (v: number) => m.t + ih - ((v - min) / (max - min)) * ih;
  const band = iw / Math.max(1, categories.length);
  const x = (i: number) => m.l + band * i + band / 2;
  const groupW = Math.min(band * 0.72, 56);
  const barW = bars.length ? groupW / bars.length : 0;
  const ticks: number[] = []; for (let t = min; t <= max + step / 2; t += step) ticks.push(Math.round(t));
  const everyN = Math.ceil(categories.length / Math.max(1, Math.floor(iw / 44)));

  return (
    <div ref={ref} className="chart" style={{ height: H }} onMouseLeave={() => setHover(null)}>
      {width > 0 ? (
        <svg width={W} height={H} role="img" aria-label={ariaLabel}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis0' : 'grid'} />
              <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="tick">{short(t)}</text>
            </g>
          ))}
          {bars.map((s, si) => s.values.map((v, i) => v == null || v === 0 ? null : (
            <rect key={`${s.name}-${i}`} x={x(i) - groupW / 2 + si * barW + 1} width={Math.max(1, barW - 2)}
              y={v >= 0 ? y(v) : y(0)} height={Math.max(1, Math.abs(y(v) - y(0)))}
              fill={v < 0 && s.negColor ? s.negColor : s.color} opacity={hover == null || hover === i ? 1 : 0.55} />
          )))}
          {refLine ? (
            <g>
              <line x1={m.l} x2={W - m.r} y1={y(refLine.value)} y2={y(refLine.value)} stroke={refLine.color || 'var(--red)'} strokeDasharray="5 4" strokeWidth={1.5} />
              <text x={W - m.r} y={y(refLine.value) - 6} textAnchor="end" className="reflabel" fill={refLine.color || 'var(--red)'}>{refLine.label}</text>
            </g>
          ) : null}
          {lines.map((s) => {
            const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)] as const));
            const d = pts.reduce((acc, p, i) => (p ? acc + `${acc && pts[i - 1] ? 'L' : 'M'}${p[0]},${p[1]}` : acc), '');
            return (
              <g key={s.name}>
                <path d={d} fill="none" stroke={s.color} strokeWidth={2.5} strokeDasharray={s.dashed ? '6 5' : undefined} />
                {pts.map((p, i) => p && !s.dashed ? <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 4.5 : 3} fill={s.color} /> : null)}
              </g>
            );
          })}
          {categories.map((c, i) => i % everyN === 0 ? <text key={c + i} x={x(i)} y={H - 8} textAnchor="middle" className="tick">{c}</text> : null)}
          {categories.map((c, i) => (
            <rect key={`h${i}`} x={m.l + band * i} y={m.t} width={band} height={ih} fill="transparent"
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={-1} />
          ))}
          {hover != null ? <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} className="hoverline" /> : null}
        </svg>
      ) : null}
      {hover != null && width > 0 ? (
        <div className="tip" style={{ left: Math.min(Math.max(0, x(hover) + 12), W - 190), top: 8 }}>
          <b>{categories[hover]}</b>
          {[...bars, ...lines].map((s) => s.values[hover] == null ? null : (
            <span key={s.name}><i style={{ background: s.color }} />{s.name}: {format(s.values[hover] as number)}</span>
          ))}
          {refLine ? <span className="dim">{refLine.label}: {format(refLine.value)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Donut with a center label. */
export function Donut({ parts, center, sub, ariaLabel }: { parts: { name: string; value: number; color: string }[]; center: string; sub: string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const R = 90, r = 58, C = 110;
  let a0 = -Math.PI / 2;
  const arcs = parts.map((p) => {
    const a1 = a0 + (p.value / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (a: number, rad: number) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
    const d = `M${pt(a0, R)} A${R},${R} 0 ${large} 1 ${pt(a1, R)} L${pt(a1, r)} A${r},${r} 0 ${large} 0 ${pt(a0, r)} Z`;
    a0 = a1;
    return d;
  });
  const h = hover != null ? parts[hover] : null;
  return (
    <div className="donutwrap">
      <svg viewBox="0 0 220 220" width={220} height={220} role="img" aria-label={ariaLabel}>
        {arcs.map((d, i) => <path key={i} d={d} fill={parts[i].color} opacity={hover == null || hover === i ? 1 : 0.45} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />)}
        <text x={C} y={C - 2} textAnchor="middle" className="donut-c">{h ? `${Math.round((h.value / total) * 1000) / 10}%` : center}</text>
        <text x={C} y={C + 18} textAnchor="middle" className="donut-s">{h ? h.name.slice(0, 22) : sub}</text>
      </svg>
      <ul className="legend col">
        {parts.map((p, i) => (
          <li key={p.name} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="sw" style={{ background: p.color }} /><span className="nm">{p.name}</span>
            <span className="amt tab">{money(p.value)}</span><span className="dim">{Math.round((p.value / total) * 1000) / 10}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A segmented control that swaps between chart views. */
export function Switch({ views, initial = 0 }: { views: { label: string; content: ReactNode }[]; initial?: number }) {
  const [i, setI] = useState(initial);
  return (
    <div>
      <div className="seg" role="tablist">
        {views.map((v, k) => (
          <button key={v.label} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} onClick={() => setI(k)} type="button">{v.label}</button>
        ))}
      </div>
      <div className="segbody">{views[i].content}</div>
    </div>
  );
}
