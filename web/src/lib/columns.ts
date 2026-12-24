import { busyAt, day, type Group } from "./day";
import { airAt, place, sunAt, viewOf, type Shape } from "./city";

export type Column = { slot: number; group: Group; x: number; foot: number; top: number; half: number; haze: number; shade: [number, number] | null };
export type Frame = { width: number; height: number; left: number; top: number; scale: number };

const METRES = [111320 * Math.cos((13.757 * Math.PI) / 180), 110600];
/** Even the quietest camera keeps a column that can be seen and pressed. */
const LOWEST = 14;
const spots = day.cameras.map((c) => [(c.lon - 100.532) * METRES[0], (c.lat - 13.757) * METRES[1]]);
/** Metres across and up. From the farther viewpoint on a phone both are larger, so the columns still read. */
const RADIUS = { wide: 36, tall: 58 };
const HEIGHT = { wide: 980, tall: 2500 };

type Rgb = [number, number, number];
/** Shaded side, body and lit side: black lacquer, gold, and plain clay for the spots that lean neither way. */
const FINISH: Record<Group, [Rgb, Rgb, Rgb]> = {
  morning: [[6, 3, 4], [20, 10, 11], [128, 82, 68]],
  evening: [[112, 62, 14], [226, 164, 62], [255, 238, 188]],
  even: [[120, 62, 44], [186, 116, 88], [232, 178, 148]],
};

/** How the picture is laid into the stage: always covering it, keeping the lower part where the city is,
 *  and more of the sky on a very low screen, where the title needs it. */
