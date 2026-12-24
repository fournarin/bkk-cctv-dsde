import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { clamp } from "@/lib/day";

/** Where the eye is: the ground point it looks at, metres away, degrees from north, degrees above the ground. */
export type Pose = { x: number; z: number; far: number; turn: number; tilt: number };

export const HOME: Pose = { x: 300, z: 900, far: 9200, turn: 14, tilt: 22 };
const NEAREST = 420;
const FARTHEST = 21000;
const EDGE = 10500;

const rad = MathUtils.degToRad;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class View {
  readonly camera = new PerspectiveCamera(34, 1, 20, 90000);
  now: Pose = { ...HOME };
  goal: Pose = { ...HOME };
  /** Pixels at the left and bottom taken by panels: the point looked at stays clear of them. */
  clear = { left: 0, bottom: 0 };
  private shift = { left: 0, bottom: 0 };
  private flight: { from: Pose; to: Pose; start: number; long: number; hop: number } | null = null;
  size = { width: 1, height: 1 };
  /** Where the shift for the panels stands at the moment. */
  get edge() {
    return `${this.shift.left.toFixed(1)} ${this.clear.left} ${this.shift.bottom.toFixed(1)}`;
  }

  resize(width: number, height: number) {
    this.size = { width, height };
    this.camera.aspect = width / height;
    // A tall phone needs a wider angle to hold the same city.
    this.camera.fov = width < height ? 46 : 34;
  }

  jump(pose: Pose) {
    this.flight = null;
    this.now = { ...pose };
    this.goal = { ...pose };
  }

  fly(to: Partial<Pose>, seconds: number) {
    const goal = this.limit({ ...this.goal, ...to });
    goal.turn = this.now.turn + MathUtils.euclideanModulo(goal.turn - this.now.turn + 180, 360) - 180;
    if (seconds <= 0) return this.jump(goal);
    const across = Math.hypot(goal.x - this.now.x, goal.z - this.now.z);
    const hop = Math.max(0, across * 0.75 - Math.max(this.now.far, goal.far));
    this.flight = { from: { ...this.now }, to: goal, start: performance.now(), long: seconds * 1000, hop };
    this.goal = goal;
  }

  get flying() {
    return this.flight !== null;
  }

  /** The hand always wins over a flight. */
  take() {
    if (!this.flight) return;
    this.flight = null;
    this.goal = { ...this.now };
  }

  pan(dx: number, dy: number) {
    const metres = (2 * this.now.far * Math.tan(rad(this.camera.fov / 2))) / this.size.height;
    const side = -dx * metres;
    const ahead = (dy * metres) / Math.max(0.35, Math.sin(rad(this.now.tilt)));
    const t = rad(this.goal.turn);
    this.goal = this.limit({
      ...this.goal,
      x: this.goal.x + side * Math.cos(t) + ahead * Math.sin(t),
      z: this.goal.z + side * Math.sin(t) - ahead * Math.cos(t),
    });
  }

  rotate(dx: number, dy: number) {
    this.goal = this.limit({ ...this.goal, turn: this.goal.turn + dx * 0.25, tilt: this.goal.tilt + dy * 0.2 });
  }

  zoom(factor: number, towards?: { x: number; z: number } | null) {
    const before = this.goal;
    const far = clamp(before.far * factor, NEAREST, FARTHEST);
    const f = 1 - far / before.far;
    this.goal = this.limit({
      ...before,
      far,
      x: towards ? before.x + (towards.x - before.x) * f : before.x,
      z: towards ? before.z + (towards.z - before.z) * f : before.z,
    });
  }

  private limit(p: Pose): Pose {
    return {
      x: clamp(p.x, -EDGE, EDGE), z: clamp(p.z, -EDGE, EDGE),
      far: clamp(p.far, NEAREST, FARTHEST), turn: p.turn, tilt: clamp(p.tilt, 14, 89),
    };
  }

  /** Moves the eye on. Returns true while it is still moving. */
  step(ms: number, still: boolean) {
    let moving = true;
    if (this.flight) {
      const { from, to, start, long, hop } = this.flight;
      const t = clamp((performance.now() - start) / long, 0, 1);
      const e = ease(t);
      const mix = (k: keyof Pose) => from[k] + (to[k] - from[k]) * e;
      this.now = { x: mix("x"), z: mix("z"), far: from.far * (to.far / from.far) ** e + hop * Math.sin(Math.PI * e), turn: mix("turn"), tilt: mix("tilt") };
      if (t === 1) this.flight = null;
    } else {
      const f = still ? 1 : 1 - Math.exp(-ms / 90);
      let left = 0;
      for (const k of ["x", "z", "far", "turn", "tilt"] as const) {
        const d = this.goal[k] - this.now[k];
        left += Math.abs(d) / (k === "turn" || k === "tilt" ? 1 : this.now.far / 100);
        this.now[k] += d * f;
      }
      moving = left > 0.01;
    }
    const f = still ? 1 : 1 - Math.exp(-ms / 180);
    for (const k of ["left", "bottom"] as const) {
      const d = this.clear[k] - this.shift[k];
      if (Math.abs(d) > 0.5) moving = true;
      this.shift[k] += d * f;
    }
    const { x, z, far, turn, tilt } = this.now;
    const flat = Math.cos(rad(tilt)) * far;
    this.camera.position.set(x - Math.sin(rad(turn)) * flat, Math.sin(rad(tilt)) * far, z + Math.cos(rad(turn)) * flat);
    this.camera.up.set(Math.sin(rad(turn)), tilt > 80 ? 0.4 : 1, -Math.cos(rad(turn))).normalize();
    if (tilt <= 80) this.camera.up.set(0, 1, 0);
    this.camera.lookAt(x, 0, z);
    this.camera.near = Math.max(8, far * 0.02);
    const { width, height } = this.size;
    this.camera.setViewOffset(width, height, -this.shift.left / 2, this.shift.bottom / 2, width, height);
    this.camera.updateMatrixWorld();
    return moving;
  }

  /** Ground point under a place on the screen, or null for the sky. */
  under(px: number, py: number) {
    const ray = new Vector3((px / this.size.width) * 2 - 1, 1 - (py / this.size.height) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    if (ray.y > -0.02) return null;
    const t = -this.camera.position.y / ray.y;
    return { x: this.camera.position.x + ray.x * t, z: this.camera.position.z + ray.z * t };
  }

  private spot = new Vector3();
  /** Screen place of a ground point; null when it is behind the eye. */
  onScreen(x: number, z: number, up = 0) {
    this.spot.set(x, up, z);
    const away = this.spot.distanceTo(this.camera.position);
    this.spot.project(this.camera);
    if (this.spot.z > 1) return null;
    return { x: ((this.spot.x + 1) / 2) * this.size.width, y: ((1 - this.spot.y) / 2) * this.size.height, away };
  }
}
