import { useSyncExternalStore } from "react";
import type { Lang } from "./copy";

let chosen: Lang | null = null;
const listeners = new Set<() => void>();

function read(): Lang {
  if (chosen) return chosen;
  let asked = new URLSearchParams(window.location.search).get("lang");
  try {
    asked ??= localStorage.getItem("lang");
  } catch {} // Storage can be blocked; Thai is the default then.
  return asked === "en" ? "en" : "th";
}

export function choose(lang: Lang) {
  chosen = lang;
  listeners.forEach((f) => f());
  try {
    localStorage.setItem("lang", lang);
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    window.history.replaceState(window.history.state, "", url);
  } catch {} // The page still switches where the address or storage is locked, such as inside a frame.
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useLang = () => useSyncExternalStore(subscribe, read, () => "th" as Lang);
