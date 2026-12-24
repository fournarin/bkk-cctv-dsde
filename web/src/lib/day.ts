import raw from "@/data/opening.json";

export type Group = "morning" | "even" | "evening";
export type Kind = "work" | "free";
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
export const BUSY = 1.1;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** A camera's own average on a working day: the "usual" that every figure on the page is compared with. */
const usual = new Map(cameras.map((c) => [c, average(c.hours)]));

/** Hour by hour, how many times its own usual a camera shows. */
export function curve(camera: Camera, kind: Kind): number[] {
  const list = kind === "work" ? camera.hours : camera.weekend;
  return list.map((v, i) => (v ?? ((list[i - 1] ?? list[i + 1])! + (list[i + 1] ?? list[i - 1])!) / 2) / usual.get(camera)!);
}
const curves = { work: cameras.map((c) => curve(c, "work")), free: cameras.map((c) => curve(c, "free")) };

/** Hourly means sit at the middle of their hour, with straight lines between them. */
export function at(line: number[], minute: number) {
  const x = clamp((minute - 30) / 60 - day.hours[0], 0, line.length - 1);
  const i = Math.min(Math.floor(x), line.length - 2);
  return line[i] + (line[i + 1] - line[i]) * (x - i);
}
export const busyAt = (index: number, minute: number, kind: Kind) => at(curves[kind][index], minute);
export const busyCount = (minute: number, kind: Kind) => curves[kind].filter((line) => at(line, minute) >= BUSY).length;
export const cityCurve = (kind: Kind) => together(cameras.map((_, i) => i), kind);

/** Vehicles in view at a minute, and on average over a working day. */
export function inView(index: number, minute: number, kind: Kind) {
  const mean = usual.get(cameras[index])!;
  return { now: busyAt(index, minute, kind) * mean, usual: mean };
}

/** Several cameras as one, each with equal weight. */
export function together(indexes: number[], kind: Kind) {
  return day.hours.map((_, h) => average(indexes.map((i) => curves[kind][i][h])));
}

/** Hours before dark. After it the model has not been tested apart, so no hour there is called the quietest. */
const LIGHT = day.hours.filter((h) => h < 18).length;

/** The quietest hour before dark and the busiest hour of the day. */
export function extremes(line: number[]) {
  const low = line.indexOf(Math.min(...line.slice(0, LIGHT)));
  const high = line.indexOf(Math.max(...line));
  return { low: day.hours[low], high: day.hours[high], lowAt: line[low], highAt: line[high] };
}
export const peakHour = (index: number, kind: Kind) => extremes(curves[kind][index]).high;

export const clock = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export const hourSpan = (h: number) => `${String(h).padStart(2, "0")}:00–${String(h + 1).padStart(2, "0")}:00`;
