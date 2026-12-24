"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { busyAt, clock, day, FIRST } from "@/lib/day";
import { copy, type Lang } from "@/lib/copy";
import type { Column } from "@/lib/columns";
import { Pictures } from "@/lib/pictures";

const pictures = new Pictures();
const sheet = (step: number) => `/day/${String(step).padStart(2, "0")}.webp`;

/** One camera: its real picture at this time, and how busy it is. */
export function Spot(props: { slot: number; minute: number; lang: Lang; column: () => Column | undefined; onClose?: () => void }) {
  const { slot, minute, lang } = props;
  const camera = day.cameras[slot];
  const t = copy[lang];
  const picture = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(0);
  const { column } = props;

  // The card stands beside its column, on whichever side has room.
  useLayoutEffect(() => {
    const k = column();
    const box = card.current!;
    const stage = box.parentElement!;
    const outside = !k || k.x < 0 || k.x > stage.clientWidth;
    box.toggleAttribute("data-outside", outside);
    if (outside) {
      box.style.left = `${(stage.clientWidth - box.offsetWidth) / 2}px`;
      box.style.top = `${stage.clientHeight * 0.32}px`;
      return;
    }
    const right = k.x + 28 + box.offsetWidth < stage.clientWidth;
    box.style.left = `${right ? k.x + 28 : k.x - 28 - box.offsetWidth}px`;
    box.style.top = `${Math.max(72, Math.min(k.top, stage.clientHeight - box.offsetHeight - 190))}px`;
    // Placed once for each camera: a card that moves with the hour is hard to read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot]);

  useEffect(() => {
    pictures.onload = () => setArrived((n) => n + 1);
  }, []);
  const step = Math.min(day.steps.length - 1, Math.round(Math.max(0, minute - FIRST) / 30));
  useEffect(() => {
    void pictures.load(sheet(step));
    const all = pictures.get(sheet(step));
    if (!all) return;
    const [w, h] = [all.width / day.sheet[0], all.height / day.sheet[1]];
    const c = picture.current!.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(all, (slot % day.sheet[0]) * w, Math.floor(slot / day.sheet[0]) * h, w, h, 0, 0, 528, 432);
  }, [slot, step, arrived]);

  const index = busyAt(camera, minute);
  const percent = Math.round(((index ?? 1) - 1) * 100);
  return (
    <div ref={card} className="spot" role="status">
      <canvas ref={picture} width={528} height={432} aria-hidden />
      {props.onClose && (
        <button type="button" className="shut" onClick={props.onClose} aria-label={t.close}>
          <svg viewBox="0 0 20 20" aria-hidden><path d="m5 5 10 10M15 5 5 15" /></svg>
        </button>
      )}
      <div>
        <p className="place">{camera[lang]}</p>
        <p className="amount">
          {index === null ? t.stuck : percent > 0 ? t.above(percent) : percent < 0 ? t.below(-percent) : t.same}
        </p>
        {index !== null && <p className="amount">{t.perFrame((index * camera.mean).toFixed(1))}</p>}
        <p className="amount">{t.taken(clock(FIRST + step * 30))}</p>
        <p className="amount outside">{t.outside}</p>
      </div>
    </div>
  );
}
