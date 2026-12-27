import './worldmap.css';
import { civById, CivId, makesIn } from '../sim/civs';
import { levelById, offers } from '../sim/levels';
import { priceOf, quotaOf } from '../sim/market';
import { reopensIn, routeClosed } from '../sim/fleet';
import { nextLand } from '../sim/voyages';
import { PartnerId, partnerById } from '../sim/partners';
import { HELD_TRIBUTE, HILLFORTS, HillfortId, canPact, canStorm, hillfortsOf, pact, readyMen, storm, stormChance } from '../sim/hillforts';
import { inStore } from '../sim/voyages';
import { hasSlavery } from '../sim/slavery';
import { IMPORT_MARKUP, LIMIT_MAX, LIMIT_STEP, costOf, left, openRoute, partnersOf, setTrade, townStock } from '../sim/trade';
import { GOODS, GameState, Good, Kind, LevelId, PRICES, TICKS_PER_MONTH } from '../sim/types';
import { dealLines } from './labour';
import { ITALY_HILLS, ITALY_LAND, ITALY_RIVERS } from './italyMap';
import { S, placeText, textOf } from './strings';

export interface WorldOptions {
  state: GameState;
  tab?: 'map' | 'goods';
  /** Opened from a fort: the first hill town is picked. */
  hillforts?: boolean;
  /** Levels to choose between for the next town: the map then offers a start in place of trade. */
  choose?: LevelId[];
  onChoose?(level: LevelId): void;
  /** Something was bought or set: the money and the town's cards may have changed. */
  onChange?(): void;
}

export type Region = 'lusitania' | 'north' | 'italia' | 'west';
/** Which map a level's world map draws. */
export const regionOf = (id: LevelId): Region => levelById(id).region ?? (levelById(id).civ === 'norse' ? 'north' : levelById(id).civ === 'italia' ? 'italia' : 'lusitania');
/** The north of Europe spans lon -10 to 20 and lat 52 to 62; Lusitania never rises above lat 42, so the latitude says which map a point is on. */
const NORTH_FROM = 50;
/** Italy spans lon 4 to 19 and lat 36 to 46.4; Lusitania never reaches east of lon -4, so the longitude says a point is on Italy's map. */
const ITALY_FROM = 3;
/** The western ocean, lon -70 to -5 and lat 46 to 72: a point west of -11 up there is on it. */
const WEST_OF = -11;
/** Longitude and latitude to map units, on whichever of the four maps the point belongs to. */
const atWest = (lon: number, lat: number): [number, number] => [(lon + 70) * 1.7, (72 - lat) * 5.4];
export const at = (lon: number, lat: number): [number, number] =>
  lat > 46 && lon < WEST_OF ? atWest(lon, lat) : lat > NORTH_FROM ? [(lon + 10) * 3.7, (62 - lat) * 14] : lon > ITALY_FROM ? [(lon - 4) * 7.2, (46.4 - lat) * 13.8] : [(lon + 9.9) * 19.5, (41.6 - lat) * 25];
const path = (points: [number, number][], close = false): string => `M${points.map((p) => at(...p).map((v) => v.toFixed(1)).join(' ')).join('L')}${close ? 'Z' : ''}`;

