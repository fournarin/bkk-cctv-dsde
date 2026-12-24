import type { Copy } from "./copy";
import { clamp, day } from "./day";

export const against = (t: Copy, value: number) => {
  if (Number.isNaN(value)) return t.noData;
  const p = Math.round((value - 1) * 100);
  return p > 0 ? t.above(p) : p < 0 ? t.below(-p) : t.same;
};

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
