import { useEffect, useRef } from "react";
import { at, cameras, clamp, clock, curve, day, extremes, hourSpan, inView, type Kind } from "@/lib/day";
import type { Copy, Lang } from "@/lib/copy";
import { Bars } from "./Bars";
import { Icon } from "./Icon";

export const against = (t: Copy, value: number) => {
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
export const pictureTime = (minute: number) => day.steps[clamp(Math.round((minute - day.steps[0]) / 30), 0, day.steps.length - 1)];

export function HourAxis() {
  return (
    <div className="axis" aria-hidden="true">
      {[6, 9, 12, 15, 18, 21].map((h) => <span key={h} style={{ left: `${((h - 6) / 15) * 100}%` }}>{h}</span>)}
    </div>
  );
}

export type Seen = { minute: number; kind: Kind; name: string };
type Props = {
  t: Copy; lang: Lang; index: number; versus: number | null; choosing: boolean;
  /** One moment, or the two sides of a split map. */
  seen: [Seen] | [Seen, Seen];
  onVersus: (on: boolean) => void; onClose: () => void;
};

/** What there is to know about one place, at one or two moments, or about two places side by side. */
export function Place({ t, lang, index, versus, choosing, seen, onVersus, onClose }: Props) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), [index]);
  const camera = cameras[index];
  const [{ minute, kind }] = seen;
  // Every chart on the card: one place, two places, or one place on two kinds of day.
  const rows = versus !== null
    ? [index, versus].map((i) => ({ index: i, title: cameras[i][lang], at: seen[0] }))
    : seen.map((at) => ({ index, title: at.name, at: at! }));
  const lines = rows.map((r) => curve(cameras[r.index], r.at.kind));
  const top = Math.max(...lines.flat());
  const several = rows.length > 1;
  const { low, high } = extremes(lines[0]);
  const count = inView(index, minute, kind);
  return (
    <section ref={box} tabIndex={-1} className="card glass" aria-label={camera[lang]}>
      <button className="round close" onClick={onClose} aria-label={t.close}><Icon name="close" /></button>
      <div className={several ? "shots two" : "shots"}>
        {(versus !== null || seen[0].minute !== seen[seen.length - 1]!.minute ? rows : rows.slice(0, 1)).map((r, n) => (
          <div key={n} className="shot" role="img" aria-label={r.title} style={picture(r.index, r.at.minute)} />
        ))}
      </div>
      <p className="taken">{t.taken([...new Set(rows.map((r) => clock(pictureTime(r.at.minute))))].join(", "))}</p>
      {versus === null && <h2>{camera[lang]}</h2>}
      {!several && (
        <>
          <p className="status">{against(t, at(lines[0], minute))}</p>
          <p className="soft">{t.inView(count.now.toFixed(0), count.usual.toFixed(0))}{count.usual < 5 && ` ${t.few}`}</p>
        </>
      )}
      {rows.map((r, n) => (
        <div key={n} className="chart">
          {several && <p><b>{r.title}</b><span>{against(t, at(lines[n], r.at.minute))}</span></p>}
          <Bars line={lines[n]} top={top} now={r.at.minute} label={`${r.title}: ${t.high} ${hourSpan(extremes(lines[n]).high)}`} />
        </div>
      ))}
      <HourAxis />
      {!several && (
        <dl>
          <div><dt>{t.low}</dt><dd>{hourSpan(low)}</dd></div>
          <div><dt>{t.high}</dt><dd>{hourSpan(high)}</dd></div>
        </dl>
      )}
      {!several && kind === "work" && camera.steady && camera.group !== "even" && <p className="soft">{t.steady[camera.group]}</p>}
      {(seen.length === 1 || versus !== null) && (
        <button className={choosing ? "wide-button on" : "wide-button"} onClick={() => onVersus(versus === null && !choosing)}>
          {versus !== null ? t.swap : choosing ? t.versusHint : t.versus}
        </button>
      )}
    </section>
  );
}
