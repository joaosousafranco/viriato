import * as THREE from 'three';
import { InteriorStyle } from '../../ui/enter';
import { Col, FigSpec, Kit, M, Surf, V3, rand, tint } from './kit';
import {
  Visit,
  Zone,
  bench,
  block,
  brazier,
  circ,
  clamp,
  curtain,
  door,
  facing,
  heap,
  landscape,
  pickOf,
  potShelf,
  rect,
  sackPile,
  table,
  tool,
  torch,
  walkable,
  walls,
  pitchedRoof,
} from './props';
import { barn, workshop } from './norseWorks';

/**
 * The inside of a Norse building. Timber, wattle, turf and thatch; light comes from fires and a smoke
 * hole, never from an open roof. Nothing here is borrowed from a Roman room.
 */
export function buildNorseRoom(k: Kit, style: InteriorStyle, v: Visit): void {
  switch (style) {
    case 'house':
      return house(k, v);
    case 'store':
      return (v.b.kind as string) === 'jarlshall' ? feastHall(k, v) : store(k, v);
    case 'temple':
      return hof(k, v);
    case 'shrine':
      return grove(k, v);
    case 'baths':
      return bathHouse(k, v);
    case 'theatre':
      return saga(k, v, true);
    case 'library':
      return saga(k, v, false);
    case 'school':
      return runes(k, v);
    case 'clinic':
      return healer(k, v);
    case 'barber':
      return combMaker(k, v);
    case 'amphitheatre':
      return gamesField(k, v);
    case 'office':
      return steward(k, v);
    case 'market':
      return market(k, v);
    case 'barn':
      return barn(k, v);
    default:
      return workshop(k, v);
  }
}

export const EARTH: Surf = tint(M.soil, '#6f5a41');
export const TURF: Surf = tint(M.soil, '#5d6436');
export const PLANK: Surf = tint(M.timberDark, '#71553a');
export const FUR: Surf = tint(M.sack, '#7b624a');
export const PELT: Surf = tint(M.sack, '#cfc3ad');
export const SOAPSTONE: Surf = tint(M.stone, '#8b918c');
/** Whoever is about the place: the Norse have no togas to tell them apart, so a mix of plain folk. */
export const FOLK = ['settler', 'buyer', 'seller', 'taxman', 'attendant', 'porter'];
const SHIELD_PAINT: Col[] = ['#8f2f22', '#d9c9a0', '#2f4a5e', '#46603a', '#b58a2e'];

/** A cylinder lying along x: a chest lid, a shield, a bolt of cloth. */
const roll = (r: number, len: number): THREE.CylinderGeometry => new THREE.CylinderGeometry(r, r, len, 14).rotateZ(Math.PI / 2);

export interface Hall {
  W: number;
  D: number;
  /** Height of the side walls. */
  H: number;
  ridge?: number;
  floor?: 'earth' | 'plank';
  walls?: 'stave' | 'wattle';
  roof?: Surf;
}

export interface Shell {
  hw: number;
  hd: number;
  H: number;
  ridge: number;
  blocked: Zone[];
}

/** The shared shell: a floor, stave or wattle walls, an open roof of rafters with a smoke hole, and the door. */
export function shell(k: Kit, o: Hall): Shell {
  const { W, D, H } = o;
  const hw = W / 2;
  const hd = D / 2;
  const ridge = o.ridge ?? H + W * 0.28;
  const stave = o.walls !== 'wattle';
  if (o.floor === 'plank') {
    k.flat(-hw, -hd, hw, hd, 0, PLANK);
    for (let x = -hw + 0.6; x < hw; x += 0.6) k.box(0.02, 0.006, D, x, 0, 0, M.charcoal);
  } else k.flat(-hw, -hd, hw, hd, 0, EARTH);
  const wall = stave ? tint(M.timber, '#6d4f33') : M.daub;
  walls(k, W, D, H, { wall });
  if (stave) {
    // upright staves, each standing a little proud of the next
    for (let z = -hd + 0.25; z < hd; z += 0.5) for (const sx of [-1, 1]) k.box(0.05, H, 0.06, sx * (hw - 0.025), 0, z, M.timberDark);
    for (let x = -hw + 0.25; x < hw; x += 0.5) k.box(0.06, H, 0.05, x, 0, -hd + 0.025, M.timberDark);
  } else {
    for (let z = -hd; z <= hd + 0.01; z += D / 6) for (const sx of [-1, 1]) k.box(0.12, H, 0.14, sx * (hw - 0.06), 0, z, M.timber);
    for (let x = -hw; x <= hw + 0.01; x += W / 4) k.box(0.14, H, 0.12, x, 0, -hd + 0.06, M.timber);
    for (const sx of [-1, 1]) for (const y of [H * 0.4, H * 0.75]) k.box(0.08, 0.1, D, sx * (hw - 0.05), y, 0, M.timberDark);
  }
  pitchedRoof(k, W, D, H, ridge, o.roof ?? tint(M.thatch, '#8d7440'), M.timberDark, wall, 2.6);
  door(k, hd, 1.5, Math.min(2.2, H), M.timberDark, M.timber);
  k.sky = false;
  k.daylit = 0.5;
  k.sunFrom = [0.1, 0.9, 0.3];
  k.size = { w: W, d: D };
  return { hw, hd, H, ridge, blocked: [] };
}

/** A hole in the roof over the fire, with the sky in it and a little light falling through. */
function smokeHole(k: Kit, s: Shell, z: number): void {
  const y = s.ridge - 0.42;
  const w = 0.45;
  const l = 0.8;
  k.pane([-w, y, z - l], [w, y, z - l], [w, y, z + l], [-w, y, z + l]);
  for (const e of [-1, 1]) {
    k.box(2 * w + 0.2, 0.08, 0.1, 0, y - 0.04, z + e * l, M.timberDark);
    k.box(0.1, 0.08, 2 * l, e * w, y - 0.04, z, M.timberDark);
  }
  k.shaft([[-w, y, z - l], [w, y, z - l], [w, y, z + l], [-w, y, z + l]], [0.18, -1, 0.1], y, 0.7);
}

/** A long fire trench down the middle of the floor, kerbed with stones, smoke rising to the hole. */
export function hearth(k: Kit, s: Shell, z: number, len: number, x = 0): void {
  const hl = len / 2;
  k.box(0.8, 0.04, len, x, 0, z, M.charcoal);
  for (let at = -hl; at <= hl + 0.01; at += 0.3) for (const e of [-1, 1]) k.ball(0.13, x + e * 0.45, 0.05, z + at, M.stoneDark, { sy: 0.7 }, 6);
  for (const e of [-1, 1]) k.box(0.9, 0.14, 0.14, x, 0, z + e * (hl + 0.08), M.stoneDark);
  const fires = len > 2.4 ? 3 : len > 1.4 ? 2 : 1;
  for (let i = 0; i < fires; i++) {
    const at = z - hl + (len * (i + 0.5)) / fires;
    k.glowBox(0.32, 0.04, 0.36, x, 0.04, at, '#ff7a2a', 0.5 + i);
    for (const e of [-1, 1]) k.put(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 6), M.charcoal, x, 0.12, at, { ry: e * 0.7, rz: Math.PI / 2 });
    k.lamp(x, 0.07, at, 1.5, 9, 0.16);
  }
  k.steam.push({ x0: x - 0.2, z0: z - hl, x1: x + 0.2, z1: z + hl, y: 0.6, rise: s.ridge - 0.6, count: 4, size: 0.3 });
  smokeHole(k, s, z);
  s.blocked.push(block(x, z, 1.05, len + 0.3, 0.1));
}

