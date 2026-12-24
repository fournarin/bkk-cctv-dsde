import raw from "@/data/week.json";
import { cameras, clock, day, FREE, hourOf, WORK, type Kind, type When } from "./day";

type Own = {
  /** Vehicles in view on each of seven days, 06:00 to 20:00; null where fewer than three pictures were usable. */
  week: (number | null)[][];
  /** Millimetres of rain in the same hours, from a weather model. */
  rain: number[][];
  sent: number; stuck: number; failed: number;
  /** Outline of the counted area, as shares of the picture. */
  area: [number, number][];
  road: [string, string, number | null] | null;
  /** Reports by residents within 500 m that week: traffic, flood, road. */
  reports: [number, number, number] | null;
};
/** One hour at one camera, on one day or on an average kind of day. */
export type Cell = { index: number; day: When; hour: number };
export type Odd = { index: number; day: number; hour: number } & { seen: number; usual: number };

const week = raw as unknown as { days: string[]; tested: number; unusual: [number, number, number, number, number][]; cameras: Record<string, Own> };

export const DATES = week.days;
export const TESTED = week.tested;
export const kindOf = (when: When): Kind => (typeof when === "string" ? when : FREE.includes(when) ? "free" : "work");
/** The day whose picture stands for an average: the first with one at that hour. */
export const dayOf = ({ index, day: d, hour }: Cell) =>
  typeof d === "number" ? d : (d === "work" ? WORK : FREE).find((o) => ownOf(index).week[o][hour - day.hours[0]] !== null) ?? (d === "work" ? 0 : 4);
export const ownOf = (index: number) => week.cameras[cameras[index].id];

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const there = (list: (number | null)[]) => list.filter((v) => v !== null);

const place = new Map(cameras.map((c, i) => [c.id, i]));
export const odds: Odd[] = week.unusual
  .map(([id, d, hour, seen]) => {
    const index = place.get(id)!;
    // The same mean of the other weekdays that the reading of the hour shows.
    return { index, day: d, hour, seen, usual: mean(there([0, 1, 2, 3, 6].filter((o) => o !== d).map((o) => ownOf(index).week[o][hour - day.hours[0]]))) };
  })
  .sort((a, b) => Math.abs(b.seen - b.usual) - Math.abs(a.seen - a.usual));
export const oddAt = (cell: Pick<Cell, "index" | "day" | "hour">) => odds.find((o) => o.index === cell.index && o.day === cell.day && o.hour === cell.hour);

export { FREE, hourOf, WORK };

/** What the pictures of one hour showed, and what the other weekdays showed at that hour. */
export function reading({ index, day: d, hour }: Cell) {
  const h = hour - day.hours[0];
  const own = ownOf(index);
  const usual = mean(cameras[index].hours);
  if (typeof d === "string") {
    const seen = there((d === "work" ? WORK : FREE).map((o) => own.week[o][h]));
    return { seen: seen.length ? mean(seen) : null, others: d === "free" ? cameras[index].hours[h] : null, rain: null, usual };
  }
  const others = there([0, 1, 2, 3, 6].filter((o) => o !== d).map((o) => own.week[o][h]));
  return { seen: own.week[d][h], others: others.length ? mean(others) : null, rain: own.rain[d][h], usual };
}

/** Mean error a picture on the 98 test pictures, by how many vehicles the model counted: in all, and how many too few. */
const ERRORS: [below: number, off: number, missed: number][] = [[5, 1.5, 1.4], [10, 2.0, 1.6], [Infinity, 4.4, 2.2]];
export const errorAt = (seen: number) => ERRORS.find(([below]) => seen < below)!;

export type Ask = { hours: number; kind: Kind; from: number; to: number };
export type Span = { start: number; end: number; level: number; held: number; days: number; clear: boolean };
/** After this hour it is dark, and the model has not been tested apart in the dark, so no window there is suggested. */
export const DARK = 18;

