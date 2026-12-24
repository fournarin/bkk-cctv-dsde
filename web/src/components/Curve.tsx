import { useId } from "react";
import { BUSY, clamp } from "@/lib/day";
import { airAt, sunAt } from "@/lib/live/light";

const OPEN = 360;
const SHUT = 1260;
const LOW = 0.5;
/** Where a minute of the day lies along the line, in hundredths. */
export const across = (minute: number) => ((minute - OPEN) / (SHUT - OPEN)) * 100;

/** A smooth line through hourly values that sit at the middle of their hour, level at both ends. */
function trace(line: number[], y: (v: number) => number) {
  const known = line.map((v, i) => [((i + 0.5) / line.length) * 100, v]).filter(([, v]) => !Number.isNaN(v)).map(([x, v]) => [x, y(v)]);
  if (!known.length) return { path: "", from: 0, to: 0 };
  const from = Number.isNaN(line[0]) ? known[0][0] : 0;
  const to = Number.isNaN(line[line.length - 1]) ? known[known.length - 1][0] : 100;
  const points = [[from, known[0][1]], ...known, [to, known[known.length - 1][1]]];
  let path = `M${points[0].map((n) => n.toFixed(2)).join(" ")}`;
  for (let i = 1; i < points.length; i++) {
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
    const bend = (x1 - x0) * 0.45;
    path += `C${(x0 + bend).toFixed(2)} ${y0.toFixed(2)} ${(x1 - bend).toFixed(2)} ${y1.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return { path, from, to };
}

/** The light of the day from six in the morning to nine at night, as the map shows it. */
const DAYLIGHT = `linear-gradient(90deg, ${Array.from({ length: 31 }, (_, i) => {
  const c = airAt(sunAt(OPEN + i * 30)).low.clone().multiplyScalar(1.15);
  return `#${c.getHexString()}`;
}).join(", ")})`;

/** One day as a line of light: pale while it is around the average, warm where it is busy. */
export function Curve({ line, other, top, now, label, sky }: { line: number[]; other?: number[] | null; top: number; now?: number; label: string; sky?: boolean }) {
  const id = useId();
  const most = Math.max(top, BUSY + 0.2) * 1.04;
  const y = (v: number) => 100 - clamp((v - LOW) / (most - LOW), 0.02, 1) * 100;
  const { path, from, to } = trace(line, y);
  const busy = y(BUSY);
  const reached = now === undefined ? 100 : across(now);
  return (
    <div className="curve" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
            <stop offset="0" stopColor="#ff5433" /><stop offset={busy / 180} stopColor="#ff8a3d" /><stop offset={busy / 100 - 0.03} stopColor="#ffc06b" />
            <stop offset={busy / 100 + 0.06} stopColor="#dfe3ea" /><stop offset="1" stopColor="#8fa5c4" />
          </linearGradient>
          <linearGradient id={`${id}a`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
            <stop offset="0" stopColor="#ff5433" stopOpacity="0.55" /><stop offset={busy / 100} stopColor="#ffb560" stopOpacity="0.26" />
            <stop offset={Math.min(1, busy / 100 + 0.1)} stopColor="#cfd8e6" stopOpacity="0.13" /><stop offset="1" stopColor="#cfd8e6" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${id}c`}><rect x="0" y="-10" width={reached} height="120" /></clipPath>
        </defs>
        <path className="level" d={`M0 ${busy}H100`} />
        {path && <path d={`${path}L${to} 100L${from} 100Z`} fill={`url(#${id}a)`} opacity="0.55" />}
        {path && <path d={`${path}L${to} 100L${from} 100Z`} fill={`url(#${id}a)`} clipPath={`url(#${id}c)`} />}
        {path && <path className="line" d={path} stroke={`url(#${id}l)`} opacity="0.45" />}
        {path && <path className="line" d={path} stroke={`url(#${id}l)`} clipPath={`url(#${id}c)`} />}
        {other && <path className="line other" d={trace(other, y).path} />}
      </svg>
      {sky && <i className="sky" style={{ background: DAYLIGHT }} />}
    </div>
  );
}

export function HourAxis() {
  return (
    <div className="axis" aria-hidden="true">
      {[6, 9, 12, 15, 18, 21].map((h) => <span key={h} style={{ left: `${((h - 6) / 15) * 100}%` }}>{String(h).padStart(2, "0")}</span>)}
    </div>
  );
}

/** The colours of the small lines in the list, shared by all of them. */
export function Heat() {
  return (
    <svg className="sr" aria-hidden="true">
      <linearGradient id="heat" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="20">
        <stop offset="0" stopColor="#ff5433" /><stop offset="0.42" stopColor="#ffb25a" /><stop offset="0.5" stopColor="#c9cfd9" /><stop offset="1" stopColor="#7d93b5" />
      </linearGradient>
    </svg>
  );
}