/** A round fire ringed with stones, for a small room. */
export function fireRing(k: Kit, s: Shell, x: number, z: number): void {
  for (let i = 0; i < 8; i++) k.ball(0.13, x + Math.sin(i * 0.785) * 0.42, 0.04, z + Math.cos(i * 0.785) * 0.42, M.stoneDark, { sy: 0.7 }, 6);
  k.cyl(0.36, 0.36, 0.05, x, 0, z, M.charcoal, 10);
  k.glowBox(0.3, 0.03, 0.3, x, 0.05, z, '#ff7a2a', 0.5);
  k.lamp(x, 0.07, z, 1.5, 9, 0.16);
  k.steam.push({ x0: x - 0.1, z0: z - 0.1, x1: x + 0.1, z1: z + 0.1, y: 0.5, rise: s.ridge - 0.5, count: 3, size: 0.25 });
  smokeHole(k, s, z);
  s.blocked.push(circ(x, z, 0.6));
}

/** Two rows of posts holding the roof. `carved` ones are banded and painted. */
export function posts(k: Kit, s: Shell, at: number, zs: number[], carved = false): void {
  for (const z of zs)
    for (const sx of [-1, 1]) {
      const top = s.H + (s.ridge - s.H) * (1 - at / s.hw);
      k.cyl(0.11, 0.14, top - 0.12, sx * at, 0, z, M.timberDark, 8);
      if (carved) {
        for (const [y, c] of [[0.25, '#8f2f22'], [1.4, '#b58a2e'], [1.55, '#8f2f22'], [2.1, '#2f4a5e']] as const) k.cyl(0.16, 0.16, 0.09, sx * at, y, z, tint(M.timber, c), 8);
        k.ball(0.17, sx * at, 1.85, z, M.timber, { sy: 1.3 }, 8);
        for (const e of [-1, 1]) k.ball(0.035, sx * at - sx * 0.15, 1.9, z + e * 0.07, M.dark, {}, 5);
      }
      s.blocked.push(circ(sx * at, z, 0.2));
    }
}

/** Raised benches down both long walls, strewn with furs: where people sit, work and sleep. */
export function sideBenches(k: Kit, s: Shell, z0: number, z1: number, w = 1.1): void {
  const len = z1 - z0;
  for (const sx of [-1, 1]) {
    const x = sx * (s.hw - w / 2 - 0.05);
    k.box(w, 0.34, len, x, 0, (z0 + z1) / 2, EARTH);
    k.box(w + 0.06, 0.06, len, x, 0.34, (z0 + z1) / 2, M.timber);
    let i = 0;
    for (let z = z0 + 0.6; z < z1 - 0.4; z += 1.25) k.box(w * 0.8, 0.06, 0.8, x, 0.4, z, i++ % 2 ? FUR : M.clothOchre, 0.06 * sx);
    s.blocked.push(block(x, (z0 + z1) / 2, w, len));
  }
}

export function barrel(k: Kit, x: number, z: number, y = 0, r = 0.34): void {
  k.lathe([[0, 0], [r * 0.82, 0], [r, r * 0.9], [r * 0.82, r * 2.1], [0, r * 2.1]], x, y, z, M.timber, 10);
  for (const h of [r * 0.35, r * 1.7]) k.cyl(r * 0.96, r * 0.96, 0.05, x, y + h, z, M.iron, 10);
}

export function chest(k: Kit, x: number, z: number, ry = 0, y = 0): void {
  k.box(0.9, 0.42, 0.5, x, y, z, M.timberDark, ry);
  k.put(roll(0.25, 0.9), M.timber, x, y + 0.42, z, { ry, sy: 0.55, sz: 1 });
  for (const e of [-0.3, 0.3]) k.box(0.06, 0.5, 0.53, x + e * Math.cos(ry), y, z - e * Math.sin(ry), M.iron, ry);
}

/** A round painted shield with its iron boss, flat against a side wall. */
export function shield(k: Kit, x: number, y: number, z: number, c: Col, faceX: number, r = 0.4): void {
  k.put(roll(r, 0.06), tint(M.timber, c), x, y, z);
  k.ball(0.09, x + faceX * 0.04, y, z, M.iron, {}, 6);
  k.torus(r, 0.022, x + faceX * 0.03, y, z, M.iron, { ry: Math.PI / 2 }, 16);
}

/** Split fish strung up by the tail under a beam. */
export function stockfish(k: Kit, x: number, y: number, z0: number, z1: number): void {
  k.box(0.06, 0.06, z1 - z0 + 0.3, x, y, (z0 + z1) / 2, M.timber);
  for (let z = z0; z <= z1; z += 0.24) {
    k.box(0.008, 0.18, 0.008, x, y - 0.18, z, M.sack);
    k.ball(0.09, x, y - 0.42, z, tint(M.sack, '#d8cdb0'), { sx: 0.35, sy: 2.6 }, 6);
  }
}

/** Put people down the aisle, the first few walking about. */
export function folk(k: Kit, n: number, rnd: () => number, area: { x0: number; z0: number; x1: number; z1: number }, focus: [number, number], roles: readonly string[] = FOLK): void {
  for (let i = 0; i < n; i++) {
    const x = area.x0 + rnd() * (area.x1 - area.x0);
    const z = area.z0 + rnd() * (area.z1 - area.z0);
    const f: FigSpec = { role: pickOf(roles, rnd()), x, y: 0, z, yaw: facing(x, z, focus[0], focus[1]), gesture: 0.5 };
    k.fig(i % 3 === 2 ? f : { ...f, act: 'roam', area, focus, speed: 0.8, gesture: 0.3, scale: i % 5 === 1 ? 0.7 : 1 });
  }
}

/** Open the floor inside the walls and stand the visitor just inside the door. */
export function enterHall(k: Kit, s: Shell): void {
  walkable(k, [rect(-s.hw + 0.35, -s.hd + 0.35, s.hw - 0.35, s.hd - 0.35)], s.blocked);
  k.start = { x: 0, z: s.hd - 0.8, yaw: Math.PI };
}

/** An upright warp-weighted loom against a side wall (at x), cloth half woven. */
export function loom(k: Kit, x: number, z: number, side: number, weave: Surf = M.cloth): void {
  const o = { rz: side * 0.1 };
  for (const e of [-1, 1]) k.box(0.08, 2, 0.08, x, 0, z + e * 0.6, M.timber, 0, o);
  k.box(0.08, 0.08, 1.4, x - side * 0.19, 1.95, z, M.timber);
  k.box(0.02, 1.1, 1.1, x - side * 0.12, 0.8, z, weave, 0, o);
  for (let i = 0; i < 7; i++) {
    k.box(0.006, 0.4, 0.006, x - side * 0.05, 0.42, z - 0.48 + i * 0.16, M.cloth);
    k.ball(0.045, x - side * 0.05, 0.4, z - 0.48 + i * 0.16, SOAPSTONE, {}, 5);
  }
}

// ---------------------------------------------------------------- homes

function house(k: Kit, v: Visit): void {
  const level = clamp(v.b.level, 1, 8);
  if (level <= 2) return pitHouse(k, v, level);
  if (level <= 5) return longhouse(k, v, level);
  return highHall(k, v, level);
}

const family = (v: Visit): number => clamp(1 + Math.ceil(v.b.pop / 12), 2, 5);

