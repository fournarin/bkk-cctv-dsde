import { BUSY, busyAt, cameras, clamp, peakHour, type Kind } from "./day";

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
export const NOW: [number, string][] = [[0.5, "#1e7bff"], [0.8, "#64b5ff"], [0.98, "#f2f2f5"], [1.05, "#f2f2f5"], [BUSY, "#ffb340"], [1.3, "#ff7a1a"], [1.6, "#ff2d3f"]];
export const RUSH = { morning: "#ffb01f", even: "#e6e6eb", evening: "#8b5cff" };
/** Peak hour, from the morning gold through midday teal to the evening violet. */
export const PEAK: [number, string][] = [[6, "#ffc83d"], [9, "#ff9d2e"], [12, "#2ec4b6"], [15, "#3a9bff"], [18, "#8b5cff"], [20, "#5b34d6"]];

export function colourOf(lens: Lens, index: number, minute: number, kind: Kind) {
  if (lens === "rush") return { colour: RUSH[cameras[index].group], weight: 1 };
  if (lens === "peak") return { colour: colourOfPeak(peakHour(index, kind)), weight: 1 };
  return { colour: ramp(NOW, busyAt(index, minute, kind)), weight: 1 };
}
export const colourOfPeak = (hour: number) => ramp(PEAK, hour);
export const colourOfHour = (value: number) => ramp(NOW, value);