const COAST: [number, number][] = [
  [-8.8, 41.6], [-8.87, 41.3], [-8.67, 41.15], [-8.65, 40.9], [-8.75, 40.64], [-8.88, 40.15], [-9.07, 39.6], [-9.38, 39.36], [-9.42, 39.0], [-9.5, 38.78], [-9.35, 38.69], [-9.1, 38.71], [-8.95, 38.95], [-8.84, 38.82],
  [-9.04, 38.65], [-9.25, 38.66], [-9.2, 38.42], [-8.9, 38.5], [-8.76, 38.4], [-8.88, 38.0], [-8.8, 37.6], [-8.99, 37.02], [-8.6, 37.11], [-8.2, 37.08], [-7.9, 36.97], [-7.4, 37.18], [-6.95, 37.2], [-6.45, 36.86],
  [-6.4, 36.62], [-6.28, 36.52], [-6.05, 36.19], [-5.6, 36.01], [-5.36, 36.14], [-5.15, 36.42], [-4.7, 36.5], [-4.2, 36.72], [-4.2, 41.6],
];
/** The land of the North, as outlines in longitude and latitude: Norway and Sweden, Jutland and the Danish isles, the continent, Britain and Ireland. */
const NORTH_LAND: [number, number][][] = [
  [[4.5, 62], [5, 61], [5.3, 60], [5.2, 59], [6, 58.3], [7, 58], [8.6, 58.2], [10.2, 58.9], [10.6, 59.3], [10.4, 59.9], [11.2, 58.9], [11.8, 58], [12.7, 56.5], [12.9, 55.6], [14.3, 55.5], [14.8, 56.2], [16.2, 56.2], [16.6, 57.6], [17.2, 58.6], [18.3, 59.5], [19.2, 60.4], [20, 60.5], [20, 62]],
  [[4, 52], [4.7, 52.9], [6, 53.5], [8, 53.6], [8.7, 53.9], [8.6, 54.4], [8.1, 54.9], [8.1, 56], [8.2, 57.1], [9.4, 57.7], [10.6, 57.7], [10.5, 56.5], [10.3, 55.6], [10.9, 54.9], [11.2, 54.3], [12.5, 54.4], [14, 54], [16, 54.2], [18, 54.8], [20, 54.6], [20, 52]],
  [[11.1, 55.8], [12.5, 55.9], [12.6, 55.1], [11.8, 55], [11.1, 55.4]],
  [[-5.5, 52], [-4.5, 53.3], [-3.1, 53.6], [-3, 54.7], [-5, 54.8], [-5.3, 55.8], [-6, 56.5], [-5.8, 57.8], [-4.2, 58.6], [-3, 58.6], [-2, 57.6], [-1.9, 56.6], [-2.8, 56], [-2.2, 55.9], [-1.6, 55.5], [-1.2, 54.6], [-0.2, 54.3], [0.1, 53.6], [0.3, 53.1], [1.7, 52.7], [1.7, 52]],
  [[-10, 52], [-6.3, 52], [-6, 53.4], [-5.5, 54.5], [-6, 55.2], [-7.4, 55.3], [-8.6, 54.8], [-10, 54.2]],
];
/** Greenland, Iceland, the Faroes, the coast of the far shore and the edge of Europe, west to east. */
const WEST_LAND: [number, number][][] = [
  [[-52, 72], [-55, 70], [-54, 66], [-51, 63], [-46, 60], [-43, 60.2], [-41, 63], [-34, 66], [-27, 68.5], [-22, 70], [-21, 72]],
  [[-24, 65.5], [-22, 66.4], [-18, 66.2], [-14.5, 66], [-13.8, 65], [-18, 63.5], [-21, 63.8], [-22.7, 63.9], [-22, 64.8]],
  [[-12.5, 62.3], [-11.6, 62.3], [-11.8, 61.5]],
  [[-69, 72], [-68, 68], [-62, 66.5], [-65, 63], [-70, 62], [-70, 72]],
  [[-70, 60], [-64, 60], [-61, 56], [-56, 53.5], [-56.5, 52], [-60, 50], [-66, 50], [-70, 48]],
  [[-59, 47.6], [-55.8, 51.6], [-53, 49], [-53.5, 46.8]],
  [[-11.2, 72], [-5, 72], [-5, 46], [-10, 52], [-11.2, 56]],
];
const RIVERS: [number, number][][] = [
  [[-8.67, 41.15], [-8.1, 41.08], [-7.4, 41.16], [-6.9, 41.03], [-6.25, 41.48], [-5.3, 41.5], [-4.2, 41.58]],
  [[-8.88, 40.15], [-8.42, 40.21], [-7.9, 40.38], [-7.45, 40.55]],
  [[-9.1, 38.71], [-8.95, 38.95], [-8.68, 39.23], [-8.2, 39.46], [-7.55, 39.66], [-6.9, 39.66], [-6.1, 39.8], [-5.2, 39.89], [-4.2, 39.88]],
  [[-7.4, 37.18], [-7.47, 37.5], [-7.66, 37.64], [-7.48, 37.9], [-7.25, 38.2], [-7.06, 38.65], [-6.97, 38.88], [-6.35, 38.92], [-5.6, 39.0], [-5.0, 39.15], [-4.2, 39.08]],
  [[-6.38, 36.8], [-6.05, 37.2], [-5.96, 37.42], [-5.5, 37.7], [-4.78, 37.88], [-4.2, 38.02]],
];
const HILLS: [number, number][] = [[-7.75, 40.45], [-7.45, 40.52], [-7.3, 40.28], [-7.1, 40.42], [-8.1, 39.95], [-6.2, 39.35], [-5.8, 39.45], [-6.0, 38.15], [-5.45, 38.28], [-4.9, 38.45], [-4.8, 39.45], [-4.45, 39.35], [-8.55, 37.33], [-8.15, 37.35]];

/** Towns beyond the map are drawn as an arrow on its edge, pointing the way to them. Ostia lies far to the east, over the sea; so does Aldeigja, beyond the Baltic. */
export const OFF_MAP: Partial<Record<PartnerId, true>> = { ostia: true, aldeigja_p: true };

export const TOWNS: Record<PartnerId, [number, number]> = {
  // the North
  kaupang_p: [10.3, 59.1],
  ribe_p: [8.6, 55.3],
  hedeby_p: [9.5, 54.5],
  birka_p: [17.5, 59.3],
  dyflin_p: [-6.2, 53.35],
  aldeigja_p: [19, 60.2],
  // the western ocean
  foroyar: [-12, 62],
  island: [-21.5, 64.3],
  graenland: [-45.5, 61.2],
  helluland: [-64, 66],
  markland: [-60, 54],
  vinland: [-55.5, 51.5],
  // al-Andalus, on the map of Lusitania
  scallabis: [-8.68, 39.23],
  conimbriga: [-8.49, 40.1],
  ebora: [-7.91, 38.57],
  myrtilis: [-7.66, 37.64],
  corduba: [-4.78, 37.88],
  olisipo: [-9.14, 38.72],
  gades: [-6.28, 36.52],
  portuscale: [-8.62, 41.15],
  hispalis: [-5.99, 37.39],
  ostia: [-4.5, 36.3],
  ishbiliya: [-5.99, 37.39],
  ushbuna: [-9.14, 38.72],
  qadis: [-6.28, 36.52],
  qurtuba: [-4.78, 37.88],
  // Italy
  praeneste: [13.7, 42.3],
  cumae: [13.5, 40.5],
  brundisium: [18.4, 40.9],
  ariminum: [12.57, 44.06],
  massilia: [5.37, 43.3],
  carthago: [10.32, 36.85],
};

