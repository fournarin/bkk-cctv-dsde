import { cameras } from "@/lib/day";
import { spots, type City } from "./city";

export type Ground = { x: number; z: number };
type Item = { x: number; z: number; up: number; far: number; close: number };

const BUBBLE = 2600;

/** Keeps the dots, names and the drawn line in their place over the map, once a frame. */
export function over(layer: HTMLElement, city: City, state: () => { line: Ground[]; picked: number[]; labels: Item[] }) {
  const dots = [...layer.querySelectorAll<HTMLElement>(".dot")];
  const names = [...layer.querySelectorAll<HTMLElement>(".name")];
  const path = layer.querySelector("path")!;
  const seen = names.map((el) => el.classList.contains("on"));

  let last = "";
  let asked: ReturnType<typeof state> | null = null;

  return () => {
    const { view } = city;
    // Nothing to put anywhere while the eye rests.
    const { x, z, far, turn, tilt } = view.now;
    const key = [x, z, far, turn, tilt, view.edge, view.size.width, view.size.height, city.cut, city.lens, layer.parentElement!.className].join();
    if (key === last && state() === asked) return;
    [last, asked] = [key, state()];
    const { width, height } = view.size;
    const { line, picked, labels } = state();
    const near = view.now.far < BUBBLE;
    // On a phone the words at the top and the controls at the bottom cover the map; nothing should shine through them.
    const phone = width < 760;
    const touring = layer.parentElement!.classList.contains("touring");
    const hours = city.lens !== "rush";
    const roof = city.cut !== null ? (phone ? (touring ? 250 : 146) : 118) : phone && !picked.length ? 214 : -20;
    const floor = phone && !picked.length ? height - (hours ? 268 : 140) : width >= 760 && width <= 1100 ? height - (hours ? 200 : 90) : height + 60;
    const taken: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, h: number) => {
      if (taken.some(([a, b, c, d]) => Math.abs(a - x) < (c + w) / 2 && Math.abs(b - y) < (d + h) / 2)) return false;
      taken.push([x, y, w, h]);
      return true;
    };
    const order = cameras.map((_, i) => i).sort((a, b) => Number(picked.includes(b)) - Number(picked.includes(a)));
    for (const i of order) {
      const dot = dots[i];
      const at = view.onScreen(spots[i][0], spots[i][1]);
      if (!at || at.away > view.now.far * 9 || at.x < -60 || at.x > width + 60 || at.y < roof || at.y > floor) {
        dot.style.visibility = "hidden";
        continue;
      }
      const chosen = picked.includes(i);
      const bubble = near && !chosen && at.x > view.clear.left + 76 && at.y < height - (phone ? 0 : 190) && (at.y > 160 || at.x < width - 170) && at.away < BUBBLE * 1.7 && free(at.x, at.y - 46, 96, 88);
      if (!bubble) taken.push([at.x, at.y, 16, 16]);
      dot.classList.toggle("bubble", bubble);
      // A name near a side is written towards the middle, clear of the panel and of the buttons.
      const [west, east] = [at.x < view.clear.left + 150, at.x > width - 210];
      dot.classList.toggle("west", west);
      dot.classList.toggle("east", east && !west);
      if (west) dot.style.setProperty("--shift", `${Math.max(-12, view.clear.left + 40 - at.x)}px`);
      else if (east) dot.style.setProperty("--shift", `${Math.max(-12, at.x - (width - 72))}px`);
      dot.classList.toggle("across", city.cut !== null && at.x > city.cut * width);
      const size = Math.min(1.25, Math.max(0.82, 6500 / at.away));
      dot.style.visibility = "visible";
      dot.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${bubble || chosen ? 1 : size.toFixed(2)})`;
      dot.style.zIndex = String(chosen ? 9999 : Math.round(at.y));
    }
    labels.forEach((label, i) => {
      const at = view.now.far < label.far && view.now.far > label.close ? view.onScreen(label.x, label.z, label.up) : null;
      const el = names[i];
      const wide = el.textContent!.length * 7 + 26;
      const show = !!at && at.x > view.clear.left + 110 && at.x < width - 64 - wide / 2 && at.y > Math.max(phone && touring ? 160 : 70, roof) && at.y < height - (phone ? (hours ? 325 : 200) : 235)
        && (city.cut === null || Math.abs(at.x - city.cut * width) > wide / 2 + 28) && at.away < view.now.far * 2.2 && free(at.x, at.y, wide, 24);
      if (show) el.classList.toggle("across", city.cut !== null && at.x > city.cut * width);
      if (show) el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`;
      if (show !== seen[i]) el.classList.toggle("on", (seen[i] = show));
    });
    let d = "";
    let pen = false;
    for (const p of line) {
      const at = view.onScreen(p.x, p.z);
      if (at) d += `${pen ? "L" : "M"}${at.x.toFixed(1)} ${at.y.toFixed(1)}`;
      pen = !!at;
    }
    path.setAttribute("d", d);
  };
}

/** Cameras within reach of a drawn line, in the order the line meets them. */
export function along(line: Ground[], reach = 380) {
  const met: [number, number][] = [];
  spots.forEach(([x, z], i) => {
    let best = Infinity;
    let when = 0;
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]];
      const [ux, uz] = [b.x - a.x, b.z - a.z];
      const t = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1)));
      const d = Math.hypot(a.x + ux * t - x, a.z + uz * t - z);
      if (d < best) [best, when] = [d, k + t];
    }
    if (best < reach) met.push([when, i]);
  });
  return met.sort((a, b) => a[0] - b[0]).map(([, i]) => i);
}
