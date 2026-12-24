"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { busyAt, clock, day, FIRST, isBusy, LAST, wall, type Group } from "@/lib/day";
import { copy } from "@/lib/copy";
import { airAt, between, minutes, sunAt, viewOf, type Shape } from "@/lib/city";
import { columnsAt, fit, near, paint, type Column } from "@/lib/columns";
import { choose, useLang } from "@/lib/lang";
import { Pictures } from "@/lib/pictures";
import { Spot } from "./Spot";
import { Timeline } from "./Timeline";

const START = 6 * 60 + 50;
const REST_AT_END = 2200;
/** The day is told in about fifteen seconds: rest on both rushes, hurry through what lies between. */
const RESTS: [number, number][] = [[7 * 60 + 40, 1800], [17 * 60 + 40, 3200]];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const pace = (m: number) => 26 + 84 * smooth(460, 560, m) * (1 - smooth(900, 1010, m));
const file = (shape: Shape, i: number) => `/city/${shape}-${String(minutes[i]).padStart(4, "0")}.webp`;

/** The camera pointed out at each rush: the tallest one of that group standing clear in the picture. */
function example(columns: Column[], group: Group, width: number, height: number) {
  const clear = columns.filter((k) => k.group === group && k.x > width * 0.12 && k.x < width * 0.6 && k.foot > height * 0.45 && k.foot < height * 0.72);
  return clear.sort((a, b) => b.foot - b.top - (a.foot - a.top))[0];
}

