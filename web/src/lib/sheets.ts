import { day } from "./day";

/** Loads the picture sheets around the playhead and forgets the far ones. */
export class Sheets {
  private kept = new Map<number, ImageBitmap>();
  private waiting = new Set<number>();
  onload: (() => void) | null = null;

  constructor(readonly small: boolean, private keep = 9) {}

  get(step: number) {
    return this.kept.get(step);
  }

  want(step: number) {
    for (const ahead of [0, 1, 2, 3, 4, 5, -1]) {
      const s = step + ahead;
      if (s >= 0 && s < day.steps.length) void this.load(s);
    }
    this.trim(step);
  }

  private trim(step: number) {
    const far = [...this.kept.keys()].sort((a, b) => Math.abs(b - step) - Math.abs(a - step));
    for (const s of far.slice(0, Math.max(0, this.kept.size - this.keep))) this.kept.delete(s);
  }

  async load(step: number) {
    if (this.kept.has(step) || this.waiting.has(step)) return;
    this.waiting.add(step);
    try {
      const name = String(step).padStart(2, "0") + (this.small ? "-s" : "");
      const reply = await fetch(`/day/${name}.webp`);
      if (!reply.ok) throw new Error(String(reply.status));
      this.kept.set(step, await createImageBitmap(await reply.blob()));
      this.trim(step);
      this.onload?.();
    } catch {
      // Left out of `kept`, so the next frame that needs it asks again.
      await new Promise((r) => setTimeout(r, 1500));
    } finally {
      this.waiting.delete(step);
    }
  }
}