/** The western lands seen from the North's map: off its west edge. */
const FAR_WEST: Partial<Record<PartnerId, [number, number]>> = { foroyar: [-8.5, 61.4], island: [-9.3, 61], graenland: [-9.3, 59.3], helluland: [-9.3, 57.6], markland: [-9.3, 55.9], vinland: [-9.3, 54.2] };
/** The towns of the North and the Irish sea seen from the western ocean's map: off its east edge. */
const FAR_EAST: Partial<Record<PartnerId, [number, number]>> = { dyflin_p: [-12, 53.5], kaupang_p: [-12, 59], birka_p: [-12, 63] };

/** Where a town's pin goes on a map of this region, and whether it lies beyond its edge. */
export function townSpot(id: PartnerId, region: Region): { at: [number, number]; edge?: true } {
  const far = region === 'north' ? FAR_WEST[id] : region === 'west' ? FAR_EAST[id] : undefined;
  if (far) return { at: far, edge: true };
  return { at: TOWNS[id], ...(OFF_MAP[id] ? { edge: true as const } : {}) };
}

/** Up the Anas from the sea off its mouth, past the capes to the south coast. */
const UP_THE_ANAS: [number, number][] = [[-6.9, 36.75], [-7.4, 37.05], [-7.4, 37.18], [-7.47, 37.5], [-7.66, 37.64], [-7.48, 37.9], [-7.25, 38.2], [-7.06, 38.65], [-6.97, 38.88]];
/** From the sea off Ostia, the east edge, round the strait and along the south coast. */
const FROM_OSTIA: [number, number][] = [[-4.5, 36.3], [-5.4, 35.95], [-6.0, 36.08], [-6.5, 36.4]];

/** Round the southern capes and up the west coast to the mouth of the Tagus. */
const FROM_GADES: [number, number][] = [[-6.28, 36.52], [-6.9, 36.75], [-7.9, 36.6], [-9.2, 36.75], [-9.3, 37.8], [-9.7, 38.55], [-9.35, 38.68], [-9.1, 38.71]];
const UP_THE_TAGUS: [number, number][] = [[-8.95, 38.95], [-8.68, 39.23], [-8.2, 39.46], [-7.55, 39.64], [-7.15, 39.56]];
/** The Fjord, on the west coast of Norway. */
const SITES_FJORD: [number, number] = [5.9, 60.5];
/** The way each town's ships take, ending at the player's town. */
const SEAWAYS: Partial<Record<LevelId, Partial<Record<PartnerId, [number, number][]>>>> = {
  valley: { olisipo: [[-9.14, 38.72], ...UP_THE_TAGUS], gades: [...FROM_GADES, ...UP_THE_TAGUS] },
  mirobriga: { olisipo: [[-9.14, 38.72], [-9.4, 38.45], [-9.2, 38.1]], gades: [...FROM_GADES.slice(0, 5), [-9.3, 38.1]] },
  balsa: { olisipo: [[-9.14, 38.72], [-9.45, 38.3], [-9.3, 37.0], [-8.5, 36.9]], gades: [[-6.28, 36.52], [-6.9, 36.75], [-7.65, 36.85]] },
  aeminium: { olisipo: [[-9.14, 38.72], [-9.5, 39.3], [-9.25, 40.0], [-8.88, 40.15]], portuscale: [[-8.62, 41.15], [-9.0, 40.6], [-8.88, 40.15]] },
  bracara: { portuscale: [[-8.62, 41.15], [-8.85, 41.3], [-8.79, 41.53]] },
  emerita: { gades: [[-6.28, 36.52], ...UP_THE_ANAS], ostia: [...FROM_OSTIA, ...UP_THE_ANAS], olisipo: [[-9.14, 38.72], [-9.4, 38.0], [-9.2, 37.1], [-8.6, 36.8], ...UP_THE_ANAS] },
  fjord: {
    ribe_p: [[8.6, 55.3], [7.4, 56.5], [5.3, 58.8], [4.6, 60.2], SITES_FJORD],
    hedeby_p: [[9.5, 54.5], [10.4, 54.9], [10.7, 55.8], [11.0, 57.0], [10.5, 58.2], [8.0, 58.7], [5.8, 58.9], [4.7, 60.0], SITES_FJORD],
  },
  tagus: { ushbuna: [[-9.14, 38.72]], ishbiliya: [[-5.99, 37.39], [-6.28, 36.52], ...FROM_GADES.slice(1)], qadis: FROM_GADES },
  qabtil: { qadis: [[-6.28, 36.52], [-6.2, 36.9]], ishbiliya: [[-5.99, 37.39]], ushbuna: [[-9.14, 38.72], [-9.4, 38.0], [-9.2, 37.1], [-8.6, 36.8], [-7.4, 36.75], [-6.5, 36.85]] },
  estuary: { gades: FROM_GADES, portuscale: [[-8.62, 41.15], [-9.1, 40.9], [-9.35, 40.1], [-9.7, 39.2], [-9.65, 38.75], [-9.35, 38.68], [-9.1, 38.71]] },
};
export const SITES: Record<LevelId, [number, number]> = {
  valley: [-6.85, 39.4],
  estuary: [-8.51, 38.37],
  plain: [-7.85, 38.08],
  mountain: [-7.55, 40.3],
  mirobriga: [-8.69, 38.02],
  balsa: [-7.64, 37.15],
  vipasca: [-8.16, 37.88],
  aeminium: [-8.2, 40.42],
  bracara: [-8.2, 41.38],
  emerita: [-6.34, 38.92],
  fjord: SITES_FJORD,
  ribe: [8.55, 55.35],
  kaupang: [10.25, 59.0],
  hedeby: [9.55, 54.5],
  birka: [17.55, 59.35],
  dyflin: [-6.25, 53.35],
  jorvik: [-1.08, 53.96],
  tagus: [-9.45, 38.78],
  qabtil: [-6.1, 37.15],
  brattahlid: [-45.5, 61.15],
  // Italia. Sites are spread a little further apart than the towns were, so that names of one rung can be read together.
  palatium: [12.5, 41.88],
  tusculum: [12.95, 41.55],
  veii: [12.1, 42.15],
  capua: [14.2, 41.05],
  bovianum: [14.5, 41.7],
  tarentum: [16.9, 40.5],
  syracusae: [15.29, 37.07],
  canusium: [16.07, 41.22],
  aquileia: [13.37, 45.77],
  roma: [12.4, 41.95],
};

