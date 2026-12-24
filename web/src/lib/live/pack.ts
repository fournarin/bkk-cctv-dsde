import { Color, ShapeUtils, Vector2 } from "three";

/** Longitude, latitude to metres east (x) and south (z) of the middle of the map. */
const ORIGIN = [100.532, 13.757];
const METRES = [111320 * Math.cos((ORIGIN[1] * Math.PI) / 180), 110600];
export const ground = (lon: number, lat: number): [number, number] => [
  (lon - ORIGIN[0]) * METRES[0],
  -(lat - ORIGIN[1]) * METRES[1],
];

export type Named = [string, string, number, number];
export type Pack = {
  unit: number;
  corner: Int16Array;
  water: Int16Array;
  waterFaces: Uint32Array;
  park: Int16Array;
  parkFaces: Uint32Array;
  road: Int16Array;
  size: Uint8Array;
  height: Uint8Array;
  roadSize: Uint8Array;
  roadWidth: Uint8Array;
  rail: Int16Array;
  railSize: Uint8Array;
  railLine: Uint8Array;
  railColours: string[];
  /** Thai name, English name, x, z. */
  stations: Named[];
  roads: Named[];
};

const VIEWS = { i2: Int16Array, u4: Uint32Array, u1: Uint8Array };

export async function loadPack(folder: string): Promise<Pack> {
  const [index, blob] = await Promise.all([
    fetch(`${folder}/city.json`).then((r) => r.json()),
    fetch(`${folder}/city.bin`).then((r) => {
      if (!r.ok) throw new Error(`city.bin ${r.status}`);
      return r.arrayBuffer();
    }),
  ]);
  const pack: Record<string, unknown> = { unit: index.unit, railColours: index.railColours, stations: index.stations, roads: index.roads };
  for (const [name, part] of Object.entries(index.parts as Record<string, { at: number; count: number; type: keyof typeof VIEWS }>)) {
    pack[name] = new VIEWS[part.type](blob, part.at, part.count);
  }
  return pack as Pack;
}

const breathe = () => new Promise<void>((done) => setTimeout(done));

/** A square of the city: its buildings, most important first, so that drawing fewer drops the least important. */
export type Tile = {
  x: number; z: number; reach: number; tallest: number; buildings: number;
  edge: Int16Array; edgeTall: Uint8Array; roof: Int16Array; roofTall: Uint8Array; faces: Uint32Array;
  /** How many walls and roof corners the first so many buildings take. */
  wallsUpTo: Uint32Array; facesUpTo: Uint32Array;
};
const TILE = 2000;

/** Walls as one instance per edge and roofs as triangles, by tile, so that only what is in view is drawn. */
export async function raise(pack: Pack, most: number): Promise<Tile[]> {
  const buildings = Math.min(most, pack.size.length);
  const home = new Uint32Array(buildings);
  const starts = new Uint32Array(buildings);
  const groups = new Map<number, { buildings: number; corners: number }>();
  for (let b = 0, start = 0; b < buildings; start += pack.size[b++]) {
    const [col, row] = [0, 1].map((k) => Math.floor((pack.corner[start * 2 + k] * pack.unit) / TILE) + 512);
    home[b] = col * 1024 + row;
    starts[b] = start;
    const group = groups.get(home[b]) ?? { buildings: 0, corners: 0 };
    group.buildings++;
    group.corners += pack.size[b];
    groups.set(home[b], group);
  }
  const tiles = new Map<number, Tile & { corner: number; face: number }>();
  for (const [key, { buildings, corners }] of groups) {
    const [col, row] = [Math.floor(key / 1024) - 512, (key % 1024) - 512];
    tiles.set(key, {
      x: (col + 0.5) * TILE, z: -(row + 0.5) * TILE, reach: TILE * 0.75, tallest: 0, buildings: 0, corner: 0, face: 0,
      edge: new Int16Array(corners * 4), edgeTall: new Uint8Array(corners * 2), roof: new Int16Array(corners * 2), roofTall: new Uint8Array(corners * 2),
      faces: new Uint32Array(corners * 3), wallsUpTo: new Uint32Array(buildings + 1), facesUpTo: new Uint32Array(buildings + 1),
    });
  }
  for (let b = 0; b < buildings; b++) {
    const n = pack.size[b];
    const seed = (b * 97 + pack.corner[starts[b] * 2]) & 255;
    const tile = tiles.get(home[b])!;
    const { edge, edgeTall, roof, roofTall, faces, corner: start } = tile;
    roof.set(pack.corner.subarray(starts[b] * 2, (starts[b] + n) * 2), start * 2);
    for (let i = 0; i < n; i++) {
      const from = start + i;
      const to = start + ((i + 1) % n);
      edge[from * 4] = roof[from * 2];
      edge[from * 4 + 1] = roof[from * 2 + 1];
      edge[from * 4 + 2] = roof[to * 2];
      edge[from * 4 + 3] = roof[to * 2 + 1];
      edgeTall[from * 2] = roofTall[from * 2] = pack.height[b];
      edgeTall[from * 2 + 1] = roofTall[from * 2 + 1] = seed;
    }
    if (n === 3 || (n === 4 && convex(roof, start))) {
      for (let i = 1; i < n - 1; i++) {
        faces[tile.face++] = start;
        faces[tile.face++] = start + i;
        faces[tile.face++] = start + i + 1;
      }
    } else {
      const outline = Array.from({ length: n }, (_, i) => new Vector2(roof[(start + i) * 2], roof[(start + i) * 2 + 1]));
      for (const triangle of ShapeUtils.triangulateShape(outline, [])) {
        for (const i of triangle) faces[tile.face++] = start + i;
      }
    }
    tile.corner += n;
    tile.tallest = Math.max(tile.tallest, pack.height[b] * 2);
    tile.wallsUpTo[++tile.buildings] = tile.corner;
    tile.facesUpTo[tile.buildings] = tile.face;
    // Lets the page draw and answer while the city is being put together.
    if (b % 6000 === 5999) await breathe();
  }
  return [...tiles.values()].map((tile) => ({ ...tile, faces: tile.faces.subarray(0, tile.face) }));
}

