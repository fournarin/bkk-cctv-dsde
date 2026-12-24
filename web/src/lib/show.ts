import type { Copy } from "./copy";
import { BUSY, clamp, clock, day } from "./day";
import { colourOfPeak, RUSH, type Lens } from "./lens";

export const against = (t: Copy, value: number) => {
  if (Number.isNaN(value)) return t.noData;
  const p = Math.round((value - 1) * 100);
  return p > 0 ? t.above(p) : p < 0 ? t.below(-p) : t.same;
};

/** The figure a view is about, in its own words, with the colour it has on the map. */
export function figure(t: Copy, lens: Lens, value: number) {
  if (lens === "peak") return { text: Number.isNaN(value) ? t.noData : clock(value * 60), colour: colourOfPeak(value) };
  if (lens === "rush") {
    const evening = value >= 1;
    const more = Math.round(((evening ? value : 1 / value) - 1) * 100);
    return { text: `${evening ? t.pm : t.am} +${more}%`, colour: RUSH[more < 10 ? "even" : evening ? "evening" : "morning"] };
  }
  const p = Math.round((value - 1) * 100);
  return { text: `${p > 0 ? `+${p}` : p < 0 ? `−${-p}` : 0}%`, colour: value >= BUSY ? "var(--hot)" : undefined };
}

/** Style that shows one camera out of the sheet of 99 for a time of day. */
export function picture(index: number, minute: number) {
  const step = clamp(Math.round((minute - day.steps[0]) / 30), 0, day.steps.length - 1);
  const [columns, rows] = day.sheet;
  return {
    backgroundImage: `url(day/${String(step).padStart(2, "0")}.webp)`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${((index % columns) / (columns - 1)) * 100}% ${(Math.floor(index / columns) / (rows - 1)) * 100}%`,
  };
}