const SVG = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** Where a pin's name sits, as offsets from the pin, and how far a finger may land from it and still choose it. */
export interface LabelAt {
  anchor: 'start' | 'middle' | 'end';
  dx: number;
  dy: number;
}
export interface PinSpec {
  id: string;
  at: [number, number];
  name: string;
  /** Towns beyond the edge are drawn as an arrow, with the name to its left. */
  edge?: boolean;
}
export const MAP_W = 111;
export const MAP_H = 140;
/** Size of a letter and of a line of lettering, in map units. */
const CHAR_W = 2.55;
const LINE_H = 4.6;
/** How far from a pin a finger may land and still choose it, in screen pixels. */
export const FINGER_PX = 22;
const MARK = 3.4;

export interface Box { x0: number; y0: number; x1: number; y1: number }
const crosses = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The box a name takes up when hung from a pin in a given way. */
export function labelBox(at: [number, number], name: string, l: Pick<LabelAt, 'anchor' | 'dx' | 'dy'>, measured?: number): Box {
  const w = measured ?? name.length * CHAR_W;
  const x = at[0] + l.dx;
  const x0 = l.anchor === 'middle' ? x - w / 2 : l.anchor === 'start' ? x : x - w;
  // dy is the baseline: the letters stand above it
  return { x0, x1: x0 + w, y0: at[1] + l.dy - LINE_H * 0.8, y1: at[1] + l.dy + LINE_H * 0.25 };
}

/**
 * Hang each name where it crosses neither another name nor another pin's mark nor the edge of the map, trying
 * above, below, right and left in turn; the first pins placed get their pick. Names are as wide as the letters
 * estimate unless `widths` says what the browser measured.
 */
export function placeLabels(pins: PinSpec[], widths?: ReadonlyMap<string, number>): Map<string, LabelAt & { box: Box }> {
  const spots = pins.map((p) => at(...p.at));
  const marks: Box[] = spots.map(([x, y]) => ({ x0: x - MARK, y0: y - MARK, x1: x + MARK, y1: y + MARK }));
  const placed = new Map<string, LabelAt & { box: Box }>();
  const taken: Box[] = [];
  pins.forEach((p, i) => {
    const [x, y] = spots[i];
    const tries: Pick<LabelAt, 'anchor' | 'dx' | 'dy'>[] = p.edge
      ? [{ anchor: 'end', dx: -5, dy: 1.5 }, { anchor: 'end', dx: -5, dy: -5 }]
      : [
          { anchor: 'middle', dx: 0, dy: -4.6 },
          { anchor: 'middle', dx: 0, dy: 8.6 },
          { anchor: 'start', dx: 4.6, dy: 1.6 },
          { anchor: 'end', dx: -4.6, dy: 1.6 },
          { anchor: 'start', dx: 3.6, dy: -4.6 },
          { anchor: 'end', dx: -3.6, dy: -4.6 },
          { anchor: 'start', dx: 3.6, dy: 8.6 },
          { anchor: 'end', dx: -3.6, dy: 8.6 },
        ];
    let best: { l: (typeof tries)[number]; box: Box; bad: number } | null = null;
    for (const l of tries) {
      const box = labelBox([x, y], p.name, l, widths?.get(p.id));
      const inside = box.x0 >= 0 && box.x1 <= MAP_W && box.y0 >= 0 && box.y1 <= MAP_H;
      const bad = (inside ? 0 : 100) + taken.filter((b) => crosses(b, box)).length * 10 + marks.filter((m, j) => j !== i && crosses(m, box)).length * 10 + (crosses(marks[i], box) ? 5 : 0);
      if (!best || bad < best.bad) best = { l, box, bad };
      if (!bad) break;
    }
    taken.push(best!.box);
    placed.set(p.id, { ...best!.l, box: best!.box });
  });
  return placed;
}

/**
 * The pin a tap at (x, y) chooses: the nearest within `reach`, all in map units. Reaches overlap, so a finger always
 * finds a pin however close its neighbours stand, and the nearer one wins.
 */
