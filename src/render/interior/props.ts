import * as THREE from 'three';
import { CivId } from '../../sim/civs';
import { Building } from '../../sim/types';
import { Col, FigSpec, Kit, M, Surf, tint } from './kit';

/** What a room needs to know about the building it stands for. */
export interface Visit {
  b: Building;
  /** People living in the whole town. */
  pop: number;
  /** A phone or tablet: keep crowds small. */
  coarse: boolean;
  /** Whose town it is: a Norse room is not a Roman one. */
  civ: CivId;
  /** A race day is on: the circus's crowd is up and shouting. */
  cheer?: boolean;
}

/** Townsfolk with their hands free: the plainest figures there are, told apart by tint. */
export const CITIZENS = ['priest', 'priest', 'priest', 'teacher', 'doctor', 'librarian', 'taxman', 'attendant'];
/** People out shopping or hauling. */
export const SHOPPERS = ['buyer', 'buyer', 'seller', 'settler', 'porter'];
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const pickOf = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// ---- where the player may walk

export type Zone = (x: number, z: number) => boolean;
export const rect = (x0: number, z0: number, x1: number, z1: number): Zone => (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
export const circ = (cx: number, cz: number, r: number): Zone => (x, z) => Math.hypot(x - cx, z - cz) <= r;
/** A block around a piece of furniture given by centre and size. */
export const block = (x: number, z: number, w: number, d: number, pad = 0.1): Zone => rect(x - w / 2 - pad, z - d / 2 - pad, x + w / 2 + pad, z + d / 2 + pad);

export function walkable(k: Kit, allow: Zone[], blocked: Zone[] = [], y = 0): void {
  k.floorAt = (x, z) => (allow.some((f) => f(x, z)) && !blocked.some((f) => f(x, z)) ? y : null);
}

// ---- walls, doors, ceilings

export function wallZ(k: Kit, z: number, x0: number, x1: number, y0: number, y1: number, s: Surf, face: number): void {
  k.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], s, [0, 0, face]);
}

export function wallX(k: Kit, x: number, z0: number, z1: number, y0: number, y1: number, s: Surf, face: number): void {
  k.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], s, [face, 0, 0]);
}

export interface WallStyle {
  wall: Surf;
  dado?: Surf;
  dadoH?: number;
  /** A thin moulding between dado and wall, and under the ceiling. */
  band?: Surf;
  /** Sides to leave out: the room builds them itself. */
  skip?: ('back' | 'front' | 'left' | 'right')[];
}

/** Four walls round a room centred on the origin: back is -z, front (the street door) is +z. */
export function walls(k: Kit, w: number, d: number, h: number, o: WallStyle): void {
  const hw = w / 2;
  const hd = d / 2;
  const dh = o.dado ? (o.dadoH ?? 1.1) : 0;
  const side = (name: 'back' | 'front' | 'left' | 'right'): void => {
    if (o.skip?.includes(name)) return;
    const draw = (y0: number, y1: number, s: Surf): void => {
      if (name === 'back') wallZ(k, -hd, -hw, hw, y0, y1, s, 1);
      else if (name === 'front') wallZ(k, hd, -hw, hw, y0, y1, s, -1);
      else if (name === 'left') wallX(k, -hw, -hd, hd, y0, y1, s, 1);
      else wallX(k, hw, -hd, hd, y0, y1, s, -1);
    };
    if (o.dado) draw(0, dh, o.dado);
    draw(dh, h, o.wall);
    if (o.band) {
      for (const y of o.dado ? [dh, h - 0.22] : [h - 0.22]) {
        if (name === 'back') k.box(w, 0.1, 0.05, 0, y, -hd + 0.025, o.band);
        else if (name === 'front') k.box(w, 0.1, 0.05, 0, y, hd - 0.025, o.band);
        else k.box(0.05, 0.1, d, name === 'left' ? -hw + 0.025 : hw - 0.025, y, 0, o.band);
      }
    }
  };
  side('back');
  side('front');
  side('left');
  side('right');
}

