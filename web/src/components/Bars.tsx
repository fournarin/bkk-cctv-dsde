import { day } from "@/lib/day";
import { colourOfHour } from "@/lib/lens";

/** One bar an hour, coloured like the map. `top` puts several charts on one scale. */
export function Bars({ line, top = Math.max(...line), now, label }: { line: number[]; top?: number; now?: number; label: string }) {
  return (
    <div className="bars" role="img" aria-label={label}>
      {line.map((v, i) => (
        <span key={i} className={now !== undefined && Math.floor(now / 60) === day.hours[i] ? "hour now" : "hour"}>
          <i style={{ height: `${Math.max(4, (v / top) * 100)}%`, background: colourOfHour(v) }} />
        </span>
      ))}
    </div>
  );
}
