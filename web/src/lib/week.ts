import raw from "@/data/week.json";
import { cameras, clock, day, type Kind } from "./day";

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
/** One hour of one day at one camera. */
export type Cell = { index: number; day: number; hour: number };
export type Odd = Cell & { seen: number; usual: number };

const week = raw as unknown as { days: string[]; tested: number; unusual: [number, number, number, number, number][]; cameras: Record<string, Own> };

export const DATES = week.days;
export const TESTED = week.tested;
/** Tuesday to Monday. Thursday has almost no morning pictures, so it is shown but kept out of the averages. */
export const WORK = [0, 1, 3, 6];
export const FREE = [4, 5];
export const kindOf = (d: number): Kind => (FREE.includes(d) ? "free" : "work");
export const ownOf = (index: number) => week.cameras[cameras[index].id];

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const there = (list: (number | null)[]) => list.filter((v) => v !== null);

const place = new Map(cameras.map((c, i) => [c.id, i]));
export const odds: Odd[] = week.unusual
  .map(([id, d, hour, seen, usual]) => ({ index: place.get(id)!, day: d, hour, seen, usual }))
  .sort((a, b) => Math.abs(b.seen - b.usual) - Math.abs(a.seen - a.usual));
export const oddAt = (cell: Cell) => odds.find((o) => o.index === cell.index && o.day === cell.day && o.hour === cell.hour);

export const hourOf = (minute: number) => Math.min(day.hours[day.hours.length - 1], Math.max(day.hours[0], Math.floor(minute / 60)));

/** What the pictures of one hour showed, and what the other weekdays showed at that hour. */
export function reading({ index, day: d, hour }: Cell) {
  const h = hour - day.hours[0];
  const own = ownOf(index);
  const others = there([0, 1, 2, 3, 6].filter((o) => o !== d).map((o) => own.week[o][h]));
  return { seen: own.week[d][h], others: others.length ? mean(others) : null, rain: own.rain[d][h], usual: mean(cameras[index].hours) };
}

export type Span = { start: number; end: number; level: number; held: number; days: number };
/** Hours with daylight. After dark the model has not been tested apart, so no window there is suggested. */
const LIGHT = day.hours.filter((h) => h < 18).length;

/** The quietest windows of a given length before dark, and the busiest of the day, for one place or a whole route. */
export function windows(indexes: number[], length: number, kind: Kind) {
  const days = kind === "work" ? WORK : FREE;
  // Every place counts the same, against its own weekday average.
  const levels = days.map((d) => day.hours.map((_, h) => {
    const values = there(indexes.map((i) => {
      const v = ownOf(i).week[d][h];
      return v === null ? null : v / mean(cameras[i].hours);
    }));
    return values.length === indexes.length || values.length >= indexes.length * 0.8 ? mean(values) : null;
  }));
  const spans: Span[] = [];
  for (let s = 0; s + length <= day.hours.length; s++) {
    const seen = levels.map((row) => row.slice(s, s + length)).map((part) => (part.includes(null) ? null : mean(part as number[])));
    if (!there(seen).length) continue;
    const held = seen.filter((v, i) => v !== null && v < mean(there(levels[i].slice(0, LIGHT)))).length;
    spans.push({ start: day.hours[s], end: day.hours[s] + length, level: mean(there(seen)), held, days: there(seen).length });
  }
  const best: Span[] = [];
  const light = spans.filter((s) => s.end <= 18).sort((a, b) => a.level - b.level);
  for (const s of light) if (best.length < 3 && best.every((b) => s.end <= b.start || s.start >= b.end)) best.push(s);
  return { best, worst: spans.reduce((a, b) => (b.level > a.level ? b : a)) };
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
  const rows = [["camera_id", "place_th", "place_en", "date", "hour", "vehicles_in_view", "other_weekdays_same_hour", "place_weekday_average", "unusual", "rain_mm"].join(",")];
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

export function save(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