function convex(points: Int16Array, start: number) {
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [i, (i + 1) % 4, (i + 2) % 4].map((k) => (start + k) * 2);
    const turn = (points[b] - points[a]) * (points[c + 1] - points[b + 1]) - (points[b + 1] - points[a + 1]) * (points[c] - points[b]);
    if (turn < 0) return false;
  }
  return true;
}

/** Roads as ribbons. Each point remembers the two cameras nearest to it and how close they are. */
export function pave(pack: Pack, cameras: [number, number][]) {
  const points = pack.road.length / 2;
  const spot = new Float32Array(points * 2 * 4); // x, z, metres along, side
  const turn = new Float32Array(points * 2 * 3); // sideways direction, half width
  const near = new Float32Array(points * 2 * 4); // camera, closeness, camera, closeness
  const faces: number[] = [];
  let p = 0;
  for (let r = 0; r < pack.roadSize.length; r++) {
    const n = pack.roadSize[r];
    let along = (r * 137) % 1000;
    for (let i = 0; i < n; i++) {
      const [x, z] = place(pack, p + i);
      const [ax, az] = place(pack, p + Math.max(0, i - 1));
      const [bx, bz] = place(pack, p + Math.min(n - 1, i + 1));
      const long = Math.hypot(bx - ax, bz - az) || 1;
      if (i) along += Math.hypot(x - ax, z - az);
      let [first, second] = [-1, -1];
      let [d1, d2] = [Infinity, Infinity];
      cameras.forEach(([cx, cz], c) => {
        const d = Math.hypot(cx - x, cz - z);
        if (d < d1) [second, d2, first, d1] = [first, d1, c, d];
        else if (d < d2) [second, d2] = [c, d];
      });
      for (let s = 0; s < 2; s++) {
        const v = (p + i) * 2 + s;
        spot.set([x, z, along, s ? 1 : -1], v * 4);
        turn.set([-(bz - az) / long, (bx - ax) / long, pack.roadWidth[r] / 2], v * 3);
        near.set([first, close(d1), second, close(d2)], v * 4);
      }
      if (i) {
        const v = (p + i) * 2;
        faces.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
    }
    p += n;
  }
  return { spot, turn, near, faces: new Uint32Array(faces) };
}

/** City rail lines as ribbons on their viaducts. */
export function lay(pack: Pack) {
  const points = pack.rail.length / 2;
  const spot = new Float32Array(points * 2 * 3); // x, z, side
  const turn = new Float32Array(points * 2 * 2);
  const colour = new Float32Array(points * 2 * 3);
  const faces: number[] = [];
  const at = (i: number) => [pack.rail[i * 2] * pack.unit, -pack.rail[i * 2 + 1] * pack.unit];
  let p = 0;
  for (let r = 0; r < pack.railSize.length; r++) {
    const n = pack.railSize[r];
    const c = new Color(pack.railColours[pack.railLine[r]]);
    for (let i = 0; i < n; i++) {
      const [x, z] = at(p + i);
      const [ax, az] = at(p + Math.max(0, i - 1));
      const [bx, bz] = at(p + Math.min(n - 1, i + 1));
      const long = Math.hypot(bx - ax, bz - az) || 1;
      for (let s = 0; s < 2; s++) {
        const v = (p + i) * 2 + s;
        spot.set([x, z, s ? 1 : -1], v * 3);
        turn.set([-(bz - az) / long, (bx - ax) / long], v * 2);
        colour.set([c.r, c.g, c.b], v * 3);
      }
      if (i) {
        const v = (p + i) * 2;
        faces.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
    }
    p += n;
  }
  return { spot, turn, colour, faces: new Uint32Array(faces) };
}

const place = (pack: Pack, i: number) => [pack.road[i * 2] * pack.unit, -pack.road[i * 2 + 1] * pack.unit];

/** 1 at a camera, 0 from 600 m away: nothing is said about roads that no camera sees. */
function close(distance: number) {
  const x = Math.max(0, 1 - distance / 600);
  return x * x * (3 - 2 * x);
}