/** The street door in the front wall (at z), standing open, with daylight in it. */
export function door(k: Kit, z: number, w: number, h: number, frame: Surf = M.timberDark, leaf: Surf = M.timber, x = 0): void {
  const hw = w / 2;
  k.pane([x - hw, 0, z - 0.02], [x + hw, 0, z - 0.02], [x + hw, h, z - 0.02], [x - hw, h, z - 0.02]);
  k.box(0.18, h + 0.18, 0.14, x - hw - 0.09, 0, z - 0.07, frame);
  k.box(0.18, h + 0.18, 0.14, x + hw + 0.09, 0, z - 0.07, frame);
  k.box(w + 0.36, 0.18, 0.14, x, h, z - 0.07, frame);
  for (const sx of [-1, 1]) {
    const lx = x + sx * (hw + 0.2);
    k.box(0.07, h, hw, lx, 0, z - hw / 2 - 0.12, leaf);
    k.box(0.09, 0.09, hw * 0.96, lx, h * 0.3, z - hw / 2 - 0.12, frame);
    k.box(0.09, 0.09, hw * 0.96, lx, h * 0.7, z - hw / 2 - 0.12, frame);
  }
}

/** A flat ceiling with beams across the width. */
export function beamCeiling(k: Kit, w: number, d: number, h: number, s: Surf, beam: Surf = M.timberDark, step = 1.5, size = 0.2): void {
  k.flat(-w / 2, -d / 2, w / 2, d / 2, h, s, false);
  const n = Math.max(1, Math.round(d / step));
  for (let i = 1; i < n; i++) k.box(w, size, size * 0.8, 0, h - size, -d / 2 + (d * i) / n, beam);
}

/** An open timber roof: two slopes, trusses and gable ends above walls of height h. */
export function pitchedRoof(k: Kit, w: number, d: number, h: number, ridge: number, under: Surf, timber: Surf, gable: Surf, step = 3.2): void {
  const hw = w / 2;
  const hd = d / 2;
  k.quad([-hw, h, -hd], [-hw, h, hd], [0, ridge, hd], [0, ridge, -hd], under, [1, -1, 0]);
  k.quad([hw, h, -hd], [hw, h, hd], [0, ridge, hd], [0, ridge, -hd], under, [-1, -1, 0]);
  for (const [z, f] of [[-hd, 1], [hd, -1]] as const) k.quad([-hw, h, z], [hw, h, z], [0, ridge, z], [0, ridge, z], gable, [0, 0, f]);
  const slope = Math.hypot(hw, ridge - h);
  const a = Math.atan2(ridge - h, hw);
  const n = Math.max(1, Math.round(d / step));
  for (let i = 0; i <= n; i++) {
    const z = clamp(-hd + (d * i) / n, -hd + 0.15, hd - 0.15);
    k.box(w, 0.24, 0.2, 0, h - 0.12, z, timber);
    k.box(0.18, ridge - h - 0.1, 0.18, 0, h, z, timber);
    k.put(new THREE.BoxGeometry(slope, 0.18, 0.16), timber, -hw / 2, (h + ridge) / 2 - 0.12, z, { rz: a });
    k.put(new THREE.BoxGeometry(slope, 0.18, 0.16), timber, hw / 2, (h + ridge) / 2 - 0.12, z, { rz: -a });
  }
  k.box(0.2, 0.2, d, 0, ridge - 0.26, 0, timber);
  for (const sx of [-1, 1]) k.put(new THREE.BoxGeometry(0.14, 0.14, d), timber, (sx * hw) / 2, (h + ridge) / 2 - 0.06, 0, { rz: sx * -a });
}

// ---- furniture and small things

export function table(k: Kit, x: number, z: number, w: number, d: number, h = 0.76, s: Surf = M.timber, legs: Surf = s): void {
  k.box(w, 0.07, d, x, h - 0.07, z, s);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.09, h - 0.07, 0.09, x + sx * (w / 2 - 0.1), 0, z + sz * (d / 2 - 0.1), legs);
}

