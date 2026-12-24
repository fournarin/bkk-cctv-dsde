import type { Copy } from "@/lib/copy";
import { clock, day } from "@/lib/day";
import { type Ask, DARK, type Span, windows } from "@/lib/week";
import { Choice } from "./Choice";

export const until = (s: { start: number; end: number }) => `${clock(s.start * 60)}–${clock(s.end * 60)}`;

/** Answers "when should I be there": the quietest daytime windows that fit the asked hours, and the one to stay away from. */
export function Windows({ t, indexes, ask, onAsk, shown, onShow }: {
  t: Copy; indexes: number[]; ask: Ask; onAsk: (a: Ask) => void; shown?: Span | null; onShow?: (s: Span) => void;
}) {
  const { best, worst, least } = windows(indexes, ask);
  const gap = (s: Span) => {
    const p = Math.round((s.level - 1) * 100);
    return p < 0 ? t.lessBy(-p) : t.moreBy(p);
  };
  const starts = day.hours.filter((h) => h + ask.hours <= DARK);
  const ends = day.hours.map((h) => h + 1).filter((h) => h >= ask.from + ask.hours && h <= DARK);
  const fit = (a: Ask): Ask => {
    const from = Math.min(a.from, DARK - a.hours);
    return { ...a, from, to: Math.max(a.to, from + a.hours) };
  };
  return (
    <div className="windows">
      <div className="asks">
        <Choice small label={t.howLong} options={[1, 2, 3, 4].map((n) => [n, t.hours(n)] as const)} value={ask.hours} onChange={(hours) => onAsk(fit({ ...ask, hours }))} />
        <Choice small label={t.kinds[ask.kind]} options={(["work", "free"] as const).map((k) => [k, t.kinds[k]] as const)} value={ask.kind} onChange={(kind) => onAsk({ ...ask, kind })} />
      </div>
      <p className="between">
        {t.between}
        <select value={ask.from} aria-label={t.from} onChange={(e) => onAsk(fit({ ...ask, from: Number(e.target.value) }))}>{starts.map((h) => <option key={h} value={h}>{clock(h * 60)}</option>)}</select>
        {t.and}
        <select value={ask.to} aria-label={t.to} onChange={(e) => onAsk({ ...ask, to: Number(e.target.value) })}>{ends.map((h) => <option key={h} value={h}>{clock(h * 60)}</option>)}</select>
      </p>
      {best.map((s, i) => (
        <button key={s.start} className={i ? "span" : "span best"} aria-pressed={shown ? shown.start === s.start : undefined} onClick={() => onShow?.(s)} disabled={!onShow}>
          <b>{until(s)}</b><span>{gap(s)}</span><small className={s.clear ? "sure" : ""}>{s.clear ? t.clear : t.slight} · {t.held(s.held, s.days)}</small>
        </button>
      ))}
      {!best.length && <p className="soft">{ask.from > day.hours[0] || ask.to < DARK ? t.noWindow : t.noneClear(ask.hours)}</p>}
      {least && <p className="span"><b>{until(least)}</b><span>{gap(least)}</span><small>{t.least}</small></p>}
      {worst && <p className="span worst"><b>{until(worst)}</b><span>{gap(worst)}</span><small>{t.avoid}</small></p>}
      <p className="on-paper">{t.asked(ask.hours, t.kinds[ask.kind], clock(ask.from * 60), clock(ask.to * 60))}</p>
      <p className="soft fine">{t.windowNote[ask.kind]}</p>
    </div>
  );
}