export function pinAt(pins: PinSpec[], x: number, y: number, reach: number): string | null {
  let best: string | null = null;
  let far = reach;
  for (const p of pins) {
    const [px, py] = at(...p.at);
    const d = Math.hypot(px - x, py - y);
    if (d <= far) {
      far = d;
      best = p.id;
    }
  }
  return best;
}

/** A pin on the map: a mark and its name. Taps are resolved by the map as a whole (`pinAt`); the keyboard presses the pin itself. */
function pin(where: [number, number], name: string, cls: string, mark: SVGElement, choose: () => void, label: LabelAt): SVGGElement {
  const [x, y] = at(...where);
  const g = svg('g', { class: `pin ${cls}`, tabindex: 0, role: 'button', 'aria-label': name, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` });
  const text = svg('text', { y: label.dy, x: label.dx, 'text-anchor': label.anchor });
  text.textContent = name;
  g.append(svg('circle', { class: 'ring', r: 4 }), mark, text);
  g.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    choose();
  });
  return g;
}

/** Where the hillforts stand, the closest pairs drawn a little apart so each can be tapped. */
export const HILLS_AT: Record<HillfortId, [number, number]> = {
  saoRomao: [-7.92, 40.4], tintinolho: [-7.2, 40.37], chibanes: [-8.97, 38.35], bevipo: [-8.31, 38.07], cola: [-8.3, 37.53], garvao: [-8.54, 37.81],
  santaOlaia: [-8.85, 40.0], tavarede: [-8.86, 40.47], palheiros: [-6.57, 41.36], saoLourenco: [-8.6, 41.44], tamusia: [-6.2, 39.6], hornachuelos: [-6.07, 38.6],
};

/** The fort that would march: the one with the most soldiers at home that may go, else any, to say why none can. */
export function marchingFort(s: GameState, to: HillfortId): number | null {
  const forts = s.buildings.filter((b) => b.kind === 'fort').sort((a, b) => readyMen(s, b.id) - readyMen(s, a.id));
  return (forts.find((b) => !canStorm(s, b.id, to)) ?? forts[0])?.id ?? null;
}

/** Every pin the map of a town shows: its partners' towns, or the sites to choose between, and the town itself. */
export function pinsOf(s: GameState, choose?: LevelId[]): PinSpec[] {
  if (choose) return choose.map((id) => ({ id, at: SITES[id], name: textOf(levelById(id).civ).levels[id].name }));
  return [
    { id: 'mine', at: SITES[s.level], name: S.world.yourTown },
    ...partnersOf(s).map((p) => ({ id: p.id, ...townSpot(p.id, regionOf(s.level)), name: placeText(p.id).name })),
    ...hillfortsOf(s).map((id) => ({ id, at: HILLS_AT[id], name: S.hillforts.names[id].name })),
  ];
}

const dot = (): SVGElement => svg('circle', { class: 'mark', r: 2 });
/** Points east, off the edge of the map. */
const arrow = (): SVGElement => svg('path', { class: 'mark', d: 'M-3.4 -1.1H0.6V-3.2L4 0L0.6 3.2V1.1H-3.4Z' });
const westArrow = (): SVGElement => svg('path', { class: 'mark', d: 'M3.4 -1.1H-0.6V-3.2L-4 0L-0.6 3.2V1.1H3.4Z' });
const home = (): SVGElement => svg('path', { class: 'mark', d: 'M-2.6 2.4V-0.8L0-3.2L2.6-0.8V2.4Z' });

const fortMark = (): SVGElement => svg('path', { class: 'mark', d: 'M-3 2V-1.4L-1.8 -3L-0.6 -1.4H0.6L1.8 -3L3 -1.4V2Z' });
/** A flag over a hillfort that is an ally or held. */
const flag = (): SVGElement => svg('path', { class: 'flag', d: 'M0 -3V-9H5L3.6 -7.4L5 -5.8H0.8V-3Z' });

/** The country: sea, land, rivers and hills. */
function land(civ: CivId, region: Region): SVGSVGElement {
  const map = svg('svg', { viewBox: '0 0 111 140', class: 'country', role: 'group', 'aria-label': textOf(civ).mapLabel });
  map.append(svg('rect', { class: 'sea', width: 111, height: 140 }));
  if (region === 'italia') {
    for (const shore of ITALY_LAND) map.append(svg('path', { class: 'land', d: path(shore, true) }));
    for (const r of ITALY_RIVERS) map.append(svg('path', { class: 'river', d: path(r) }));
    for (const h of ITALY_HILLS) {
      const [x, y] = at(...h);
      map.append(svg('path', { class: 'hill', d: `M${x - 2.4} ${y + 1.4}L${x} ${y - 1.6}L${x + 2.4} ${y + 1.4}` }));
    }
    return map;
  }
  if (region === 'west') {
    // every corner on this map's own projection: its coasts run past the edges the other maps are told apart by
    for (const shore of WEST_LAND) map.append(svg('path', { class: 'land', d: `M${shore.map((p) => atWest(...p).map((v) => v.toFixed(1)).join(' ')).join('L')}Z` }));
    return map;
  }
  if (region === 'north') {
    for (const shore of NORTH_LAND) map.append(svg('path', { class: 'land', d: path(shore, true) }));
    return map;
  }
  map.append(svg('path', { class: 'land', d: path(COAST, true) }));
  for (const r of RIVERS) map.append(svg('path', { class: 'river', d: path(r) }));
  for (const h of HILLS) {
    const [x, y] = at(...h);
    map.append(svg('path', { class: 'hill', d: `M${x - 2.4} ${y + 1.4}L${x} ${y - 1.6}L${x + 2.4} ${y + 1.4}` }));
  }
  return map;
}

/** What the map says of a town's route: open, shut by a raid (open or never opened), or on offer. */
export function routeStanding(s: GameState, id: PartnerId): 'open' | 'shut' | 'offer' {
  if (routeClosed(s, id)) return 'shut';
  return s.routes.includes(id) ? 'open' : 'offer';
}

/** The world map: the trade routes and goods of a town, or the choice of where to found the next one. */
export function worldMap(o: WorldOptions): HTMLElement {
  const s = o.state;
  const root = el('div', 'world');
  let tab = o.tab ?? 'map';
  let town: PartnerId | null = partnersOf(s).find((p) => s.routes.includes(p.id))?.id ?? partnersOf(s)[0]?.id ?? null;
  let site: LevelId | null = o.choose?.[0] ?? null;
  // a hill town picked on the map takes the panel from the trading town
  let hill: HillfortId | null = o.hillforts ? (hillfortsOf(s)[0] ?? null) : null;

  const changed = (): void => {
    o.onChange?.();
    draw();
  };

  function map(): SVGSVGElement {
    const m = land(s.civ, regionOf(o.choose?.[0] ?? s.level));
    const from = at(...SITES[s.level]);
    const specs = pinsOf(s, o.choose);
    const labels = placeLabels(specs);
    const texts = new Map<string, SVGTextElement>();
    const chosen = new Map<string, () => void>();
    // one handler for every tap: reaches overlap and the nearest pin within a finger's width wins
    m.addEventListener('click', (e) => {
      const ctm = m.getScreenCTM();
      if (!ctm) return;
      const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
      const id = pinAt(specs.filter((p) => chosen.has(p.id)), point.x, point.y, FINGER_PX / ctm.a);
      if (id) chosen.get(id)?.();
    });
    const add = (id: string, where: [number, number], name: string, cls: string, mark: SVGElement, choose: () => void): void => {
      chosen.set(id, choose);
      const g = pin(where, name, cls, mark, choose, labels.get(id)!);
      texts.set(id, g.querySelector('text')!);
      m.append(g);
    };
    // The letters' width is only a guess until the browser has laid them out: once mounted, measure and hang the names again.
    const remeasure = (): void => {
      if (!m.isConnected) return;
      const widths = new Map<string, number>();
      for (const p of specs) {
        const w = texts.get(p.id)?.getBBox().width;
        if (w) widths.set(p.id, w);
      }
      for (const [id, l] of placeLabels(specs, widths)) {
        const text = texts.get(id);
        if (!text) continue;
        text.setAttribute('x', String(l.dx));
        text.setAttribute('y', String(l.dy));
        text.setAttribute('text-anchor', l.anchor);
      }
    };
    requestAnimationFrame(remeasure);
    if (o.choose) {
      for (const id of o.choose)
        add(id, SITES[id], textOf(levelById(id).civ).levels[id].name, `site${id === site ? ' picked' : ''}`, home(), () => {
          site = id;
          draw();
        });
      return m;
    }
    for (const p of partnersOf(s)) {
      const to = at(...townSpot(p.id, regionOf(s.level)).at);
      const bend = [(from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.12, (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.12];
      const way = SEAWAYS[s.level]?.[p.id];
      const d = way ? path([...way, SITES[s.level]]) : `M${from.join(' ')}Q${bend.join(' ')} ${to.join(' ')}`;
      m.append(svg('path', { class: `route${way || p.sea ? ' sea' : ''}${s.routes.includes(p.id) ? ' open' : ''}`, d }));
    }
    for (const p of partnersOf(s))
      add(p.id, townSpot(p.id, regionOf(s.level)).at, placeText(p.id).name, `town${p.sea ? ' port' : ''}${townSpot(p.id, regionOf(s.level)).edge ? ' offmap' : ''}${p.id === town && !hill ? ' picked' : ''}${s.routes.includes(p.id) ? ' open' : ''}`, townSpot(p.id, regionOf(s.level)).edge ? (FAR_WEST[p.id] && regionOf(s.level) === 'north' ? westArrow() : arrow()) : dot(), () => {
        town = p.id;
        hill = null;
        draw();
      });
    for (const id of hillfortsOf(s)) {
      const stance = s.hillforts[id]?.stance;
      add(id, HILLS_AT[id], S.hillforts.names[id].name, `fort${stance ? ` ${stance}` : ''}${id === hill ? ' picked' : ''}`, fortMark(), () => {
        hill = id;
        draw();
      });
      if (stance) m.lastElementChild!.append(flag());
    }
    // the land not yet found is a patch of mist, with no name
    const unfound = nextLand(s);
    if (unfound) {
      const [mx, my] = at(...townSpot(unfound, regionOf(s.level)).at);
      for (const [dx, dy, r] of [[0, 0, 6], [5, 2, 4], [-4, 2.5, 4.5]]) m.append(svg('circle', { class: 'mist', cx: mx + dx, cy: my + dy, r }));
    }
    const mine = svg('g', { class: 'mine', transform: `translate(${from.join(' ')})` });
    const place = labels.get('mine')!;
    const label = svg('text', { y: place.dy, x: place.dx, 'text-anchor': place.anchor });
    label.textContent = S.world.yourTown;
    texts.set('mine', label);
    mine.append(home(), label);
    m.append(mine);
    return m;
  }

  function goodsList(id: PartnerId, side: 'sells' | 'buys', heading: string): HTMLElement[] {
    const p = partnersOf(s).find((x) => x.id === id)!;
    const list = el('ul', 'offer');
    for (const g of GOODS) {
      const usual = p[side][g];
      if (!usual) continue;
      const n = quotaOf(s, id, g);
      const [price, was] = side === 'sells' ? [costOf(s, g), Math.ceil(PRICES[g] * IMPORT_MARKUP)] : [priceOf(s, g), PRICES[g]];
      const amount = (s.routes.includes(id) ? S.world.leftNow(left(s, id, g), n) : S.world.yearly(n)) + (n === usual ? '' : S.market.was(usual));
      const li = el('li');
      li.append(el('b', '', textOf(s.civ).goods[g]), el('span', '', amount), el('span', '', S.world.each(textOf(s.civ), price) + (price === was ? '' : S.market.was(was))));
      list.append(li);
    }
    return [el('h4', '', heading), list];
  }

  /** "Rome · 218 BC – AD 409": whose land a town is in. */
  const civLine = (id: CivId): HTMLElement => el('p', 'civ-note', `${S.civs[id].name} · ${S.civSpan(civById(id).from, civById(id).to)}`);

  function hillPanel(id: HillfortId): HTMLElement {
    const panel = el('div', 'panel');
    const f = HILLFORTS[id];
    const t = S.hillforts;
    const goods = textOf(s.civ).goods;
    const good = (g: Good): string => goods[g].toLowerCase();
    const stance = s.hillforts[id]?.stance;
    panel.append(el('p', 'civ-note', stance ? t[stance] : t.free), el('h3', '', t.names[id].name), el('p', '', t.names[id].line));
    if (stance) {
      panel.append(el('p', 'fine', stance === 'ally' ? t.allyNote(good(f.gives), f.yearly) : t.heldNote(HELD_TRIBUTE)));
      return panel;
    }
    const campaign = s.campaigns.find((c) => c.to === id);
    if (campaign) {
      panel.append(el('p', 'fine', t.marching(t.names[id].name, Math.max(1, Math.ceil((campaign.back - s.tick) / TICKS_PER_MONTH)))));
      return panel;
    }
    panel.append(el('p', '', t.wants(f.amount, good(f.wants), Math.floor(inStore(s, f.wants)), f.yearly, good(f.gives))));
    const send = button('go', t.pact, () => {
      if (pact(s, id)) changed();
    });
    const unable = canPact(s, id);
    send.disabled = !!unable;
    panel.append(send, ...(unable ? [el('p', 'warn', t.why[unable])] : []));
    panel.append(el('p', '', `${t.garrison(f.guard)} ${t.storm(f.months, HELD_TRIBUTE)}`));
    const fort = marchingFort(s, id);
    const refusal = fort === null ? 'nofort' : canStorm(s, fort, id);
    if (fort !== null && !refusal) panel.append(el('p', 'aim', t.chance(readyMen(s, fort), Math.round(stormChance(readyMen(s, fort), f.guard) * 100))));
    const go = button('go', t.march, () => {
      if (fort !== null && storm(s, fort, id)) changed();
    });
    go.disabled = !!refusal;
    panel.append(go, ...(refusal ? [el('p', 'warn', t.why[refusal])] : []));
    return panel;
  }

  function townPanel(): HTMLElement {
    if (hill) return hillPanel(hill);
    const panel = el('div', 'panel');
    if (o.choose) {
      if (!site) return panel;
      const level = levelById(site);
      const go = site;
      panel.append(
        civLine(level.civ),
        el('h3', '', S.levelTitle(level.step, textOf(level.civ).levels[site].name)),
        el('p', '', textOf(level.civ).levels[site].line),
        ...(textOf(level.civ).levels[site].history ? [el('p', 'history', textOf(level.civ).levels[site].history)] : []),
        el('p', 'aim', S.home.aim(level.goal, level.limit)),
        button('go', S.world.startHere, () => o.onChoose?.(go)),
      );
      return panel;
    }
    const p = partnersOf(s).find((x) => x.id === town);
    if (!p) {
      if (!partnersOf(s).length) panel.append(civLine(s.civ), el('p', '', S.world.noPartners));
      return panel;
    }
    const text = placeText(p.id);
    panel.append(civLine(s.civ), el('h3', '', text.name), el('p', 'civ-note', p.civ === 'andalus' ? S.world.ofAndalus : S.world.ofCiv(S.civs[p.civ].adjective)), el('p', '', text.line), ...(p.sea ? [el('p', 'sea-note', S.world.bySea)] : []), ...goodsList(p.id, 'sells', S.world.youBuy), ...goodsList(p.id, 'buys', S.world.theyBuy));
    const standing = routeStanding(s, p.id);
    if (standing === 'shut' && !s.routes.includes(p.id)) {
      // a town raided before any route was opened is as shut as one raided after: no offer, and the reason
      panel.append(el('p', 'warn', S.voyage.reopens(text.name, reopensIn(s, p.id))));
    } else if (s.routes.includes(p.id)) {
      // a route shut by a raid says when it opens again, in place of saying it is open
      if (standing === 'shut') panel.append(el('p', 'warn', S.voyage.reopens(text.name, reopensIn(s, p.id))));
      else panel.append(el('p', 'fine', p.sea ? S.world.openedSea : S.world.opened));
      if (hasSlavery(s) && partnerById(p.id).slaves) panel.append(...dealLines(s, p.id, changed));
      if (!s.buildings.some((b) => b.kind === (p.sea ? 'dock' : 'tradepost'))) panel.append(el('p', 'warn', p.sea ? S.world.needDock : S.world.needPost));
    } else {
      const go = button('go', S.world.open(textOf(s.civ), p.fee), () => {
        if (openRoute(s, p.id)) changed();
      });
      go.disabled = s.funds < p.fee;
      panel.append(go);
      if (go.disabled) panel.append(el('p', 'warn', S.world.tooPoor));
    }
    return panel;
  }

  function goodRow(g: Good): HTMLElement {
    const row = el('li', 'good');
    const mode = s.trade[g];
    const name = el('div', 'name');
    const [now, was] = mode === 'import' ? [costOf(s, g), Math.ceil(PRICES[g] * IMPORT_MARKUP)] : [priceOf(s, g), PRICES[g]];
    const price = (mode === 'import' ? S.world.costs(now) : S.world.sells(now)) + (now === was ? '' : S.market.was(was));
    name.append(el('b', '', textOf(s.civ).goods[g]), el('span', '', `${S.world.inStore(Math.floor(townStock(s, g)))}. ${price}.`));

    const choice = el('div', 'choice');
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', textOf(s.civ).goods[g]);
    for (const [value, label] of [[undefined, S.world.keep], ['export', S.world.sell], ['import', S.world.buy]] as const) {
      const b = button(mode === value ? 'on' : '', label, () => {
        setTrade(s, g, value);
        changed();
      });
      b.setAttribute('aria-pressed', String(mode === value));
      choice.append(b);
    }
    row.append(name, choice);
    let warning: HTMLElement | null = null;

    if (mode) {
      const limit = s.tradeLimit[g] ?? 0;
      const step = el('div', 'stepper');
      const set = (n: number): void => {
        const v = Math.max(0, Math.min(LIMIT_MAX, n));
        if (v) s.tradeLimit[g] = v;
        else delete s.tradeLimit[g];
        changed();
      };
      const less = button('', '−', () => set(limit - LIMIT_STEP));
      less.setAttribute('aria-label', S.world.less);
      less.disabled = limit <= 0;
      const more = button('', '+', () => set(limit + LIMIT_STEP));
      more.setAttribute('aria-label', S.world.more);
      more.disabled = limit >= LIMIT_MAX;
      const shown = limit ? String(limit) : mode === 'export' ? S.world.none : S.world.noLimit;
      step.append(el('span', '', mode === 'export' ? S.world.keepAtLeast : S.world.buyUpTo), less, el('b', '', shown), more);
      row.append(step);
      const wanted = partnersOf(s).some((p) => s.routes.includes(p.id) && (mode === 'export' ? p.buys : p.sells)[g] && quotaOf(s, p.id, g) > 0);
      if (!wanted) warning = el('p', 'warn', mode === 'export' ? S.world.nobodyBuys : S.world.nobodySells);
    }

    const switches = el('div', 'good-switches');
    const toggle = (on: boolean, label: string, flip: () => void): void => {
      const sw = button('switch', '', () => {
        flip();
        changed();
      });
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-checked', String(on));
      sw.append(el('span', 'what', label), el('i', 'track'));
      switches.append(sw);
    };
    const maker = (Object.keys(civById(s.civ).makes) as Kind[]).find((k) => makesIn(s.civ, k) === g);
    if (maker && offers(s.level, maker)) {
      const working = !s.idled.includes(g);
      toggle(working, working ? S.world.working : S.world.stopped, () => {
        s.idled = working ? [...s.idled, g] : s.idled.filter((x) => x !== g);
      });
    }
    const held = s.stockpiled.includes(g);
    toggle(held, S.world.hold, () => {
      s.stockpiled = held ? s.stockpiled.filter((x) => x !== g) : [...s.stockpiled, g];
    });
    row.append(switches);
    if (held && mode === 'export') warning = el('p', 'warn', S.world.heldBack);
    // last, so that it takes a line of its own beneath the controls
    if (warning) row.append(warning);
    return row;
  }

  function draw(): void {
    const scroll = root.querySelector('.goods')?.scrollTop ?? 0;
    root.textContent = '';
    if (!o.choose) {
      const tabs = el('div', 'tabs');
      tabs.setAttribute('role', 'tablist');
      for (const id of ['map', 'goods'] as const) {
        const b = button(tab === id ? 'on' : '', S.world.tabs[id], () => {
          tab = id;
          draw();
        });
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(tab === id));
        tabs.append(b);
      }
      root.append(tabs);
    }
    if (tab === 'map') {
      const view = el('div', 'view');
      view.append(map(), townPanel());
      root.append(view);
      // the hill towns are told of under the map, for a town that has any
      if (hillfortsOf(s).length && !o.choose) view.append(el('p', 'civ-note hill-hint', S.hillforts.hint));
    } else {
      const list = el('ul', 'goods');
      for (const g of GOODS.filter((x) => civById(s.civ).goods.includes(x))) list.append(goodRow(g));
      root.append(list);
      list.scrollTop = scroll;
    }
  }

  draw();
  return root;
}
