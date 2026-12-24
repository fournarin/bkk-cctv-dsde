"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy, LABELS } from "@/lib/copy";
import { at, BUSY, busyAt, busyCount, cameras, clamp, clock, curve, extremes, FIRST, hourSpan, LAST, peakHour, together, type Kind } from "@/lib/day";
import { choose, useLang } from "@/lib/lang";
import { colourOf, type Lens } from "@/lib/lens";
import { City, spots } from "@/lib/live/city";
import { hands } from "@/lib/live/hands";
import { airAt, sunAt } from "@/lib/live/light";
import { along, over, type Ground } from "@/lib/live/over";
import { ground, type Named } from "@/lib/live/pack";
import { HOME, type Pose } from "@/lib/live/view";
import { About } from "./About";
import { Bars } from "./Bars";
import { Dock, type Compare } from "./Dock";
import { Find } from "./Find";
import { Icon } from "./Icon";
import { against, HourAxis, picture, Place } from "./Place";

const EVENING = 1060;
const MORNING = 460;
const places = LABELS.map(([th, en, lon, lat]) => [th, en, ...ground(lon, lat)] as Named);
const indexOf = (id: number) => cameras.findIndex((c) => c.id === id);
const RATCHAPHRUEK = indexOf(1076);
const CHAROEN_NAKHON = indexOf(158);
const lighter = cameras.filter((c) => {
  const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  return mean(curve(c, "free")) <= 0.9;
}).length;
const overview = (): Pose => (innerWidth < innerHeight ? { ...HOME, far: 14500, tilt: 48 } : HOME);

/** The stops of the tour: what the map shows while each sentence is on the screen. */
const STOPS: { minute: number; lens: Lens; kind: Kind; pick?: number; compare?: Compare; pose?: Partial<Pose> }[] = [
  { minute: MORNING, lens: "now", kind: "work", pose: { turn: -20 } },
  { minute: EVENING, lens: "now", kind: "work", pose: { turn: 40 } },
  { minute: EVENING, lens: "now", kind: "work", pick: RATCHAPHRUEK },
  { minute: MORNING, lens: "now", kind: "work", pick: CHAROEN_NAKHON },
  { minute: 1030, lens: "now", kind: "work", compare: "days", pose: { turn: 14 } },
];

