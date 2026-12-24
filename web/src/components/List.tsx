"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Copy, Lang } from "@/lib/copy";
import { BUSY, busyAt, cameras, curveOf, hourSpan, type When } from "@/lib/day";
import { odds } from "@/lib/week";
import { roam } from "./Choice";
import { Icon } from "./Icon";

/** Ignores what people leave out or spell in two ways: spaces, "road", and the "ที่" of the Rama roads. */
const plain = (s: string) => s.toLowerCase().replace(/\b(road|rd)\b/g, "").replace(/[\s.\-ฯ]/g, "").replace(/ถนน/g, "").replace(/พระรามที่/g, "พระราม");
const names = cameras.map((c) => plain(`${c.th} ${c.en} ${c.id}`));
type Sort = "busy" | "quiet" | "odd";

/** A day as one small line, on the same scale at every place. */
const Spark = memo(function Spark({ index, kind }: { index: number; kind: When }) {
  const line = curveOf(index, kind);
  const d = line.map((v, i) => (Number.isNaN(v) ? "" : `${i && !Number.isNaN(line[i - 1]) ? "L" : "M"}${(i / 14) * 60} ${(20 - Math.min(2, v) * 9).toFixed(1)}`)).join("");
  return <svg className="spark" viewBox="0 0 60 20" aria-hidden="true"><path className="base" d="M0 11H60" /><path d={d} /></svg>;
});

/** All 99 places in words: search, sort by what is happening now, or go through the unusual hours. */
export function List({ t, lang, minute, order, kind, shown, picking, open, onOpen, onPick, onCell, children }: {
  t: Copy; lang: Lang; minute: number; /** The time the rows are sorted by: it stands still while the day plays. */ order: number; kind: When;
  shown: boolean; /** The name of the place another one is being chosen for. */ picking: string | null; open: boolean; onOpen: (on: boolean) => void;
  children?: ReactNode; onPick: (index: number) => void; onCell: (index: number, d: number, hour: number) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState("");
  const [sort, setSort] = useState<Sort>("busy");
  const word = plain(asked);
  const rows = useMemo(
    () => cameras.map((_, index) => ({ index, value: busyAt(index, order, kind) })).filter((r) => names[r.index].includes(word) && !Number.isNaN(r.value)).sort((a, b) => (sort === "quiet" ? a.value - b.value : b.value - a.value)),
    [order, kind, sort, word],
  );
  const strange = odds.filter((o) => names[o.index].includes(word));
  const none = sort === "odd" ? !strange.length : !rows.length;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || box.current?.closest("[inert]") || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      box.current?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  return (
    <section className={open ? "panel list glass open" : "panel list glass"} aria-label={t.name} inert={!shown} data-shown={shown}>
      <div className="slot">{children}</div>
      {picking && <p className="picking">{t.versusHint}<b>{picking}</b></p>}
      <div className="search">
        <label>
          <Icon name="search" />
          <input
            ref={box} type="search" enterKeyHint="search" autoComplete="off" spellCheck={false} placeholder={t.find} aria-label={t.find}
            value={asked} onChange={(e) => setAsked(e.target.value)} onFocus={() => onOpen(true)}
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
        <button className="round shut" onClick={() => onOpen(false)} aria-label={t.close}><Icon name="close" /></button>
      </div>
      <div className="tabs" role="tablist" aria-label={t.sort} onKeyDown={roam}>
        {(["busy", "quiet", "odd"] as const).map((s) => (
          <button key={s} role="tab" aria-selected={s === sort} tabIndex={s === sort ? 0 : -1} onClick={() => setSort(s)}>{t.sorts[s]}{s === "odd" && <i>{odds.length}</i>}</button>
        ))}
      </div>
      <ul className="rows">
        {sort === "odd" ? strange.map((o) => (
          <li key={`${o.index}-${o.day}-${o.hour}`}>
            <button onClick={() => onCell(o.index, o.day, o.hour)}>
              <b>{cameras[o.index][lang]}<small>{t.days[o.day]} {hourSpan(o.hour)}</small></b>
              <span>{t.against(o.seen.toFixed(1), o.usual.toFixed(1))}</span>
            </button>
          </li>
        )) : rows.map(({ index }) => {
          const value = busyAt(index, minute, kind);
          const p = Math.round((value - 1) * 100);
          return (
            <li key={index}>
              <button onClick={() => onPick(index)}>
                <b>{cameras[index][lang]}</b><Spark index={index} kind={kind} />
                <span className={value >= BUSY ? "hot" : ""}>{p > 0 ? `+${p}` : p < 0 ? `−${-p}` : 0}%</span>
              </button>
            </li>
          );
        })}
        {none && <li className="none">{t.none}</li>}
      </ul>
      <p className="foot">{sort === "odd" ? t.oddNote : t.listNote}</p>
    </section>
  );
}
