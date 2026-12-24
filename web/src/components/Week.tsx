import { useRef, type CSSProperties } from "react";
import type { Copy, Lang } from "@/lib/copy";
import { cameras, day, hourSpan } from "@/lib/day";
import { tint } from "@/lib/lens";
import { DATES, FREE, WORK, oddAt, ownOf, type Cell, type Span } from "@/lib/week";

const HOURS = day.hours;

/** Seven days by fifteen hours at one place. Every square opens the picture behind its number. */
export function Week({ t, lang, index, chosen, span, spanDays, onPick, onPeek }: {
  t: Copy; lang: Lang; index: number; chosen: Cell[]; span?: Span | null; spanDays?: number[]; onPick: (d: number, hour: number) => void;
  /** The square under the pointer, shown without leaving the chosen one. */ onPeek?: (at: { day: number; hour: number } | null) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const { week, rain } = ownOf(index);
  const usual = cameras[index].hours.reduce((a, b) => a + b, 0) / HOURS.length;
  const main = chosen.find((c) => c.index === index);
  const step = (d: number, h: number) => {
    onPick(d, h);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${d}-${h}"]`)?.focus();
  };
  return (
    <div ref={grid} onPointerLeave={() => onPeek?.(null)} className="week" role="grid" aria-label={t.weekOf(cameras[index][lang])}>
      {DATES.map((date, d) => (
        <div key={date} role="row">
          <span role="rowheader" title={date}>{t.days[d]}<small>{Number(date.slice(-2))}</small></span>
          {HOURS.map((h, n) => {
            const v = week[d][n];
            const cell = { index, day: d, hour: h };
            const odd = oddAt(cell);
            const on = chosen.some((c) => c.index === index && c.day === d && c.hour === h);
            // An average stands for several days at once.
            const part = chosen.some((c) => c.index === index && c.hour === h && typeof c.day === "string" && (c.day === "work" ? WORK : FREE).includes(d));
            const held = span && spanDays?.includes(d) && h >= span.start && h < span.end;
            const says = `${t.fullDays[d]} ${hourSpan(h)}: ${v === null ? t.noPictures : t.vehicles(Math.round(v))}${odd ? `, ${t.unusual}` : ""}`;
            return (
              <button
                key={h} role="gridcell" data-cell={`${d}-${h}`} aria-selected={on} aria-label={says}
                tabIndex={(main && typeof main.day === "number" ? main.day === d && main.hour === h : d + n === 0) ? 0 : -1}
                className={`${odd ? "odd" : ""} ${v === null ? "none" : ""} ${held ? "held" : ""} ${part ? "part" : ""} ${rain[d][n] >= 1 ? "wet" : ""}`}
                style={{ "--n": d + n, backgroundColor: v === null ? undefined : tint(v / usual) } as CSSProperties}
                onClick={() => onPick(d, h)} onPointerMove={(e) => e.pointerType === "mouse" && (e.movementX || e.movementY) && onPeek?.({ day: d, hour: h })}
                onKeyDown={(e) => {
                  const by = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, number[]>)[e.key];
                  if (!by) return;
                  e.preventDefault();
                  if (DATES[d + by[0]] && HOURS.includes(h + by[1])) step(d + by[0], h + by[1]);
                }}
              >
                {v === null ? "" : <span>{Math.round(v)}</span>}
              </button>
            );
          })}
        </div>
      ))}
      <div className="week-hours" role="row"><span role="columnheader" aria-label={t.day} />{HOURS.map((h) => <span key={h} role="columnheader" aria-label={hourSpan(h)}>{h}</span>)}</div>
    </div>
  );
}