/** Dug into the ground: earth sides to the shoulder, a low thatch roof almost on top of them. */
function pitHouse(k: Kit, v: Visit, level: number): void {
  const rnd = rand(v.b.id + 151);
  const s = shell(k, { W: 4.6 + level * 0.5, D: 5.6 + level * 0.7, H: 1.9, ridge: 3.4, walls: 'wattle', roof: tint(M.thatch, '#7d6a3a') });
  const { hw, hd } = s;
  // the sides of the pit, with a timber lip at the old ground level
  for (const sx of [-1, 1]) {
    k.box(0.18, 1, 2 * hd, sx * (hw - 0.09), 0, 0, EARTH);
    k.box(0.24, 0.08, 2 * hd, sx * (hw - 0.12), 1, 0, M.timber);
    k.box(hw - 0.9, 1, 0.18, sx * (hw / 2 + 0.45), 0, hd - 0.09, EARTH);
  }
  k.box(2 * hw, 1, 0.18, 0, 0, -hd + 0.09, EARTH);
  // the steps up and out
  k.box(1.5, 0.12, 0.3, 0, 0, hd - 0.15, M.timber);
  fireRing(k, s, hw - 1.2, 0.2);
  // a sleeping bench with furs
  k.box(1.1, 0.3, 2, -hw + 0.75, 0, -hd + 1.4, EARTH);
  k.box(1, 0.08, 1.9, -hw + 0.75, 0.3, -hd + 1.4, M.thatch);
  k.box(0.9, 0.07, 1.2, -hw + 0.75, 0.38, -hd + 1.6, FUR, 0.05);
  s.blocked.push(block(-hw + 0.75, -hd + 1.4, 1.1, 2));
  loom(k, hw - 0.35, -hd + 1.2, 1);
  s.blocked.push(block(hw - 0.35, -hd + 1.2, 0.5, 1.4));
  for (let i = 0; i < 3; i++) k.inst('pot', -hw + 0.45, 0, 0.6 + i * 0.4, { tint: '#8b918c', s: 0.9 + rnd() * 0.5 });
  barrel(k, -hw + 0.55, hd - 0.7, 0, 0.3);
  s.blocked.push(circ(-hw + 0.55, hd - 0.7, 0.35));
  folk(k, family(v), rnd, { x0: -0.8, z0: -1, x1: 0.6, z1: hd - 1.6 }, [hw - 1.2, 0.2]);
  enterHall(k, s);
}

/** The long house: one room, the fire down the middle, benches along both walls, a byre smell at the far end. */
function longhouse(k: Kit, v: Visit, level: number): void {
  const rnd = rand(v.b.id + 151);
  const s = shell(k, { W: 6 + (level - 3) * 0.4, D: 11 + (level - 3) * 1.4, H: 2.3, walls: level === 3 ? 'wattle' : 'stave', floor: 'earth', roof: level === 5 ? tint(M.thatch, '#9a8045') : TURF });
  const { hw, hd } = s;
  const zs: number[] = [];
  for (let z = -hd + 2; z < hd - 1.5; z += 2.6) zs.push(z);
  sideBenches(k, s, -hd + 0.2, hd - 2);
  posts(k, s, hw - 1.3, zs);
  hearth(k, s, -0.5, level === 3 ? 2.4 : 3.4);
  // a cauldron on its chain over the fire
  k.cyl(0.008, 0.008, s.ridge - 1.4, 0, 1, -0.5, M.iron, 4);
  k.lathe([[0, 0], [0.22, 0.05], [0.3, 0.2], [0.24, 0.32]], 0, 0.7, -0.5, M.iron, 10);
  loom(k, -hw + 0.3, hd - 1.2, -1);
  s.blocked.push(block(-hw + 0.3, hd - 1.2, 0.5, 1.4));
  chest(k, hw - 0.7, hd - 1.1, Math.PI / 2);
  s.blocked.push(block(hw - 0.7, hd - 1.1, 0.6, 0.9));
  barrel(k, -1.2, -hd + 0.6);
  barrel(k, -0.4, -hd + 0.55);
  s.blocked.push(rect(-1.6, -hd, 0, -hd + 1));
  if (level >= 4) {
    table(k, 1, -hd + 0.8, 1.3, 0.7, 0.7, M.timber, M.timberDark);
    for (let i = 0; i < 3; i++) k.inst('bowl', 0.6 + i * 0.4, 0.7, -hd + 0.8, { tint: '#8b918c' });
    s.blocked.push(block(1, -hd + 0.8, 1.3, 0.7));
    for (const z of [-2, 1]) shield(k, hw - 0.1, 1.7, z, pickOf(SHIELD_PAINT, rnd()), -1);
  }
  if (level >= 5) {
    for (const z of [-3, 0.5]) curtain(k, -hw + 0.12, 0.7, z, 1.4, 1.2, 'x', M.clothRed);
    stockfish(k, 1.4, s.H - 0.1, -hd + 1, -hd + 2.4);
  }
  folk(k, family(v), rnd, { x0: 0.7, z0: -hd + 1.5, x1: hw - 1.5, z1: hd - 2 }, [0, -0.5]);
  enterHall(k, s);
}

/** A chief's hall: carved posts, woven hangings, the high seat and shields on the walls. */
function highHall(k: Kit, v: Visit, level: number): void {
  const rnd = rand(v.b.id + 151);
  const s = shell(k, { W: 9 + (level - 6) * 0.8, D: 16 + (level - 6), H: 3, floor: 'plank', roof: tint(M.thatch, '#9a8045') });
  const { hw, hd } = s;
  const zs: number[] = [];
  for (let z = -hd + 2.8; z < hd - 2; z += 2.7) zs.push(z);
  sideBenches(k, s, -hd + 2.4, hd - 2.2, 1.3);
  posts(k, s, hw - 1.7, zs, true);
  hearth(k, s, 0.2, 5);
  highSeat(k, s, -hd + 1.1);
  let i = 0;
  for (let z = -hd + 2.6; z < hd - 2.4; z += 2.4, i++)
    for (const sx of [-1, 1]) {
      if (level >= 7 || i % 2 === 0) curtain(k, sx * (hw - 0.12), 0.6, z, 1.7, 1.6, 'x', i % 2 ? M.clothBlue : M.clothRed);
      shield(k, sx * (hw - 0.2), 2.5, z + (i % 2 ? 0.3 : -0.3), SHIELD_PAINT[(i + (sx > 0 ? 2 : 0)) % SHIELD_PAINT.length], -sx, 0.35);
    }
  chest(k, -hw + 0.8, hd - 1.2, Math.PI / 2);
  chest(k, hw - 0.8, hd - 1.2, Math.PI / 2);
  s.blocked.push(block(-hw + 0.8, hd - 1.2, 0.6, 0.9), block(hw - 0.8, hd - 1.2, 0.6, 0.9));
  if (level === 8) {
    loom(k, -hw + 0.3, -hd + 1.2, -1, M.clothGreen);
    for (const sx of [-1, 1]) {
      torch(k, sx * 1.6, 2, -hd + 0.5, 1.6, 12);
    }
    s.blocked.push(block(-hw + 0.3, -hd + 1.2, 0.5, 1.4));
  }
  k.fig({ role: 'taxman', x: 0, y: 0.1, z: -hd + 1.3, yaw: 0, gesture: 0.6, scale: 1.05 });
  folk(k, family(v), rnd, { x0: 0.8, z0: -hd + 3, x1: hw - 2, z1: hd - 2.4 }, [0, 0]);
  enterHall(k, s);
}

/** The carved seat at the head of the hall, between its two pillars. */
export function highSeat(k: Kit, s: Shell, z: number): void {
  k.box(2.6, 0.1, 1.4, 0, 0, z, M.timber);
  k.box(1, 0.45, 0.7, 0, 0.1, z - 0.2, M.timberDark);
  k.box(1, 1.3, 0.12, 0, 0.55, z - 0.55, M.timberDark);
  k.box(0.9, 0.08, 0.6, 0, 0.55, z - 0.2, FUR);
  for (const sx of [-1, 1]) {
    k.cyl(0.11, 0.13, 2.4, sx * 0.7, 0.1, z - 0.45, M.timber, 8);
    k.ball(0.16, sx * 0.7, 2.6, z - 0.45, tint(M.timber, '#b58a2e'), { sy: 1.2 }, 8);
    k.ball(0.1, sx * 0.7, 2.66, z - 0.3, M.timber, { sz: 1.6 }, 6);
  }
  s.blocked.push(block(0, z - 0.3, 2.6, 1));
}

// ---------------------------------------------------------------- storehouse, store barn and the jarl's hall

