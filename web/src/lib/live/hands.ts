import type { City } from "./city";

type Point = { x: number; y: number };
type Hooks = {
  /** While true, one finger draws a line instead of moving the map. */
  drawing: () => boolean;
  onLine: (point: { x: number; z: number }, first: boolean) => void;
  onLineEnd: () => void;
  onTap: () => void;
  onMove: () => void;
};

/** Mouse, trackpad, touch and keyboard on the map. Returns the way to stop listening. */
export function hands(canvas: HTMLCanvasElement, city: City, hooks: Hooks) {
  const down = new Map<number, Point>();
  let travelled = 0;
  let turning = false;
  /** Whether this press began as a line; what it is stays so until the finger lifts. */
  let inking = false;
  const view = city.view;
  const here = (e: { clientX: number; clientY: number }): Point => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const spread = () => {
    const [a, b] = [...down.values()];
    return { gap: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  const press = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, here(e));
    travelled = 0;
    turning = e.button === 2 || e.shiftKey || e.ctrlKey;
    inking = hooks.drawing() && down.size === 1 && !turning;
    if (inking) {
      const at = view.under(here(e).x, here(e).y);
      if (at) hooks.onLine(at, true);
    } else {
      view.take();
      hooks.onMove();
    }
  };
  const move = (e: PointerEvent) => {
    const to = here(e);
    city.pointer = e.pointerType === "mouse" ? view.under(to.x, to.y) : null;
    const from = down.get(e.pointerId);
    if (!from) return;
    const before = down.size === 2 ? spread() : null;
    down.set(e.pointerId, to);
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    travelled += Math.abs(dx) + Math.abs(dy);
    if (before) {
      const after = spread();
      view.zoom(before.gap / Math.max(20, after.gap), view.under(after.x, after.y));
      const turn = Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle));
      view.rotate((-turn * 180) / Math.PI / 0.25, 0);
      // Two fingers moving up or down together tilt the map, as on a phone map.
      if (Math.abs(after.gap - before.gap) < 2 && Math.abs(turn) < 0.01) view.rotate(0, (after.y - before.y) * 1.6);
      else view.pan(after.x - before.x, 0);
    } else if (turning) view.rotate(dx, dy);
    else if (inking) {
      const at = view.under(to.x, to.y);
      if (at) hooks.onLine(at, false);
    } else view.pan(dx, dy);
    city.touch();
  };
  const lift = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return;
    if (inking) hooks.onLineEnd();
    else if (travelled < 6 && !turning && e.type === "pointerup") hooks.onTap();
  };
  const leave = () => {
    city.pointer = null;
    city.touch();
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    view.take();
    hooks.onMove();
    const at = here(e);
    const speed = e.ctrlKey ? 0.012 : e.deltaMode ? 0.05 : 0.0016;
    view.zoom(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * speed))), view.under(at.x, at.y));
    city.touch();
  };
  const key = (e: KeyboardEvent) => {
    const step = 90;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => (e.shiftKey ? view.rotate(-40, 0) : view.pan(step, 0)),
      ArrowRight: () => (e.shiftKey ? view.rotate(40, 0) : view.pan(-step, 0)),
      ArrowUp: () => (e.shiftKey ? view.rotate(0, 30) : view.pan(0, step)),
      ArrowDown: () => (e.shiftKey ? view.rotate(0, -30) : view.pan(0, -step)),
      "+": () => view.zoom(0.75), "=": () => view.zoom(0.75), "-": () => view.zoom(1.33),
    };
    if (!moves[e.key] || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    view.take();
    hooks.onMove();
    moves[e.key]();
    city.touch();
  };
  const menu = (e: Event) => e.preventDefault();

  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("contextmenu", menu);
  return () => {
    canvas.removeEventListener("pointerdown", press);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", lift);
    canvas.removeEventListener("pointercancel", lift);
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("keydown", key);
    canvas.removeEventListener("contextmenu", menu);
  };
}
