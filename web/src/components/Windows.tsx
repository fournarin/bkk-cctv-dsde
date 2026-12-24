import type { Copy } from "@/lib/copy";
import { hourSpan, type Kind } from "@/lib/day";
import { type Span, windows } from "@/lib/week";

export type Ask = { hours: number; kind: Kind };
const until = (s: Span) => `${hourSpan(s.start).slice(0, 5)}–${hourSpan(s.end - 1).slice(6)}`;

/** Answers "when should I be there": the quietest daytime windows of a chosen length, and the one to stay away from. */
export function Windows({ t, indexes, ask, onAsk, shown, onShow }: {
  t: Copy; indexes: number[]; ask: Ask; onAsk: (a: Ask) => void; shown?: Span | null; onShow?: (s: Span) => void;
}) {
  const { best, worst } = windows(indexes, ask.hours, ask.kind);
  const gap = (s: Span) => {
    const p = Math.round((s.level - 1) * 100);
    return p < 0 ? t.lessBy(-p) : t.moreBy(p);
  };
  const row = (s: Span, says: string, sort: string) => (
    <button key={sort + s.start} className={`span ${sort}`} aria-pressed={shown ? shown.start === s.start : false} onClick={() => onShow?.(s)} disabled={!onShow}>
      <b>{until(s)}</b><span>{gap(s)}</span><small>{says}</small>
    </button>
  );
  return (
    <div className="windows">
      <div className="asks">
        <div className="segment small" role="radiogroup" aria-label={t.howLong}>
          {[1, 2, 3, 4].map((n) => <button key={n} role="radio" aria-checked={n === ask.hours} onClick={() => onAsk({ ...ask, hours: n })}>{t.hours(n)}</button>)}
        </div>
        <div className="segment small" role="radiogroup" aria-label={t.kinds[ask.kind]}>
          {(["work", "free"] as const).map((k) => <button key={k} role="radio" aria-checked={k === ask.kind} onClick={() => onAsk({ ...ask, kind: k })}>{t.kinds[k]}</button>)}
        </div>
      </div>
      {best.map((s, i) => row(s, t.held(s.held, s.days), i ? "also" : "best"))}
      {row(worst, t.avoid, "worst")}
    </div>
  );
}
