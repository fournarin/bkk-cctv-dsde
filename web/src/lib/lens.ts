import { BUSY, busyAt, cameras, clamp, peakHour, type When } from "./day";

/** What the colours on the map say. */
export type Lens = "now" | "rush" | "peak";
export const LENSES: Lens[] = ["now", "rush", "peak"];

const mix = (a: string, b: string, t: number) => {
  const [x, y] = [a, b].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};
const ramp = (stops: [number, string][], v: number) => {
  let i = stops.findIndex(([at]) => at > v);
  if (i < 0) return stops[stops.length - 1][1];
  i = Math.max(1, i);
  const [[a, from], [b, to]] = [stops[i - 1], stops[i]];
  return mix(from, to, clamp((v - a) / (b - a), 0, 1));
};

/** Quieter than usual is blue, usual is pale, busier is orange to red. */
export const NOW: [number, string][] = [[0.5, "#2f7fd6"], [0.8, "#7fb2e6"], [0.98, "#e4e7ec"], [1.05, "#e4e7ec"], [BUSY, "#f3b765"], [1.3, "#ee7f33"], [1.6, "#d93a34"]];
export const RUSH = { morning: "#eba72f", even: "#dfe2e8", evening: "#7d76e0" };
/** Peak hour, from the morning gold through midday teal to the evening violet. */
export const PEAK: [number, string][] = [[6, "#f2c14e"], [9, "#e8963a"], [12, "#45aca0"], [15, "#4b8fd8"], [18, "#7d76e0"], [20, "#5747b8"]];

export function colourOf(lens: Lens, index: number, minute: number, kind: When) {
  if (lens === "rush") return { colour: RUSH[cameras[index].group], weight: 1 };
  if (lens === "peak") return { colour: colourOfPeak(peakHour(index, kind)), weight: 1 };
  const value = busyAt(index, minute, kind);
  return Number.isNaN(value) ? { colour: "#7c8494", weight: 0 } : { colour: ramp(NOW, value), weight: 1 };
}
export const colourOfPeak = (hour: number) => ramp(PEAK, hour);
export const colourOfHour = (value: number) => ramp(NOW, value);
/** The same scale for squares on a panel: usual lets the panel through, so it reads in daylight and at night. */
export function tint(value: number) {
  const far = value > 1.05 ? (value - 1.05) / 0.6 : (0.98 - value) / 0.55;
  if (far <= 0) return "var(--fill)";
  return `color-mix(in srgb, ${value > 1 ? (value > 1.4 ? "#e2532f" : "#ee8a33") : "#3b87dc"} ${Math.round(16 + clamp(far, 0, 1) * (value > 1 ? 62 : 44))}%, transparent)`;
}
