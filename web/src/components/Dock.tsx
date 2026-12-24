import { BUSY, cameras, cityCurve, clock, day, FIRST, LAST, peakHour, type Kind } from "@/lib/day";
import type { Copy } from "@/lib/copy";
import { colourOfHour, colourOfPeak, LENSES, NOW, PEAK, RUSH, type Lens } from "@/lib/lens";
import { HourAxis } from "./Place";
import { Icon } from "./Icon";

export type Compare = null | "time" | "days";
type Props = {
  t: Copy; lens: Lens; kind: Kind; minutes: [number, number]; compare: Compare; playing: boolean; drawing: boolean;
  onLens: (l: Lens) => void; onKind: (k: Kind) => void; onMinute: (side: 0 | 1, m: number) => void;
  onCompare: (c: Compare) => void; onPlay: () => void; onDraw: () => void; onTour: () => void;
};

const OPEN = 360;
const SHUT = 1260;
const LOW = 0.45;

function Legend({ t, lens }: { t: Copy; lens: Lens }) {
  if (lens === "rush")
    return (
      <p className="legend">
        {(["morning", "even", "evening"] as const).map((g) => <span key={g}><i style={{ background: RUSH[g] }} />{t.groups[g]}</span>)}
      </p>
    );
  const stops = lens === "now" ? NOW : PEAK;
  const [a, b] = [stops[0][0], stops[stops.length - 1][0]];
  const ramp = stops.map(([v, c]) => `${c} ${((v - a) / (b - a)) * 100}%`).join(", ");
  return (
    <p className="legend">
      <span>{lens === "now" ? t.quieter : "6:00"}</span>
      <em style={{ background: `linear-gradient(90deg, ${ramp})` }} />
      <span>{lens === "now" ? t.busier : "20:00"}</span>
    </p>
  );
}

/** The one bar at the bottom: what the colours say, when, and what to do with the map. */
export function Dock(p: Props) {
  const { t, lens, kind, minutes, compare } = p;
  const line = cityCurve(compare === "days" ? "work" : kind);
  const other = compare === "days" ? cityCurve("free") : null;
  const top = Math.max(...cityCurve("work"));
  const height = (v: number) => `${((v - LOW) / (top - LOW)) * 100}%`;
  const thumbs = compare === "time" ? ([0, 1] as const) : ([0] as const);
  // The peak-hour view has no time of its own: its bars count the places that peak in each hour.
  const peaks = lens === "peak" ? day.hours.map((h) => cameras.filter((_, i) => peakHour(i, kind) === h).length) : null;
  return (
    <div className="dock glass">
      <div className="row">
        <div className="segment" role="radiogroup" aria-label={t.lenses[lens]}>
          {LENSES.map((l) => (
            <button key={l} role="radio" aria-checked={l === lens} onClick={() => p.onLens(l)}>{t.lenses[l]}</button>
          ))}
        </div>
        <Legend t={t} lens={lens} />
        <div className="tools">
          <button aria-pressed={compare !== null} onClick={() => p.onCompare(compare ? null : lens === "peak" ? "days" : "time")}><Icon name="compare" />{t.compare}</button>
          <button aria-pressed={p.drawing} onClick={p.onDraw}><Icon name="route" />{t.route}</button>
          <button onClick={p.onTour}><Icon name="tour" />{t.tour}</button>
        </div>
      </div>
      {lens !== "rush" && <div className="row when">
        {!peaks && compare !== "time" && <button className="round play" onClick={p.onPlay} aria-label={p.playing ? t.pause : t.play}><Icon name={p.playing ? "pause" : "play"} /></button>}
        <div className="day">
          {peaks && <p className="counting">{t.peaks}</p>}
          <div className="hours" role={peaks ? "img" : undefined} aria-label={peaks ? `${t.peaks}: ${peaks.map((n, i) => `${day.hours[i]}:00 ${n}`).join(", ")}` : undefined} aria-hidden={!peaks}>
            {peaks ? peaks.map((n, i) => (
              <span key={i}><i style={{ height: `${(n / Math.max(...peaks)) * 100}%`, background: colourOfPeak(day.hours[i]) }}>{n > 0 && <em>{n}</em>}</i></span>
            )) : line.map((v, i) => (
              <span key={i}>
                <i style={{ height: height(v), background: v >= BUSY || v < 0.95 ? colourOfHour(v) : undefined }} />
                {other && <b style={{ height: height(other[i]) }} />}
              </span>
            ))}
          </div>
          <HourAxis />
          {!peaks && thumbs.map((side) => (
            <div key={side} className={`thumb side-${side}`} style={{ left: `${((minutes[side] - OPEN) / (SHUT - OPEN)) * 100}%` }}>
              <span>{clock(minutes[side])}</span>
            </div>
          ))}
          {!peaks && thumbs.map((side) => (
            <input
              key={side} type="range" className={thumbs.length > 1 ? "both" : undefined} min={OPEN} max={SHUT} step={10} value={minutes[side]}
              aria-label={side ? t.time2 : t.time} aria-valuetext={clock(minutes[side])}
              onChange={(e) => p.onMinute(side, Math.min(LAST, Math.max(FIRST, Number(e.target.value))))}
            />
          ))}
        </div>
        {compare ? (
          <div className="segment small" role="radiogroup" aria-label={t.compare}>
            {(["time", "days"] as const).map((c) => (
              <button key={c} role="radio" aria-checked={c === compare} onClick={() => p.onCompare(c)}>{c === "time" ? t.compareTime : t.compareDays}</button>
            ))}
          </div>
        ) : (
          <div className="segment small" role="radiogroup" aria-label={t.kinds[kind]}>
            {(["work", "free"] as const).map((k) => (
              <button key={k} role="radio" aria-checked={k === kind} onClick={() => p.onKind(k)}>{t.kinds[k]}</button>
            ))}
          </div>
        )}
      </div>}
    </div>
  );
}
