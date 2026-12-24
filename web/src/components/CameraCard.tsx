"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { busyAt, day, FIRST, LAST, type Camera } from "@/lib/day";
import { copy, type Lang } from "@/lib/copy";
import type { Rect } from "@/lib/layout";
import { Sheets } from "@/lib/sheets";

const W = 288;
const CHART = 40;

export function CameraCard(props: {
  camera: Camera;
  slot: number;
  rect: Rect;
  field: RefObject<HTMLDivElement | null>;
  stacked: boolean;
  minute: number;
  sheets: Sheets;
  lang: Lang;
  onClose: () => void;
}) {
  const { camera, slot, rect, minute, sheets, lang } = props;
  const t = copy[lang];
  const picture = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(0);
  const [spot, setSpot] = useState<{ left: number; top: number; high: boolean; away: boolean } | null>(null);

  useLayoutEffect(() => {
    const box = props.field.current!.getBoundingClientRect();
    const height = card.current!.offsetHeight;
    const right = rect.x + rect.w + 12;
    const left = right + W > box.width ? rect.x - W - 12 : right;
    const top = Math.max(-8, Math.min(rect.y + rect.h / 2 - height / 2, box.height - height));
    // On small screens the card sits at the top or just above the timeline, whichever leaves the picture in view.
    const line = card.current!.parentElement!.getBoundingClientRect().top;
    const above = box.top + rect.y + rect.h - (line - height - 14);
    const below = height + 14 - (box.top + rect.y);
    const high = below < above && below <= window.scrollY;
    // Where neither place is free, the page scrolls the last bit.
    const hidden = high ? below : above;
    if (props.stacked && hidden > 0) window.scrollBy({ top: high ? -hidden : hidden, behavior: "smooth" });
    setSpot({ left, top, high, away: rect.x + rect.w / 2 > box.width / 2 });
  }, [rect, props.field, props.stacked]);

  // On phones the wall uses small sheets, so the open card fetches the larger one.
  const large = useRef<Sheets | null>(null);
  useEffect(() => {
    if (!sheets.small) return;
    large.current = new Sheets(false, 2);
    large.current.onload = () => setArrived((n) => n + 1);
  }, [sheets]);

  useEffect(() => {
    const step = Math.min(day.steps.length - 1, Math.round(Math.max(0, minute - FIRST) / 30));
    void large.current?.load(step);
    const sheet = large.current?.get(step) ?? sheets.get(step) ?? sheets.get(step - 1);
    if (!sheet) return;
    const w = sheet.width / day.sheet[0];
    const h = sheet.height / day.sheet[1];
    const c = picture.current!.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(sheet, (slot % day.sheet[0]) * w, Math.floor(slot / day.sheet[0]) * h, w, h, 0, 0, W * 2, (W * 2 * 9) / 11);
  }, [slot, minute, sheets, arrived]);

  const index = busyAt(camera, minute);
  const percent = Math.round(((index ?? 1) - 1) * 100);
  const top = Math.max(...camera.hours.map((v) => v ?? 0));
  const line = camera.hours.reduce((d, v, i) => {
    if (v === null) return d;
    const x = ((day.hours[i] * 60 + 30 - FIRST) / (LAST - FIRST)) * 100;
    return `${d}${i && camera.hours[i - 1] !== null ? "L" : "M"}${x},${CHART - (v / top) * (CHART - 3)}`;
  }, "");

  return (
    <div ref={card} className={`card${spot?.high ? " high" : ""}${spot?.away ? " away" : ""}`} style={spot ? { left: spot.left, top: spot.top } : { visibility: "hidden" }}>
      <canvas ref={picture} width={W * 2} height={(W * 2 * 9) / 11} aria-hidden />
      <button type="button" className="shut" onClick={props.onClose} aria-label={t.close}>
        <svg viewBox="0 0 20 20" aria-hidden><path d="m5 5 10 10M15 5 5 15" /></svg>
      </button>
      <div className="facts">
        <p className="place">{camera[lang]}</p>
        {index === null ? (
          <p className="amount">{t.stuck}</p>
        ) : (
          <p className="amount">
            <b>{(index * camera.mean).toFixed(1)}</b> {t.perFrame}
            <span>{percent > 0 ? t.above(percent) : percent < 0 ? t.below(-percent) : t.same}</span>
          </p>
        )}
        <svg className={`spark ${camera.group}`} viewBox={`0 0 100 ${CHART}`} preserveAspectRatio="none" aria-hidden>
          <line x1="0" x2="100" y1={CHART - (camera.mean / top) * (CHART - 3)} y2={CHART - (camera.mean / top) * (CHART - 3)} />
          <path d={line} />
          <line className="cursor" x1={((minute - FIRST) / (LAST - FIRST)) * 100} x2={((minute - FIRST) / (LAST - FIRST)) * 100} y1="0" y2={CHART} />
        </svg>
      </div>
    </div>
  );
}
