"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { busyAt, clock, day, FIRST, isBusy, LAST, wall, type Group } from "@/lib/day";
import { copy, type Lang } from "@/lib/copy";
import { layout, STACKED, type Layout } from "@/lib/layout";
import { makePainter, type Painter } from "@/lib/painter";
import { Sheets } from "@/lib/sheets";
import { CameraCard } from "./CameraCard";
import { DayLine } from "./DayLine";

const START = 7 * 60 + 10;
const AT_START = { "--at": (START - FIRST) / (LAST - FIRST) } as CSSProperties;
const REST_AT_END = 2200;
/** The day is told in about ten seconds: rest on both rushes, hurry through what lies between. */
const RESTS: [number, number][] = [[7 * 60 + 45, 1500], [17 * 60 + 40, 3200]];
const pace = (m: number) => {
  if (m < 7 * 60 + 45) return 26;
  if (m < 16 * 60 + 10) return 26 + 104 * smooth(7 * 60 + 45, 9 * 60, m) * (1 - smooth(14 * 60 + 30, 16 * 60 + 10, m)) + 22;
  return 34;
};
const COLORS = { morning: [0.31, 0.55, 0.94], even: [0, 0, 0], evening: [0.88, 0.46, 0.11] };
const TINT = new Float32Array(day.cameras.flatMap((c) => COLORS[c.group]));

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lightOf = (index: number | null) => (index === null ? 0 : smooth(0.72, 1.32, index));

const stackedNow = () => window.matchMedia(STACKED).matches;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const langStore = {
  chosen: null as Lang | null,
  listeners: new Set<() => void>(),
  read(): Lang {
    if (langStore.chosen) return langStore.chosen;
    let asked = new URLSearchParams(window.location.search).get("lang");
    try {
      asked ??= localStorage.getItem("lang");
    } catch {} // Storage can be blocked; Thai is the default then.
    return asked === "en" ? "en" : "th";
  },
  write(lang: Lang) {
    langStore.chosen = lang;
    langStore.listeners.forEach((f) => f());
    try {
      localStorage.setItem("lang", lang);
      const url = new URL(window.location.href);
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url);
    } catch {} // The page still switches where the address or storage is locked, such as inside a frame.
  },
  subscribe(f: () => void) {
    langStore.listeners.add(f);
    return () => langStore.listeners.delete(f);
  },
};