export function fit(shape: Shape, width: number, height: number): Frame {
  const [w, h] = viewOf(shape).size;
  const scale = Math.max(width / w, height / h);
  // The top of every picture is plain air, so the city can stand lower than the picture reaches: the page fills the rest.
  const lower = height * (shape === "tall" ? 0.035 : 0.06);
  const anchor = shape === "tall" ? 0.45 : 0.3;
  return { width, height, scale, left: (width - w * scale) / 2, top: (height - h * scale) * anchor + lower };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 0 for a quiet or stuck camera, 1 for one about 45% above its own average. */
const rise = (index: number | null) => (index === null ? 0.02 : 0.04 + Math.min(1.15, Math.max(0, (index - 0.7) / 0.75)) ** 1.25);

export function columnsAt(shape: Shape, frame: Frame, t: number, grown: (slot: number) => number): Column[] {
  const view = viewOf(shape);
  const [w, h] = view.size.map((v) => v * frame.scale);
  const lens = (Math.hypot(...view.camera[0].slice(0, 3)) / 2) * w;
  const [up, side] = sunAt(t);
  return spots
    .map(([east, north], slot) => {
      const camera = day.cameras[slot];
      const foot = place(view, east, north, 0);
      const height = HEIGHT[shape] * rise(busyAt(camera, t)) * grown(slot);
      const top = place(view, east, north, height);
      // The shadow falls away from the sun along the ground; near sunrise and sunset it is cut short.
      const reach = Math.min(height / Math.tan((Math.max(up, 1) * Math.PI) / 180), height * 1.7);
      const tip = up > 0 ? place(view, east - Math.sign(side) * Math.min(1, Math.abs(side) * 1.1) * reach, north, 0) : null;
      return {
        slot,
        group: camera.group,
        x: frame.left + foot.x * w,
        foot: frame.top + foot.y * h,
        top: Math.min(frame.top + top.y * h, frame.top + foot.y * h - LOWEST * grown(slot)),
        half: Math.max(1.7, ((RADIUS[shape] * (camera.group === "even" ? 0.85 : 1)) / 1000 / foot.far) * lens),
        haze: (shape === "wide" ? smooth(13, 30, foot.far) : smooth(24, 44, foot.far)) * 0.45,
        shade: tip && ([frame.left + tip.x * w, frame.top + tip.y * h] as [number, number]),
        far: foot.far,
      };
    })
    .sort((a, b) => b.far - a.far);
}

export function paint(c: CanvasRenderingContext2D, columns: Column[], t: number, focus: number) {
  const air = airAt(t);
  const [up, side] = sunAt(t);
  const daylight = smooth(-3, 9, up);
  const lit = 0.5 + side * 0.34;
  for (const k of columns) {
    const there = (1 - k.haze) * (focus >= 0 && focus !== k.slot ? 0.3 : 1);
    if (k.shade && daylight > 0) {
      const fall = c.createLinearGradient(k.x, k.foot, k.shade[0], k.shade[1]);
      fall.addColorStop(0, `rgb(38 8 6 / ${0.52 * daylight * there})`);
      fall.addColorStop(1, "rgb(38 8 6 / 0)");
      c.strokeStyle = fall;
      c.lineWidth = k.half * 1.5;
      c.beginPath();
      c.moveTo(k.x, k.foot);
      c.lineTo(k.shade[0], k.shade[1]);
      c.stroke();
    }
    // Where it meets the ground: a dark ring by day, and under the gold a pool of light at night.
    const glow = k.group === "evening" ? 1 - daylight : 0;
    const wide = k.half * (3.2 + glow * 6);
    c.save();
    c.translate(k.x, k.foot);
    c.scale(1, 0.36);
    const pool = c.createRadialGradient(0, 0, k.half * 0.6, 0, 0, wide);
    pool.addColorStop(0, glow > 0.5 ? `rgb(255 170 60 / ${0.6 * glow * there})` : `rgb(30 6 5 / ${0.6 * there})`);
    pool.addColorStop(1, glow > 0.5 ? "rgb(255 120 30 / 0)" : "rgb(30 6 5 / 0)");
    c.fillStyle = pool;
    c.fillRect(-wide, -wide, wide * 2, wide * 2);
    c.restore();
  }
  for (const k of columns) {
    const quiet = focus >= 0 && focus !== k.slot;
    const tone = (rgb: Rgb, strength: number, alpha = 1) => {
      const [r, g, b] = rgb.map((v, i) => {
        const shaded = v * strength;
        return Math.round(shaded + (air[i] - shaded) * k.haze);
      });
      return `rgb(${r} ${g} ${b} / ${alpha})`;
    };
    const [dark, body, light] = FINISH[k.group];
    // Gold keeps its own light after sunset.
    const power = k.group === "evening" ? 0.8 + daylight * 0.2 : 0.5 + daylight * 0.5;
    c.globalAlpha = quiet ? 0.42 : 1;
    if (focus === k.slot) {
      c.strokeStyle = "#fff4dc";
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(k.x, k.foot, k.half * 3 + 6, (k.half * 3 + 6) * 0.36, 0, 0, Math.PI * 2);
      c.stroke();
    }
    if (k.group === "evening" && daylight < 1) {
      c.shadowColor = `rgb(255 178 70 / ${0.75 * (1 - daylight)})`;
      c.shadowBlur = k.half * 7;
    }
    const across = c.createLinearGradient(k.x - k.half, 0, k.x + k.half, 0);
    across.addColorStop(0, tone(lit < 0.5 ? body : dark, power));
    across.addColorStop(Math.max(0.08, lit - 0.2), tone(body, power));
    across.addColorStop(lit, tone(light, power + (k.group === "morning" ? (1 - daylight) * 0.8 : 0)));
    across.addColorStop(Math.min(0.92, lit + 0.24), tone(body, power));
    across.addColorStop(1, tone(lit < 0.5 ? dark : body, power * 0.8));
    c.fillStyle = across;
    const bow = k.half * 0.34;
    c.beginPath();
    c.moveTo(k.x - k.half, k.top);
    c.lineTo(k.x - k.half, k.foot);
    c.ellipse(k.x, k.foot, k.half, bow, 0, Math.PI, 0, true);
    c.lineTo(k.x + k.half, k.top);
    c.closePath();
    c.fill();
    c.shadowBlur = 0;
    if (k.half > 1.6) {
      c.fillStyle = tone(light, power * (k.group === "morning" ? 0.62 : 1));
      c.beginPath();
      c.ellipse(k.x, k.top, k.half, bow, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

/** The column under the pointer, if any is near enough. */
export function near(columns: Column[], x: number, y: number, reach: number) {
  let best = { slot: -1, away: reach };
  for (const k of columns) {
    const down = Math.max(k.top - y, y - k.foot, 0);
    const away = Math.hypot(Math.max(0, Math.abs(k.x - x) - k.half), down);
    if (away <= best.away) best = { slot: k.slot, away };
  }
  return best.slot;
}