export function Home() {
  const lang = useLang();
  const t = copy[lang];
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const city = useRef<City | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  const [names, setNames] = useState<City["names"]>({ stations: [], roads: [] });
  const [minutes, setMinutes] = useState<[number, number]>([EVENING, EVENING]);
  const [kind, setKind] = useState<Kind>("work");
  const [lens, setLens] = useState<Lens>("now");
  const [compare, setCompare] = useState<Compare>(null);
  const [cut, setCut] = useState(0.5);
  const [picked, setPicked] = useState<number | null>(null);
  const [versus, setVersus] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [line, setLine] = useState<Ground[]>([]);
  const [drawn, setDrawn] = useState(false);
  const [rail, setRail] = useState(true);
  const [flat, setFlat] = useState(false);
  const [about, setAbout] = useState(false);
  const [stop, setStop] = useState<number | null>(null);
  const [tip, setTip] = useState(true);
  /** True until the opening flight ends or the visitor does something first. */
  const opening = useRef(true);
  const before = useRef(EVENING);

  const minute = minutes[0];
  const route = useMemo(() => (drawn ? along(line) : []), [drawn, line]);
  const labels = useMemo(
    () => [
      ...places.map((p) => ({ p, sort: "area", far: 30000, close: rail ? 5200 : 0, up: 0 })),
      ...(rail ? names.stations.map((p) => ({ p, sort: "station", far: 5200, close: 0, up: 26 })) : []),
      ...names.roads.map((p, i) => ({ p, sort: "road", far: i < 24 ? 7500 : 5000, close: 0, up: 0 })),
    ],
    [names, rail],
  );

  // What the map's own loop reads, always the newest.
  const live = useRef({ line, picked: [] as number[], labels: [] as { x: number; z: number; up: number; far: number; close: number }[], drawing });
  useEffect(() => {
    live.current = {
      line, drawing,
      picked: [picked, versus, ...route].filter((i) => i !== null),
      labels: labels.map(({ p, far, close, up }) => ({ x: p[2], z: p[3], far, close, up })),
    };
    if (city.current && layer.current) city.current.onframe = over(layer.current, city.current, () => live.current);
    city.current?.touch();
  }, [line, drawing, picked, versus, route, labels, lang]);

  const settle = useCallback(() => {
    if (!opening.current) return;
    opening.current = false;
    setMinutes([EVENING, EVENING]);
  }, []);

  const hand = useRef({ tap: () => {}, moved: () => {} });
  useEffect(() => {
    hand.current = {
      tap: () => {
        if (choosing) return;
        setPicked(null);
        setVersus(null);
      },
      moved: () => {
        setTip(false);
        settle();
      },
    };
  });

  useEffect(() => {
    const surface = canvas.current!;
    let map: City;
    try {
      map = new City(surface);
    } catch {
      queueMicrotask(() => setState("none"));
      return;
    }
    city.current = map;
    if (process.env.NODE_ENV !== "production" || location.hash === "#look") Object.assign(window, { city: map });
    const fit = () => map.resize(innerWidth, innerHeight);
    fit();
    addEventListener("resize", fit);
    map.moments = [{ minute: EVENING, kind: "work" }, { minute: EVENING, kind: "work" }];
    const home = overview();
    map.view.jump(map.still ? home : { ...home, far: home.far * 1.7, turn: home.turn - 70, tilt: 72 });
    map.change();
    map.start();
    const letGo = hands(surface, map, {
      drawing: () => live.current.drawing,
      onLine: (p, first) => {
        setDrawn(false);
        setLine((old) => (first ? [p] : [...old, p]));
      },
      onLineEnd: () => setDrawn(true),
      onTap: () => hand.current.tap(),
      onMove: () => hand.current.moved(),
    });
    let gone = false;
    map.load("live").then(
      () => {
        if (gone) return;
        setNames(map.names);
        setState("ready");
        map.open(map.still ? 0 : 4);
        if (map.still) return;
        // The city stands up while the day runs from dawn to the evening rush.
        map.view.fly(home, 6);
        const start = performance.now();
        const run = () => {
          if (gone || !opening.current) return;
          const f = clamp((performance.now() - start) / 6200, 0, 1);
          setMinutes(([, b]) => [Math.round(FIRST + (EVENING - FIRST) * (1 - (1 - f) ** 2)), b]);
          if (f < 1 && map.view.flying) requestAnimationFrame(run);
          else settle();
        };
        run();
      },
      () => !gone && setState("none"),
    );
    return () => {
      gone = true;
      letGo();
      removeEventListener("resize", fit);
      map.stop();
      city.current = null;
    };
  }, [settle]);

  // Hands the choices on the page to the map.
  useEffect(() => {
    const map = city.current;
    if (!map) return;
    map.lens = lens;
    map.moments = compare === "days"
      ? [{ minute, kind: "work" }, { minute, kind: "free" }]
      : [{ minute, kind }, { minute: compare === "time" ? minutes[1] : minute, kind }];
    map.cut = compare ? cut : null;
    map.change();
  }, [lens, minutes, minute, kind, compare, cut, state]);
  useEffect(() => city.current?.showRail(rail), [rail, state]);

  const panel = picked !== null || route.length > 0;
  useEffect(() => {
    const map = city.current;
    if (!map) return;
    const narrow = innerWidth < 760;
    map.view.clear = { right: panel && !narrow ? 380 : 0, bottom: panel && narrow ? innerHeight * 0.55 : 130 };
    map.focus = picked === null || versus !== null ? null : { x: spots[picked][0], z: spots[picked][1] };
    map.touch();
  }, [panel, picked, versus, state]);

  const fly = useCallback((to: Partial<Pose>, seconds = 2.2) => {
    const map = city.current;
    map?.view.fly(to, map.still ? 0 : seconds);
    map?.touch();
    if (to.tilt) setFlat(to.tilt > 80);
  }, []);

  const pick = useCallback((index: number) => {
    setTip(false);
    settle();
    setStop(null);
    // Leaves room for the card beside a split map.
    if (innerWidth >= 760) setCut((innerWidth - 380) / 2 / innerWidth);
    if (choosing && picked !== null && index !== picked) {
      setVersus(index);
      setChoosing(false);
      const [a, b] = [spots[picked], spots[index]];
      fly({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, far: clamp(Math.hypot(a[0] - b[0], a[1] - b[1]) * 2.8, 1800, 16000), tilt: 55 });
      return;
    }
    setVersus(null);
    setDrawing(false);
    setLine([]);
    setPicked(index);
    fly({ x: spots[index][0], z: spots[index][1], far: 1150, tilt: 36, turn: (city.current?.view.now.turn ?? 0) + 55 }, 2.8);
  }, [choosing, picked, fly, settle]);

  const close = useCallback(() => {
    setPicked(null);
    setVersus(null);
    setChoosing(false);
    if (document.activeElement?.closest(".card")) canvas.current?.focus({ preventScroll: true });
  }, []);

  const go = useCallback((n: number | null) => {
    settle();
    setPlaying(false);
    setStop(n);
    setDrawing(false);
    setLine([]);
    close();
    if (n === null) {
      setCompare(null);
      setMinutes([EVENING, EVENING]);
      return fly(overview());
    }
    const s = STOPS[n];
    setLens(s.lens);
    setKind(s.kind);
    setMinutes(([, b]) => [s.minute, b]);
    setCompare(s.compare ?? null);
    setCut(0.5);
    if (s.pick !== undefined) {
      setPicked(s.pick);
      fly({ x: spots[s.pick][0], z: spots[s.pick][1], far: 1300, tilt: 34, turn: n * 40 }, 4);
    } else fly({ ...overview(), ...s.pose }, 3);
  }, [close, fly, settle]);

  const comparing = (c: Compare) => {
    settle();
    setPlaying(false);
    setStop(null);
    setCompare(c);
    setCut(0.5);
    if (!compare) before.current = opening.current ? EVENING : minute;
    if (lens === "rush" || (c === "time" && lens === "peak")) setLens("now");
    if (c === "time") setMinutes([MORNING, EVENING]);
    else setMinutes([before.current, EVENING]);
    if (c) {
      close();
      setDrawing(false);
      setLine([]);
      if (!compare) fly(overview());
    }
  };

  const look = (l: Lens) => {
    settle();
    setStop(null);
    setLens(l);
    if (l !== "now") setPlaying(false);
    // The two rushes are one answer for working days, and a peak hour has no time: neither can be split by time.
    if (compare && l === "rush") {
      setCompare(null);
      setMinutes([before.current, EVENING]);
    } else if (compare === "time" && l === "peak") comparing("days");
  };

  // One day in about 30 seconds.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let clockNow = minutes[0] >= LAST ? FIRST : minutes[0];
    const run = (now: number) => {
      clockNow += ((now - last) / 1000) * 29;
      last = now;
      if (clockNow >= LAST) {
        setMinutes(([, b]) => [LAST, b]);
        return setPlaying(false);
      }
      setMinutes(([, b]) => [Math.floor(clockNow), b]);
      raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
    // Only starting and stopping matter here; the loop keeps its own time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || about) return;
      if (choosing) setChoosing(false);
      else if (stop !== null) go(null);
      else if (picked !== null) close();
      else if (drawing) {
        setDrawing(false);
        setLine([]);
      } else if (compare) {
        setCompare(null);
        setMinutes([before.current, EVENING]);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [about, choosing, stop, picked, drawing, compare, close, go]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const night = airAt(sunAt(minute)).night > 0.3;
  const nightRight = airAt(sunAt(compare === "time" ? minutes[1] : minute)).night > 0.3;
  const peaks = useMemo(() => cameras.map((_, i) => peakHour(i, kind)), [kind]);
  const rightKind: Kind = compare === "days" ? "free" : kind;
  const leftKind: Kind = compare === "days" ? "work" : kind;
  const count = (side: 0 | 1) => {
    const [m, k] = side ? [compare === "time" ? minutes[1] : minute, rightKind] : [minute, leftKind];
    const name = compare === "time" ? clock(m) : t.kinds[k];
    const n = busyCount(m, k);
    return { name, busy: lens === "now" ? t.busy(n) + (side ? ` ${t.more(n - busyCount(minute, leftKind))}` : "") : null };
  };
  const title = lens === "now" ? t.now(clock(minute), busyCount(minute, kind)) : lens === "rush" ? t.rush : t.peak(peaks.filter((h) => h < 12).length, peaks.filter((h) => h >= 15).length);
  const under = lens === "now" ? t.nowSub(kind) : lens === "rush" ? t.rushSub : t.peakSub(kind);

  const routeLine = route.length ? together(route, kind) : null;
  const routeEnds = routeLine && extremes(routeLine);
  const tourText = stop === null ? null : [
    t.tours[0](busyCount(MORNING, "work") as never), t.tours[1](busyCount(EVENING, "work") as never),
    t.tours[2](cameras[RATCHAPHRUEK].ratio.toFixed(1) as never), t.tours[3]((1 / cameras[CHAROEN_NAKHON].ratio).toFixed(1) as never),
    t.tours[4](lighter as never),
  ][stop];

  return (
    <main className={`home ${night ? "night" : "light"} ${panel ? "with-card" : ""} ${drawing ? "drawing" : ""} ${compare ? "comparing" : ""} ${stop !== null ? "touring" : ""}`} data-state={state}>
      <canvas ref={canvas} tabIndex={0} role="application" aria-label={t.map} />
      <div ref={layer} className={`over ${nightRight ? "right-night" : "right-light"}`}>
        <svg aria-hidden="true"><path /></svg>
        {labels.map(({ p, sort }) => <span key={sort + p[0] + p[2]} className={`name ${sort}`}>{p[lang === "th" ? 0 : 1]}</span>)}
        {cameras.map((c, i) => {
          const right = compare === "time" ? minutes[1] : minute;
          const colours = { "--c": colourOf(lens, i, minute, leftKind).colour, "--d": colourOf(lens, i, right, rightKind).colour };
          return (
            <button
              key={c.id} tabIndex={-1} className={`dot ${picked === i || versus === i ? "chosen" : ""} ${route.includes(i) ? "met" : ""}`}
              style={colours as React.CSSProperties} onClick={() => pick(i)} aria-label={c[lang]}
            >
              <i />
              <span className="photo" style={state === "ready" ? picture(i, minute) : undefined} />
              <span className="tag">{c[lang]}<small className="here">{against(t, busyAt(i, minute, leftKind))}</small><small className="there">{against(t, busyAt(i, right, rightKind))}</small></span>
            </button>
          );
        })}
      </div>

      {compare ? (
        <>
          <h1 className="sr">{t.name}</h1>
          <div className={`side left glass ${night ? "night" : "light"}`} style={{ right: `${(1 - cut) * 100}%` }}><b>{count(0).name}</b><span>{count(0).busy}</span></div>
          <div className={`side right glass ${nightRight ? "night" : "light"}`} style={{ left: `${cut * 100}%` }}><b>{count(1).name}</b><span>{count(1).busy}</span></div>
          <div className="cut" style={{ left: `${cut * 100}%` }}>
            <button
              role="slider" aria-label={t.cut} aria-valuenow={Math.round(cut * 100)} aria-valuemin={10} aria-valuemax={90}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && setCut(clamp(e.clientX / innerWidth, 0.1, 0.9))}
              onKeyDown={(e) => {
                const by = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key];
                if (by) setCut((c) => clamp(c + by, 0.1, 0.9));
              }}
            >
              <Icon name="drag" />
            </button>
          </div>
        </>
      ) : (
        <header className="title glass">
          <p>{t.name}</p>
          <h1>{title}</h1>
          <p>{under}</p>
        </header>
      )}

      <div className="top">
        <Find t={t} lang={lang} onPick={pick} />
        <button className="round glass" onClick={() => choose(lang === "th" ? "en" : "th")} aria-label={t.otherName}>{t.other}</button>
        <button className="round glass" onClick={() => setAbout(true)} aria-label={t.about}><Icon name="info" /></button>
      </div>

      {picked !== null && (
        <Place
          t={t} lang={lang} index={picked} versus={versus} choosing={choosing} onClose={close}
          seen={compare
            ? [{ minute, kind: leftKind, name: count(0).name }, { minute: compare === "time" ? minutes[1] : minute, kind: rightKind, name: count(1).name }]
            : [{ minute, kind, name: clock(minute) }]}
          onVersus={(on) => {
            setChoosing(on);
            if (!on) return setVersus(null);
            fly({ far: 4200, tilt: 50 });
          }}
        />
      )}

      {drawing && picked === null && (drawn && routeLine && routeEnds ? (
        <section className="card glass" aria-live="polite">
          <button className="round close" onClick={() => { setDrawing(false); setLine([]); }} aria-label={t.close}><Icon name="close" /></button>
          <h2>{t.routeTitle(route.length)}</h2>
          <p className="status">{clock(minute)} {against(t, at(routeLine, minute))}</p>
          <Bars line={routeLine} now={minute} label={`${t.low} ${hourSpan(routeEnds.low)}, ${t.high} ${hourSpan(routeEnds.high)}`} />
          <HourAxis />
          <dl>
            <div><dt>{t.low}</dt><dd>{hourSpan(routeEnds.low)}</dd></div>
            <div><dt>{t.high}</dt><dd>{hourSpan(routeEnds.high)}</dd></div>
          </dl>
          <ul className="stops">
            {route.map((i) => (
              <li key={i}><i style={{ background: colourOf("now", i, minute, kind).colour }} />{cameras[i][lang]}{busyAt(i, minute, kind) >= BUSY && <span>{against(t, busyAt(i, minute, kind))}</span>}</li>
            ))}
          </ul>
          <button className="wide-button" onClick={() => { setLine([]); setDrawn(false); }}>{t.again}</button>
        </section>
      ) : (
        <p className="hint glass" role="status">{drawn && !route.length ? t.routeNone : t.routeHint}</p>
      ))}

      {tourText && (
        <section className="tour glass" aria-live="polite">
          <p>{tourText}</p>
          <div>
            <span>{stop! + 1}/{STOPS.length}</span>
            {stop! > 0 && <button onClick={() => go(stop! - 1)}>{t.back}</button>}
            <button className="main" onClick={() => go(stop! + 1 < STOPS.length ? stop! + 1 : null)}>{stop! + 1 < STOPS.length ? t.next : t.done}</button>
          </div>
        </section>
      )}

      <div className="controls glass">
        <button onClick={() => { fly({ tilt: flat ? 34 : 89, turn: flat ? 14 : 0 }, 1.2); }}>{flat ? t.deep : t.flat}</button>
        <button aria-pressed={rail} onClick={() => setRail(!rail)} aria-label="BTS MRT" title="BTS MRT"><Icon name="rail" /></button>
        <button onClick={() => { city.current?.view.zoom(0.6); city.current?.touch(); }} aria-label={t.zoomIn}><Icon name="plus" /></button>
        <button onClick={() => { city.current?.view.zoom(1.6); city.current?.touch(); }} aria-label={t.zoomOut}><Icon name="minus" /></button>
        <button onClick={() => { settle(); close(); fly(overview()); }} aria-label={t.home} title={t.home}><Icon name="city" /></button>
      </div>

      {state !== "ready" && <p className="hint glass" role="status">{state === "loading" ? t.loading : t.noMap}</p>}
      {state === "ready" && tip && !drawing && stop === null && <p className="hint glass fade"><span className="mouse">{t.tip}</span><span className="finger">{t.tipTouch}</span></p>}

      <Dock
        t={t} lens={lens} kind={kind} minutes={minutes} compare={compare} playing={playing} drawing={drawing}
        onLens={look} onKind={(k) => { settle(); setKind(k); }} onCompare={comparing}
        onMinute={(side, m) => {
          settle();
          setPlaying(false);
          setMinutes((old) => (side ? [old[0], m] : [m, old[1]]));
        }}
        onPlay={() => { settle(); setStop(null); setPlaying(!playing); }}
        onDraw={() => {
          settle();
          setStop(null);
          setPlaying(false);
          if (compare) setMinutes([before.current, EVENING]);
          setLine([]);
          setDrawn(false);
          setDrawing(!drawing);
          close();
          setCompare(null);
          if (!drawing) fly({ tilt: 62, far: Math.min(9000, Math.max(5000, city.current?.view.now.far ?? 9000)) }, 1.4);
        }}
        onTour={() => go(0)}
      />
      {about && <About t={t} onClose={() => setAbout(false)} />}
    </main>
  );
}