export function Opening() {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.read, () => "th" as Lang);
  const t = copy[lang];
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const minute = useRef(START);
  const focus = useRef(-1);
  const [plan, setPlan] = useState<Layout | null>(null);
  const planRef = useRef<Layout | null>(null);
  const [shown, setShown] = useState(START);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [open, setOpen] = useState<number | null>(null);
  const pinned = useRef(false);
  const [sheets, setSheets] = useState<Sheets | null>(null);
  const redraw = useRef(true);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const play = useCallback((on: boolean) => {
    if (on && minute.current >= LAST) minute.current = FIRST;
    playingRef.current = on;
    setPlaying(on);
  }, []);

  const seek = useCallback((value: number) => {
    minute.current = value;
    setShown(Math.floor(value / 10) * 10);
    redraw.current = true;
  }, []);

  useEffect(() => {
    const box = field.current!;
    const measure = () => {
      const next = layout(box.clientWidth, box.clientHeight);
      planRef.current = next;
      setPlan(next);
      redraw.current = true;
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    measure();
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const surface = canvas.current!;
    const root = stage.current!;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const loader = new Sheets(planRef.current!.cell * ratio < 100);
    const painter: Painter = makePainter(surface, loader);
    setSheets(loader);
    const light = new Float32Array(day.cameras.length);
    const appeared = new Float32Array(day.cameras.length);
    const still = reduced();
    let born = 0;
    let last = 0;
    let rest = 0;
    const rested = new Set<number>();
    let request = 0;
    loader.onload = () => (redraw.current = true);
    if (!still) play(true);

    const frame = (now: number) => {
      request = requestAnimationFrame(frame);
      const p = planRef.current;
      if (!p) return;
      const passed = Math.min(120, now - (last || now));
      last = now;
      const place = (m: number) => Math.min(day.steps.length - 1, Math.max(0, (m - FIRST) / 30));
      let step = Math.floor(place(minute.current));
      loader.want(step);
      if (!loader.get(step)) return;
      if (!born) {
        born = now;
        setWaiting(false);
      }

      const ready = step + 1 >= day.steps.length || loader.get(step + 1);
      if (playingRef.current && ready && now - born > 900) {
        if (minute.current >= LAST) {
          rest += passed;
          if (rest > REST_AT_END) {
            rest = 0;
            rested.clear();
            minute.current = FIRST;
          }
        } else {
          const stop = RESTS.find(([at]) => !rested.has(at) && minute.current >= at && minute.current < at + 12);
          if (stop && rest < stop[1]) rest += passed;
          else {
            if (stop) rested.add(stop[0]);
            rest = 0;
            minute.current = Math.min(LAST, minute.current + (passed / 1000) * pace(minute.current));
          }
        }
        setShown(Math.floor(minute.current / 10) * 10);
        redraw.current = true;
      }
      const arriving = now - born < 1700;
      if (!redraw.current && !arriving) return;
      redraw.current = false;

      const m = minute.current;
      step = Math.floor(place(m));
      root.style.setProperty("--at", String((m - FIRST) / (LAST - FIRST)));
      const width = field.current!.clientWidth;
      for (const r of p.rects) {
        light[r.slot] = lightOf(busyAt(day.cameras[r.slot], m));
        const wait = (r.x / width) * 700 + ((r.slot * 37) % 100) * 2.4;
        appeared[r.slot] = still ? 1 : smooth(0, 620, now - born - wait);
      }
      const outer = root.getBoundingClientRect();
      const inner = field.current!.getBoundingClientRect();
      painter.draw({
        rects: p.rects,
        offset: [inner.left - outer.left, inner.top - outer.top],
        size: [outer.width, outer.height],
        ratio,
        light,
        tint: TINT,
        shown: appeared,
        from: step,
        to: Math.min(step + 1, day.steps.length - 1),
        mix: smooth(0.5, 1, place(m) - step),
        focus: focus.current,
      });
    };
    request = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(request);
      painter.dispose();
    };
  }, [play]);

  const look = useCallback((slot: number | null, pin = false) => {
    pinned.current = pin && slot !== null;
    focus.current = slot ?? -1;
    redraw.current = true;
    setOpen(slot);
  }, []);

  // A pinned card closes on a press elsewhere, or when the wall has scrolled away.
  useEffect(() => {
    if (open === null) return;
    const press = (e: PointerEvent) => {
      const on = e.target as Element;
      if (!on.closest(".card, .tile, .dayline")) look(null);
    };
    const watch = new IntersectionObserver(([e]) => !e.isIntersecting && look(null));
    watch.observe(field.current!);
    const key = (e: KeyboardEvent) => e.key === "Escape" && look(null);
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      watch.disconnect();
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [open, look]);

  const move = (event: React.KeyboardEvent) => {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    const slot = Number((event.target as HTMLElement).dataset.slot ?? -1);
    const here = plan?.rects.find((r) => r.slot === slot);
    if (!way || !here || !plan) return;
    event.preventDefault();
    const next = plan.rects
      .filter((r) => (r.x - here.x) * way[0] + (r.y - here.y) * way[1] > 1)
      .sort((a, b) => {
        const far = (r: typeof a) => Math.abs(r.x - here.x) * (way[0] ? 1 : 3) + Math.abs(r.y - here.y) * (way[1] ? 1 : 3);
        return far(a) - far(b);
      })[0];
    if (next) field.current!.querySelector<HTMLElement>(`[data-slot="${next.slot}"]`)?.focus();
  };

  const busy = useMemo(
    () =>
      Object.fromEntries(
        wall.map(({ group, members }) => [group, members.filter((m) => isBusy(m.camera, shown)).length]),
      ) as Record<Group, number>,
    [shown],
  );
  const first = plan?.rects[0]?.slot;
  const rect = plan?.rects.find((r) => r.slot === open);
  // On small screens the card rides on the timeline, so the two never cover each other.
  const stacked = plan !== null && stackedNow();
  const card = rect && open !== null && sheets && (
    <CameraCard camera={day.cameras[open]} slot={open} rect={rect} field={field} stacked={stacked} minute={shown} sheets={sheets} lang={lang} onClose={() => look(null)} />
  );

  return (
    <>
      <section ref={stage} className="stage" style={AT_START}>
        <canvas ref={canvas} className="paint" aria-hidden />
        <header className="top">
          <p className="name">
            {t.name} <span>{t.author}</span>
          </p>
          <nav>
            <a href="https://github.com/fournarin/bkk-cctv-dsde">{t.code}</a>
            <button type="button" onClick={() => langStore.write(lang === "th" ? "en" : "th")} lang={lang === "th" ? "en" : "th"}>
              {t.other}
            </button>
          </nav>
        </header>

        <div className="head">
          <div>
            <h1>
              <span>{t.title[0]}</span> <span>{t.title[1]}</span>
            </h1>
            <p className="read">
              {t.read} <span>{t.hint}</span>
            </p>
          </div>
          <div className="now">
            <p className="clock">{clock(shown)}</p>
            <p className="date">{t.date}</p>
            <p className="busy">{t.busy}</p>
          </div>
        </div>

        <div
          ref={field}
          className={waiting ? "field waiting" : "field"}
          role="group"
          aria-label={t.wall}
          onKeyDown={move}
          onPointerLeave={(e) => e.pointerType === "mouse" && !pinned.current && look(null)}
          onBlur={(e) => e.relatedTarget && !e.relatedTarget.closest(".field, .dayline") && look(null)}
          style={stacked ? { height: plan!.height } : undefined}
        >
          {plan?.blocks.map((b) => (
            <div key={b.group} className={`label ${b.group}`} style={{ left: b.x, top: b.y, width: b.w }}>
              <span className="what">{t.groups[b.group]}</span>
              <span className="count">
                <b>{busy[b.group]}</b> {t.cameras(day.counts[b.group])}
              </span>
            </div>
          ))}
          {plan?.rects.map((r) => (
            <button
              key={r.slot}
              type="button"
              className="tile"
              data-slot={r.slot}
              data-open={r.slot === open || undefined}
              data-stuck={(!waiting && busyAt(day.cameras[r.slot], shown) === null) || undefined}
              tabIndex={r.slot === (open ?? first) ? 0 : -1}
              aria-label={day.cameras[r.slot][lang]}
              style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
              onPointerEnter={(e) => e.pointerType === "mouse" && !pinned.current && look(r.slot)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && look(r.slot, true)}
              onClick={() => (pinned.current && open === r.slot ? look(null) : look(r.slot, true))}
            />
          ))}
          {!stacked && card}
        </div>

        <DayLine lang={lang} minute={shown} playing={playing} onPlay={play} onSeek={seek}>
          {stacked && card}
        </DayLine>
      </section>

      <footer className="under">
        <div className="notes">
          {t.notes.map((n) => (
            <section key={n.title}>
              <h2>
                <b>{n.figure}</b> <span>{n.of}</span> {n.title}
              </h2>
              <p>{n.body}</p>
            </section>
          ))}
        </div>
        <div className="credit">
          <p>{t.credit}</p>
          <p>{t.team}</p>
          <p>
            {t.privacy} <a href="https://github.com/E3-Embed/bkk-cctv-dsde">{t.source}</a>
          </p>
        </div>
      </footer>
    </>
  );
}
