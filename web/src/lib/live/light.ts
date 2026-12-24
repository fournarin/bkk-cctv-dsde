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
  [-14, air("#04060d", "#101a30", "#222a40", "#6f8fd6", 0.05, "#20242f", 1)],
  [-5, air("#0d1830", "#5f3a45", "#333b52", "#ff8a5c", 0.1, "#2c303c", 0.9)],
  [1, air("#1d3352", "#a3543a", "#454f66", "#ff8c4a", 1.5, "#3d4048", 0.5)],
  [12, air("#21466f", "#a07f66", "#46566f", "#ffb36c", 2.8, "#3f434b", 0.08)],
  [20, air("#1f4d80", "#7d97ad", "#3f5676", "#ffcf96", 3.0, "#3a4049", 0)],
  [32, air("#1b4c84", "#6f93b4", "#3a5478", "#ffdcae", 3.1, "#383f49", 0)],
  [90, air("#184a85", "#658fb6", "#365278", "#ffe6c2", 3.0, "#363e49", 0)],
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
