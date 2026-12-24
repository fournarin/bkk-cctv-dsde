"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Copy, Lang } from "@/lib/copy";
import { BUSY, busyAt, cameras, curve, hourSpan, type Kind } from "@/lib/day";
import { odds } from "@/lib/week";
import { Icon } from "./Icon";

const plain = (s: string) => s.toLowerCase().replace(/[\s.\-ฯ]/g, "").replace(/ถนน/g, "");
const names = cameras.map((c) => plain(`${c.th} ${c.en} ${c.id}`));
type Sort = "busy" | "quiet" | "odd";

/** A day as one small line, on the same scale at every place. */
function Spark({ index, kind }: { index: number; kind: Kind }) {
  const d = curve(cameras[index], kind).map((v, i) => `${i ? "L" : "M"}${(i / 14) * 60} ${(20 - Math.min(2, v) * 9).toFixed(1)}`).join("");
  return <svg className="spark" viewBox="0 0 60 20" aria-hidden="true"><path className="base" d="M0 11H60" /><path d={d} /></svg>;
}

/** All 99 places in words: search, sort by what is happening now, or go through the unusual hours. */
export function List({ t, lang, minute, kind, title, under, open, onOpen, onPick, onCell }: {
  t: Copy; lang: Lang; minute: number; kind: Kind; title: string; under: string; open: boolean; onOpen: (on: boolean) => void;
  onPick: (index: number) => void; onCell: (index: number, d: number, hour: number) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState("");
  const [sort, setSort] = useState<Sort>("busy");
  const word = plain(asked);
  const half = Math.round(minute / 30) * 30;
  const rows = useMemo(
    () => cameras.map((_, index) => ({ index, value: busyAt(index, half, kind) })).sort((a, b) => (sort === "quiet" ? a.value - b.value : b.value - a.value)).filter((r) => names[r.index].includes(word)),
    [half, kind, sort, word],
  );
  const strange = odds.filter((o) => names[o.index].includes(word));
  const none = sort === "odd" ? !strange.length : !rows.length;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      box.current?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  return (
    <section className={open ? "panel list glass open" : "panel list glass"} aria-label={t.name}>
      <header>
        <p>{t.name}</p>
        <h1>{title}</h1>
        <p>{under}</p>
      </header>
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
      <div className="tabs" role="tablist" aria-label={t.sort}>
        {(["busy", "quiet", "odd"] as const).map((s) => (
          <button key={s} role="tab" aria-selected={s === sort} onClick={() => setSort(s)}>{t.sorts[s]}{s === "odd" && <i>{odds.length}</i>}</button>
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
        )) : rows.map(({ index, value }) => {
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
