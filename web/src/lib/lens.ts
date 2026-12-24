import { BUSY, busyAt, cameras, clamp, flowAt, peakHour, type When } from "./day";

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
export const NOW: [number, string][] = [[0.5, "#3f7fc4"], [0.8, "#6f9cc9"], [0.98, "#b4bac4"], [1.05, "#b4bac4"], [BUSY, "#ffb75e"], [1.3, "#ff7d38"], [1.6, "#ff4530"]];
export const RUSH = { morning: "#ffb84d", even: "#b4bac4", evening: "#9a8cff" };
/** Peak hour, from the morning gold through midday teal to the evening violet. */
export const PEAK: [number, string][] = [[6, "#f2c14e"], [9, "#e8963a"], [12, "#45aca0"], [15, "#4b8fd8"], [18, "#7d76e0"], [20, "#5747b8"]];

export function colourOf(lens: Lens, index: number, minute: number, kind: When, flowing = false) {
  if (lens === "rush") return { colour: RUSH[cameras[index].group], weight: 1 };
  if (lens === "peak") {
    const hour = peakHour(index, kind);
    return Number.isNaN(hour) ? { colour: "#7c8494", weight: 0 } : { colour: colourOfPeak(hour), weight: 1 };
  }
  const value = (flowing ? flowAt : busyAt)(index, minute, kind);
  return Number.isNaN(value) ? { colour: "#7c8494", weight: 0 } : { colour: ramp(NOW, value), weight: 1 };
}
export const colourOfPeak = (hour: number) => ramp(PEAK, hour);
/** The same reading for the squares of a week: quiet hours sink into the dark, busy ones glow. */
export function tint(value: number) {
  if (value > 1.05) {
    const heat = clamp((value - 1.05) / 0.75, 0, 1);
    return `color-mix(in srgb, ${mix(heat < 0.5 ? "#ffbe6b" : "#ff8a3d", heat < 0.5 ? "#ff8a3d" : "#ff4530", heat < 0.5 ? heat * 2 : heat * 2 - 1)} ${Math.round(38 + heat * 56)}%, transparent)`;
  }
  const calm = clamp((1.05 - value) / 0.7, 0, 1);
  return `color-mix(in srgb, ${mix("#c3cad6", "#4f86c6", calm)} ${Math.round(24 - calm * 2)}%, transparent)`;
}
