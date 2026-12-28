"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy, LABELS } from "@/lib/copy";
import { BUSY, busyAt, busyCount, cameras, clamp, clock, curveOf, FIRST, LAST, peakHour, seenCount, together, type Kind, type When } from "@/lib/day";
import { choose, useLang } from "@/lib/lang";
import type { Lens } from "@/lib/lens";
import { City, spots } from "@/lib/live/city";
import { hands } from "@/lib/live/hands";
import { along, over, type Ground } from "@/lib/live/over";
import { ground, type Named } from "@/lib/live/pack";
import { HOME, type Pose } from "@/lib/live/view";
import { type Ask, type Cell, DARK, hourOf, kindOf, copyLink, save, table } from "@/lib/week";
import { About } from "./About";
import { against } from "@/lib/show";
import { Camera } from "./Camera";
import { Dot, Names } from "./Dots";
import { Curve, Heat, HourAxis } from "./Curve";
import { Dock, type Compare } from "./Dock";
import { Icon } from "./Icon";
import { List } from "./List";
import { Windows } from "./Windows";

const EVENING = 1060;
const MORNING = 460;
const places = LABELS.map(([th, en, lon, lat]) => [th, en, ...ground(lon, lat)] as Named);
const indexOf = (id: number) => cameras.findIndex((c) => c.id === id);
const RATCHAPHRUEK = indexOf(1076);
const CHAROEN_NAKHON = indexOf(158);
const lighter = cameras.filter((_, i) => {
  const seen = curveOf(i, "free").filter((v) => !Number.isNaN(v));
  return seen.reduce((a, b) => a + b, 0) / seen.length <= 0.9;
}).length;
const overview = (): Pose => (innerWidth < innerHeight ? { ...HOME, far: 14500, tilt: 48 } : HOME);

/** A drawn line in a link: at most about 40 points, in tens of metres. */
const routeLink = (line: Ground[]) => {
  const every = Math.max(1, Math.ceil(line.length / 40));
  return `route=${line.filter((_, i) => i % every === 0 || i === line.length - 1).map((p) => `${Math.round(p.x / 10)}.${Math.round(p.z / 10)}`).join("_")}`;
};
const stamp = (minute: number) => {
  const at = Math.round(minute);
  return `${String(Math.floor(at / 60)).padStart(2, "0")}${String(at % 60).padStart(2, "0")}`;
};
/** The view beside a camera or route, or on its own: colours, comparison and clock. */
const viewLink = (
  lens: Lens,
  compare: Compare,
  kind: When,
  minutes: [number, number],
  withDay = true,
) =>
  `view=${lens}` +
  (compare ? `&compare=${compare}` : "") +
  (withDay ? `&day=${kind}` : "") +
  (lens === "rush" ? "" : `&time=${stamp(minutes[0])}`) +
  (compare === "time" ? `&time2=${stamp(minutes[1])}` : "");
const nowrap = (text: string) => text.replace(/(\d) (จุด|จาก|เท่า)/g, "$1\u00a0$2").replace(/จาก (\d)/g, "จาก\u00a0$1");

