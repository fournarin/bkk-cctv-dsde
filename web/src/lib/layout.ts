import { wall, type Group } from "./day";

export type Rect = { slot: number; x: number; y: number; w: number; h: number };
export type Block = { group: Group; x: number; y: number; w: number };
export type Layout = { rects: Rect[]; blocks: Block[]; height: number; cell: number };

/** The same condition switches the stylesheet, so keep the two together. */
export const STACKED = "(max-width: 899px), (max-height: 520px)";

const RATIO = 144 / 176;
// Tiles may leave the camera's own shape a little to fill the wall; the painter trims the rest.
const [FLATTEST, TALLEST] = [0.76, 0.93];
const LABEL = 58;

export function layout(width: number, height: number): Layout {
  return window.matchMedia(STACKED).matches ? stacked(width) : sideBySide(width, height);
}

/** Groups next to each other, filled column by column; the leftover pictures form a short last row. */
function sideBySide(width: number, height: number): Layout {
  const space = width * 0.03;
  let best = { score: 0, rows: 0, w: 0, h: 0, columns: 0 };
  for (let rows = 4; rows <= 12; rows++) {
    const columns = wall.reduce((n, g) => n + Math.ceil(g.members.length / rows), 0);
    let w = (width - space * (wall.length - 1)) / columns;
    const h = Math.min((height - LABEL) / rows, w * TALLEST);
    w = Math.min(w, h / FLATTEST);
    // A last row with one or two pictures looks like something is missing.
    const lonely = wall.filter((g) => [1, 2].includes(g.members.length % Math.ceil(g.members.length / rows))).length;
    const score = w * h * 0.8 ** lonely;
    if (score > best.score) best = { score, rows, w, h, columns };
  }
  const { rows, w, h, columns } = best;
  const between = (width - columns * w) / (wall.length - 1);
  const rects: Rect[] = [];
  const blocks: Block[] = [];
  let x = 0;
  for (const { group, members } of wall) {
    const n = Math.ceil(members.length / rows);
    blocks.push({ group, x, y: 0, w: n * w });
    const tall = members.length % n || n;
    const deep = Math.ceil(members.length / n);
    members.forEach(({ slot }, i) => {
      const past = i - tall * deep;
      const column = past < 0 ? Math.floor(i / deep) : tall + Math.floor(past / (deep - 1));
      const row = past < 0 ? i % deep : past % (deep - 1);
      rects.push({ slot, x: x + column * w, y: LABEL + row * h, w, h });
    });
    x += n * w + between;
  }
  return { rects, blocks, height: LABEL + rows * h, cell: w };
}

/** Groups under each other, filled row by row. */
function stacked(width: number): Layout {
  const target = width < 720 ? 42 : 74;
  const start = Math.max(8, Math.round(width / target));
  const orphans = (n: number) => wall.filter((g) => g.members.length % n === 1).length;
  const columns = [start, start - 1, start + 1].sort((a, b) => orphans(a) - orphans(b))[0];
  const w = width / columns;
  const h = w * RATIO;
  const rects: Rect[] = [];
  const blocks: Block[] = [];
  let y = 0;
  for (const { group, members } of wall) {
    blocks.push({ group, x: 0, y, w: width });
    y += 34;
    members.forEach(({ slot }, i) =>
      rects.push({ slot, x: (i % columns) * w, y: y + Math.floor(i / columns) * h, w, h }),
    );
    y += Math.ceil(members.length / columns) * h + 14;
  }
  return { rects, blocks, height: y, cell: w };
}