/** A bench. `solid` closes it underneath (masonry, or to hide the legs of somebody sitting). */
export function bench(k: Kit, x: number, z: number, w: number, d: number, h = 0.45, s: Surf = M.timber, solid = false): void {
  if (solid) return k.box(w, h, d, x, 0, z, s);
  k.box(w, 0.07, d, x, h - 0.07, z, s);
  const along = w >= d;
  for (const e of [-1, 1]) k.box(along ? 0.08 : d * 0.8, h - 0.07, along ? d * 0.8 : 0.08, x + (along ? e * (w / 2 - 0.2) : 0), 0, z + (along ? 0 : e * (d / 2 - 0.2)), s);
}

export function stool(k: Kit, x: number, z: number, s: Surf = M.timber, h = 0.44): void {
  k.box(0.38, 0.05, 0.38, x, h - 0.05, z, s);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, h - 0.05, 0.05, x + sx * 0.14, 0, z + sz * 0.14, s);
}

/** A tall bronze stand with an oil lamp on top. */
export function lampStand(k: Kit, x: number, z: number, h = 1.45, power = 1, range = 9): void {
  k.cyl(0.05, 0.16, 0.08, x, 0, z, M.bronze, 8);
  k.cyl(0.022, 0.03, h - 0.12, x, 0.08, z, M.bronze, 6);
  k.lathe([[0.02, 0], [0.13, 0.03], [0.15, 0.07], [0.1, 0.08]], x, h - 0.06, z, M.bronze, 10);
  k.lamp(x, h + 0.02, z, power, range, 0.075);
}

/** A little clay oil lamp, for a table or a shelf. */
export function oilLamp(k: Kit, x: number, y: number, z: number, power = 0.6, range = 6): void {
  k.lathe([[0.0, 0], [0.06, 0.01], [0.07, 0.04], [0.03, 0.055]], x, y, z, M.terracotta, 8);
  k.lamp(x + 0.06, y + 0.05, z, power, range, 0.04);
}

/** An iron fire basket on three legs. */
export function brazier(k: Kit, x: number, z: number, power = 1.4, range = 11, h = 0.75): void {
  for (let i = 0; i < 3; i++) k.put(new THREE.CylinderGeometry(0.02, 0.02, h + 0.05, 5).translate(0, (h + 0.05) / 2, 0), M.iron, x + Math.sin(i * 2.1) * 0.16, 0, z + Math.cos(i * 2.1) * 0.16, { rx: Math.cos(i * 2.1) * -0.18, rz: Math.sin(i * 2.1) * 0.18 });
  k.lathe([[0.08, 0], [0.26, 0.1], [0.3, 0.2], [0.27, 0.21]], x, h - 0.05, z, M.iron, 10);
  k.cyl(0.24, 0.2, 0.05, x, h + 0.1, z, M.charcoal, 8);
  k.glowBox(0.2, 0.03, 0.2, x, h + 0.14, z, '#ff7a2a', 0.6);
  k.lamp(x, h + 0.15, z, power, range, 0.13);
}

/** A torch on a wall bracket or post top. */
export function torch(k: Kit, x: number, y: number, z: number, power = 2, range = 18): void {
  k.cyl(0.05, 0.03, 0.5, x, y - 0.5, z, M.timberDark, 6);
  k.cyl(0.07, 0.05, 0.12, x, y - 0.06, z, M.iron, 6);
  k.lamp(x, y + 0.04, z, power, range, 0.2);
}

