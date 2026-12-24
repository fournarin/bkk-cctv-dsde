import raw from "@/data/opening.json";
import week from "@/data/week.json";

export type Group = "morning" | "even" | "evening";
export type Kind = "work" | "free";
/** An average kind of day, or one of the seven days by number, Tuesday first. */
export type When = Kind | number;
export type Camera = {
  id: number;
  th: string;
  en: string;
  lat: number;
  lon: number;
  group: Group;
  /** Vehicles in the evening rush for each one in the morning rush, on working days. */
  ratio: number;
  /** Leans to the same rush on every working day that could be checked. */
  steady: boolean;
  /** Mean vehicles in view from 06:00 to 20:00, averaged over the working days. */
  hours: number[];
  /** The same for Saturday and Sunday; null when no camera picture was usable. */
  weekend: (number | null)[];
};

export const day = raw as unknown as {
  hours: number[];
  steps: number[];
  sheet: [number, number];
  counts: Record<Group, number>;
  sensitivity: Record<string, Record<Group, number>>;
  days: number;
  cameras: Camera[];
};

export const cameras = day.cameras;
export const FIRST = day.steps[0];
export const LAST = day.steps[day.steps.length - 1];
/** Busy is 10% over the usual, as the figure is written: 9.5% is read as 10%. */
export const BUSY = 1.095;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** A camera's own average on a working day: the "usual" that every figure on the page is compared with. */
const usual = new Map(cameras.map((c) => [c, average(c.hours)]));

/** Tuesday to Monday. Thursday has almost no morning pictures, so it is shown but kept out of the averages. */
export const WORK = [0, 1, 3, 6];
export const FREE = [4, 5];
const weeks = week.cameras as unknown as Record<string, { week: (number | null)[][] }>;
/** Hour by hour, how many times its own usual a camera shows on these days, from the hours that have pictures. */
function mean(camera: Camera, days: number[]) {
  return day.hours.map((_, h) => {
    const seen = days.map((d) => weeks[camera.id].week[d][h]).filter((v) => v !== null);
    return seen.length ? average(seen) / usual.get(camera)! : NaN;
  });
}
/** Every kind of day and every single day. An hour without usable pictures is NaN. */
const curves: Record<When, number[][]> = {
  work: cameras.map((c) => mean(c, WORK)), free: cameras.map((c) => mean(c, FREE)),
  ...Object.fromEntries(week.days.map((_, d) => [d, cameras.map((c) => weeks[c.id].week[d].map((v) => (v === null ? NaN : v / usual.get(c)!)))])),
};
export const curveOf = (index: number, when: When) => curves[when][index];

/** Hourly means sit at the middle of their hour, with straight lines between them. */
export function at(line: number[], minute: number) {
  const x = clamp((minute - 30) / 60 - day.hours[0], 0, line.length - 1);
  const i = Math.min(Math.floor(x), line.length - 2);
  const v = line[i] + (line[i + 1] - line[i]) * (x - i);
  // Beside a gap there is nothing to draw a line to.
  return Number.isNaN(v) ? line[Math.round(x)] : v;
}
/** The flowing value between two hours, for colours in motion. Every figure on the page uses the hour itself. */
export const flowAt = (index: number, minute: number, kind: When) => at(curves[kind][index], minute);
export const hourOf = (minute: number) => clamp(Math.floor(minute / 60), day.hours[0], day.hours[day.hours.length - 1]);
export const busyAt = (index: number, minute: number, kind: When) => curves[kind][index][hourOf(minute) - day.hours[0]];
export const busyCount = (minute: number, kind: When) => curves[kind].filter((_, i) => busyAt(i, minute, kind) >= BUSY).length;
/** Places with something to show at a minute. */
export const seenCount = (minute: number, kind: When) => curves[kind].filter((_, i) => !Number.isNaN(busyAt(i, minute, kind))).length;
const skylines = new Map<When, number[]>();
/** All places as one line; kept, because the bar at the bottom asks for it every minute of a day that plays. */
export function cityCurve(kind: When) {
  if (!skylines.has(kind)) skylines.set(kind, together(cameras.map((_, i) => i), kind));
  return skylines.get(kind)!;
}

/** Several cameras as one, each with equal weight. */
export function together(indexes: number[], kind: When) {
  return day.hours.map((_, h) => average(indexes.map((i) => curves[kind][i][h]).filter((v) => !Number.isNaN(v))));
}

/** The busiest hour of a place, of those with pictures; NaN when it has none that day. */
export function peakHour(index: number, kind: When) {
  const line = curves[kind][index].map((v) => (Number.isNaN(v) ? -1 : v));
  const most = Math.max(...line);
  return most < 0 ? NaN : day.hours[line.indexOf(most)];
}

export const clock = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export const hourSpan = (h: number) => `${String(h).padStart(2, "0")}:00–${String(h + 1).padStart(2, "0")}:00`;
