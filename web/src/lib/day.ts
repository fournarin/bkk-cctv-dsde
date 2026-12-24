import raw from "@/data/opening.json";

export type Group = "morning" | "even" | "evening";
export type Camera = {
  id: number;
  th: string;
  en: string;
  lat: number;
  lon: number;
  group: Group;
  /** Vehicles in the evening rush for each one in the morning rush. */
  ratio: number;
  /** Mean vehicles in view per hour; null when the camera sent no new picture. */
  hours: (number | null)[];
  mean: number;
};

export const day = raw as unknown as {
  date: string;
  hours: number[];
  steps: number[];
  sheet: [number, number];
  lean: number;
  counts: Record<Group, number>;
  sensitivity: Record<string, Partial<Record<Group, number>>>;
  sameWay: { days: number; cameras: number; chance: number };
  /** Cameras whose result on this one day differs from their group, or that have no evening pictures. */
  theDay: { differ: number; opposite: number; missing: number };
  cameras: Camera[];
};

export const FIRST = day.steps[0];
export const LAST = day.steps[day.steps.length - 1];
export const GROUPS: Group[] = ["morning", "even", "evening"];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A camera's index at minute t: vehicles in view divided by its own mean that day. */
export function busyAt(camera: Camera, t: number): number | null {
  // Hourly means sit at the middle of their hour, straight lines between them.
  const x = clamp((t - 30) / 60 - day.hours[0], 0, day.hours.length - 1);
  const i = Math.min(Math.floor(x), day.hours.length - 2);
  const f = x - i;
  const [a, b] = [camera.hours[i], camera.hours[i + 1]];
  if (a === null || b === null) return (f < 0.5 ? a : b) === null ? null : (a ?? b)! / camera.mean;
  return (a * (1 - f) + b * f) / camera.mean;
}

/** The day shows a camera as busy from 10% above its own average. */
export const isBusy = (camera: Camera, t: number) => (busyAt(camera, t) ?? 0) >= 1.1;

export function groupCurve(group: Group) {
  const members = day.cameras.filter((c) => c.group === group);
  return day.hours.map((_, h) => {
    const seen = members.filter((c) => c.hours[h] !== null);
    return seen.reduce((sum, c) => sum + c.hours[h]! / c.mean, 0) / seen.length;
  });
}

export const clock = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** Cameras in wall order: by group, then from the most morning to the most evening. */
export const wall = GROUPS.map((group) => ({
  group,
  members: day.cameras
    .map((camera, slot) => ({ camera, slot }))
    .filter((c) => c.camera.group === group)
    .sort((a, b) => a.camera.ratio - b.camera.ratio),
}));