function store(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 101);
  const goods = (v.b.kind as string) === 'warehouse';
  const s = shell(k, { W: 9, D: 13, H: 2.8, floor: 'plank' });
  const { hw, hd } = s;
  k.daylit = 0.4;
  const stock = goods ? 0.75 : clamp(0.2 + v.b.food / 1600, 0.2, 1);
  posts(k, s, 2.1, [-3, 1]);
  // barrels down one side
  const barrels = Math.round(4 + stock * 7);
  for (let i = 0; i < barrels; i++) {
    barrel(k, hw - 0.55, -hd + 0.8 + i * 0.85);
    if (i % 3 === 0) barrel(k, hw - 0.55, -hd + 0.8 + i * 0.85, 0.72, 0.3);
  }
  // chests or sacks down the other
  if (goods) for (let i = 0; i < 6; i++) for (let l = 0; l < 1 + Math.floor(rnd() * 3); l++) chest(k, -hw + 0.6, -hd + 1 + i * 1.6, Math.PI / 2, l * 0.56);
  else for (let i = 0; i < Math.round(2 + stock * 3); i++) sackPile(k, -hw + 1.2, -hd + 1.6 + i * 2, 3, 2, Math.round(1 + stock * 2), rnd, false);
  if (goods) {
    heap(k, -1, -hd + 1, 0.8, 0.5, FUR);
    for (let i = 0; i < 5; i++) k.box(1.1, 0.1, 0.7, 1.1, i * 0.1, -hd + 0.9, i % 2 ? FUR : PELT, i * 0.12);
  } else {
    sackPile(k, 0, -hd + 1, 4, 2, 3, rnd);
  }
  for (const x of [-1.4, 0, 1.4]) stockfish(k, x, s.H - 0.1, -hd + 2.2, -hd + 4.6);
  brazier(k, -1.6, hd - 1, 1.2, 11, 0.6);
  torch(k, 2.1, 2.1, 1.25, 1.6, 12);
  s.blocked.push(rect(-hw, -hd, -hw + 2.1, hd - 1.5), rect(hw - 1.2, -hd, hw, hd - 1.5), rect(-1.9, -hd, 1.9, -hd + 1.7), circ(-1.6, hd - 1, 0.4));
  folk(k, clamp(v.b.workers, 1, 5), rnd, { x0: -1.4, z0: -hd + 2.4, x1: 1.4, z1: hd - 2 }, [hw, 0], ['porter', 'porter', 'taxman', 'attendant']);
  enterHall(k, s);
}

function feastHall(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 107);
  const s = shell(k, { W: 12, D: 19, H: 3.3, floor: 'plank', roof: tint(M.thatch, '#9a8045') });
  const { hw, hd } = s;
  posts(k, s, 1.7, [-5.4, -2.4, 0.6, 3.6, 6.6], true);
  hearth(k, s, 0.4, 6);
  highSeat(k, s, -hd + 1.2);
  table(k, 0, -hd + 2.8, 3.4, 0.8, 0.76, M.timber, M.timberDark);
  s.blocked.push(block(0, -hd + 2.8, 3.4, 0.8));
  const places: [number, number, number][] = [];
  for (const sx of [-1, 1]) {
    const x = sx * 3.6;
    table(k, x, 0.2, 1, 9, 0.72, M.timber, M.timberDark);
    bench(k, x - 0.85, 0.2, 0.4, 9);
    bench(k, x + 0.85, 0.2, 0.4, 9);
    for (let z = -3.8; z <= 4.4; z += 1.1) {
      k.inst('bowl', x + (rnd() - 0.5) * 0.3, 0.72, z, { tint: '#8b918c' });
      k.lathe([[0.02, 0], [0.05, 0.1], [0.08, 0.17]], x + (rnd() - 0.5) * 0.4, 0.72, z + 0.35, tint(M.sack, '#d8cdb0'), 7);
      places.push([x + (rnd() < 0.5 ? -1 : 1) * 1.45, z, sx]);
    }
    s.blocked.push(block(x, 0.2, 2.2, 9));
    let i = 0;
    for (let z = -6.5; z <= 7; z += 2.7, i++) {
      curtain(k, sx * (hw - 0.12), 0.7, z, 1.8, 1.8, 'x', i % 2 ? M.clothBlue : M.clothRed);
      shield(k, sx * (hw - 0.22), 2.75, z, SHIELD_PAINT[(i + (sx > 0 ? 1 : 3)) % SHIELD_PAINT.length], -sx, 0.38);
    }
    barrel(k, sx * (hw - 0.6), hd - 0.8, 0, 0.45);
    barrel(k, sx * (hw - 1.5), hd - 0.7);
    s.blocked.push(rect(sx > 0 ? hw - 1.9 : -hw, hd - 1.3, sx > 0 ? hw : -hw + 1.9, hd));
    torch(k, sx * 1.4, 2.4, -hd + 0.5, 1.8, 13);
  }
  k.fig({ role: 'taxman', x: 0, y: 0.1, z: -hd + 1.4, yaw: 0, gesture: 0.8, scale: 1.08 });
  k.fig({ role: 'actor', x: -0.9, y: 0, z: -hd + 4, yaw: 0.2, gesture: 1 });
  const guests = clamp(6 + v.b.workers, 8, v.coarse ? 12 : 20);
  for (let i = 0; i < guests; i++) {
    const [x, z, sx] = places[(i * 7) % places.length];
    k.fig({ role: pickOf(FOLK, rnd()), x, y: 0, z, yaw: Math.sign(sx * 3.6 - x) * (Math.PI / 2), gesture: 0.8 });
  }
  folk(k, 3, rnd, { x0: 0.8, z0: -4, x1: 1.3, z1: 5 }, [0, 0], ['seller', 'attendant']);
  enterHall(k, s);
}

// ---------------------------------------------------------------- hof and holy grove

/** A god-post: a trunk carved with a bearded face, banded and painted. */
function godPost(k: Kit, x: number, z: number, h: number, c: Col): void {
  k.cyl(0.24, 0.3, h, x, 0, z, M.timberDark, 9);
  k.ball(0.27, x, h - 0.45, z, M.timber, { sy: 1.35 }, 10);
  for (const e of [-1, 1]) k.ball(0.05, x + e * 0.1, h - 0.36, z + 0.24, M.dark, {}, 5);
  k.box(0.07, 0.2, 0.1, x, h - 0.58, z + 0.26, M.timber);
  k.cyl(0.14, 0.04, 0.5, x, h - 1.15, z + 0.24, M.timberLight, 6);
  k.cyl(0.18, 0.28, 0.22, x, h - 0.06, z, tint(M.timber, c), 9);
  for (const y of [0.35, 0.75, h * 0.5]) k.cyl(0.31, 0.31, 0.08, x, y, z, tint(M.timber, c), 9);
}

/** A carved soapstone offering bowl on a stone. */
function offeringBowl(k: Kit, x: number, z: number): void {
  k.cyl(0.3, 0.42, 0.8, x, 0, z, M.stoneDark, 8);
  k.lathe([[0.06, 0], [0.32, 0.1], [0.4, 0.24], [0.33, 0.24], [0.1, 0.12]], x, 0.8, z, SOAPSTONE, 14);
  k.cyl(0.26, 0.26, 0.02, x, 0.98, z, tint(M.clay, '#6e1f18'), 12);
}

