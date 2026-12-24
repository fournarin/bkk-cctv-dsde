import type { Copy } from "@/lib/copy";
import { BUSY, clamp, day } from "@/lib/day";

/** One bar an hour, with the busy ones marked. `top` puts several charts on one scale. */
export function Bars({ line, top = Math.max(...line), now, label }: { line: number[]; top?: number; now?: number; label: string }) {
  return (
    <div className="bars" role="img" aria-label={label}>
      {line.map((v, i) => (
        <span key={i} className={now !== undefined && Math.floor(now / 60) === day.hours[i] ? "hour now" : "hour"}>
          <i className={v >= BUSY ? "hot" : undefined} style={{ height: `${Math.max(4, (v / top) * 100)}%` }} />
        </span>
      ))}
    </div>
  );
}

export function HourAxis() {
  return (
    <div className="axis" aria-hidden="true">
      {[6, 9, 12, 15, 18, 21].map((h) => <span key={h} style={{ left: `${((h - 6) / 15) * 100}%` }}>{h}</span>)}
    </div>
  );
}

export const against = (t: Copy, value: number) => {
  if (Number.isNaN(value)) return t.noData;
  const p = Math.round((value - 1) * 100);
  return p > 0 ? t.above(p) : p < 0 ? t.below(-p) : t.same;
};

/** Style that shows one camera out of the sheet of 99 for a time of day. */
export function picture(index: number, minute: number) {
  const step = clamp(Math.round((minute - day.steps[0]) / 30), 0, day.steps.length - 1);
  const [columns, rows] = day.sheet;
  return {
    backgroundImage: `url(day/${String(step).padStart(2, "0")}.webp)`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${((index % columns) / (columns - 1)) * 100}% ${(Math.floor(index / columns) / (rows - 1)) * 100}%`,
  };
}
