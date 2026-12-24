"use client";

import type { ReactNode } from "react";
import { clock, day, FIRST, groupCurve, LAST } from "@/lib/day";
import { copy, type Lang } from "@/lib/copy";

const HEIGHT = 60;
const LOW = 0.6;
const HIGH = 1.45;
const x = (m: number) => ((m - FIRST) / (LAST - FIRST)) * 1000;
const y = (v: number) => HEIGHT - ((v - LOW) / (HIGH - LOW)) * HEIGHT;

/** Smooth path through the hourly means, which sit in the middle of their hour. */
function path(values: number[]) {
  const points = values.map((v, i) => [x(day.hours[i] * 60 + 30), y(v)]);
  return points.reduce((d, [px, py], i) => {
    if (!i) return `M${px},${py}`;
    const [qx, qy] = points[i - 1];
    const middle = (px + qx) / 2;
    return `${d}C${middle},${qy} ${middle},${py} ${px},${py}`;
  }, "");
}
const morning = path(groupCurve("morning"));
const evening = path(groupCurve("evening"));

export function DayLine(props: {
  lang: Lang;
  minute: number;
  playing: boolean;
  onPlay: (on: boolean) => void;
  onSeek: (m: number) => void;
  children?: ReactNode;
}) {
  const t = copy[props.lang];
  return (
    <div className="dayline">
      {props.children}
      <button type="button" className="play" onClick={() => props.onPlay(!props.playing)} aria-label={props.playing ? t.pause : t.play}>
        <svg viewBox="0 0 20 20" aria-hidden>
          {props.playing ? <path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" /> : <path d="M5 2.5 17 10 5 17.5z" />}
        </svg>
      </button>
      <div className="track">
        <i className="rush morning" style={{ left: `${x(7 * 60) / 10}%`, width: `${(x(9 * 60) - x(7 * 60)) / 10}%` }} />
        <i className="rush evening" style={{ left: `${x(16 * 60) / 10}%`, width: `${(x(19 * 60) - x(16 * 60)) / 10}%` }} />
        <svg className="curves" viewBox={`0 0 1000 ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={t.curves}>
          <line x1="0" x2="1000" y1={y(1)} y2={y(1)} className="mean" />
          <path d={morning} className="line morning" />
          <path d={evening} className="line evening" />
        </svg>
        <span className="tag morning" style={{ left: `${x(8 * 60) / 10}%` }}>{t.rush.morning}</span>
        <span className="tag evening" style={{ left: `${x(17 * 60 + 30) / 10}%` }}>{t.rush.evening}</span>
        <span className="tag mean">{t.average}</span>
        <i className="head-line" aria-hidden />
        <input
          type="range"
          min={FIRST}
          max={LAST}
          step={10}
          value={Math.max(FIRST, props.minute)}
          aria-label={t.time}
          aria-valuetext={clock(props.minute)}
          onPointerDown={() => props.onPlay(false)}
          onChange={(e) => {
            props.onPlay(false);
            props.onSeek(Number(e.target.value));
          }}
        />
        <div className="hours" aria-hidden>
          {[7, 9, 11, 13, 15, 17, 19].map((h) => (
            <span key={h} style={{ left: `${x(h * 60) / 10}%` }}>{clock(h * 60)}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