/**
 * The quietest windows of the asked length inside the asked hours, and the busiest of the day to stay away from,
 * for one place or a whole route. A window is only offered when it is below the place's average, on most of the
 * days checked, and clear of the busiest one. It is called clear when it held every day and by at least 15%.
 */
export function windows(indexes: number[], { hours: length, kind, from, to }: Ask) {
  const days = kind === "work" ? WORK : FREE;
  // Every place counts the same, against its own weekday average.
  const levels = days.map((d) => day.hours.map((_, h) => {
    const values = there(indexes.map((i) => {
      const v = ownOf(i).week[d][h];
      return v === null ? null : v / mean(cameras[i].hours);
    }));
    return values.length >= indexes.length * 0.8 ? mean(values) : null;
  }));
  const spans: Span[] = [];
  for (let s = 0; s + length <= day.hours.length; s++) {
    const seen = levels.map((row) => row.slice(s, s + length)).map((part) => (part.includes(null) ? null : mean(part as number[])));
    const known = there(seen);
    if (!known.length) continue;
    const level = mean(known);
    const held = seen.filter((v, i) => v !== null && v < mean(there(levels[i]))).length;
    spans.push({ start: day.hours[s], end: day.hours[s] + length, level, held, days: known.length, clear: level <= 0.85 && held === days.length });
  }
  const apart = (a: Span, b: Span) => a.end <= b.start || a.start >= b.end;
  const busiest = spans.reduce((a, b) => (b.level > a.level ? b : a));
  const worst = busiest.level > 1 ? busiest : null;
  const best: Span[] = [];
  const open = spans.filter((s) => s.start >= from && s.end <= to && s.level < 0.97 && s.held > s.days / 2 && (!worst || apart(s, worst)));
  for (const s of open.sort((a, b) => a.level - b.level)) if (best.length < 3 && best.every((b) => apart(s, b))) best.push(s);
  // With nothing clearly quiet, the least busy one is still an answer, as long as it is called what it is.
  const least = best.length ? null : spans.filter((s) => s.start >= from && s.end <= to && (!worst || s.start !== worst.start)).sort((a, b) => a.level - b.level)[0] ?? null;
  return { best, worst, least };
}

/** The nearest other cameras, in metres. */
export function near(index: number, many = 4) {
  const from = cameras[index];
  const across = 111320 * Math.cos((from.lat * Math.PI) / 180);
  return cameras
    .map((c, i) => ({ index: i, away: Math.hypot((c.lon - from.lon) * across, (c.lat - from.lat) * 111320) }))
    .filter((c) => c.index !== index)
    .sort((a, b) => a.away - b.away)
    .slice(0, many);
}

export function trust(index: number) {
  const { week: rows, sent, stuck, failed } = ownOf(index);
  const hours = rows.flat();
  return { sent, used: sent - stuck - failed, stuck, failed, hours: hours.filter((v) => v !== null).length, all: hours.length };
}

/** The week of one or more cameras as a table that Excel opens. */
export function table(indexes: number[]) {
  const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
  const rows = [["camera_id", "place_th", "place_en", "date", "hour", "vehicles_in_view", "weekdays_same_hour", "place_weekday_average", "unusual", "rain_mm"].join(",")];
  for (const index of indexes)
    DATES.forEach((date, d) => day.hours.forEach((hour) => {
      const r = reading({ index, day: d, hour });
      rows.push([
        cameras[index].id, quote(cameras[index].th), quote(cameras[index].en), date, clock(hour * 60), r.seen ?? "", r.others?.toFixed(1) ?? "",
        r.usual.toFixed(1), oddAt({ index, day: d, hour }) ? 1 : 0, r.rain,
      ].join(","));
    }));
  return "\ufeff" + rows.join("\n");
}

/** Copies a link, or shows it to be copied by hand where the clipboard is closed. */
export function copyLink(link: string, title: string, done: () => void) {
  const copied = navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject();
  copied.then(done, () => prompt(title, link));
}

export function save(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
