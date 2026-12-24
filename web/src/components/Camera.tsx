import { useEffect, useRef, useState } from "react";
import { roam } from "./Choice";
import type { Copy, Lang } from "@/lib/copy";
import { cameras, day, hourSpan } from "@/lib/day";
import { type Ask, type Cell, dayOf, errorAt, FREE, near, oddAt, odds, ownOf, kindOf, reading, save, copyLink, type Span, table, trust, windows, WORK } from "@/lib/week";
import { Icon } from "./Icon";
import { Week } from "./Week";
import { Windows } from "./Windows";

const sheet = (index: number) => `week/${cameras[index].id}.webp`;
/** One square of a camera's own sheet: seven days down, fifteen hours across. */
export const evidence = (cell: Cell) => ({
  backgroundImage: `url(${sheet(cell.index)})`,
  backgroundSize: `${day.hours.length * 100}% 700%`,
  backgroundPosition: `${((cell.hour - day.hours[0]) / (day.hours.length - 1)) * 100}% ${(dayOf(cell) / 6) * 100}%`,
});

function Shot({ t, cell, area, onArea }: { t: Copy; cell: Cell; area: boolean; onArea: () => void }) {
  const outline = ownOf(cell.index).area;
  const [lost, setLost] = useState(false);
  const has = reading(cell).seen !== null;
  const seen = has && !lost;
  return (
    <figure>
      <div className="shot" style={seen ? evidence(cell) : undefined}>
        {/* Only listens for a sheet that cannot be loaded; the tile itself is drawn as a background. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {seen && <img src={sheet(cell.index)} alt="" hidden onError={() => setLost(true)} />}
        {seen ? <span className="sr">{t.pictureOf(t.fullDays[dayOf(cell)], hourSpan(cell.hour))}</span> : <p>{has ? t.noPicture : t.noPictures}</p>}
        {area && seen && outline.length > 2 && (
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            <path className="outside" fillRule="evenodd" d={`M0 0H1V1H0Z M${outline.map((p) => p.join(" ")).join("L")}Z`} />
            <path className="edge" d={`M${outline.map((p) => p.join(" ")).join("L")}Z`} />
          </svg>
        )}
      </div>
      {seen && <button className="round" aria-pressed={area} onClick={onArea} aria-label={t.area} title={t.area}><Icon name="area" /></button>}
      <figcaption>{seen && (typeof cell.day === "number" ? t.evidenceHour : t.evidence(`${t.days[dayOf(cell)]} ${25 + dayOf(cell)}`))}</figcaption>
    </figure>
  );
}

const share = (seen: number, usual: number) => Math.round((seen / usual - 1) * 100);
const signed = (p: number) => (p > 0 ? `+${p}%` : p < 0 ? `−${-p}%` : "0%");

/** The figures of one hour, set against the two things that give them meaning. */
function Reading({ t, cell, alone }: { t: Copy; cell: Cell; alone: boolean }) {
  const { seen, others, rain, usual } = reading(cell);
  const odd = oddAt(cell);
  return (
    <div className="reading">
      <p className="when-was">{typeof cell.day === "number" ? `${t.fullDays[cell.day]} ${25 + cell.day} ${t.month}` : t.averageOf[cell.day]}<span>{hourSpan(cell.hour)}</span></p>
      {alone
        ? <p className="number">{seen === null ? "–" : seen.toFixed(seen < 10 ? 1 : 0)}<small>{t.inPicture}</small></p>
        : <p className="number">{seen === null ? "–" : signed(share(seen, usual))}<small>{t.thanUsual}</small></p>}
      <dl>
        {!alone && <div><dt>{t.inPicture}</dt><dd>{seen?.toFixed(1) ?? "–"}</dd></div>}
        {cell.day !== "work" && <div><dt>{kindOf(cell.day) === "free" ? t.workDays : t.otherDays}</dt><dd>{others?.toFixed(1) ?? "–"}{seen !== null && others !== null && <em>{signed(share(seen, others))}</em>}</dd></div>}
        <div><dt>{t.allDay}</dt><dd>{usual.toFixed(1)}{seen !== null && alone && <em>{signed(share(seen, usual))}</em>}</dd></div>
        {rain !== null && <div><dt>{t.rain}</dt><dd>{rain > 0 ? `${rain} ${t.mm}` : t.dry}</dd></div>}
        {seen !== null && <div><dt>{t.modelError}</dt><dd>±{errorAt(seen)[1].toFixed(1)} {t.unit}</dd></div>}
      </dl>
      {odd && <p className="flag"><Icon name="alert" />{odd.seen > odd.usual ? t.oddHigh : t.oddLow}</p>}
    </div>
  );
}

export type Tab = "time" | "odd" | "around" | "trust";
type Props = {
  t: Copy; lang: Lang; index: number; versus: number | null; choosing: boolean;
  /** The hour shown, or the two hours or places that are set side by side. */
  cells: Cell[]; ask: Ask;
  onAsk: (a: Ask) => void; onCell: (index: number, d: number, hour: number) => void; onPick: (index: number) => void;
  onVersus: (on: boolean) => void; onClose: () => void; link: () => string;
};

/** The working page of one camera: what was seen, the whole week, and the questions people bring to it. */
export function Camera({ t, lang, index, versus, choosing, cells, ask, onAsk, onCell, onPick, onVersus, onClose, link }: Props) {
  const box = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>("time");
  const [area, setArea] = useState(false);
  const [span, setSpan] = useState<Span | null>(null);
  const [copied, setCopied] = useState(false);
  const [peek, setPeek] = useState<{ index: number; day: number; hour: number } | null>(null);
  useEffect(() => {
    // The tour keeps the focus on its own buttons.
    if (!box.current?.closest(".touring")) box.current?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => {
    if (!copied) return;
    const wait = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(wait);
  }, [copied]);

  const camera = cameras[index];
  const own = ownOf(index);
  const pair = cells.length > 1;
  // Moving over the week turns its pages: picture and figures follow the pointer until it leaves.
  const shown = !pair && peek?.index === index ? [peek] : cells;
  const unusual = odds.filter((o) => o.index === index).sort((a, b) => a.day - b.day || a.hour - b.hour);
  const state = trust(index);
  const usual = reading(cells[0]).usual;
  // The first answer is marked on the week from the start; another one can be pressed.
  const marked = tab === "time" && !pair ? span ?? windows([index], ask).best[0] ?? null : null;
  const choose = (a: Ask) => {
    setSpan(null);
    onAsk(a);
  };

  return (
    <section ref={box} tabIndex={-1} className={versus === null ? "panel camera" : "panel camera both"} aria-label={camera[lang]}>
      <header>
        <button className="round" onClick={onClose} aria-label={t.backToList} title={t.backToList}><Icon name="back" /></button>
        <div>
          <h2>{versus !== null ? t.twoPlaces : camera[lang]}</h2>
          <p>{versus !== null ? t.dates : [own.road?.[lang === "th" ? 0 : 1], own.road?.[2] && t.lanes(own.road[2]), t.cameraNo(camera.id)].filter(Boolean).join(" · ")}</p>
        </div>
        <button className="round" onClick={() => copyLink(link(), t.copyLink, () => setCopied(true))} aria-label={t.copyLink} title={t.copyLink}><Icon name={copied ? "check" : "link"} /></button>
        <button className="round desk" onClick={() => print()} aria-label={t.print} title={t.print}><Icon name="print" /></button>
        <button className="round" onClick={() => save(`bangkok-camera-${camera.id}.csv`, table(versus === null ? [index] : [index, versus]))} aria-label={t.download} title={t.download}><Icon name="download" /></button>
      </header>

      <div className={`seen ${pair ? "pair" : ""} ${versus === null ? "" : "places"}`}>
        {shown.map((cell, n) => (
          <div key={n} className="one">
            {versus !== null && <h3>{cameras[cell.index][lang]}</h3>}
            <Shot t={t} cell={cell} area={area} onArea={() => setArea(!area)} />
            <Reading t={t} cell={cell} alone={versus === null} />
          </div>
        ))}
      </div>

      {[index, versus].filter((i) => i !== null).map((i) => (
        <div key={i} className="block">
          <h3>{versus !== null ? cameras[i][lang] : t.week}{i === index && <span>{versus !== null ? t.weekKeyBoth : pair ? t.weekKeyDot : <><i className="mouse">{t.weekKey}</i><i className="finger">{t.weekKeyTouch}</i></>}</span>}</h3>
          <Week t={t} lang={lang} index={i} chosen={cells} span={marked} spanDays={ask.kind === "work" ? WORK : FREE} onPick={(d, h) => { setPeek(null); onCell(i, d, h); }} onPeek={pair ? undefined : (at) => setPeek((old) => (at ? (old?.index === i && old.day === at.day && old.hour === at.hour ? old : { index: i, ...at }) : null))} />
        </div>
      ))}

      {!pair && (
        <>
          <div className="tabs" role="tablist" aria-label={camera[lang]} onKeyDown={roam}>
            {(["time", "odd", "around", "trust"] as const).map((k) => (
              <button key={k} role="tab" id={`tab-${k}`} aria-selected={k === tab} tabIndex={k === tab ? 0 : -1} aria-controls="tab-body" onClick={() => setTab(k)}>
                {t.tabs[k]}{k === "odd" && unusual.length > 0 && <i>{unusual.length}</i>}
              </button>
            ))}
          </div>
          <div id="tab-body" role="tabpanel" aria-labelledby={`tab-${tab}`} className="tab">
            {tab === "time" && <Windows t={t} indexes={[index]} ask={ask} onAsk={choose} shown={marked} onShow={setSpan} />}
            {tab === "odd" && (unusual.length ? (
              <ul className="rows">
                {unusual.map((o) => (
                  <li key={`${o.day}-${o.hour}`}>
                    <button onClick={() => onCell(index, o.day, o.hour)}>
                      <b>{t.days[o.day]} {hourSpan(o.hour)}</b><span className="two"><i>{o.seen.toFixed(1)}</i>{t.others} {o.usual.toFixed(1)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="soft">{t.noOdd}</p>)}
            {tab === "around" && (
              <>
                <ul className="rows">
                  {near(index).map((n) => (
                    <li key={n.index}><button onClick={() => onPick(n.index)}><b>{cameras[n.index][lang]}</b><span>{n.away < 950 ? `${Math.round(n.away / 50) * 50} ${t.metres}` : `${(n.away / 1000).toFixed(1)} ${t.km}`}</span></button></li>
                  ))}
                </ul>
                {own.reports && <p className="soft">{t.reports(own.reports)}</p>}
              </>
            )}
            {tab === "trust" && (
              <dl className="facts">
                <div><dt>{t.usable}</dt><dd>{state.used} / {state.sent}</dd></div>
                <div><dt>{t.hoursSeen}</dt><dd>{state.hours} / {state.all}</dd></div>
                <div><dt>{t.stuck}</dt><dd>{state.stuck}</dd></div>
                <div><dt>{t.error}</dt><dd>±{errorAt(usual)[1].toFixed(1)} {t.unit}</dd></div>
                <p className="soft">{t.missed(errorAt(usual)[2].toFixed(1))} {usual < 5 ? t.fewHere : usual < 10 ? t.someHere : t.manyHere}</p>
              </dl>
            )}
          </div>
        </>
      )}
      <p className="on-paper">{t.paper} {link()}</p>
      {(versus !== null || !pair) && (
        <button className={choosing ? "wide-button on" : "wide-button"} onClick={() => onVersus(versus === null && !choosing)}>
          <Icon name="compare" />{versus !== null ? t.swap : choosing ? t.versusHint : t.versus}
        </button>
      )}
    </section>
  );
}

