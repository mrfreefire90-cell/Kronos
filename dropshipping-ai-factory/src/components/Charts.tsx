"use client";
// Minimal dependency-free SVG charts.
import { useState } from "react";

interface Series {
  key: string;
  label: string;
  color: string;
}

export function LineChart({ data, series, height = 220, format = (n: number) => n.toFixed(0) }: { data: Array<Record<string, any>>; series: Series[]; height?: number; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, P = { l: 48, r: 12, t: 12, b: 26 };
  if (!data.length) return <div className="flex h-40 items-center justify-center text-sm text-slate-500">No data yet.</div>;
  const values = data.flatMap((d) => series.map((s) => Number(d[s.key] ?? 0)));
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, data.length - 1);
  const y = (v: number) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + f * (max - min));
  const step = Math.ceil(data.length / 8);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#1c2630" />
            <text x={P.l - 6} y={y(t) + 3} fontSize="10" textAnchor="end" fill="#64748b">{format(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % step === 0 ? <text key={i} x={x(i)} y={H - 8} fontSize="10" textAnchor="middle" fill="#64748b">{String(d.label).slice(-5)}</text> : null))}
        {series.map((s) => (
          <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={2} points={data.map((d, i) => `${x(i)},${y(Number(d[s.key] ?? 0))}`).join(" ")} />
        ))}
        {data.map((_, i) => (
          <rect key={i} x={x(i) - (W / data.length) / 2} y={0} width={W / data.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="#39ff88" strokeOpacity={0.4} />}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px]">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1 text-slate-400">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.label}
            {hover !== null && <b className="text-slate-200">{format(Number(data[hover][s.key] ?? 0))}</b>}
          </span>
        ))}
        {hover !== null && <span className="text-slate-500">{data[hover].label}</span>}
      </div>
    </div>
  );
}

export function BarChart({ data, k, color, height = 160 }: { data: Array<Record<string, any>>; k: string; color: string; height?: number }) {
  const W = 640, H = height, P = { l: 36, r: 8, t: 8, b: 22 };
  if (!data.length) return <div className="flex h-32 items-center justify-center text-sm text-slate-500">No data yet.</div>;
  const max = Math.max(1, ...data.map((d) => Number(d[k] ?? 0)));
  const bw = (W - P.l - P.r) / data.length;
  const step = Math.ceil(data.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <text x={P.l - 6} y={P.t + 8} fontSize="10" textAnchor="end" fill="#64748b">{max.toFixed(0)}</text>
      {data.map((d, i) => {
        const h = (Number(d[k] ?? 0) / max) * (H - P.t - P.b);
        return (
          <g key={i}>
            <rect x={P.l + i * bw + 1} y={H - P.b - h} width={Math.max(1, bw - 2)} height={h} fill={color} opacity={0.85} rx={2}>
              <title>{`${d.label}: ${d[k]}`}</title>
            </rect>
            {i % step === 0 && <text x={P.l + i * bw + bw / 2} y={H - 6} fontSize="10" textAnchor="middle" fill="#64748b">{String(d.label).slice(-5)}</text>}
          </g>
        );
      })}
    </svg>
  );
}
