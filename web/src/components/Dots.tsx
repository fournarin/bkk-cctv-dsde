import { memo, type CSSProperties } from "react";
import type { Copy, Lang } from "@/lib/copy";
import { busyAt, cameras, clock, peakHour, type When } from "@/lib/day";
import { colourOf, type Lens } from "@/lib/lens";
import type { Named } from "@/lib/live/pack";
import { against, figure, picture } from "@/lib/show";

export type Side = { minute: number; kind: When };
const size = (lens: Lens, v: number) => (lens === "now" && v > 1 ? Math.min(1.7, 0.75 + (v - 1) * 0.9) : 0.75);

/** What a dot says when it is pointed at: the same as its row in the list. */
function says(t: Copy, lens: Lens, i: number, { minute, kind }: Side) {
  if (lens === "now") return against(t, busyAt(i, minute, kind));
  const hour = peakHour(i, kind);
  return lens === "rush" ? figure(t, lens, cameras[i].ratio).text : Number.isNaN(hour) ? t.noData : t.peaksAt(clock(hour * 60));
}

/** One camera on the map. Every value is hourly, so it is drawn again once an hour while the day plays. */
export const Dot = memo(function Dot({ t, lang, lens, index: i, minute, kind, minute2, kind2, photo, chosen, met, onPick }: {
  t: Copy; lang: Lang; lens: Lens; index: number; /** The whole hour on the left of a comparison, and on its right. */ minute: number; kind: When; minute2: number; kind2: When;
  /** The time of the picture over the dot, or null for none. */ photo: number | null; chosen: boolean; met: boolean; onPick: (index: number) => void;
}) {
  const [here, there] = [{ minute, kind }, { minute: minute2, kind: kind2 }];
  const style = {
    "--s": size(lens, busyAt(i, minute, kind)), "--s2": size(lens, busyAt(i, minute2, kind2)),
    "--c": colourOf(lens, i, minute, kind).colour, "--d": colourOf(lens, i, minute2, kind2).colour,
  } as CSSProperties;
  return (
    <button tabIndex={-1} className={`dot ${chosen ? "chosen" : ""} ${met ? "met" : ""}`} style={style} onClick={() => onPick(i)} aria-label={cameras[i][lang]}>
      <i />
      <span className="photo" style={photo === null ? undefined : picture(i, photo)} />
      <span className="tag">{cameras[i][lang]}<small className="here">{says(t, lens, i, here)}</small><small className="there">{says(t, lens, i, there)}</small></span>
    </button>
  );
});

export const Names = memo(function Names({ labels, lang }: { labels: { p: Named; sort: string }[]; lang: Lang }) {
  return labels.map(({ p, sort }) => <span key={sort + p[0] + p[2]} className={`name ${sort}`}>{p[lang === "th" ? 0 : 1]}</span>);
});
