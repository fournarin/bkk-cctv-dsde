/** Loads pictures once each and says when one has arrived. */
export class Pictures {
  private kept = new Map<string, ImageBitmap | null>();
  onload: (() => void) | null = null;

  get(path: string) {
    return this.kept.get(path) ?? null;
  }

  async load(path: string) {
    if (this.kept.has(path)) return;
    this.kept.set(path, null);
    try {
      const reply = await fetch(path);
      if (!reply.ok) throw new Error(String(reply.status));
      this.kept.set(path, await createImageBitmap(await reply.blob()));
      this.onload?.();
    } catch {
      // Forgotten again after a moment, so the next frame that needs it asks once more.
      setTimeout(() => this.kept.delete(path), 1500);
    }
  }
}
