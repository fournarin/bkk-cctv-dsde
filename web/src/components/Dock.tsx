import { cameras, cityCurve, clock, day, FIRST, LAST, peakHour, type Kind, type When } from "@/lib/day";
import type { Copy } from "@/lib/copy";
import { colourOfPeak, LENSES, NOW, PEAK, RUSH, type Lens } from "@/lib/lens";
import { across, Curve, HourAxis } from "./Curve";
import { Choice } from "./Choice";
import { Icon } from "./Icon";
import { DATES } from "@/lib/week";

export type Compare = null | "time" | "days";
type Props = {
  t: Copy; lens: Lens; kind: When; minutes: [number, number]; compare: Compare; playing: boolean; drawing: boolean;
  onLens: (l: Lens) => void; onKind: (k: When) => void; onMinute: (side: 0 | 1, m: number) => void;
  onCompare: (c: Compare) => void; onPlay: () => void; onDraw: () => void; onTour: () => void;
};

const OPEN = 360;
const SHUT = 1260;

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
  const thumbs = compare === "time" ? ([0, 1] as const) : ([0] as const);
  // The peak-hour view has no time of its own: its bars count the places that peak in each hour.
  const peaks = lens === "peak" ? day.hours.map((h) => cameras.filter((_, i) => peakHour(i, kind) === h).length) : null;
  return (
    <div className="dock">
      <div className="row">
        <Choice label={t.colours} options={LENSES.map((l) => [l, t.lenses[l]] as const)} value={lens} onChange={p.onLens} />
        <Legend t={t} lens={lens} />
        {other && <p className="legend"><span><i className="stroke" />{t.kinds.work}</span><span><i className="stroke other" />{t.kinds.free}</span></p>}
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
          {peaks ? (
            <div className="hours" role="img" aria-label={`${t.peaks}: ${peaks.map((n, i) => `${day.hours[i]}:00 ${n}`).join(", ")}`}>
              {peaks.map((n, i) => <span key={i}><i style={{ height: `${(n / Math.max(...peaks)) * 100}%`, background: colourOfPeak(day.hours[i]) }}>{n > 0 && <em>{n}</em>}</i></span>)}
            </div>
          ) : <Curve sky line={line} other={other} top={top} now={compare ? undefined : minutes[0]} label={t.cityLine} />}
          <HourAxis />
          {!peaks && thumbs.map((side) => (
            <div key={side} className={`thumb side-${side}`} style={{ left: `${across(minutes[side])}%` }}>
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
          <Choice small label={t.compare} options={[["time", t.compareTime], ["days", t.compareDays]] as const} value={compare} onChange={p.onCompare} />
        ) : (
          <Choice small label={t.day} options={(["work", "free"] as Kind[]).map((k) => [k, t.kinds[k]] as const)} value={typeof kind === "string" ? kind : null} onChange={p.onKind}>
            <span className={typeof kind === "number" ? "pick on" : "pick"}>
              <select aria-label={t.oneDay} value={typeof kind === "number" ? kind : ""} onChange={(e) => p.onKind(Number(e.target.value))}>
                <option value="" disabled hidden>{t.oneDay}</option>
                {DATES.map((date, d) => <option key={date} value={d}>{t.days[d]} {Number(date.slice(-2))} {t.month}</option>)}
              </select>
            </span>
          </Choice>
        )}
      </div>}
    </div>
  );
}