/** A draped standing figure in stone or bronze, h tall, facing +z before turning. */
export function statue(k: Kit, x: number, y: number, z: number, h: number, ry = 0, s: Surf = M.marble, spear: Surf | null = null): void {
  const u = h / 1.8;
  const P = (dx: number, dz: number): [number, number] => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];
  k.cyl(0.19 * u, 0.3 * u, 0.98 * u, x, y, z, s, 10);
  k.cyl(0.24 * u, 0.2 * u, 0.48 * u, x, y + 0.96 * u, z, s, 10);
  k.ball(0.25 * u, x, y + 1.43 * u, z, s, { sy: 0.42, sz: 0.7, ry });
  k.cyl(0.06 * u, 0.07 * u, 0.12 * u, x, y + 1.48 * u, z, s, 8);
  k.ball(0.115 * u, x, y + 1.68 * u, z, s, { sy: 1.15 });
  // one arm by the side holding a fold of cloth, one raised
  const [lx, lz] = P(-0.27 * u, 0.02 * u);
  k.put(new THREE.CylinderGeometry(0.055 * u, 0.05 * u, 0.62 * u, 6).translate(0, -0.31 * u, 0), s, lx, y + 1.42 * u, lz, { ry, rx: -0.25 });
  const [rx, rz] = P(0.27 * u, 0.02 * u);
  k.put(new THREE.CylinderGeometry(0.05 * u, 0.055 * u, 0.6 * u, 6).translate(0, 0.3 * u, 0), s, rx, y + 1.4 * u, rz, { ry, rz: -0.5, rx: 0.3 });
  // drapery falling from the left shoulder
  const [dx, dz] = P(-0.12 * u, 0.12 * u);
  k.put(new THREE.BoxGeometry(0.2 * u, 1.1 * u, 0.1 * u).translate(0, 0.55 * u, 0), s, dx, y + 0.35 * u, dz, { ry, rz: 0.12 });
  if (spear) {
    const [sx, sz] = P(0.52 * u, 0.2 * u);
    k.cyl(0.018 * u, 0.018 * u, 2.25 * u, sx, y, sz, spear, 5);
    k.cyl(0, 0.04 * u, 0.2 * u, sx, y + 2.25 * u, sz, spear, 5);
  }
}

/** A triangular gable over a little temple front. `axis` is the way it faces. */
export function pediment(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, s: Surf, axis: 'x' | 'z' = 'z'): void {
  const P = (a: number, up: number, b: number): [number, number, number] => (axis === 'z' ? [x + a, y + up, z + b] : [x + b, y + up, z + a]);
  const hw = w / 2;
  const hd = d / 2;
  for (const e of [-1, 1]) k.quad(P(-hw, 0, e * hd), P(hw, 0, e * hd), P(0, h, e * hd), P(0, h, e * hd), s, axis === 'z' ? [0, 0, e] : [e, 0, 0]);
  for (const e of [-1, 1]) k.quad(P(e * hw, 0, -hd), P(e * hw, 0, hd), P(0, h, hd), P(0, h, -hd), s, [0, 1, 0]);
}

export function plinth(k: Kit, x: number, z: number, w: number, h: number, d: number, s: Surf = M.marbleGrey, y = 0): void {
  k.box(w + 0.16, 0.12, d + 0.16, x, y, z, s);
  k.box(w, h - 0.24, d, x, y + 0.12, z, s);
  k.box(w + 0.16, 0.12, d + 0.16, x, y + h - 0.12, z, s);
}

/** A hanging cloth: a door curtain or a towel. axis is the direction the cloth faces. */
export function curtain(k: Kit, x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', s: Surf): void {
  const folds = Math.max(2, Math.round(w / 0.22));
  for (let i = 0; i < folds; i++) {
    const o = -w / 2 + (w * (i + 0.5)) / folds;
    const out = (i % 2) * 0.05;
    if (axis === 'z') k.box(w / folds + 0.01, h, 0.04, x + o, y, z + out, s);
    else k.box(0.04, h, w / folds + 0.01, x + out, y, z + o, s);
  }
}

/** A ladder leaning against a wall towards (dx, dz). */
export function ladder(k: Kit, x: number, z: number, h: number, dx: number, dz: number, s: Surf = M.timberLight): void {
  const lean = 0.24;
  const ry = Math.atan2(dx, dz);
  const o = { ry, rx: lean };
  for (const e of [-1, 1]) k.put(new THREE.BoxGeometry(0.06, h, 0.05).translate(e * 0.22, h / 2, 0), s, x, 0, z, o);
  for (let y = 0.3; y < h - 0.1; y += 0.32) k.put(new THREE.BoxGeometry(0.44, 0.04, 0.04).translate(0, y, 0), s, x, 0, z, o);
}