function hof(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 211);
  const s = shell(k, { W: 8, D: 12, H: 3.2, ridge: 6.4, floor: 'plank' });
  const { hw, hd } = s;
  k.daylit = 0.35;
  sideBenches(k, s, -hd + 0.2, hd - 1.8, 0.8);
  posts(k, s, 2.3, [-2.6, 0.6, 3.6], true);
  k.box(5, 0.3, 1.6, 0, 0, -hd + 1, M.stoneDark);
  godPost(k, 0, -hd + 0.8, 3.2, '#8f2f22');
  godPost(k, -1.6, -hd + 1, 2.6, '#2f4a5e');
  godPost(k, 1.6, -hd + 1, 2.6, '#46603a');
  // the hammer, the spear and the golden ring
  k.box(0.09, 0.5, 0.09, -1.6, 0.9, -hd + 1.35, M.timber);
  k.box(0.34, 0.18, 0.16, -1.6, 1.4, -hd + 1.35, M.iron);
  k.cyl(0.02, 0.02, 2.6, 0.45, 0.3, -hd + 1.1, M.timberLight, 6);
  k.cyl(0, 0.05, 0.35, 0.45, 2.9, -hd + 1.1, M.iron, 6);
  k.torus(0.18, 0.035, 0, 0.9, -hd + 1.3, M.gold);
  offeringBowl(k, 0, -hd + 2.8);
  hearth(k, s, 0.9, 2.4);
  for (const sx of [-1, 1]) {
    torch(k, sx * 2.7, 2.2, -hd + 0.6, 1.8, 12);
    curtain(k, sx * (hw - 0.12), 0.9, -2, 1.6, 1.6, 'x', M.clothRed);
  }
  s.blocked.push(rect(-2.6, -hd, 2.6, -hd + 1.9), circ(0, -hd + 2.8, 0.55));
  k.fig({ role: 'priest', x: 0, y: 0, z: -hd + 3.6, yaw: Math.PI, gesture: 1 });
  folk(k, clamp(2 + Math.round(v.pop / 120), 2, 6), rnd, { x0: 0.8, z0: -2, x1: 1.8, z1: 3.6 }, [0, -hd + 1]);
  enterHall(k, s);
}

function grove(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 223);
  landscape(k, '#65784a');
  const R = 6;
  k.annulus(0, R - 0.4, 0, 0, Math.PI * 2, 32, tint(M.soil, '#77804c'));
  // the standing stones, left open towards the way in
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    if (Math.abs(Math.sin(a / 2)) < 0.2) continue;
    k.box(0.5, 0.8 + rnd() * 0.7, 0.3, Math.sin(a) * R, 0, Math.cos(a) * R, SOAPSTONE, a, { rz: (rnd() - 0.5) * 0.12 });
  }
  // the sacred tree and the strips of cloth tied to it
  const tz = -2.2;
  k.cyl(0.38, 0.62, 2.8, 0, 0, tz, M.timberDark, 9);
  for (const [x, y, z, r] of [[0, 4, 0, 1.7], [-1.3, 3.4, 0.2, 1.1], [1.3, 3.5, -0.2, 1.2], [0.2, 5.1, 0, 1.1]] as const) k.ball(r, x, y, tz + z, tint(M.leaf, '#4e6b33'), { sy: 0.8 }, 10);
  for (const e of [-1, 1]) k.put(new THREE.CylinderGeometry(0.09, 0.14, 1.5, 6), M.timberDark, e * 0.55, 2.7, tz, { rz: e * -0.8 });
  for (let i = 0; i < 6; i++) k.box(0.07, 0.5, 0.02, -0.9 + i * 0.36, 2.2 + (i % 2) * 0.3, tz + 0.75, i % 3 ? M.clothRed : M.cloth);
  offeringBowl(k, 0, 0);
  for (const e of [-1, 1]) {
    k.cyl(0.06, 0.08, 1.6, e * 2.4, 0, -0.6, M.timberDark, 6);
    torch(k, e * 2.4, 2, -0.6, 1.8, 14);
  }
  k.fig({ role: 'priest', x: -0.9, y: 0, z: 0.2, yaw: 1.4, gesture: 1 });
  folk(k, clamp(1 + Math.round(v.pop / 150), 1, 4), rnd, { x0: 1, z0: 0.8, x1: 3.4, z1: 3.4 }, [0, 0]);
  walkable(k, [circ(0, 0, R - 0.6)], [circ(0, tz, 0.85), circ(0, 0, 0.6), circ(-2.4, -0.6, 0.25), circ(2.4, -0.6, 0.25)]);
  k.size = { w: 2 * R, d: 2 * R };
  k.start = { x: 0, z: R - 1.2, yaw: Math.PI };
}

// ---------------------------------------------------------------- bath-house

function bathHouse(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id * 7 + 11);
  const s = shell(k, { W: 6.6, D: 8.4, H: 2.3, floor: 'plank', roof: TURF });
  const { hw, hd } = s;
  k.daylit = 0.25;
  // the stove of hot stones, a fire under it
  const oz = -hd + 1.5;
  k.box(1.8, 0.45, 1.4, 0, 0, oz, M.stoneDark);
  k.glowBox(0.6, 0.26, 0.06, 0, 0.08, oz + 0.72, '#ff6a1e');
  for (let i = 0; i < 26; i++) k.ball(0.13 + rnd() * 0.07, (rnd() - 0.5) * 1.4, 0.52 + rnd() * 0.22, oz + (rnd() - 0.5) * 1, tint(M.stone, rnd() < 0.5 ? '#6d6a63' : '#57534c'), { sy: 0.75 }, 6);
  k.lamp(0, 0.2, oz + 0.9, 1.7, 9, 0);
  k.steam.push({ x0: -0.8, z0: oz - 0.5, x1: 0.8, z1: oz + 0.5, y: 0.8, rise: 2.4, count: 9, size: 0.8 });
  // two steps of plank benches down each side
  for (const sx of [-1, 1]) {
    k.box(0.7, 0.45, 5.4, sx * (hw - 0.4), 0, -0.2, M.timber);
    k.box(0.45, 0.9, 5.4, sx * (hw - 0.25), 0, -0.2, M.timberDark);
    k.box(0.5, 0.05, 1.2, sx * (hw - 0.45), 0.45, -1.4 * sx, M.cloth);
    s.blocked.push(block(sx * (hw - 0.4), -0.2, 0.7, 5.4));
    torch(k, sx * (hw - 0.3), 1.9, 2.8, 1.2, 9);
  }
  // buckets, ladle and birch twigs
  for (const [x, z] of [[-1.4, oz + 0.2], [1.4, oz + 0.5], [-hw + 0.5, hd - 0.7], [-hw + 0.95, hd - 0.6]] as const) {
    k.inst('bucket', x, 0, z, { tint: '#b79a78' });
    s.blocked.push(circ(x, z, 0.22));
  }
  k.box(0.04, 0.04, 0.9, -1.4, 0.3, oz + 0.3, M.timberLight, 0.6);
  for (let i = 0; i < 4; i++) {
    k.cyl(0.015, 0.015, 0.45, hw - 0.12, 1.15, hd - 1.8 + i * 0.3, M.timber, 5);
    k.ball(0.11, hw - 0.14, 1.12, hd - 1.8 + i * 0.3, M.leaf, { sy: 1.5 }, 6);
  }
  s.blocked.push(block(0, oz, 1.8, 1.4));
  k.fig({ role: 'attendant', x: -1.1, y: 0, z: oz + 1.1, yaw: 2.4, gesture: 1 });
  folk(k, clamp(2 + Math.round(v.pop / 100), 2, v.coarse ? 4 : 6), rnd, { x0: -1.8, z0: -1.4, x1: 1.8, z1: hd - 2 }, [0, oz], ['settler', 'buyer', 'seller', 'porter']);
  enterHall(k, s);
}

// ---------------------------------------------------------------- skald's hall and saga teller

