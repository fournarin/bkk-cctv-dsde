import raw from "@/data/city.json";

export type Shape = "wide" | "tall";
type View = { size: [number, number]; camera: number[][] };
/** What the rendered city needs beside its pictures: the camera it was taken with and the colour of the air. */
const city = raw as unknown as {
  minutes: number[];
  views: Record<Shape, View>;
  air: [number, number, number][];
  sun: [number, number][];
};

export const minutes = city.minutes;
export const viewOf = (shape: Shape) => city.views[shape];

/** The two pictures around minute t, and how far it is from the first to the second. */
export function between(t: number): [number, number, number] {
  let i = 0;
  while (i < minutes.length - 2 && minutes[i + 1] <= t) i++;
  return [i, i + 1, Math.min(1, Math.max(0, (t - minutes[i]) / (minutes[i + 1] - minutes[i])))];
}

const mix = (a: number[], b: number[], f: number) => a.map((v, i) => v + (b[i] - v) * f);
export function airAt(t: number) {
  const [a, b, f] = between(t);
  return mix(city.air[a], city.air[b], f) as [number, number, number];
}
/** The sun's height in degrees, and its side: -1 in the west to 1 in the east. */
export function sunAt(t: number) {
  const [a, b, f] = between(t);
  return mix(city.sun[a], city.sun[b], f) as [number, number];
}

/** Metres east, north and up to a place in the picture (0 to 1 each way) and its distance in km. */
export function place(view: View, east: number, north: number, up: number) {
  const [x, y, , w] = view.camera.map((r) => (r[0] * east + r[1] * north + r[2] * up) / 1000 + r[3]);
  return { x: 0.5 + x / w / 2, y: 0.5 - y / w / 2, far: w };
}