export function Opening() {
  const lang = useLang();
  const t = copy[lang];
  const stage = useRef<HTMLElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const minute = useRef(START);
  const tag = useRef<HTMLButtonElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const [shownOff, setShownOff] = useState(-1);
  const columns = useRef<Column[]>([]);
  const focus = useRef(-1);
  const redraw = useRef(true);
  const running = useRef(false);
  const [shown, setShown] = useState(START);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState(-1);
  const [pin, setPin] = useState(false);
  const pinned = useRef(false);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const play = useCallback((on: boolean) => {
    if (on && minute.current >= LAST) minute.current = FIRST;
    running.current = on;
    setPlaying(on);
  }, []);
  const seek = useCallback((value: number) => {
    minute.current = value;
    setShown(value);
    redraw.current = true;
  }, []);
  const look = useCallback((slot: number, pin = false) => {
    pinned.current = pin && slot >= 0;
    focus.current = slot;
    redraw.current = true;
    setOpen(slot);
    setPin(pinned.current);
    if (pinned.current) play(false);
  }, [play]);

  useEffect(() => {
    const root = stage.current!;
    const back = ground.current!.getContext("2d", { alpha: false })!;
    const over = front.current!.getContext("2d")!;
    const pictures = new Pictures();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    let shape: Shape = "wide";
    let frame = fit(shape, 1, 1);
    let born = 0;
    let last = 0;
    let rest = 0;
    let floor = 0;
    let picked = "";
    let star = -1;
    let request = 0;
    const rested = new Set<number>();
    pictures.onload = () => (redraw.current = true);

    const measure = () => {
      const { clientWidth: width, clientHeight: height } = root;
      shape = width / height < 0.95 ? "tall" : "wide";
      frame = fit(shape, width, height);
      for (const canvas of [ground.current!, front.current!]) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      floor = height - base.current!.clientHeight + parseFloat(getComputedStyle(base.current!).paddingTop);
      picked = "";
      redraw.current = true;
    };
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    measure();

    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      const passed = Math.min(120, now - (last || now));
      last = now;
      const [a, b, mix] = between(minute.current);
      for (const i of [a, b, b + 1, b + 2]) if (i < minutes.length) void pictures.load(file(shape, i));
      const first = pictures.get(file(shape, a));
      const second = pictures.get(file(shape, b));
      if (!first) return;
      if (!born) {
        born = now;
        root.dataset.ready = "";
        if (still) seek(17 * 60 + 40);
        else play(true);
      }

      if (running.current && second && now - born > 1500) {
        const at = minute.current;
        if (at >= LAST) {
          rest += passed;
          if (rest > REST_AT_END) {
            rest = 0;
            rested.clear();
            minute.current = FIRST;
          }
        } else {
          const stop = RESTS.find(([m]) => !rested.has(m) && at >= m && at < m + 12);
          if (stop && rest < stop[1]) rest += passed;
          else {
            if (stop) rested.add(stop[0]);
            rest = 0;
            minute.current = Math.min(LAST, at + (passed / 1000) * pace(at));
          }
        }
        setShown(Math.floor(minute.current / 10) * 10);
        redraw.current = true;
      }
      const growing = !still && now - born < 2400;
      if (!redraw.current && !growing) return;
      redraw.current = false;

      const m = minute.current;
      const [w, h] = viewOf(shape).size.map((v) => v * frame.scale);
      back.setTransform(ratio, 0, 0, ratio, 0, 0);
      const air = airAt(m);
      back.globalAlpha = 1;
      back.fillStyle = `rgb(${air.map(Math.round).join(" ")})`;
      back.fillRect(0, 0, frame.width, frame.height);
      back.drawImage(first, frame.left, frame.top, w, h);
      if (second && mix > 0) {
        back.globalAlpha = mix;
        back.drawImage(second, frame.left, frame.top, w, h);
      }
      const grown = (slot: number) => {
        if (still) return 1;
        const wait = 300 + ((slot * 37) % 99) * 9;
        return smooth(0, 1000, now - born - wait);
      };
      columns.current = columnsAt(shape, frame, m, grown);
      over.setTransform(ratio, 0, 0, ratio, 0, 0);
      over.clearRect(0, 0, frame.width, frame.height);
      paint(over, columns.current, m, focus.current);

      // Columns sink away before they reach the words at the bottom.
      const sink = over.createLinearGradient(0, floor - 44, 0, floor + 6);
      sink.addColorStop(0, "rgb(0 0 0 / 0)");
      sink.addColorStop(1, "#000");
      over.globalCompositeOperation = "destination-out";
      over.fillStyle = sink;
      over.fillRect(0, floor - 44, frame.width, frame.height);
      over.globalCompositeOperation = "source-over";

      const rush = Math.abs(m - RESTS[0][0]) < 26 ? "morning" : Math.abs(m - RESTS[1][0]) < 50 ? "evening" : "";
      if (rush !== picked && (!rush || now - born > 2400 || still)) {
        picked = rush;
        const then = columnsAt(shape, frame, RESTS[rush === "morning" ? 0 : 1][0], () => 1);
        star = rush ? (example(then, rush as Group, frame.width, frame.height)?.slot ?? -1) : -1;
        setShownOff(star);
      }
      const k = columns.current.find((c) => c.slot === star);
      if (k && tag.current) {
        const label = tag.current.firstElementChild as HTMLElement;
        tag.current.style.translate = `${k.x}px ${k.top}px`;
        label.style.translate = `${Math.min(0, frame.width - 12 - (k.x - 22 + label.offsetWidth))}px`;
      }

      const [up, side] = sunAt(m);
      root.style.setProperty("--sun-x", `${50 + side * 52}%`);
      // Around 18:10 the sky is neither light nor dark, so it is deepened behind the words.
      const dusk = smooth(1060, 1070, m) * (1 - smooth(1125, 1170, m));
      root.style.setProperty("--dusk", String(dusk));
      root.style.setProperty("--sun", String(smooth(-6, 4, up) * (1 - smooth(20, 60, up) * 0.75) * (1 - dusk * 0.7)));
      root.style.setProperty("--air", `rgb(${air.map(Math.round).join(" ")})`);
      root.dataset.sky = m < 1064 && air[0] * 0.3 + air[1] * 0.59 + air[2] * 0.11 > 112 ? "light" : "dark";
      root.style.setProperty("--at", String((m - FIRST) / (LAST - FIRST)));
    };
    request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      watch.disconnect();
    };
  }, [play, seek]);

  useEffect(() => {
    redraw.current = true; // The label has just been put on the page and has no place yet.
  }, [shownOff, open]);

  useEffect(() => {
    if (open < 0) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && look(-1);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, look]);

  const under = (e: React.PointerEvent | React.MouseEvent, reach: number) => {
    const box = front.current!.getBoundingClientRect();
    return near(columns.current, e.clientX - box.left, e.clientY - box.top, reach);
  };

  const busy = useMemo(
    () =>
      Object.fromEntries(
        wall.map(({ group, members }) => [group, members.filter((m) => isBusy(m.camera, shown)).length]),
      ) as Record<Group, number>,
    [shown],
  );
  const names = useMemo(
    () => day.cameras.map((c, slot) => ({ slot, name: c[lang] })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [lang],
  );

  return (
    <>
      <section ref={stage} className="stage" data-sky="light">
        <canvas ref={ground} className="ground" aria-hidden />
        <div className="sky" aria-hidden />
        <div className="title">
        <h1>
          {t.title.map(([a, b]) => (
            <span key={a}>
              <span>{a}</span>
              <span>{b}</span>
            </span>
          ))}
        </h1>
        <p><span>{t.read[0]}</span> <span>{t.read[1]}</span></p>
        </div>
        <canvas
          ref={front}
          className="front"
          role="img"
          aria-label={t.wall}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse" || pinned.current) return;
            const slot = under(e, 9);
            e.currentTarget.style.cursor = slot >= 0 ? "pointer" : "";
            if (slot !== focus.current) look(slot);
          }}
          onPointerLeave={() => !pinned.current && look(-1)}
          onClick={(e) => {
            const slot = under(e, 20);
            look(slot === focus.current && pinned.current ? -1 : slot, true);
          }}
        />
        <header className="top">
          <p className="name">
            <b>{t.name}</b> <span>{t.by} {t.author}</span>
          </p>
          <nav>
            <label className="find">
              <span>{open >= 0 && pin ? day.cameras[open][lang] : t.find}</span>
              <svg viewBox="0 0 20 20" aria-hidden><path d="m5 8 5 5 5-5" /></svg>
              <select value={open} onChange={(e) => look(Number(e.target.value), true)} aria-label={t.find}>
                <option value={-1}>{t.find}</option>
                {names.map((n) => (
                  <option key={n.slot} value={n.slot}>{n.name}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => choose(lang === "th" ? "en" : "th")} lang={lang === "th" ? "en" : "th"}>
              {t.other}
            </button>
          </nav>
        </header>
        {open < 0 && shownOff >= 0 && (
          <button ref={tag} type="button" className="tag" onClick={() => look(shownOff, true)}>
            <span>
              <b>{day.cameras[shownOff][lang]}</b> {t.more(Math.round(((busyAt(day.cameras[shownOff], shown) ?? 1) - 1) * 100))}
            </span>
          </button>
        )}
        {open >= 0 && <Spot slot={open} minute={shown} lang={lang} column={() => columns.current.find((k) => k.slot === open)} onClose={pin ? () => look(-1) : undefined} />}
        <div ref={base} className="base">
          <div className="now">
            <p className="clock" aria-label={clock(shown)}>{[...clock(shown)].map((c, i) => <i key={i} aria-hidden>{c}</i>)}</p>
            <p className="date">{t.date}</p>
          </div>
          <div className="key">
            <p className="read">{t.tall}</p>
            {(["morning", "even", "evening"] as const).map((g) => (
              <p key={g} className={g}>
                <b>{t.groups[g]}</b> <span>{t.cameras(busy[g], day.counts[g])}</span>
              </p>
            ))}
          </div>
          <Timeline lang={lang} minute={shown} playing={playing} onPlay={play} onSeek={seek} />
        </div>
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
          <p>{t.city}</p>
          <p>
            {t.privacy} <a href="https://github.com/E3-Embed/bkk-cctv-dsde">{t.source}</a>{" "}
            <a href="https://github.com/fournarin/bkk-cctv-dsde">{t.code}</a>
          </p>
        </div>
      </footer>
    </>
  );
}