function saga(k: Kit, v: Visit, big: boolean): void {
  const rnd = rand(v.b.id + 229);
  const s = shell(k, big ? { W: 10, D: 14, H: 3, floor: 'plank' } : { W: 7, D: 9.5, H: 2.4 });
  const { hw, hd } = s;
  posts(k, s, hw - 1.2, big ? [-3, 0.5, 4] : [-1.5, 2], true);
  const teller = -hd + 1.3;
  highSeat(k, s, teller);
  fireRing(k, s, 0, teller + 1.9);
  // listeners' benches in rows, a way left down the middle
  const rows = big ? 4 : 2;
  const off = big ? 2.1 : 1.6;
  for (let r = 0; r < rows; r++) {
    const z = teller + 3.4 + r * 1.4;
    for (const sx of [-1, 1]) {
      bench(k, sx * off, z, big ? 2.4 : 1.8, 0.4);
      s.blocked.push(block(sx * off, z, big ? 2.4 : 1.8, 0.4, 0.05));
      for (let i = 0; i < (big && !v.coarse ? 2 : 1); i++) {
        const x = sx * off + (i ? 0.55 : -0.45) * sx;
        k.fig({ role: pickOf(FOLK, rnd()), x, y: 0, z: z + 0.35, yaw: facing(x, z, 0, teller), gesture: 0.15, scale: rnd() < 0.25 ? 0.7 : 1 });
      }
    }
  }
  for (const sx of [-1, 1]) {
    torch(k, sx * 1.7, 2.1, -hd + 0.5, 1.6, 11);
    curtain(k, sx * (hw - 0.12), 0.7, -hd + 2.4, 1.6, 1.5, 'x', big ? M.clothBlue : M.clothRed);
    for (let i = 0; i < (big ? 3 : 1); i++) shield(k, sx * (hw - 0.2), 1.9, -0.5 + i * 2.2, pickOf(SHIELD_PAINT, rnd()), -sx, 0.34);
  }
  k.fig({ role: big ? 'actor' : 'librarian', x: 0.35, y: 0, z: teller + 0.9, yaw: 0, gesture: 1 });
  enterHall(k, s);
}

// ---------------------------------------------------------------- rune master

/** A raised stone with a serpent band of red runes. */
export function runeStone(k: Kit, x: number, z: number, h: number): void {
  k.box(h * 0.6, h, 0.24, x, 0, z, SOAPSTONE);
  k.ball(h * 0.3, x, h, z, SOAPSTONE, { sy: 0.55, sz: 0.4 }, 10);
  k.torus(h * 0.2, 0.018, x, h * 0.62, z + 0.125, tint(M.stone, '#8f2f22'));
  for (let i = 0; i < 6; i++) k.box(0.018, 0.14, 0.012, x - h * 0.22 + i * h * 0.088, h * 0.2, z + 0.125, tint(M.stone, '#8f2f22'), 0, { rz: i % 2 ? 0.4 : -0.15 });
}

function runes(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 233);
  const s = shell(k, { W: 6.4, D: 8.6, H: 2.3, walls: 'wattle' });
  const { hw, hd } = s;
  fireRing(k, s, hw - 1.3, 0.4);
  runeStone(k, -0.8, -hd + 0.8, 1.7);
  s.blocked.push(block(-0.8, -hd + 0.8, 1.2, 0.5));
  table(k, -hw + 0.8, -0.6, 1, 2.6, 0.72, M.timber, M.timberDark);
  s.blocked.push(block(-hw + 0.8, -0.6, 1, 2.6));
  // carved staves, on the table and in a bundle
  for (let i = 0; i < 9; i++) {
    const z = -1.7 + i * 0.27;
    k.box(0.55, 0.035, 0.05, -hw + 0.8, 0.72, z, M.timberLight, (rnd() - 0.5) * 0.5);
    for (let j = 0; j < 3; j++) k.box(0.012, 0.004, 0.04, -hw + 0.65 + j * 0.13, 0.756, z, M.charcoal, 0.5);
  }
  for (let i = 0; i < 7; i++) k.cyl(0.018, 0.022, 1.3 + rnd() * 0.5, hw - 0.5 + (rnd() - 0.5) * 0.2, 0, -hd + 0.6 + (rnd() - 0.5) * 0.2, M.timberLight, 5);
  barrel(k, hw - 0.5, -hd + 0.6, 0, 0.24);
  s.blocked.push(circ(hw - 0.5, -hd + 0.6, 0.35));
  for (const z of [-0.2, 1.3]) {
    bench(k, 0.1, z, 1.6, 0.35, 0.36);
    s.blocked.push(block(0.1, z, 1.6, 0.35, 0.05));
  }
  torch(k, -1.9, 1.9, -hd + 0.45, 1.4, 9);
  k.fig({ role: 'teacher', x: 0.5, y: 0, z: -hd + 1.6, yaw: -0.2, gesture: 1 });
  const pupils = clamp(2 + Math.ceil(v.b.workers / 3), 2, 6);
  for (let i = 0; i < pupils; i++) {
    const x = -0.45 + (i % 3) * 0.55;
    const z = 0.15 + Math.floor(i / 3) * 1.5;
    k.fig({ role: pickOf(FOLK, rnd()), x, y: 0, z, yaw: facing(x, z, 0.4, -hd + 1.6), scale: 0.66, gesture: 0.3 });
  }
  enterHall(k, s);
}

// ---------------------------------------------------------------- healer and comb-maker

function herbs(k: Kit, x: number, y: number, z0: number, z1: number, rnd: () => number): void {
  k.box(0.05, 0.05, z1 - z0 + 0.3, x, y, (z0 + z1) / 2, M.timber);
  const tints = ['#6d8244', '#8b8a55', '#7a6a8a', '#a08a48'];
  for (let z = z0; z <= z1; z += 0.34) {
    k.box(0.008, 0.16, 0.008, x, y - 0.16, z, M.sack);
    k.cyl(0.02, 0.1, 0.32, x, y - 0.46, z, tint(M.leaf, pickOf(tints, rnd())), 7);
  }
}

function healer(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 239);
  const s = shell(k, { W: 6.6, D: 9, H: 2.4, walls: 'wattle' });
  const { hw, hd } = s;
  fireRing(k, s, 0, -1.4);
  k.cyl(0.008, 0.008, s.ridge - 1.3, 0, 0.95, -1.4, M.iron, 4);
  k.lathe([[0, 0], [0.18, 0.04], [0.24, 0.18], [0.2, 0.27]], 0, 0.7, -1.4, M.iron, 10);
  for (const [i, [x, z]] of ([[-hw + 0.75, -2.2], [-hw + 0.75, 0.4], [hw - 0.75, -2.2]] as const).entries()) {
    k.box(1, 0.3, 1.9, x, 0, z, M.timber);
    k.box(0.92, 0.08, 1.8, x, 0.3, z, M.thatch);
    k.box(0.9, 0.06, 1.1, x, 0.38, z + 0.3, i % 2 ? M.cloth : FUR);
    k.box(0.5, 0.1, 0.3, x, 0.38, z - 0.65, PELT);
    if (i < 2) k.fig({ role: 'settler', x, y: 0.5, z: z + 0.1, yaw: 0, lie: true });
    s.blocked.push(block(x, z, 1, 1.9));
  }
  for (const x of [-1.2, 1.2]) herbs(k, x, s.H - 0.1, -hd + 0.5, -0.4, rnd);
  table(k, hw - 0.7, 1.4, 0.8, 1.6, 0.76, M.timber, M.timberDark);
  for (let i = 0; i < 4; i++) k.inst('pot', hw - 0.7, 0.76, 0.85 + i * 0.36, { tint: '#8b918c', s: 0.7 });
  k.inst('bowl', hw - 0.9, 0.76, 1.9, { tint: '#8b918c' });
  potShelf(k, hw - 0.18, 1.6, 1.4, 2, false, rnd, 'pot', ['#8b918c', '#a5714c'], 0.8);
  s.blocked.push(block(hw - 0.7, 1.4, 0.8, 1.6));
  torch(k, -hw + 0.3, 1.9, 2.4, 1.3, 9);
  k.fig({ role: 'doctor', x: -hw + 1.7, y: 0, z: -2, yaw: -1.57, gesture: 0.8 });
  folk(k, clamp(v.b.workers - 1, 1, 3), rnd, { x0: -1.2, z0: 0.4, x1: 1.4, z1: hd - 1.8 }, [0, -1.4], ['attendant', 'doctor', 'seller']);
  enterHall(k, s);
}

