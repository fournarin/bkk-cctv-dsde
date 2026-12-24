import { useEffect, useRef } from "react";
import { TEAM, type Copy } from "@/lib/copy";
import { Icon } from "./Icon";

export function About({ t, onClose }: { t: Copy; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const page = box.current!;
    page.showModal();
    // Back closes these notes, not the page behind them.
    try {
      if (!history.state?.notes) history.pushState({ ...history.state, notes: true }, "", location.href);
    } catch {
      return;
    }
    const leave = () => page.close();
    addEventListener("popstate", leave);
    return () => removeEventListener("popstate", leave);
  }, []);
  return (
    <dialog ref={box} className="about" aria-labelledby="about-title" onClose={() => {
      if (history.state?.notes) history.back();
      onClose();
    }} onClick={(e) => e.target === box.current && box.current.close()}>
      <div>
        <header>
          <h2 id="about-title">{t.about}</h2>
          <button className="round" onClick={() => box.current?.close()} aria-label={t.close}><Icon name="close" /></button>
        </header>
        {t.notes.map(([title, body]) => (
          <section key={title}><h3>{title}</h3><p>{body}</p></section>
        ))}
        <footer>
          <p>{t.credit}</p>
          <p>{TEAM}</p>
          <p><a href="https://github.com/fournarin/bkk-cctv-dsde">{t.code}</a><a href="https://github.com/E3-Embed/bkk-cctv-dsde">{t.source}</a></p>
        </footer>
      </div>
    </dialog>
  );
}