/** Where the divider starts beside a panel, so that the headings on both sides fit. */
const within = (cut: number) => {
  const room = Math.min(0.42, (innerWidth < 760 ? 120 : 210) / innerWidth);
  return clamp(cut, room, 1 - room);
};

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
  const [state, setState] = useState<"loading" | "ready" | "none" | "lost">("loading");
  const [names, setNames] = useState<City["names"]>({ stations: [], roads: [] });
  const [minutes, setMinutes] = useState<[number, number]>([EVENING, EVENING]);
  const [kind, setKind] = useState<When>("work");
  const [lens, setLens] = useState<Lens>("now");
  const [compare, setCompare] = useState<Compare>(null);
  const [cut, setCut] = useState(0.5);
  const [ask, setAsk] = useState<Ask>({ hours: 2, kind: "work", from: 6, to: DARK });
  const [searching, setSearching] = useState(false);
  const [playedFrom, setPlayedFrom] = useState(EVENING);
  const [picked, setPicked] = useState<number | null>(null);
  const [versus, setVersus] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [line, setLine] = useState<Ground[]>([]);
  const [drawn, setDrawn] = useState(false);
  const [rail, setRail] = useState(true);
  const [flat, setFlat] = useState(false);
  const [copied, setCopied] = useState(false);
  const [about, setAbout] = useState(false);
  const [stop, setStop] = useState<number | null>(null);
  const [tip, setTip] = useState(true);
  /** The panel on the left put away for a clear view of the city; any change of what the page shows brings it back. */
  const [folded, setFolded] = useState(false);
  /** True until the opening flight ends or the visitor does something first. */
  const opening = useRef(true);
  /** Where the visitor was before a comparison or the tour. */
  const before = useRef<{ minute: number; kind: When; lens: Lens }>({ minute: EVENING, kind: "work", lens: "now" });

  const minute = minutes[0];
  const hour = hourOf(minute);
  const route = useMemo(() => (drawn ? along(line) : []), [drawn, line]);
  const labels = useMemo(
    () => [
      ...places.map((p) => ({ p, sort: "area", far: 30000, close: rail ? 5200 : 0, up: 0 })),
      ...(rail ? names.stations.map((p) => ({ p, sort: "station", far: 5200, close: 0, up: 26 })) : []),
      ...names.roads.map((p, i) => ({ p, sort: "road", far: i < 24 ? 7500 : 5000, close: 0, up: 0 })),
    ],
    [names, rail],
  );

  /** While a line is being asked for, a press on the map draws; once there is a route, it moves the map again. */
  const inking = drawing && !route.length && picked === null;

  // What the map's own loop reads, always the newest.
  const live = useRef({ line, picked: [] as number[], labels: [] as { x: number; z: number; up: number; far: number; close: number }[], drawing });
  useEffect(() => {
    live.current = {
      line, drawing: inking,
      picked: [picked, versus, ...route].filter((i) => i !== null),
      labels: labels.map(({ p, far, close, up }) => ({ x: p[2], z: p[3], far, close, up })),
    };
    if (city.current && layer.current) city.current.onframe = over(layer.current, city.current, () => live.current);
    city.current?.touch();
  }, [line, inking, picked, versus, route, labels, lang]);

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
        if (opening.current) map.view.fly(home, 6);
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
      () => !gone && setState("lost"),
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

  const panel = !choosing && (picked !== null || (drawing && route.length > 0)) ? "with-camera" : choosing || (!compare && !drawing && stop === null) ? "with-list" : "";
  useEffect(() => {
    const map = city.current;
    if (!map) return;
    const fit = () => {
      const narrow = innerWidth < 760;
      const taken = folded ? 0 : panel === "with-camera" ? (narrow ? 0 : 480) : panel && innerWidth >= 1000 ? 340 : 0;
      map.view.clear = { left: taken, bottom: panel === "with-camera" && narrow ? innerHeight * (stop === null ? 0.68 : 0.54) : 130 };
      map.touch();
    };
    fit();
    addEventListener("resize", fit);
    map.focus = picked === null || versus !== null ? null : { x: spots[picked][0], z: spots[picked][1] };
    return () => removeEventListener("resize", fit);
  }, [panel, picked, versus, stop, folded, state]);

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
    setFolded(false);
    // Leaves room for the card beside a split map.
    if (innerWidth >= 760) setCut(within((innerWidth + 480) / 2 / innerWidth));
    if (choosing && picked !== null && index !== picked) {
      setVersus(index);
      setChoosing(false);
      const [a, b] = [spots[picked], spots[index]];
      fly({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, far: clamp(Math.hypot(a[0] - b[0], a[1] - b[1]) * (innerWidth < 760 ? 7 : 2.8), 1800, 30000), tilt: 55 });
      return;
    }
    setVersus(null);
    // A finished route waits behind the camera; closing the camera goes back to it.
    if (!drawn) {
      setDrawing(false);
      setLine([]);
    }
    setPicked(index);
    fly({ x: spots[index][0], z: spots[index][1], far: 1750, tilt: 38, turn: (city.current?.view.now.turn ?? 0) + 55 }, 2.8);
  }, [choosing, picked, drawn, fly, settle]);

  // The same function for as long as the page is open, so that 99 dots and rows need not be drawn again for it.
  const picking = useRef(pick);
  useEffect(() => {
    picking.current = pick;
  });
  const onPick = useCallback((i: number) => {
    setSearching(false);
    picking.current(i);
  }, []);

  const showKind = (k: When) => {
    setKind(k);
    setAsk((a) => ({ ...a, kind: kindOf(k) }));
  };

  /** Goes to one hour of one day at one place: from the week, an unusual hour, or a shared link. */
  const visit = (index: number | null, d: When, hour: number) => {
    if (index !== null && index !== picked && index !== versus) pick(index);
    settle();
    setPlaying(false);
    setStop(null);
    setCompare(null);
    if (lens !== "now") setLens("now");
    showKind(d);
    setMinutes(([, b]) => [hour * 60 + 30, b]);
  };
  const latest = useRef(visit);
  useEffect(() => {
    latest.current = visit;
  });
  /** The address to be at once the browser has gone back by itself; the page is already there. */
  const returning = useRef<string | null>(null);
  useEffect(() => {
    if (state === "loading") return;
    const open = () => {
      const back = returning.current;
      returning.current = null;
      if (back !== null) {
        if (back && location.hash !== back) history.replaceState(history.state, "", back);
        return;
      }
      setChoosing(false);
      const asked = new URLSearchParams(location.hash.slice(1));
      const number = (name: string) => (asked.has(name) && Number.isFinite(Number(asked.get(name))) ? Number(asked.get(name)) : null);
      const points = (asked.get("route") ?? "").split("_").map((p) => p.split(".").map((v) => Number(v) * 10)).filter((p) => p.length === 2 && p.every(Number.isFinite));
      if (points.length > 1) {
        settle();
        setLine(points.map(([x, z]) => ({ x, z })));
        setDrawn(true);
        setDrawing(true);
      }
      const index = indexOf(number("camera") ?? -1);
      const named = asked.get("day");
      const on: When = named === "work" || named === "free" ? named : clamp(Math.round(number("day") ?? 0), 0, 6);
      const then = hourOf((number("hour") ?? 17) * 60);
      const applyView = () => {
        const view = asked.get("view");
        if (view !== "now" && view !== "rush" && view !== "peak") return;
        const at = (name: string, fallback: number) => {
          const raw = asked.get(name) ?? "";
          if (!/^\d{4}$/.test(raw)) return fallback;
          const hour = Number(raw.slice(0, 2));
          const minute = Number(raw.slice(2));
          return hour < 24 && minute < 60 ? clamp(hour * 60 + minute, FIRST, LAST) : fallback;
        };
        const mode = asked.get("compare");
        let split: Compare = mode === "time" || mode === "days" ? mode : null;
        if (view === "rush") split = null;
        if (view === "peak" && split === "time") split = "days";
        settle();
        setPlaying(false);
        setStop(null);
        if (named) showKind(on);
        setLens(view);
        setCompare(split);
        setMinutes((old) => [at("time", old[0]), at("time2", old[1])]);
        before.current = { minute: at("time", EVENING), kind: on, lens: view === "rush" ? "now" : view };
      };
      if (index < 0) {
        // Back past the first camera, or a route on its own.
        setPicked(null);
        setVersus(null);
        if (points.length < 2) {
          setDrawing(false);
          setLine([]);
        } else if (named) latest.current(null, on, then);
        applyView();
        return;
      }
      latest.current(index, on, then);
      applyView();
      const other = indexOf(number("with") ?? -1);
      if (other >= 0 && other !== index) setVersus(other);
    };
    // Nothing in the address leaves alone what was opened while the city was loading.
    if (location.hash) open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, [state, settle]);

  // The address follows the camera on the screen, so a reload or a bookmark comes back to it, and Back leaves it.
  const wrote = useRef<string | null>(null);
  const leaving = useRef(() => {});
  useEffect(() => {
    if (state === "loading" || stop !== null) return;
    const now = picked === null ? (drawing && route.length ? `#${routeLink(line)}&day=${kind}&hour=${hourOf(minute)}&${viewLink(lens, compare, kind, minutes, false)}` : `#${viewLink(lens, compare, kind, minutes)}`) : `#camera=${cameras[picked].id}${versus === null ? "" : `&with=${cameras[versus].id}`}&day=${kind}&hour=${hourOf(minute)}&${viewLink(lens, compare, kind, minutes, false)}`;
    const first = wrote.current === null;
    const what = (hash: string | null) => /^#(camera|route)/.exec(hash ?? "")?.[1];
    const moved = what(now) !== what(wrote.current);
    const opened = what(now) && what(now) !== what(wrote.current);
    // A camera or route named in the address may not have reached the screen yet.
    // Writing the plain view first would make its arrival look like a fresh opening
    // and push a second entry for Back to step through, so wait for it.
    const asked = new URLSearchParams(location.hash.slice(1));
    const arriving =
      indexOf(Number(asked.get("camera"))) >= 0 || (asked.get("route") ?? "").split("_").length > 1;
    if (first && arriving && !what(now)) return;
    // While the day plays only what is open matters, not every hour that goes by.
    if (playing && what(now) === what(wrote.current)) return;
    wrote.current = now;
    if (first || location.hash === now || (!now && !what(location.hash))) return;
    try {
      const here = now || location.pathname + location.search;
      if (moved && history.state && what(history.state.from) === what(now) && "from" in history.state) {
        // Closing something is going back to what it was opened from.
        returning.current = now;
        history.back();
      } else if (opened && !history.state?.sheet && !history.state?.tour) history.pushState({ from: location.hash }, "", here);
      else history.replaceState(opened ? { from: "" } : history.state, "", here);
    } catch {
      // Some embedded pages may not change their address; nothing else depends on it.
    }
  }, [state, stop, playing, picked, versus, kind, minute, drawing, route, line, lens, compare, minutes]);
  // Back leaves the tour, not the page.
  const touring = stop !== null;
  useEffect(() => {
    if (!touring) return;
    try {
      if (!history.state?.tour) history.pushState({ tour: true }, "", location.pathname + location.search);
    } catch {
      return;
    }
    const leave = () => {
      if (!history.state?.tour) leaving.current();
    };
    addEventListener("popstate", leave);
    return () => removeEventListener("popstate", leave);
  }, [touring]);
  // On a phone the search covers the page, so Back should close it.
  useEffect(() => {
    if (!searching || innerWidth >= 760 || history.state?.sheet || location.hash.startsWith("#camera")) return;
    try {
      history.pushState({ sheet: true }, "", location.href);
    } catch {
      return;
    }
    const shut = () => setSearching(false);
    addEventListener("popstate", shut);
    return () => removeEventListener("popstate", shut);
  }, [searching]);
  useEffect(() => {
    const map = city.current;
    // A finished route is shown whole, beside the panel or above it.
    if (!map || picked !== null || !route.length || line.length < 2) return;
    const [xs, zs] = [line.map((p) => p.x), line.map((p) => p.z)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    fly({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, far: clamp(Math.hypot(x1 - x0, z1 - z0) * (innerWidth < 760 ? 6 : clamp(1920 / (innerWidth - 480), 2.4, 6)), 2600, 30000), tilt: 62 }, 1.6);
  }, [route, line, picked, fly]);

  const point = useCallback((index: number | null) => {
    const map = city.current;
    if (!map) return;
    map.pointer = index === null ? null : { x: spots[index][0], z: spots[index][1] };
    layer.current?.querySelectorAll(".dot").forEach((dot, i) => dot.classList.toggle("near", i === index));
    map.touch();
  }, []);

  const close = useCallback(() => {
    setPicked(null);
    setFolded(false);
    setVersus(null);
    setChoosing(false);
    // Back to the row it was opened from, or to the map.
    const from = live.current.picked[0];
    if (document.activeElement?.closest(".panel")) requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`:is(.list[data-shown="true"], .camera) [data-place="${from}"]`);
      (row ?? canvas.current)?.focus({ preventScroll: !row });
    });
  }, []);

  const go = useCallback((n: number | null) => {
    settle();
    setPlaying(false);
    setStop(n);
    setFolded(false);
    setDrawing(false);
    setLine([]);
    close();
    if (n === null) {
      if (history.state?.tour) history.back();
      setCompare(null);
      setMinutes([before.current.minute, EVENING]);
      setKind(before.current.kind);
      setLens(before.current.lens);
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
      fly({ x: spots[s.pick][0], z: spots[s.pick][1], far: 1900, tilt: 36, turn: n * 40 }, 4);
    } else fly({ ...overview(), ...s.pose }, 3);
  }, [close, fly, settle]);

  useEffect(() => {
    leaving.current = () => go(null);
  });

  const comparing = (c: Compare) => {
    settle();
    setFolded(false);
    setPlaying(false);
    setStop(null);
    setCompare(c);
    setCut(0.5);
    if (!compare && stop === null) before.current = { minute: opening.current ? EVENING : minute, kind, lens };
    if (!c) setLens(before.current.lens);
    showKind(c === "days" ? kindOf(before.current.kind) : before.current.kind);
    if (c && (lens === "rush" || (c === "time" && lens === "peak"))) setLens("now");
    if (c === "time") setMinutes([MORNING, EVENING]);
    else setMinutes([before.current.minute, EVENING]);
    if (c) {
      close();
      setDrawing(false);
      setLine([]);
      if (!compare) fly(overview());
    }
  };

  const look = (l: Lens) => {
    settle();
    setFolded(false);
    setStop(null);
    setLens(l);
    if (l !== "now") setPlaying(false);
    // The two rushes are one answer for working days, and a peak hour has no time: neither can be split by time.
    if (compare && l === "rush") {
      setCompare(null);
      setMinutes([before.current.minute, EVENING]);
      showKind(before.current.kind);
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
        setMinutes([before.current.minute, EVENING]);
        showKind(before.current.kind);
        setLens(before.current.lens);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [about, choosing, stop, picked, drawing, compare, close, go]);

  useEffect(() => {
    if (!copied) return;
    const wait = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(wait);
  }, [copied]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The pictures over the dots are from Tuesday, so they only stand for weekdays and for that day.
  const dated = kind === "work" || kind === 0;
  const address = (rest: string) => `${location.origin}${location.pathname}?lang=${lang}#${rest}`;
  const peaks = useMemo(() => cameras.map((_, i) => peakHour(i, kind)), [kind]);
  const rightKind: When = compare === "days" ? "free" : kind;
  const leftKind: When = compare === "days" ? "work" : kind;
  /** The divider goes all the way to both sides, or to the edge of the panel over the map. */
  const slide = (to: number) => setCut(clamp(to, picked !== null && !folded && innerWidth >= 760 ? (innerWidth <= 1100 ? 452 : 496) / innerWidth : 0, 1));
  const count = (side: 0 | 1) => {
    const [m, k] = side ? [compare === "time" ? minutes[1] : minute, rightKind] : [minute, leftKind];
    const name = compare === "time" ? clock(m) : t.kinds[kindOf(k)];
    const n = busyCount(m, k);
    const day_ = compare === "time" ? `${typeof k === "number" ? t.fullDays[k] : t.kinds[k]} · ` : "";
    const seen = seenCount(m, k) > 0;
    return { name, busy: lens !== "now" ? null : seen ? day_ + t.busy(n) : t.noHour, more: side && lens === "now" && seen && seenCount(minute, leftKind) ? t.more(n - busyCount(minute, leftKind)) : null };
  };
  const none = lens === "now" && seenCount(minute, kind) === 0;
  const title = none ? t.noHour : lens === "now" ? t.now(busyCount(minute, kind), seenCount(minute, kind)) : lens === "rush" ? t.rush : t.peak(peaks.filter((h) => h < 12).length, peaks.filter((h) => h >= 15).length);
  const under = lens === "now" ? (minute >= 1120 ? t.dark : t.nowSub(kind)) : lens === "rush" ? t.rushSub : kind === 2 ? `${t.peakSub(kind)} ${t.gapDay}` : t.peakSub(kind);

  const routeLine = route.length ? together(route, kind) : null;
  const cells: Cell[] = picked === null ? []
    : versus !== null ? [picked, versus].map((index) => ({ index, day: kind, hour }))
    : compare === "time" && hourOf(minutes[1]) !== hour ? minutes.map((m) => ({ index: picked, day: kind, hour: hourOf(m) }))
    : compare === "days" ? (["work", "free"] as const).map((d) => ({ index: picked, day: d, hour }))
    : [{ index: picked, day: kind, hour }];
  const tourText = stop === null ? null : [
    t.tours[0](busyCount(MORNING, "work") as never), t.tours[1](busyCount(EVENING, "work") as never),
    t.tours[2](cameras[RATCHAPHRUEK].ratio.toFixed(1) as never), t.tours[3]((1 / cameras[CHAROEN_NAKHON].ratio).toFixed(1) as never),
    t.tours[4](lighter as never),
  ][stop];

  return (
    <main className={`home ${panel} ${drawing ? "drawing" : ""} ${inking ? "inking" : ""} ${lens === "rush" ? "no-hours" : ""} ${compare ? "comparing" : ""} ${stop !== null ? "touring" : ""} ${dated ? "" : "undated"} ${choosing ? "choosing" : ""} ${panel && folded ? "folded" : ""}`} data-state={state}>
      <Heat />
      <canvas ref={canvas} tabIndex={0} role="application" aria-label={t.map} />
      <div ref={layer} className="over">
        <svg aria-hidden="true"><path /></svg>
        <Names labels={labels} lang={lang} />
        {cameras.map((c, i) => (
          <Dot
            key={c.id} t={t} lang={lang} lens={lens} index={i} minute={hour * 60} kind={leftKind} minute2={hourOf(compare === "time" ? minutes[1] : minute) * 60} kind2={rightKind}
            photo={state === "ready" && dated ? Math.round(minute / 30) * 30 : null} chosen={picked === i || versus === i} met={route.includes(i)} onPick={onPick}
          />
        ))}
      </div>

      <div className="veil" aria-hidden="true"><i /><i /><i /></div>

      {compare ? (
        <>
          <h1 className="sr">{t.name}</h1>
          <div className="side left" style={{ "--room": cut } as React.CSSProperties}><b>{count(0).name}</b><span>{count(0).busy}</span></div>
          <div className="side right" style={{ left: `${cut * 100}%`, "--room": 1 - cut } as React.CSSProperties}><b>{count(1).name}</b><span>{count(1).busy}</span>{count(1).more && <span>{count(1).more}</span>}</div>
          <div className="cut" style={{ left: `${cut * 100}%`, "--cut": `${cut * 100}vw` } as React.CSSProperties}>
            <button
              role="slider" aria-label={t.cut} aria-valuenow={Math.round(cut * 100)} aria-valuemin={0} aria-valuemax={100}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && slide(e.clientX / innerWidth)}
              onKeyDown={(e) => {
                const by = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key];
                if (by) slide(cut + by);
              }}
            >
              <Icon name="drag" />
            </button>
          </div>
        </>
      ) : panel !== "with-list" && <h1 className="sr">{t.name}</h1>}

      {panel && (
        <button className="fold" aria-expanded={!folded} onClick={() => setFolded(!folded)} aria-label={folded ? t.unfold : t.fold} title={folded ? t.unfold : t.fold}>
          <i /><i />
        </button>
      )}
      <List
        t={t} lang={lang} lens={lens} minute={minute} order={playing ? playedFrom : minute} kind={kind} shown={panel === "with-list"}
        except={choosing ? picked : null} picking={choosing && picked !== null ? cameras[picked][lang] : null} open={searching || choosing}
        onOpen={(on) => {
          if (!on && history.state?.sheet) history.back();
          setSearching(on);
          if (on) setFolded(false);
          if (!on) setChoosing(false);
        }}
        onPick={onPick} onCell={(i, d, h) => { setSearching(false); visit(i, d, h); }}
        onPoint={point}
      >
        <header>
          <p>{t.name} · {t.dates}</p>
          {lens === "now" && <p className="clock" aria-hidden="true">{clock(minute)}</p>}
          <h1>{title}</h1>
          <p>{under}</p>
        </header>
      </List>

      <div className="top">
        <button className="round" onClick={() => choose(lang === "th" ? "en" : "th")} aria-label={t.otherName}>{t.other}</button>
        <button className="round" onClick={() => setAbout(true)} aria-label={t.about}><Icon name="info" /></button>
      </div>

      {picked !== null && !choosing && (
        <Camera
          t={t} lang={lang} index={picked} versus={versus} choosing={choosing} cells={cells} ask={ask} onAsk={setAsk}
          onCell={visit} onPick={pick} onClose={close}
          link={() => address(`camera=${cameras[picked].id}${versus === null ? "" : `&with=${cameras[versus].id}`}&day=${kind}&hour=${hour}&${viewLink(lens, compare, kind, minutes, false)}`)}
          onVersus={(on) => {
            setChoosing(on);
            if (!on) return setVersus(null);
            fly({ far: 5200, tilt: 50 });
          }}
        />
      )}

      {drawing && picked === null && (drawn && routeLine ? (
        <section className="panel camera" aria-live="polite">
          <header>
            <button className="round" onClick={() => { setDrawing(false); setLine([]); }} aria-label={t.backToList} title={t.backToList}><Icon name="back" /></button>
            <div>
              <h2>{t.routeTitle(route.length)}</h2>
              <p>{clock(minute)} {against(t, routeLine[hour - 6])}</p>
            </div>
            <button className="round" aria-label={t.copyLink} title={t.copyLink} onClick={() => {
              copyLink(address(`${routeLink(line)}&day=${kind}&hour=${hour}&${viewLink(lens, compare, kind, minutes, false)}`), t.copyLink, () => setCopied(true));
            }}><Icon name={copied ? "check" : "link"} /></button>
            <button className="round" onClick={() => save("bangkok-route.csv", table(route))} aria-label={t.download} title={t.download}><Icon name="download" /></button>
          </header>
          <Curve line={routeLine} top={Math.max(1, ...routeLine.filter((v) => !Number.isNaN(v)))} now={minute} label={t.routeTitle(route.length)} />
          <HourAxis />
          <div className="block"><h3>{t.tabs.time}</h3><Windows t={t} indexes={route} ask={ask} onAsk={setAsk} /></div>
          <div className="block grow">
            <h3>{t.onRoute}</h3>
            <ul className="rows">
              {route.map((i) => (
                <li key={i}><button data-place={i} onClick={() => pick(i)}><b>{cameras[i][lang]}</b><span className={busyAt(i, minute, kind) >= BUSY ? "hot" : ""}>{against(t, busyAt(i, minute, kind))}</span></button></li>
              ))}
            </ul>
          </div>
          <button className="wide-button" onClick={() => { setLine([]); setDrawn(false); }}>{t.again}</button>
        </section>
      ) : (
        <section className="tour" aria-live="polite">
          <p>{drawn && !route.length ? t.routeNone : t.routeHint}</p>
          <div><button onClick={() => { setDrawing(false); setLine([]); }}>{t.cancel}</button></div>
        </section>
      ))}

      {tourText && (
        <section className="tour" aria-live="polite">
          <p>{nowrap(tourText)}</p>
          <div>
            <span>{stop! + 1}/{STOPS.length}</span>
            {stop! > 0 && <button onClick={() => go(stop! - 1)}>{t.back}</button>}
            <button className="main" onClick={() => go(stop! + 1 < STOPS.length ? stop! + 1 : null)}>{stop! + 1 < STOPS.length ? t.next : t.done}</button>
            {stop! + 1 < STOPS.length && <button className="round" onClick={() => go(null)} aria-label={t.close} title={t.close}><Icon name="close" /></button>}
          </div>
        </section>
      )}

      <div className="controls">
        <button onClick={() => { fly({ tilt: flat ? 34 : 89, turn: flat ? 14 : 0 }, 1.2); }}>{flat ? t.deep : t.flat}</button>
        <button aria-pressed={rail} onClick={() => setRail(!rail)} aria-label="BTS MRT" title="BTS MRT"><Icon name="rail" /></button>
        <button onClick={() => { city.current?.view.zoom(0.6); city.current?.touch(); }} aria-label={t.zoomIn}><Icon name="plus" /></button>
        <button onClick={() => { city.current?.view.zoom(1.6); city.current?.touch(); }} aria-label={t.zoomOut}><Icon name="minus" /></button>
        <button onClick={() => { settle(); close(); fly(overview()); }} aria-label={t.home} title={t.home}><Icon name="city" /></button>
      </div>

      {state !== "ready" && <p className="hint" role="status">{state === "loading" ? t.loading : state === "lost" ? t.noLoad : t.noMap}</p>}
      {state === "ready" && tip && !drawing && stop === null && <p className="hint fade"><span className="mouse">{t.tip}</span><span className="finger">{t.tipTouch}</span></p>}

      <Dock
        t={t} lens={lens} kind={kind} minutes={minutes} compare={compare} playing={playing} drawing={drawing}
        onLens={look} onKind={(k) => { settle(); setStop(null); setFolded(false); showKind(k); }} onCompare={comparing}
        onMinute={(side, m) => {
          settle();
          setPlaying(false);
          setStop(null);
          setMinutes((old) => (side ? [old[0], m] : [m, old[1]]));
        }}
        onPlay={() => { settle(); setStop(null); setPlayedFrom(minute); setPlaying(!playing); }}
        onDraw={() => {
          settle();
          setStop(null);
          setPlaying(false);
          if (compare || stop !== null) {
            setMinutes([before.current.minute, EVENING]);
            showKind(before.current.kind);
            setLens(before.current.lens);
          }
          setLine([]);
          setDrawn(false);
          setDrawing(!drawing);
          setFolded(false);
          close();
          setCompare(null);
          if (!drawing) fly({ tilt: 62, far: Math.min(9000, Math.max(5000, city.current?.view.now.far ?? 9000)) }, 1.4);
        }}
        onTour={() => {
          if (stop === null && !compare) before.current = { minute: opening.current ? EVENING : minute, kind, lens };
          go(0);
        }}
      />
      {about && <About t={t} onClose={() => setAbout(false)} />}
    </main>
  );
}