function antler(k: Kit, x: number, y: number, z: number, ry: number): void {
  const bone = tint(M.sack, '#e3d8bd');
  const o = { ry, rz: 1.25 };
  k.put(new THREE.CylinderGeometry(0.018, 0.035, 0.62, 5), bone, x, y, z, o);
  for (const [at, turn] of [[-0.14, 0.5], [0.05, -0.2], [0.22, 0.4]] as const) k.put(new THREE.CylinderGeometry(0.008, 0.02, 0.24, 5), bone, x - at * Math.cos(ry), y + 0.08, z + at * Math.sin(ry), { ry, rz: turn });
}

function combMaker(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 241);
  const s = shell(k, { W: 5.8, D: 7.6, H: 2.2, walls: 'wattle' });
  const { hw, hd } = s;
  fireRing(k, s, hw - 1.2, 0.8);
  table(k, -hw + 0.75, -0.8, 0.9, 2.4, 0.74, M.timber, M.timberDark);
  for (let i = 0; i < 3; i++) antler(k, -hw + 0.75, 0.78, -1.6 + i * 0.45, rnd() * 2 - 1);
  for (let i = 0; i < 4; i++) {
    const z = -0.4 + i * 0.2;
    k.box(0.22, 0.02, 0.05, -hw + 0.75, 0.74, z, PELT);
    for (let t = 0; t < 8; t++) k.box(0.01, 0.014, 0.06, -hw + 0.66 + t * 0.026, 0.74, z + 0.05, PELT);
  }
  s.blocked.push(block(-hw + 0.75, -0.8, 0.9, 2.4));
  // antlers waiting on the far wall
  k.box(3, 0.08, 0.08, 0, 1.7, -hd + 0.1, M.timber);
  for (let i = 0; i < 5; i++) antler(k, -1.2 + i * 0.6, 1.5, -hd + 0.2, rnd() * 0.6);
  chest(k, hw - 0.7, -hd + 0.6);
  s.blocked.push(block(hw - 0.7, -hd + 0.6, 0.9, 0.5));
  stool(k, 0, -0.4);
  stool(k, -hw + 1.6, -1);
  s.blocked.push(circ(0, -0.4, 0.3), circ(-hw + 1.6, -1, 0.3));
  torch(k, -1.6, 1.8, -hd + 0.45, 1.3, 9);
  k.fig({ role: 'barber', x: -hw + 1.55, y: 0, z: -1, yaw: -1.57, gesture: 1 });
  k.fig({ role: 'settler', x: 0, y: -0.25, z: -0.4, yaw: -1.3, gesture: 0.1 });
  folk(k, clamp(v.b.workers - 1, 1, 2), rnd, { x0: -0.4, z0: 0.6, x1: 0.6, z1: hd - 1.6 }, [-hw, -1]);
  enterHall(k, s);
}

function stool(k: Kit, x: number, z: number): void {
  k.cyl(0.22, 0.22, 0.07, x, 0.34, z, M.timber, 9);
  for (let i = 0; i < 3; i++) k.cyl(0.03, 0.04, 0.34, x + Math.sin(i * 2.1) * 0.13, 0, z + Math.cos(i * 2.1) * 0.13, M.timberDark, 5);
}

// ---------------------------------------------------------------- games field

/** Stakes and rope round a square of ground. */
export function ropedGround(k: Kit, hw: number, hd: number): void {
  const pts: V3[] = [];
  for (let x = -hw; x <= hw + 0.01; x += hw / 2) pts.push([x, 0, -hd], [x, 0, hd]);
  for (let z = -hd + hd / 3; z < hd - 0.1; z += hd / 3) pts.push([-hw, 0, z], [hw, 0, z]);
  for (const [x, , z] of pts) k.cyl(0.05, 0.07, 1.1, x, 0, z, M.timber, 6);
  for (const y of [0.65, 0.95]) {
    for (const z of [-hd, hd]) k.box(2 * hw, 0.03, 0.03, 0, y, z, M.sack);
    for (const x of [-hw, hw]) k.box(0.03, 0.03, 2 * hd, x, y, 0, M.sack);
  }
}

function gamesField(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id * 3 + 29);
  landscape(k, '#6f8048');
  const hw = 6;
  const hd = 8;
  const pw = 10.5;
  const pd = 12.5;
  k.flat(-hw, -hd, hw, hd, 0, tint(M.soil, '#8a764f'));
  ropedGround(k, hw, hd);
  // grass banks to sit and shout from, on three sides
  const stand: [number, number, number][] = [];
  for (let t = 0; t < 3; t++) {
    const y = 0.35 * (t + 1);
    const at = t * 0.9;
    for (const sx of [-1, 1]) {
      k.box(0.9, y, 2 * pd, sx * (pw + 0.45 + at), 0, 0, TURF);
      for (let z = -pd + 1; z < pd - 1; z += 1.5) stand.push([sx * (pw + 0.45 + at), y, z]);
    }
    k.box(2 * pw, y, 0.9, 0, 0, -pd - 0.45 - at, TURF);
    for (let x = -pw + 1; x < pw - 0.5; x += 1.5) stand.push([x, y, -pd - 0.45 - at]);
  }
  for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd]] as const) {
    k.cyl(0.06, 0.08, 2.6, x, 0, z, M.timberDark, 6);
    k.box(0.7, 0.9, 0.04, x + 0.38, 1.6, z, x * z > 0 ? M.clothRed : M.clothBlue);
    torch(k, x, 3, z, 2, 20);
  }
  const pairs = clamp(Math.round(v.b.workers / 3), 1, 3);
  for (let p = 0; p < pairs; p++) {
    const focus: [number, number] = [(p % 2) * 2 - 1, (p - (pairs - 1) / 2) * 4.4];
    for (const side of [0, 1]) k.fig({ role: 'gladiator', x: focus[0] + (side ? 1.2 : -1.2), y: 0, z: focus[1], yaw: 0, act: 'duel', focus, side, pair: 0.13 + p * 0.31, tint: side ? '#ffe9d6' : '#ffffff' });
  }
  const crowd = clamp(Math.round(16 + v.pop / 6), 16, v.coarse ? 36 : 70);
  for (let i = 0; i < crowd; i++) {
    const [x, y, z] = stand[(i * 17) % stand.length];
    k.fig({ role: pickOf(FOLK, rnd()), x, y, z, yaw: facing(x, z, 0, 0), act: 'cheer', gesture: 0.5 });
  }
  walkable(k, [rect(-pw + 0.3, -pd + 0.3, pw - 0.3, pd - 0.3)], [rect(-hw - 0.3, -hd - 0.3, hw + 0.3, hd + 0.3)]);
  k.size = { w: 2 * pw, d: 2 * pd };
  k.start = { x: 0, z: pd - 1.6, yaw: Math.PI };
}

// ---------------------------------------------------------------- Thing stead, steward's hall and the other posts

