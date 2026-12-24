import { getMoonPosition, getPosition } from "suncalc";
import { Color, Vector3 } from "three";

const BANGKOK = [13.757, 100.532] as const;
/** The day the pictures were taken; Bangkok is seven hours ahead of UTC. */
const when = (minute: number) => new Date(Date.UTC(2026, 7, 25, -7, minute));

/** As a direction to look in: x east, y up, z south. */
function towards({ altitude, azimuth }: { altitude: number; azimuth: number }) {
  const [up, turn] = [altitude, azimuth].map((d) => (d * Math.PI) / 180);
  return new Vector3(Math.cos(up) * Math.sin(turn), Math.sin(up), -Math.cos(up) * Math.cos(turn));
}
export const sunAt = (minute: number) => towards(getPosition(when(minute), ...BANGKOK));
export const moonAt = (minute: number) => towards(getMoonPosition(when(minute), ...BANGKOK));

type Air = { top: Color; low: Color; ambient: Color; sun: Color; land: Color; night: number };
const air = (top: string, low: string, ambient: string, sun: string, power: number, land: string, night: number): Air => ({
  top: new Color(top), low: new Color(low), ambient: new Color(ambient),
  sun: new Color(sun).multiplyScalar(power), land: new Color(land), night,
});

/** The air by height of the sun in degrees. */
const BY_HEIGHT: [number, Air][] = [
  [-14, air("#050a1e", "#172449", "#26305a", "#6f8fd6", 0.05, "#2a3046", 1)],
  [-5, air("#16265a", "#b0607c", "#43466f", "#ff8a5c", 0.1, "#4a4a64", 0.9)],
  [1, air("#3c62ab", "#ff9d62", "#6d6f98", "#ff8a48", 1.0, "#8f8a94", 0.45)],
  [12, air("#4d8ad6", "#ffdcb8", "#7f90b8", "#ffb468", 2.3, "#b9b8b8", 0.06)],
  [20, air("#3f8ae2", "#cfe2f4", "#8492ae", "#ffe2b8", 1.85, "#b9b9b4", 0)],
  [32, air("#3f8ae2", "#d3e6f8", "#8595ae", "#fff0d6", 1.7, "#b9bcb8", 0)],
  [90, air("#347fdc", "#cfe3f6", "#8797b0", "#fff6e6", 1.5, "#babdb9", 0)],
];

export function airAt(sun: Vector3): Air {
  const height = (Math.asin(sun.y) * 180) / Math.PI;
  let i = BY_HEIGHT.findIndex(([h]) => h > height);
  if (i < 0) i = BY_HEIGHT.length - 1;
  i = Math.max(1, i);
  const [[h0, a], [h1, b]] = [BY_HEIGHT[i - 1], BY_HEIGHT[i]];
  const f = Math.min(1, Math.max(0, (height - h0) / (h1 - h0)));
  const blend = (k: "top" | "low" | "ambient" | "sun" | "land") => a[k].clone().lerp(b[k], f);
  return { top: blend("top"), low: blend("low"), ambient: blend("ambient"), sun: blend("sun"), land: blend("land"), night: a.night + (b.night - a.night) * f };
}
