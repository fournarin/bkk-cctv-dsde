"use client";

import { useId, useMemo, useRef, useState } from "react";
import { cameras } from "@/lib/day";
import type { Copy, Lang } from "@/lib/copy";
import { Icon } from "./Icon";

const plain = (s: string) => s.toLowerCase().replace(/[\s.\-ฯ]/g, "").replace(/ถนน/g, "");

/** Search over the 99 places, by Thai or English name. */
export function Find({ t, lang, onPick }: { t: Copy; lang: Lang; onPick: (index: number) => void }) {
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState(false);
  const [row, setRow] = useState(0);
  const found = useMemo(() => {
    const words = plain(asked);
    return cameras.map((c, i) => ({ c, i })).filter(({ c }) => plain(c.th + " " + c.en).includes(words)).slice(0, 40);
  }, [asked]);

  const pick = (index: number) => {
    onPick(index);
    setOpen(false);
    setAsked("");
    box.current?.blur();
  };

  return (
    <div className="find" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label className="glass">
        <Icon name="search" />
        <input
          ref={box} type="text" role="combobox" enterKeyHint="search" autoComplete="off" spellCheck={false}
          placeholder={t.find} aria-label={t.find} aria-expanded={open} aria-controls={id} aria-autocomplete="list"
          aria-activedescendant={open && found.length ? `${id}-${row}` : undefined}
          value={asked}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setAsked(e.target.value);
            setRow(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              const next = (row + (e.key === "ArrowDown" ? 1 : -1) + found.length) % Math.max(1, found.length);
              setRow(next);
              document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
            } else if (e.key === "Enter" && found[row] && !e.nativeEvent.isComposing) pick(found[row].i);
            else if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
              box.current?.blur();
            }
          }}
        />
      </label>
      {open && (
        <ul id={id} role="listbox" aria-label={t.find} className="glass results">
          {found.map(({ c, i }, n) => (
            <li
              key={c.id} id={`${id}-${n}`} role="option" aria-selected={n === row}
              onPointerDown={(e) => e.preventDefault()} onClick={() => pick(i)} onPointerMove={() => setRow(n)}
            >
              {c[lang]}
            </li>
          ))}
          {!found.length && <li className="none">{t.none}</li>}
        </ul>
      )}
    </div>
  );
}
