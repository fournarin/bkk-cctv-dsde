"use client";

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Copy, Lang } from "@/lib/copy";
import { busyAt, cameras, curveOf, hourSpan, peakHour, type When } from "@/lib/day";
import type { Lens } from "@/lib/lens";
import { match, plain } from "@/lib/find";
import { figure } from "@/lib/show";
import { odds, ownOf } from "@/lib/week";
import { roam } from "./Choice";
import { Icon } from "./Icon";

type Sort = "busy" | "quiet" | "odd";

/** What the rows are sorted by: the same thing the colours on the map are about. */
const measure = (lens: Lens, index: number, minute: number, kind: When) => (lens === "rush" ? cameras[index].ratio : lens === "peak" ? peakHour(index, kind) : busyAt(index, minute, kind));

/** Rows come in one after the other; those below the fold do not wait. */
const wait = (n: number) => ({ "--n": Math.min(n, 18) }) as CSSProperties;

/** A day as one small line, on the same scale at every place. */
const Spark = memo(function Spark({ index, kind }: { index: number; kind: When }) {
  const line = curveOf(index, kind);
  const d = line.map((v, i) => (Number.isNaN(v) ? "" : `${i && !Number.isNaN(line[i - 1]) ? "L" : "M"}${(i / 14) * 60} ${(20 - Math.min(2, v) * 9).toFixed(1)}`)).join("");
  return <svg className="spark" viewBox="0 0 60 20" aria-hidden="true"><path d={d} /></svg>;
});

/** The figure at the end of a row. */
function Figure({ t, lens, value }: { t: Copy; lens: Lens; value: number }) {
  if (Number.isNaN(value)) return <span>{t.noData}</span>;
  const { text, colour } = figure(t, lens, value);
  return <span style={{ color: colour }}>{text}</span>;
}

/** One place. Its figure is hourly, so most of the time a day that plays leaves it alone. */
const Row = memo(function Row({ t, lang, lens, index, n, kind, value, near, onPick, onPoint }: {
  t: Copy; lang: Lang; lens: Lens; index: number; n: number; kind: When; value: number; /** Found by the road it is on, which is then shown. */ near: boolean;
  onPick: (index: number) => void; onPoint: (index: number | null) => void;
}) {
  return (
    <li style={wait(n)} onPointerEnter={() => onPoint(index)}>
      <button data-place={index} onClick={() => onPick(index)}>
        <b>{cameras[index][lang]}{near && <small>{ownOf(index).road?.[lang === "th" ? 0 : 1]}</small>}</b><Spark index={index} kind={kind} />
        <Figure t={t} lens={lens} value={value} />
      </button>
    </li>
  );
});

/** All 99 places in words: search, sort by what the map shows, or go through the unusual hours. */
export function List({ t, lang, lens, minute, order, kind, shown, picking, except, open, onOpen, onPick, onCell, onPoint, children }: {
  t: Copy; lang: Lang; lens: Lens; minute: number; /** The time the rows are sorted by: it stands still while the day plays. */ order: number; kind: When;
  shown: boolean; /** The name of the place another one is being chosen for. */ picking: string | null; except: number | null; open: boolean; onOpen: (on: boolean) => void;
  /** The place under the pointer, so the map can show where it is. */ onPoint: (index: number | null) => void;
  children?: ReactNode; onPick: (index: number) => void; onCell: (index: number, d: number, hour: number) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState("");
  const [sorted, setSort] = useState<Sort>("busy");
  // Choosing a second place starts from a clean list of the other 98.
  const [chosenFor, setChosenFor] = useState(except);
  if (chosenFor !== except) {
    setChosenFor(except);
    setAsked("");
  }
  const sorts: Sort[] = except === null ? ["busy", "quiet", "odd"] : ["busy", "quiet"];
  const sort = sorts.includes(sorted) ? sorted : "busy";
  const word = plain(asked);
  const rows = useMemo(
    () => cameras.map((_, index) => ({ index, value: measure(lens, index, order, kind), rank: match(index, word) }))
      .filter((r) => r.rank < Infinity && r.index !== except && (word || !Number.isNaN(r.value)))
      .sort((a, b) => a.rank - b.rank || Number(Number.isNaN(a.value)) - Number(Number.isNaN(b.value)) || (sort === "quiet" ? a.value - b.value : b.value - a.value)),
    [except, lens, order, kind, sort, word],
  );
  const strange = odds.filter((o) => match(o.index, word) < Infinity);
  const none = sort === "odd" ? !strange.length : !rows.length;

  useEffect(() => {
    if (except !== null && matchMedia("(hover: hover)").matches) box.current?.focus();
  }, [except]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || box.current?.closest("[inert]") || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      onOpen(true);
      requestAnimationFrame(() => box.current?.focus());
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onOpen]);

  return (
    <section className={open ? "panel list open" : "panel list"} aria-label={t.name} inert={!shown} data-shown={shown}>
      <div className="slot">{children}</div>
      {picking && <p className="picking">{t.versusHint}<b>{picking}</b></p>}
      <div className="search">
        <label>
          <Icon name="search" />
          <input
            ref={box} type="search" enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder={t.find} aria-label={t.find}
            value={asked} onChange={(e) => setAsked(e.target.value)} onFocus={() => onOpen(true)} onClick={() => onOpen(true)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" && !none) {
                box.current?.blur();
                if (sort === "odd") onCell(strange[0].index, strange[0].day, strange[0].hour);
                else onPick(rows[0].index);
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setAsked("");
                onOpen(false);
                box.current?.blur();
              }
            }}
          />
          <kbd>/</kbd>
        </label>
        <button className="round shut" onClick={() => onOpen(false)} aria-label={t.close} title={t.close}><Icon name="close" /></button>
      </div>
      <div className="tabs" role="tablist" aria-label={t.sort} onKeyDown={roam}>
        {sorts.map((s) => (
          <button key={s} role="tab" aria-selected={s === sort} tabIndex={s === sort ? 0 : -1} onClick={() => setSort(s)}>{t.sorts[lens][s]}{s === "odd" && <i>{odds.length}</i>}</button>
        ))}
      </div>
      {sort === "odd" && <p className="note">{t.oddNote}</p>}
      <ul key={`${lens}${sort}`} className={`rows ${lens}`} onPointerLeave={() => onPoint(null)}>
        {sort === "odd" ? strange.map((o, n) => (
          <li key={`${o.index}-${o.day}-${o.hour}`} style={wait(n)} onPointerEnter={() => onPoint(o.index)}>
            <button onClick={() => onCell(o.index, o.day, o.hour)}>
              <b>{cameras[o.index][lang]}<small>{t.days[o.day]} {hourSpan(o.hour)}</small></b>
              <span className="two"><i>{o.seen.toFixed(1)}</i>{t.others} {o.usual.toFixed(1)}</span>
            </button>
          </li>
        )) : rows.map(({ index, rank }, n) => (
          <Row key={index} t={t} lang={lang} lens={lens} index={index} n={n} kind={kind} value={measure(lens, index, minute, kind)} near={rank === 2} onPick={onPick} onPoint={onPoint} />
        ))}
        {none && <li className="none">{word ? t.none : t.noPictures}</li>}
      </ul>
    </section>
  );
}