/** A spoked wheel standing upright (leaning a little), its axle along the direction ry. */
export function wheel(k: Kit, x: number, y: number, z: number, r: number, ry = 0, lean = 0.15, s: Surf = M.timber): void {
  const o = { ry, rx: -lean };
  k.put(new THREE.TorusGeometry(r, r * 0.07, 6, 20).translate(0, r, 0), s, x, y, z, o);
  k.put(new THREE.CylinderGeometry(r * 0.13, r * 0.13, r * 0.22, 8).rotateX(Math.PI / 2).translate(0, r, 0), s, x, y, z, o);
  for (let i = 0; i < 4; i++) k.put(new THREE.BoxGeometry(r * 1.9, r * 0.07, r * 0.06).rotateZ((i * Math.PI) / 4).translate(0, r, 0), s, x, y, z, o);
}

/** A rounded heap sitting on the ground: grain, straw, clay, ore. */
export function heap(k: Kit, x: number, z: number, r: number, h: number, s: Surf, y = 0): void {
  k.ball(r, x, y, z, s, { sy: h / r }, 12);
}

/** A long tool leaning on a wall: pole with an optional iron or timber head. */
export function tool(k: Kit, x: number, z: number, len: number, leanX: number, leanZ: number, head: 'none' | 'fork' | 'blade' | 'rake' | 'pick' = 'none'): void {
  const o = { rx: leanZ, rz: leanX };
  k.put(new THREE.CylinderGeometry(0.022, 0.025, len, 5).translate(0, len / 2, 0), M.timberLight, x, 0, z, o);
  if (head === 'fork') for (const e of [-1, 0, 1]) k.put(new THREE.BoxGeometry(0.02, 0.3, 0.02).translate(e * 0.07, len + 0.12, 0), M.iron, x, 0, z, o);
  if (head === 'blade') k.put(new THREE.BoxGeometry(0.2, 0.24, 0.02).translate(0, len + 0.08, 0), M.iron, x, 0, z, o);
  if (head === 'rake') k.put(new THREE.BoxGeometry(0.5, 0.05, 0.06).translate(0, len, 0), M.timber, x, 0, z, o);
  if (head === 'pick') k.put(new THREE.BoxGeometry(0.46, 0.05, 0.05).translate(0, len - 0.04, 0), M.iron, x, 0, z, o);
}

// ---- instanced props

const POT_TINTS = ['#c8845c', '#b8704a', '#d19a70', '#a8603c', '#c27a52'];

