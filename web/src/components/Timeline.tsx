"use client";

import { clock, FIRST, LAST } from "@/lib/day";
import { copy, type Lang } from "@/lib/copy";

const at = (m: number) => `${((m - FIRST) / (LAST - FIRST)) * 100}%`;
const RUSHES = [["morning", 7, 9], ["evening", 16, 19]] as const;

export function Timeline(props: {
  lang: Lang;
  minute: number;
  playing: boolean;
  onPlay: (on: boolean) => void;
  onSeek: (m: number) => void;
}) {
  const t = copy[props.lang];
  return (
    <div className="timeline">
      <button type="button" className="play" onClick={() => props.onPlay(!props.playing)} aria-label={props.playing ? t.pause : t.play}>
        <svg viewBox="0 0 20 20" aria-hidden>
          {props.playing ? <path d="M6 3h2v14H6zM12 3h2v14h-2z" /> : <path d="M6 3v14l10.5-7z" />}
        </svg>
      </button>
      <div className="track">
        <i className="rail" />
        {RUSHES.map(([name, from, to]) => (
          <button
            key={name}
            type="button"
            className={`rush ${name}`}
            style={{ left: at(from * 60), width: `calc(${at(to * 60)} - ${at(from * 60)})` }}
            onClick={() => {
              props.onPlay(false);
              props.onSeek(name === "morning" ? 7 * 60 + 40 : 17 * 60 + 40);
            }}
          >
            {t.rush[name]} <span>{`${String(from).padStart(2, "0")}:00–${to === 9 ? "09" : to}:00`}</span>
          </button>
        ))}
        <span className="noon" style={{ left: at(12 * 60) }}>12:00</span>
        <i className="hand" aria-hidden />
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
      </div>
    </div>
  );
}
