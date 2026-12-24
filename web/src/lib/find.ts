import { cameras } from "./day";
import { ownOf } from "./week";

const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" };
/**
 * Brings the many ways to write one road to the same letters: with or without spaces and "road", Rama 9 or Rama IX,
 * and the English spellings that differ only in how a Thai sound was put down (Sathorn, Sathon; Ladprao, Lat Phrao).
 */
export const plain = (s: string) =>
  s.toLowerCase()
    .replace(/\brama\s+([ivx]+)\b/g, (_, n) => `rama${ROMAN[n] ?? n}`)
    .replace(/\b(road|rd|intersection|junction)\b/g, "")
    .replace(/[\s.\-ฯ]/g, "").replace(/ถนน/g, "").replace(/พระรามที่/g, "พระราม")
    .replace(/v/g, "w").replace(/([bcdgkpt])h/g, "$1").replace(/b/g, "p").replace(/d/g, "t").replace(/g/g, "k")
    .replace(/r(?=[bcdfghjklmnpqrstwxz])/g, "").replace(/r$/, "").replace(/([a-z])\1+/g, "$1");

const names = cameras.map((c) => [plain(c.th), plain(c.en), String(c.id)]);
const roads = cameras.map((_, i) => (ownOf(i).road?.slice(0, 2) as string[] | undefined)?.map(plain) ?? []);

/** How well a place answers a search: 0 begins with it, 1 has it in the name, 2 stands on that road, Infinity not at all. */
export function match(index: number, word: string) {
  if (!word) return 0;
  if (names[index].some((n) => n.startsWith(word))) return 0;
  if (names[index].some((n) => n.includes(word))) return 1;
  return roads[index].some((r) => r.includes(word)) ? 2 : Infinity;
}