export function defineProps(k: Kit): void {
  k.proto('amphora', (p) => {
    const c = tint(M.terracotta, '#ffffff');
    p.lathe([[0.015, 0], [0.04, 0.03], [0.08, 0.2], [0.17, 0.45], [0.19, 0.6], [0.15, 0.75], [0.065, 0.84], [0.055, 0.96], [0.085, 0.98], [0.085, 1.02]], 0, 0, 0, c, 10);
    for (const e of [-1, 1]) p.box(0.03, 0.2, 0.035, e * 0.115, 0.76, 0, c, 0, { rz: e * -0.25 });
  });
  k.proto('dolium', (p) => {
    p.lathe([[0.22, 0], [0.45, 0.2], [0.62, 0.55], [0.6, 0.9], [0.44, 1.14], [0.36, 1.22], [0.43, 1.28]], 0, 0, 0, tint(M.terracotta, '#ffffff'), 14);
    p.cyl(0.4, 0.4, 0.05, 0, 1.26, 0, tint(M.timber, '#b79a78'), 12);
  });
  k.proto('pot', (p) => p.lathe([[0.05, 0], [0.11, 0.07], [0.135, 0.17], [0.1, 0.26], [0.07, 0.29], [0.09, 0.32]], 0, 0, 0, tint(M.terracotta, '#ffffff'), 9));
  k.proto('bowl', (p) => p.lathe([[0.04, 0], [0.12, 0.05], [0.15, 0.1], [0.13, 0.1]], 0, 0, 0, tint(M.terracotta, '#ffffff'), 9));
  k.proto('sack', (p) => {
    p.ball(0.32, 0, 0.2, 0, tint(M.sack, '#ffffff'), { sy: 0.62, sz: 0.78 }, 9);
  });
  k.proto('basket', (p) => {
    p.cyl(0.27, 0.2, 0.26, 0, 0, 0, tint(M.thatch, '#ffffff'), 10);
    p.torus(0.27, 0.025, 0, 0.26, 0, tint(M.thatch, '#e6d8c0'), { rx: Math.PI / 2 }, 12);
  });
  k.proto('heap', (p) => p.ball(0.24, 0, 0, 0, { c: '#ffffff', l: M.soil.l, s: 1.4 }, { sy: 0.5 }, 8));
  k.proto('scroll', (p) => {
    p.put(new THREE.CylinderGeometry(0.038, 0.038, 0.3, 6).rotateX(Math.PI / 2), tint(M.papyrus, '#ffffff'), 0, 0.038, 0);
    p.put(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5).rotateX(Math.PI / 2), tint(M.timberDark, '#8a7560'), 0, 0.038, 0);
  });
  k.proto('crate', (p) => {
    p.box(0.7, 0.5, 0.5, 0, 0, 0, tint(M.timberLight, '#ffffff'));
    for (const e of [-1, 1]) p.box(0.06, 0.52, 0.52, e * 0.3, 0, 0, tint(M.timber, '#c9b79d'));
  });
  k.proto('tablet', (p) => {
    p.box(0.25, 0.022, 0.18, 0, 0, 0, tint(M.timberLight, '#ffffff'));
    p.box(0.21, 0.006, 0.14, 0, 0.02, 0, M.wax);
  });
  k.proto('bucket', (p) => {
    p.cyl(0.17, 0.13, 0.3, 0, 0, 0, tint(M.timber, '#ffffff'), 10);
    p.cyl(0.175, 0.17, 0.03, 0, 0.24, 0, M.iron, 10);
    p.cyl(0.145, 0.14, 0.03, 0, 0.06, 0, M.iron, 10);
  });
  k.proto('brick', (p) => p.box(0.42, 0.09, 0.28, 0, 0, 0, tint(M.terracotta, '#ffffff')));
  k.proto('log', (p) => p.put(new THREE.CylinderGeometry(0.16, 0.18, 2.6, 8).rotateX(Math.PI / 2), tint(M.timber, '#ffffff'), 0, 0.17, 0));
}

export const potTint = (r: number): Col => pickOf(POT_TINTS, r);

/** Amphorae leaning in a row against a wall. (dx, dz) points from the wall into the room. */
export function amphoraRow(k: Kit, x: number, z: number, n: number, alongX: boolean, dx: number, dz: number, rnd: () => number, gap = 0.42): void {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * gap;
    k.inst('amphora', x + (alongX ? o : 0) + dx * 0.16, 0, z + (alongX ? 0 : o) + dz * 0.16, { rz: dx * 0.2, rx: -dz * 0.2, ry: rnd() * 6, tint: potTint(rnd()), s: 0.95 + rnd() * 0.15 });
  }
}