function steward(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 131);
  const kind = v.b.kind as string;
  const s = shell(k, { W: 8.4, D: 11, H: 2.9, floor: 'plank' });
  const { hw, hd } = s;
  posts(k, s, hw - 1.1, [-2.4, 2.4], true);
  // benches set in a square, the speaking place in the middle
  for (const sx of [-1, 1]) {
    bench(k, sx * 2.3, -1.2, 0.45, 3.4);
    s.blocked.push(block(sx * 2.3, -1.2, 0.45, 3.4));
    bench(k, sx * 1.4, 0.9, 1.3, 0.45);
    s.blocked.push(block(sx * 1.4, 0.9, 1.3, 0.45));
  }
  bench(k, 0, -3.3, 3.2, 0.45);
  s.blocked.push(block(0, -3.3, 3.2, 0.45));
  fireRing(k, s, 0, -1.2);
  // the counting table: scales, weights, tally sticks
  const tz = -hd + 0.9;
  table(k, 0, tz, 2.2, 0.8, 0.8, M.timber, M.timberDark);
  k.cyl(0.02, 0.05, 0.4, -0.55, 0.8, tz, M.bronze, 7);
  k.box(0.6, 0.025, 0.025, -0.55, 1.19, tz, M.bronze);
  for (const e of [-1, 1]) {
    k.box(0.006, 0.2, 0.006, -0.55 + e * 0.28, 0.99, tz, M.iron);
    k.lathe([[0, 0], [0.09, 0.015], [0.11, 0.035]], -0.55 + e * 0.28, 0.97, tz, M.bronze, 9);
  }
  for (let i = 0; i < 8; i++) k.box(0.035, 0.02, 0.34, 0.15 + i * 0.09, 0.8, tz + (rnd() - 0.5) * 0.15, M.timberLight, (rnd() - 0.5) * 0.3);
  s.blocked.push(block(0, tz, 2.2, 0.8));
  chest(k, hw - 0.7, -hd + 0.7);
  s.blocked.push(block(hw - 0.7, -hd + 0.7, 0.9, 0.5));
  if (kind === 'prefecture') {
    for (let i = 0; i < 4; i++) k.inst('bucket', -hw + 0.4, 0, 1.2 + i * 0.45, { tint: '#b79a78' });
    for (let i = 0; i < 4; i++) tool(k, hw - 0.2, 1 + i * 0.3, 2.2, 0.08, 0);
  } else if (kind === 'engineer') {
    for (let i = 0; i < 6; i++) k.box(0.14, 0.1, 2.6, -hw + 0.3, i * 0.11, 2, i % 2 ? M.timber : M.timberLight);
    tool(k, hw - 0.2, 1.4, 1.7, 0.1, 0, 'pick');
    tool(k, hw - 0.2, 2, 1.5, 0.1, 0, 'blade');
  } else if (kind === 'dock' || kind === 'tradepost') {
    for (let i = 0; i < 4; i++) barrel(k, -hw + 0.45, 1 + i * 0.75, 0, 0.3);
    for (let i = 0; i < 5; i++) k.box(0.7, 0.09, 1, hw - 0.45, i * 0.09, 2, i % 2 ? FUR : PELT, i * 0.1);
  } else {
    for (const sx of [-1, 1]) curtain(k, sx * (hw - 0.12), 0.8, -0.8, 1.6, 1.5, 'x', M.clothBlue);
  }
  s.blocked.push(rect(-hw, 0.6, -hw + 0.8, 3.8), rect(hw - 0.85, 0.8, hw, 2.8));
  for (const sx of [-1, 1]) torch(k, sx * 1.8, 2.1, -hd + 0.5, 1.6, 11);
  k.fig({ role: kind === 'prefecture' ? 'prefect' : kind === 'engineer' ? 'engineer' : 'taxman', x: 0.3, y: 0, z: -hd + 1.8, yaw: 0, gesture: 1 });
  for (let i = 0; i < clamp(v.b.workers - 1, 1, 4); i++) {
    const x = (i % 2 ? 1 : -1) * 1.75;
    const z = -2.3 + Math.floor(i / 2) * 1.3;
    k.fig({ role: pickOf(['taxman', 'attendant', 'settler', 'seller'], rnd()), x, y: 0, z, yaw: facing(x, z, 0, -1.2), gesture: 0.8 });
  }
  folk(k, 2, rnd, { x0: -1.6, z0: 1.8, x1: 1.6, z1: hd - 1.6 }, [0, -1]);
  enterHall(k, s);
}

// ---------------------------------------------------------------- market

/** A stall under a tent of striped wool, the front open. */
function stall(k: Kit, x: number, z: number, side: number, cloth: Surf): void {
  const hw = 1.2;
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) k.cyl(0.04, 0.05, ez > 0 ? 2.2 : 1.9, x + ex * hw, 0, z + ez * 0.9, M.timber, 6);
  k.quad([x - hw - 0.2, 2.5, z], [x + hw + 0.2, 2.5, z], [x + hw + 0.2, 1.8, z - 1.2], [x - hw - 0.2, 1.8, z - 1.2], cloth, [0, 1, -0.4]);
  k.quad([x - hw - 0.2, 2.5, z], [x + hw + 0.2, 2.5, z], [x + hw + 0.2, 2.1, z + side * 1.1], [x - hw - 0.2, 2.1, z + side * 1.1], cloth, [0, 1, 0.4]);
  k.box(2.3, 0.07, 0.8, x, 0.75, z, M.timber);
  for (const ex of [-1, 1]) k.box(0.08, 0.75, 0.6, x + ex * 1, 0, z, M.timberDark);
}

function market(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 251);
  landscape(k, '#718049');
  const hw = 8;
  const hd = 9;
  k.flat(-hw, -hd, hw, hd, 0, tint(M.soil, '#857050'));
  const blocked: Zone[] = [];
  const wares = ['fur', 'cloth', 'beads', 'ware', 'fish', 'iron'] as const;
  const places: [number, number][] = [[-4.6, -4.6], [0, -6], [4.6, -4.6], [-4.8, 1], [4.8, 1], [-4.2, 5.4]];
  places.forEach(([x, z], i) => {
    stall(k, x, z, 1, i % 3 === 0 ? M.clothRed : i % 3 === 1 ? M.cloth : M.clothBlue);
    const w = wares[i];
    for (let n = 0; n < 6; n++) {
      const at = x - 0.9 + n * 0.36;
      if (w === 'fur') k.box(0.34, 0.06 + rnd() * 0.08, 0.6, at, 0.82, z, n % 2 ? FUR : PELT, (rnd() - 0.5) * 0.3);
      else if (w === 'cloth') k.put(roll(0.09, 0.6), tint(M.cloth, pickOf(SHIELD_PAINT, rnd())), at, 0.91, z, { ry: Math.PI / 2 });
      else if (w === 'beads') for (let b = 0; b < 5; b++) k.ball(0.028, at + (rnd() - 0.5) * 0.2, 0.84, z - 0.2 + b * 0.1, tint(M.gold, pickOf(SHIELD_PAINT, rnd())), {}, 5);
      else if (w === 'ware') k.inst(n % 2 ? 'bowl' : 'pot', at, 0.82, z, { tint: '#8b918c', s: 0.9 });
      else if (w === 'fish') k.ball(0.09, at, 0.86, z, tint(M.sack, '#d8cdb0'), { sx: 0.6, sy: 0.35, sz: 2.6 }, 6);
      else k.box(0.06, 0.04, 0.6, at, 0.82, z, M.iron, (rnd() - 0.5) * 0.4);
    }
    blocked.push(block(x, z, 2.5, 1));
    k.fig({ role: 'seller', x, y: 0, z: z - 0.85, yaw: 0, gesture: 1 });
  });
  barrel(k, 1.6, -3.4);
  barrel(k, 2.3, -3.2);
  blocked.push(rect(1.2, -3.8, 2.7, -2.8));
  brazier(k, 0, 0, 1.4, 14, 0.6);
  blocked.push(circ(0, 0, 0.4));
  for (const [x, z] of [[-hw + 0.5, -1.6], [hw - 0.5, -1.6]] as const) {
    k.cyl(0.06, 0.08, 1.7, x, 0, z, M.timberDark, 6);
    torch(k, x, 2.1, z, 1.8, 14);
    blocked.push(circ(x, z, 0.25));
  }
  folk(k, clamp(5 + Math.round(v.pop / 60), 5, v.coarse ? 9 : 16), rnd, { x0: -3, z0: -3, x1: 1, z1: 6 }, [0, -6], ['buyer', 'buyer', 'seller', 'settler', 'porter']);
  walkable(k, [rect(-hw + 0.3, -hd + 0.3, hw - 0.3, hd - 0.3)], blocked);
  k.size = { w: 2 * hw, d: 2 * hd };
  k.start = { x: 0, z: hd - 1.2, yaw: Math.PI };
}