/** A stack of sacks: `cols` wide, `rows` deep, up to `high` layers, each layer set back a little. */
export function sackPile(k: Kit, x: number, z: number, cols: number, rows: number, high: number, rnd: () => number, alongX = true): void {
  for (let l = 0; l < high; l++)
    for (let c = 0; c < cols - l * 0.5; c++)
      for (let r = 0; r < rows; r++) {
        if (l > 0 && rnd() < 0.15) continue;
        const a = (c - (cols - l * 0.5 - 1) / 2) * 0.62;
        const b = (r - (rows - 1) / 2) * 0.5;
        const v = 0.9 + rnd() * 0.16;
        k.inst('sack', x + (alongX ? a : b), l * 0.36, z + (alongX ? b : a), { ry: (alongX ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.3, tint: new THREE.Color(v, v * 0.97, v * 0.9), sy: 0.95 + rnd() * 0.15 });
      }
}

/** A basket heaped with something. */
export function basketOf(k: Kit, x: number, y: number, z: number, c: Col, s = 1): void {
  k.inst('basket', x, y, z, { s, tint: '#d9c9a0' });
  k.inst('heap', x, y + 0.24 * s, z, { s, tint: c });
}

/**
 * Pigeonhole shelving full of scrolls against a wall. `axis` is the wall's normal;
 * `at` the wall's position on it; `face` (+1 or -1) points into the room.
 */
export function scrollShelves(k: Kit, axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, face: number, rnd: () => number, fill = 0.8, wood: Surf = M.timber): void {
  const depth = 0.4;
  const cols = Math.max(1, Math.round((to - from) / 0.46));
  const rows = Math.max(1, Math.round((y1 - y0) / 0.36));
  const cw = (to - from) / cols;
  const ch = (y1 - y0) / rows;
  const mid = (from + to) / 2;
  const c = at + (face * depth) / 2;
  const B = (along: number, y: number, len: number, h: number, dep: number, off = c): void => {
    if (axis === 'x') k.box(dep, h, len, off, y, along, wood);
    else k.box(len, h, dep, along, y, off, wood);
  };
  B(mid, y0, to - from, y1 - y0, 0.04, at + face * 0.02);
  for (let i = 0; i <= cols; i++) B(from + i * cw, y0, 0.04, y1 - y0, depth);
  for (let j = 0; j <= rows; j++) B(mid, y0 + j * ch - 0.02, to - from + 0.04, 0.04, depth);
  const ry = axis === 'x' ? Math.PI / 2 : 0;
  const tints = ['#f1e4bd', '#e6d4a4', '#d8c08a', '#efe0c0', '#c9ad78'];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      if (rnd() > fill) continue;
      const n = 1 + Math.floor(rnd() * 4);
      for (let s = 0; s < n; s++) {
        const row = s < 3 ? 0 : 1;
        const along = from + (i + 0.5) * cw + ((s % 3) - 1) * 0.09 + (row ? 0.045 : 0);
        const y = y0 + j * ch + 0.02 + row * 0.07;
        const out = c + face * (0.02 + rnd() * 0.05);
        const t = rnd() < 0.08 ? '#b5523c' : pickOf(tints, rnd());
        if (axis === 'x') k.inst('scroll', out, y, along, { ry, tint: t });
        else k.inst('scroll', along, y, out, { ry, tint: t });
      }
    }
}

/** A plank shelf on the wall with a row of pots. */
export function potShelf(k: Kit, x: number, y: number, z: number, len: number, alongX: boolean, rnd: () => number, kind: 'pot' | 'bowl' = 'pot', tints: Col[] = POT_TINTS, s = 1): void {
  k.box(alongX ? len : 0.3, 0.04, alongX ? 0.3 : len, x, y, z, M.timber);
  const n = Math.floor(len / (0.34 * s));
  for (let i = 0; i < n; i++) {
    if (rnd() < 0.15) continue;
    const o = (i - (n - 1) / 2) * 0.34 * s;
    k.inst(kind, x + (alongX ? o : 0), y + 0.04, z + (alongX ? 0 : o), { ry: rnd() * 6, tint: pickOf(tints, rnd()), s: s * (0.85 + rnd() * 0.35) });
  }
}

// ---- people

/** Stand `n` people where `at` says. */
export function people(k: Kit, n: number, at: (i: number) => FigSpec | null): void {
  for (let i = 0; i < n; i++) {
    const f = at(i);
    if (f) k.fig(f);
  }
}

/** Turn towards a point. */
export const facing = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

// ---- the world outside an open-air building

export function landscape(k: Kit, ground: Col = '#7b8752'): void {
  k.open = 1;
  k.sky = true;
  k.flat(-700, -700, 700, 700, -0.06, { c: ground, l: M.soil.l, s: 0.05 });
  const hill: Surf = { c: '#6c8062', l: M.soil.l, s: 0.02 };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3;
    const r = 380 + ((i * 53) % 90);
    k.ball(120 + ((i * 37) % 70), Math.sin(a) * r, -12, Math.cos(a) * r, hill, { sy: 0.34 + ((i * 17) % 10) * 0.02 }, 10);
  }
}

/** A cypress: the tall dark tree of every Roman skyline. */
export function cypress(k: Kit, x: number, z: number, h: number, y = 0): void {
  k.cyl(0.12, 0.16, h * 0.14, x, y, z, M.timberDark, 5);
  k.cyl(0, h * 0.13, h * 0.9, x, y + h * 0.1, z, tint(M.leaf, '#3f5a35'), 7);
}
