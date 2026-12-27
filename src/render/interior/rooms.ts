import * as THREE from 'three';
import { InteriorStyle } from '../../ui/enter';
import { Col, Kit, M, Surf, rand, tint } from './kit';
import {
  CITIZENS,
  SHOPPERS,
  Visit,
  Zone,
  amphoraRow,
  basketOf,
  beamCeiling,
  bench,
  block,
  brazier,
  circ,
  clamp,
  curtain,
  cypress,
  defineProps,
  door,
  facing,
  ladder,
  lampStand,
  landscape,
  oilLamp,
  people,
  pediment,
  pickOf,
  plinth,
  potShelf,
  rect,
  sackPile,
  scrollShelves,
  statue,
  stool,
  table,
  torch,
  walkable,
  wallX,
  wallZ,
  walls,
} from './props';
import { buildNorseRoom } from './norse';
import { barn, house, office, store, workshop } from './works';

const frac = (v: number): number => v - Math.floor(v);
const even = (a: number, b: number): boolean => (((Math.floor(a) + Math.floor(b)) % 2) + 2) % 2 === 0;
const TAU = Math.PI * 2;
/** Slight differences in cloth and skin so a crowd is not a row of twins. */
const CROWD_TINTS: Col[] = ['#ffffff', '#f3e3d2', '#e4ecf2', '#f6ecc9', '#ecd3c4', '#dfe6d2', '#f2dede'];

const DARK = '#2c2c30';
const WHITE = '#ebe4d2';
const RED = '#93402f';
const BLUE = '#3c6a80';

/** Build the room for a style into the kit. */
export function buildRoom(k: Kit, style: InteriorStyle, v: Visit): void {
  defineProps(k);
  if (v.civ === 'norse') return buildNorseRoom(k, style, v);
  switch (style) {
    case 'baths':
      return baths(k, v);
    case 'theatre':
      return theatre(k, v);
    case 'amphitheatre':
      return amphitheatre(k, v);
    case 'temple':
      return sanctuary(k, v, true);
    case 'shrine':
      return sanctuary(k, v, false);
    case 'library':
      return library(k, v);
    case 'school':
      return school(k, v);
    case 'clinic':
      return clinic(k, v);
    case 'barber':
      return barber(k, v);
    case 'market':
      return market(k, v);
    case 'store':
      return store(k, v);
    case 'office':
      return office(k, v);
    case 'house':
      return house(k, v);
    case 'barn':
      return barn(k, v);
    default:
      return workshop(k, v);
  }
}

// ---------------------------------------------------------------- baths

function baths(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id * 7 + 11);
  const hw = 6;
  const hd = 10;
  const spring = 5;
  const R = 6;
  const px0 = -3.2;
  const px1 = 3.2;
  const pz0 = -5.5;
  const pz1 = 3.5;
  const pzc = (pz0 + pz1) / 2;
  const pf = -1.15;
  const apR = 3.6;
  const apZ = -hd;
  const apH = 4.2;
  const plZ = -11.7;
  const plR = 1.5;

  k.mosaic(-hw, -hd, hw, hd, 0, 0.15, (x, z) => {
    if (x > px0 - 0.3 && x < px1 + 0.3 && z > pz0 - 0.3 && z < pz1 + 0.3) return null;
    const e = Math.min(hw - Math.abs(x), hd - Math.abs(z));
    if (e < 0.3) return DARK;
    if (e < 0.6) return WHITE;
    if (e < 0.9) return RED;
    const dp = Math.max(Math.abs(x) - 3.5, Math.abs(z - pzc) - 4.8);
    if (dp < 0.3) return DARK;
    if (dp < 0.9) return even(x / 0.3, z / 0.3) ? DARK : WHITE;
    if (dp < 1.2) return DARK;
    const a = frac((x + z) / 1.5);
    const b = frac((x - z) / 1.5);
    if (Math.abs(a - 0.5) > 0.44 || Math.abs(b - 0.5) > 0.44) return DARK;
    if (Math.abs(a - 0.5) < 0.1 && Math.abs(b - 0.5) < 0.1) return BLUE;
    if (Math.abs(a - 0.5) < 0.2 && Math.abs(b - 0.5) < 0.2) return RED;
    return WHITE;
  });

  // the warm pool, with steps down at the near end
  k.mosaic(px0, pz0, px1, pz1, pf, 0.4, (_x, _z, i, j) => ((i + j) % 2 ? '#3f8a8f' : '#62aaa5'));
  wallX(k, px0, pz0, pz1, pf, 0, M.marble, 1);
  wallX(k, px1, pz0, pz1, pf, 0, M.marble, -1);
  wallZ(k, pz0, px0, px1, pf, 0, M.marble, 1);
  wallZ(k, pz1, px0, px1, pf, 0, M.marble, -1);
  k.box(px1 - px0 + 0.6, 0.12, 0.3, 0, 0, pz0 - 0.15, M.marble);
  k.box(px1 - px0 + 0.6, 0.12, 0.3, 0, 0, pz1 + 0.15, M.marble);
  k.box(0.3, 0.12, pz1 - pz0, px0 - 0.15, 0, pzc, M.marble);
  k.box(0.3, 0.12, pz1 - pz0, px1 + 0.15, 0, pzc, M.marble);
  for (let s = 0; s < 3; s++) k.box(px1 - px0, 0.85 - s * 0.3, 0.45, 0, pf, pz1 - 0.225 - s * 0.45, M.marble);
  k.waterRect(px0, pz0, px1, pz1, -0.2, 1);
  k.steam.push({ x0: px0 + 0.6, z0: pz0 + 0.6, x1: px1 - 0.6, z1: pz1 - 0.6, y: 0, rise: 4.6, count: v.coarse ? 7 : 11 });

  // hall: marble dado, painted plaster, a barrel vault with painted ribs
  for (const sx of [-1, 1]) {
    wallX(k, sx * hw, -hd, hd, 0, 1.3, M.marbleGrey, -sx);
    wallX(k, sx * hw, -hd, hd, 1.3, spring, M.plasterWarm, -sx);
    k.box(0.08, 0.12, 2 * hd, sx * (hw - 0.04), 1.3, 0, M.marble);
    k.box(0.3, 0.3, 2 * hd, sx * (hw - 0.15), spring - 0.3, 0, M.marble);
    for (const z of [-6.5, -3.25, 0, 3.25, 6.5]) k.column(sx * 4.45, z, 4.4, 0.3, M.marble);
    k.box(0.75, 0.6, 14.4, sx * 4.45, 4.4, 0, M.marble);
    for (const z of [-4.9, -1.62, 1.62, 4.9]) {
      k.box(0.5, 0.1, 2.2, sx * 5.62, 0.36, z, M.marble);
      k.box(0.4, 0.36, 0.14, sx * 5.62, 0, z - 0.8, M.marbleGrey);
      k.box(0.4, 0.36, 0.14, sx * 5.62, 0, z + 0.8, M.marbleGrey);
      k.box(0.03, 2.4, 2.3, sx * (hw - 0.015), 1.75, z, M.plasterRed);
      k.box(0.04, 1.5, 1.4, sx * (hw - 0.02), 2.2, z, M.plasterOchre);
    }
  }
  k.vault(0, -hd, hd, spring, R, (i) => (i % 3 === 1 ? M.plasterWarm : M.plaster), 18);
  wallZ(k, hd, -hw, hw, 0, spring, M.plasterWarm, -1);
  k.lunette(0, spring, hd, R, M.plaster, -1);
  door(k, hd, 2.2, 3.4, M.marble, M.timberDark);

  // far wall: the apse with the cold plunge below, a great half-round window above
  wallZ(k, -hd, -hw, -apR, 0, spring, M.plasterWarm, 1);
  wallZ(k, -hd, apR, hw, 0, spring, M.plasterWarm, 1);
  wallZ(k, -hd, -apR, apR, apH, spring, M.plasterWarm, 1);
  k.box(2 * apR + 0.5, 0.25, 0.3, 0, apH - 0.05, -hd + 0.1, M.marble);
  k.lunette(0, spring, -hd, R, M.plaster, 1, 3.4);
  for (let i = 0; i < 10; i++) {
    const p = (Math.PI * i) / 10;
    const q = (Math.PI * (i + 1)) / 10;
    k.pane([0, spring, -hd], [Math.cos(p) * 3.4, spring + Math.sin(p) * 3.4, -hd], [Math.cos(q) * 3.4, spring + Math.sin(q) * 3.4, -hd], [Math.cos(q) * 3.4, spring + Math.sin(q) * 3.4, -hd]);
  }
  for (const x of [-1.2, 1.2]) k.box(0.14, 3.15, 0.14, x, spring, -hd + 0.02, M.marble);
  k.shaft([[-3.2, spring, -hd + 0.1], [3.2, spring, -hd + 0.1], [2.3, spring + 2.4, -hd + 0.1], [-2.3, spring + 2.4, -hd + 0.1]], [0, -0.62, 1], 13, 1);

  k.arcWall(apR, 0, 1.3, Math.PI / 2, Math.PI * 1.5, 14, M.marbleGrey, true, 1, 1, 0, apZ);
  k.arcWall(apR, 1.3, apH, Math.PI / 2, Math.PI * 1.5, 14, M.plasterRed, true, 1, 1, 0, apZ);
  k.dome(0, apH, apZ, apR, Math.PI / 2, Math.PI * 1.5, (_i, j) => (j === 0 ? M.plasterOchre : M.plasterBlue), 14, 6);
  k.mosaic(-apR, apZ - apR, apR, apZ, 0, 0.3, (x, z, i, j) => {
    if (Math.hypot(x, z - apZ) > apR + 0.1) return null;
    const d = Math.hypot(x, z - plZ);
    if (d < plR + 0.15) return null;
    if (d < plR + 0.5) return DARK;
    return (i + j) % 3 === 0 ? BLUE : WHITE;
  });
  k.arcWall(plR, -1, 0.3, 0, TAU, 20, M.marble, true, 1, 1, 0, plZ);
  k.arcWall(plR + 0.2, 0, 0.3, 0, TAU, 20, M.marble, false, 1, 1, 0, plZ);
  k.annulus(plR, plR + 0.2, 0.3, 0, TAU, 20, M.marble, 1, 1, true, 0, plZ);
  k.annulus(0, plR, -1, 0, TAU, 20, tint(M.tessera, '#5a9db5'), 1, 1, true, 0, plZ);
  k.waterDisc(0, 0.14, plZ, plR, 0);
  plinth(k, 0, -13.25, 0.6, 0.8, 0.5, M.marbleGrey);
  statue(k, 0, 0.8, -13.25, 1.6, 0, M.marble);

  lampStand(k, -5.2, 8.6, 1.6, 1.4, 14);
  lampStand(k, 5.2, -8.6, 1.6, 1.4, 14);
  brazier(k, -2.7, -10.7, 1.5, 12);
  k.sunFrom = [0.1, 0.75, -0.65];
  k.daylit = 0.95;

  // bathers in the water, attendants and friends on the side
  const bathers = clamp(Math.round(4 + v.pop / 30), 4, v.coarse ? 9 : 14);
  people(k, bathers, (i) => {
    const x = px0 + 0.6 + rnd() * (px1 - px0 - 1.2);
    const z = pz0 + 0.6 + rnd() * (pz1 - pz0 - 2.8);
    const wade = rnd() < 0.3;
    return { role: rnd() < 0.6 ? 'attendant' : 'priest', x, y: pf, z, yaw: rnd() * TAU, act: wade ? 'roam' : 'idle', area: { x0: px0 + 0.6, z0: pz0 + 0.6, x1: px1 - 0.6, z1: pz1 - 2 }, speed: 0.28, tint: CROWD_TINTS[i % CROWD_TINTS.length], gesture: 0.2 };
  });
  k.fig({ role: 'priest', x: -0.5, y: -1, z: plZ + 0.2, yaw: 1.4, tint: '#f3e3d2' });
  k.fig({ role: 'attendant', x: 0.55, y: -1, z: plZ - 0.2, yaw: -1.6, gesture: 0.4 });
  const staff = clamp(v.b.workers, 1, 5);
  const posts: [number, number, number][] = [[-5.05, 3.2, 1.57], [5.05, -3.2, -1.57], [5.05, 6.4, -1.57], [-5.05, -6.4, 1.57]];
  people(k, staff, (i) =>
    i === 0
      ? { role: 'attendant', x: 2, y: 0, z: 6.5, yaw: Math.PI, act: 'roam', area: { x0: -4, z0: 4.8, x1: 4, z1: 8.6 }, focus: [0, 0], speed: 0.9 }
      : { role: 'attendant', x: posts[i - 1][0], y: 0, z: posts[i - 1][1], yaw: posts[i - 1][2] },
  );
  k.fig({ role: 'taxman', x: -2.6, y: 0, z: 7.6, yaw: 1.2, gesture: 0.5 });
  k.fig({ role: 'priest', x: -1.7, y: 0, z: 7.9, yaw: -1.9, tint: '#e4ecf2' });

  const blocked: Zone[] = [rect(px0 - 0.45, pz0 - 0.45, px1 + 0.45, pz1 + 0.45), circ(0, plZ, plR + 0.45), block(0, -13.25, 0.8, 0.7)];
  for (const sx of [-1, 1]) {
    for (const z of [-6.5, -3.25, 0, 3.25, 6.5]) blocked.push(circ(sx * 4.45, z, 0.5));
    for (const z of [-4.9, -1.62, 1.62, 4.9]) blocked.push(block(sx * 5.62, z, 0.5, 2.2));
  }
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4), (x, z) => z <= -hd + 0.5 && Math.abs(x) < apR - 0.5 && Math.hypot(x, z - apZ) < apR - 0.4], blocked);
  k.start = { x: 0, z: 8.4, yaw: Math.PI };
}

// ---------------------------------------------------------------- stepped seating, shared by theatre and arena

interface Seat {
  x: number;
  y: number;
  z: number;
}

function tiers(k: Kit, o: { r0: number; n: number; tread: number; rise: number; y0: number; a0: number; a1: number; seg: number; sx: number; stone: Surf; aisles: number }): Seat[] {
  const seats: Seat[] = [];
  const aisle = tint(o.stone, '#8f887a');
  for (let i = 0; i < o.n; i++) {
    const r = o.r0 + i * o.tread;
    const y = o.y0 + i * o.rise;
    const top = (s: number): Surf => (s % o.aisles === Math.floor(o.aisles / 2) ? aisle : o.stone);
    k.arcWall(r, i === 0 ? 0 : y - o.rise, y, o.a0, o.a1, o.seg, tint(o.stone, i % 2 ? '#b3ab98' : '#aaa290'), true, o.sx, 1);
    k.annulus(r, r + o.tread, y, o.a0, o.a1, o.seg, top, o.sx, 1);
    const rs = r + o.tread * 0.55;
    const arc = (o.a1 - o.a0) * rs * ((o.sx + 1) / 2);
    const count = Math.floor(arc / 0.66);
    for (let s = 0; s < count; s++) {
      const a = o.a0 + ((o.a1 - o.a0) * (s + 0.5)) / count;
      const seg = Math.floor(((a - o.a0) / (o.a1 - o.a0)) * o.seg);
      if (seg % o.aisles === Math.floor(o.aisles / 2)) continue; // keep the stairways clear
      seats.push({ x: Math.sin(a) * rs * o.sx, y, z: Math.cos(a) * rs });
    }
  }
  return seats;
}

function crowd(k: Kit, seats: Seat[], n: number, rnd: () => number, lookAt: [number, number], keepClear: [number, number], cheer: number): void {
  const pool = seats.filter((s) => Math.hypot(s.x - keepClear[0], s.z - keepClear[1]) > 1.3);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (const s of pool.slice(0, n)) {
    const standing = rnd() < 0.12;
    k.fig({
      role: pickOf(CITIZENS, rnd()),
      x: s.x,
      y: s.y - (standing ? 0 : 0.66),
      z: s.z,
      yaw: facing(s.x, s.z, lookAt[0], lookAt[1]) + (rnd() - 0.5) * 0.4,
      act: rnd() < cheer ? 'cheer' : 'idle',
      scale: 0.9 + rnd() * 0.12,
      tint: pickOf(CROWD_TINTS, rnd()),
    });
  }
}

// ---------------------------------------------------------------- theatre

function theatre(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id * 5 + 3);
  landscape(k);
  const r0 = 5.6;
  const N = 11;
  const tread = 0.8;
  const rise = 0.4;
  const y0 = 0.5;
  const rTop = r0 + N * tread;
  const hTop = y0 + (N - 1) * rise;
  const stageY = 1.3;
  const stageZ0 = -7.6;
  const stageZ1 = -1.6;
  const half = 15;

  // orchestra and the passage in front of the stage
  k.annulus(1.3, r0, 0.001, -Math.PI / 2, Math.PI / 2, 24, M.marbleGrey);
  k.annulus(0, 1.3, 0.001, 0, TAU, 20, M.marbleRed);
  k.annulus(1.3, 1.5, 0.003, 0, TAU, 20, M.marble);
  k.flat(-half - 2, stageZ1, half + 2, 0, 0, M.paving);
  k.flat(-half - 2, stageZ0 - 4, half + 2, stageZ1, -0.02, M.paving);

  // cavea
  const seats = tiers(k, { r0, n: N, tread, rise, y0, a0: -Math.PI / 2, a1: Math.PI / 2, seg: 30, sx: 1, stone: M.stone, aisles: 10 });
  for (let i = 0; i < N; i++)
    for (const sx of [-1, 1]) {
      const a = sx * (r0 + i * tread);
      const b = sx * (r0 + (i + 1) * tread);
      k.quad([a, 0, 0], [b, 0, 0], [b, y0 + i * rise, 0], [a, y0 + i * rise, 0], M.stoneDark, [0, 0, -1]);
    }
  k.arcWall(rTop, hTop, hTop + 3, -Math.PI / 2, Math.PI / 2, 30, M.stoneLight, true);
  k.annulus(rTop, rTop + 0.7, hTop + 3, -Math.PI / 2, Math.PI / 2, 30, M.stoneDark);
  for (const sx of [-1, 1]) k.quad([sx * rTop, 0, 0], [sx * (rTop + 0.7), 0, 0], [sx * (rTop + 0.7), hTop + 3, 0], [sx * rTop, hTop + 3, 0], M.stoneDark, [0, 0, -1]);
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (Math.PI * (i + 0.5)) / 11;
    cypress(k, Math.sin(a) * (rTop + 4 + (i % 3)), Math.cos(a) * (rTop + 4 + (i % 3)), 12 + (i % 4) * 1.2);
  }

  // stage and its tall columned wall
  k.box(2 * half, stageY, stageZ1 - stageZ0, 0, 0, (stageZ0 + stageZ1) / 2, M.stoneLight);
  k.box(2 * half, 0.06, stageZ1 - stageZ0, 0, stageY, (stageZ0 + stageZ1) / 2, M.timberLight);
  for (let x = -half + 1; x <= half - 1; x += 2) k.box(0.34, stageY, 0.12, x, 0, stageZ1 + 0.06, M.marble);
  k.box(2 * half, 0.12, 0.2, 0, stageY - 0.04, stageZ1 + 0.08, M.marble);
  const sy = stageY + 0.06;
  const wallH = 10;
  wallZ(k, stageZ0, -half, half, 0, sy + wallH, M.plasterWarm, 1);
  for (const sx of [-1, 1]) {
    k.box(1.4, sy + wallH - 1.5, stageZ1 - stageZ0, sx * (half + 0.7), 0, (stageZ0 + stageZ1) / 2, M.stoneLight);
    k.box(0.05, 2.6, 1.5, sx * half - sx * 0.03, sy, -4.6, M.dark);
  }
  const cols = [-12.6, -9, -5.4, -2.3, 2.3, 5.4, 9, 12.6];
  for (const x of cols) {
    k.column(x, stageZ0 + 0.75, 4.3, 0.3, M.marble, sy, M.marbleGold);
    k.column(x, stageZ0 + 0.75, 3.5, 0.25, M.marbleRed, sy + 4.9, M.marble);
  }
  k.box(2 * half, 0.6, 1.3, 0, sy + 4.3, stageZ0 + 0.65, M.marble);
  k.box(2 * half, 0.5, 1.4, 0, sy + 8.4, stageZ0 + 0.7, M.marble);
  k.box(2 * half + 0.4, 0.25, 1.7, 0, sy + 8.9, stageZ0 + 0.85, M.marbleGold);
  // the three doors the actors come through
  for (const [x, w, h] of [[0, 2.5, 3.5], [-7.2, 1.7, 2.8], [7.2, 1.7, 2.8]] as const) {
    k.box(w, h, 0.06, x, sy, stageZ0 + 0.03, M.dark);
    k.box(0.22, h + 0.2, 0.16, x - w / 2 - 0.11, sy, stageZ0 + 0.08, M.marble);
    k.box(0.22, h + 0.2, 0.16, x + w / 2 + 0.11, sy, stageZ0 + 0.08, M.marble);
    k.box(w + 0.6, 0.26, 0.2, x, sy + h, stageZ0 + 0.1, M.marble);
  }
  for (const x of [-10.8, -3.85, 3.85, 10.8]) {
    k.box(2.2, 2.6, 0.04, x, sy + 0.9, stageZ0 + 0.02, M.plasterRed);
    k.box(1.5, 1.8, 0.05, x, sy + 1.3, stageZ0 + 0.025, M.plasterOchre);
  }
  for (const x of [-7.2, 0, 7.2]) {
    k.box(1.7, 2.9, 0.05, x, sy + 5.1, stageZ0 + 0.025, M.plasterBlue);
    statue(k, x, sy + 4.9, stageZ0 + 0.55, 2.3, 0, M.marble, x === 0 ? M.gold : null);
  }
  for (const x of [-10.8, -3.85, 3.85, 10.8]) k.box(2, 2.4, 0.04, x, sy + 5.3, stageZ0 + 0.02, M.plasterRed);
  // a timber roof leaning out over the stage
  k.put(new THREE.BoxGeometry(2 * half + 2.8, 0.2, 3.4), M.timber, 0, sy + wallH + 0.2, stageZ0 + 1.5, { rx: -0.14 });
  k.put(new THREE.BoxGeometry(2 * half + 3, 0.1, 3.6), M.roof, 0, sy + wallH + 0.36, stageZ0 + 1.5, { rx: -0.14 });

  torch(k, -10.5, sy + 1.9, stageZ1 - 0.5, 2.6, 30);
  torch(k, 10.5, sy + 1.9, stageZ1 - 0.5, 2.6, 30);
  torch(k, -r0 - 0.4, 2.6, 0.3, 1.8, 24);
  k.cyl(0.08, 0.1, 2.1, -r0 - 0.4, 0, 0.3, M.timberDark, 6);

  // the play
  const cast = clamp(Math.ceil(v.b.workers / 2), 2, 4);
  people(k, cast, (i) => ({ role: 'actor', x: -4 + i * 2.6, y: sy, z: -4.2 + (i % 2), yaw: 0, act: 'roam', area: { x0: -7.5, z0: -6.3, x1: 7.5, z1: -2.5 }, focus: [(i - 1.5) * 3, 9], speed: 1.1, gesture: 1 }));
  k.fig({ role: 'actor', x: -11.2, y: sy, z: -6.2, yaw: 0.5, gesture: 0.3 });
  const audience = clamp(Math.round(24 + v.pop / 2.5), 24, v.coarse ? 70 : 150);
  const startR = r0 + 4 * tread + 0.4;
  crowd(k, seats, audience, rnd, [0, -4], [0, startR], 0.06);

  k.floorAt = (x, z) => {
    const r = Math.hypot(x, z);
    if (z > 0.2) {
      if (r < r0 - 0.25) return 0;
      if (r > rTop - 0.35) return null;
      return y0 + Math.floor(Math.max(0, r - r0) / tread) * rise;
    }
    return z > stageZ1 + 0.45 && Math.abs(x) < half ? 0 : null;
  };
  k.start = { x: 0, z: startR, yaw: Math.PI };
}

// ---------------------------------------------------------------- amphitheatre

function amphitheatre(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id * 3 + 29);
  landscape(k);
  const b = 12; // half the arena's width; it is 17/12 longer than wide
  const sx = 17 / 12;
  const N = 10;
  const tread = 0.85;
  const rise = 0.42;
  const y0 = 2.2;
  const rTop = b + N * tread;
  const hTop = y0 + (N - 1) * rise;

  k.annulus(0, b, 0, 0, TAU, 40, M.sand, sx, 1);
  const seats = tiers(k, { r0: b, n: N, tread, rise, y0, a0: 0, a1: TAU, seg: 48, sx, stone: M.stone, aisles: 8 });
  // podium wall: a red band, and the gates the fighters enter by
  k.arcWall(b - 0.01, 0.9, 1.5, 0, TAU, 48, M.plasterRed, true, sx, 1);
  k.arcWall(b - 0.015, y0 - 0.14, y0 + 0.02, 0, TAU, 48, M.marble, true, sx, 1);
  for (const e of [-1, 1]) {
    k.box(0.5, 2, 2.6, e * (b * sx - 0.2), 0, 0, M.dark);
    k.box(0.6, 2.1, 0.3, e * (b * sx - 0.25), 0, -1.45, M.stoneLight);
    k.box(0.6, 2.1, 0.3, e * (b * sx - 0.25), 0, 1.45, M.stoneLight);
    k.box(0.6, 0.3, 3.2, e * (b * sx - 0.25), 2, 0, M.stoneLight);
  }
  // outer wall, masts and the awning that shades the upper seats
  k.arcWall(rTop, hTop, hTop + 2.6, 0, TAU, 48, M.stoneLight, true, sx, 1);
  k.annulus(rTop, rTop + 0.8, hTop + 2.6, 0, TAU, 48, M.stoneDark, sx, 1);
  const masts = 24;
  for (let i = 0; i < masts; i++) {
    const a = (i / masts) * TAU;
    k.cyl(0.07, 0.1, 5.2, Math.sin(a) * (rTop + 0.4) * sx, hTop + 2.6, Math.cos(a) * (rTop + 0.4), M.timberDark, 6);
  }
  k.annulus(rTop - 5.2, rTop + 0.4, hTop + 7.4, 0, TAU, 48, (i) => (i % 2 ? M.cloth : M.clothRed), sx, 1, false);
  k.annulus(rTop - 5.2, rTop + 0.4, hTop + 7.42, 0, TAU, 48, (i) => (i % 2 ? M.cloth : M.clothRed), sx, 1, true);

  for (const a of [0.5, 2.6, 4.7]) {
    const x = Math.sin(a) * (b - 0.6) * sx;
    const z = Math.cos(a) * (b - 0.6);
    k.cyl(0.1, 0.14, 1.9, x, 0, z, M.timberDark, 6);
    torch(k, x, 2.4, z, 3, 34);
  }

  const pairs = clamp(Math.round(v.b.workers / 3), 1, 3);
  for (let p = 0; p < pairs; p++) {
    const focus: [number, number] = [(p - (pairs - 1) / 2) * 9, (p % 2) * 3 - 1.5];
    const pair = 0.13 + p * 0.31;
    for (const side of [0, 1]) k.fig({ role: 'gladiator', x: focus[0] + (side ? 1.5 : -1.5), y: 0, z: focus[1], yaw: 0, act: 'duel', focus, side, pair, tint: side ? '#ffe9d6' : '#ffffff' });
  }
  k.fig({ role: 'prefect', x: 0, y: 0, z: -7, yaw: 0, act: 'roam', area: { x0: -9, z0: -8.5, x1: 9, z1: -6 }, focus: [0, 0], speed: 0.8, gesture: 0.5 });

  const startR = b + 2 * tread + 0.45;
  const audience = clamp(Math.round(40 + v.pop / 1.5), 40, v.coarse ? 90 : 190);
  crowd(k, seats, audience, rnd, [0, 0], [0, startR], 0.3);

  k.floorAt = (x, z) => {
    const r = Math.hypot(x / sx, z);
    if (r < b + 0.3 || r > rTop - 0.35) return null;
    return y0 + Math.floor((r - b) / tread) * rise;
  };
  k.start = { x: 0, z: startR, yaw: Math.PI };
}

// ---------------------------------------------------------------- temple and shrine

function sanctuary(k: Kit, v: Visit, big: boolean): void {
  const W = big ? 10 : 5.6;
  const D = big ? 17 : 7.4;
  const H = big ? 9.4 : 4.6;
  const hw = W / 2;
  const hd = D / 2;
  const cell = big ? 0.8 : 0.5;
  k.mosaic(
    -hw,
    -hd,
    hw,
    hd,
    0,
    cell,
    (x, z, i, j) => {
      const e = Math.min(hw - Math.abs(x), hd - Math.abs(z));
      if (e < cell) return '#a9584a';
      return (i + j) % 2 ? '#ece6da' : big ? '#8d9a8a' : '#b9b3a8';
    },
    M.marble,
  );
  walls(k, W, D, H, { wall: big ? M.plaster : M.plasterWarm, dado: M.marbleRed, dadoH: big ? 1.7 : 1.1, band: M.marbleGold });
  k.flat(-hw, -hd, hw, hd, H, M.timberDark, false);
  const nz = Math.round(D / 1.7);
  for (let i = 1; i < nz; i++) k.box(W, 0.26, 0.22, 0, H - 0.26, -hd + (D * i) / nz, M.timber);
  const nx = Math.round(W / 1.7);
  for (let i = 1; i < nx; i++) k.box(0.22, 0.2, D, -hw + (W * i) / nx, H - 0.2, 0, M.timber);
  door(k, hd, big ? 2.8 : 1.5, big ? 5.2 : 2.6, M.marble, M.bronze);
  k.shaft([[-(big ? 1.4 : 0.75), 0, hd - 0.1], [big ? 1.4 : 0.75, 0, hd - 0.1], [big ? 1.4 : 0.75, big ? 5.2 : 2.6, hd - 0.1], [-(big ? 1.4 : 0.75), big ? 5.2 : 2.6, hd - 0.1]], [0, -0.42, -1], big ? 10 : 4.5, 0.7);

  const colR = big ? 0.36 : 0.2;
  const colZ = big ? [-6, -3, 0, 3, 6] : [-2.2, 1.2];
  for (const sx of [-1, 1]) {
    for (const z of colZ) k.column(sx * (hw - colR * 1.5), z, H - 0.7, colR, M.marble, 0, M.marbleGold);
    k.box(colR * 3, 0.45, D, sx * (hw - colR * 1.5), H - 0.7, 0, M.marble);
  }

  // the god, in front of a deep blue panel
  const sz = -hd + (big ? 2.1 : 1.0);
  const ph = big ? 1.5 : 0.9;
  const sh = big ? 4.7 : 1.9;
  k.box(big ? 4.4 : 2.2, H - (big ? 2.4 : 1.4), 0.05, 0, big ? 1.7 : 1.1, -hd + 0.03, M.plasterBlue);
  k.box(big ? 4.7 : 2.4, 0.14, 0.08, 0, H - 0.75, -hd + 0.04, M.gold);
  plinth(k, 0, sz, big ? 2.2 : 1.0, ph, big ? 1.7 : 0.8, M.marbleGrey);
  statue(k, 0, ph, sz, sh, 0, big ? M.marble : M.marbleGold, M.gold);
  if (big) k.ball(0.62, 0, ph + sh * 0.96, sz - 0.1, M.gold, { sz: 0.08 }, 12);
  else {
    // a little house for the god: two columns and a lintel
    for (const sx of [-1, 1]) k.column(sx * 0.9, sz + 0.3, 3.2, 0.13, M.marble, 0, M.marbleGold);
    k.box(2.3, 0.3, 0.5, 0, 3.2, sz + 0.3, M.marble);
    pediment(k, 0, 3.5, sz + 0.3, 2.5, 0.6, 0.5, M.marbleRed);
  }

  // altar with its fire, offering table, lamps
  const az = sz + (big ? 3.6 : 1.9);
  const aw = big ? 1.3 : 0.7;
  const ah = big ? 1.05 : 0.85;
  k.box(aw + 0.2, 0.14, aw * 0.7 + 0.2, 0, 0, az, M.marble);
  k.box(aw, ah - 0.28, aw * 0.7, 0, 0.14, az, M.marble);
  k.box(aw + 0.2, 0.14, aw * 0.7 + 0.2, 0, ah - 0.14, az, M.marble);
  k.lathe([[0.05, 0], [0.2, 0.05], [0.26, 0.12], [0.23, 0.13]], 0, ah, az, M.bronze, 10, { s: big ? 1 : 0.7 });
  k.glowBox(0.2, 0.03, 0.2, 0, ah + 0.1, az, '#ff7a2a', 0.7);
  k.lamp(0, ah + 0.11, az, big ? 1.7 : 1.3, big ? 16 : 9, big ? 0.17 : 0.11);
  k.steam.push({ x0: -0.1, z0: az - 0.1, x1: 0.1, z1: az + 0.1, y: ah + 0.4, rise: big ? 5 : 2.4, count: 3, size: big ? 0.3 : 0.18 });
  if (big) {
    lampStand(k, -2.7, sz + 1.6, 2.1, 1.3, 14);
    lampStand(k, 2.7, sz + 1.6, 2.1, 1.3, 14);
    table(k, 3.1, 2, 1.4, 0.7, 0.8, M.marble, M.marbleGrey);
    for (let i = 0; i < 3; i++) k.inst('bowl', 2.7 + i * 0.4, 0.8, 2, { tint: i === 1 ? '#d9ad45' : '#c8845c' });
    basketOf(k, -3.2, 0, 2.2, '#b8433a');
    basketOf(k, -3.1, 0, 2.9, '#d2b25a', 0.85);
  } else {
    lampStand(k, 1.9, sz + 0.6, 1.5, 1, 9);
    basketOf(k, -1.7, 0, az + 0.3, '#b8433a', 0.8);
  }
  k.sunFrom = [0.05, 0.5, 0.86];
  k.daylit = big ? 0.75 : 0.85;

  if (big) k.fig({ role: 'priest', x: 0, y: 0, z: az + aw * 0.35 + 0.55, yaw: Math.PI, gesture: 1 });
  else k.fig({ role: 'priest', x: 0.95, y: 0, z: az + 0.25, yaw: -1.9, gesture: 1 });
  if (big && v.b.workers > 2) k.fig({ role: 'priest', x: -3, y: 0, z: -2, yaw: 0, act: 'roam', area: { x0: -3.6, z0: -3.5, x1: -2.3, z1: 5 }, focus: [0, sz], speed: 0.7, gesture: 0.4 });
  const rnd = rand(v.b.id + 5);
  const faithful = big ? clamp(Math.round(2 + v.pop / 60), 2, 6) : clamp(Math.round(v.pop / 80), 1, 2);
  people(k, faithful, (i) => {
    const x = (i % 2 ? 1 : -1) * (0.7 + rnd() * (hw - 2.2));
    const z = az + 2 + rnd() * (hd - az - 3.4);
    return { role: pickOf(CITIZENS, rnd()), x, y: 0, z, yaw: facing(x, z, 0, sz), gesture: i === 0 ? 0.6 : 0, tint: CROWD_TINTS[i % CROWD_TINTS.length] };
  });

  const blocked: Zone[] = [block(0, sz, big ? 2.4 : 2.3, big ? 1.9 : 1.2), block(0, az, aw + 0.2, aw * 0.7 + 0.2)];
  if (big) blocked.push(block(3.1, 2, 1.4, 0.7), circ(-2.7, sz + 1.6, 0.3), circ(2.7, sz + 1.6, 0.3), circ(-3.15, 2.5, 0.6));
  walkable(k, [rect(-hw + colR * 3 + 0.3, -hd + 0.4, hw - colR * 3 - 0.3, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.5, yaw: Math.PI };
}

// ---------------------------------------------------------------- library

function library(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 41);
  const W = 10;
  const D = 13;
  const H = 6.6;
  const hw = W / 2;
  const hd = D / 2;
  k.mosaic(-hw, -hd, hw, hd, 0, 0.65, (x, z, i, j) => (Math.min(hw - Math.abs(x), hd - Math.abs(z)) < 0.65 ? '#6f8a72' : (i + j) % 2 ? '#ece6da' : '#c9b08a'), M.marble);
  walls(k, W, D, H, { wall: M.plaster, dado: M.plasterRed, dadoH: 0.55, band: M.marbleGold });
  beamCeiling(k, W, D, H, M.timber, M.timberDark, 1.6, 0.24);
  door(k, hd, 1.8, 3, M.marble, M.timberDark);

  const fill = v.coarse ? 0.6 : 0.85;
  scrollShelves(k, 'x', -hw, -hd + 0.5, hd - 1.2, 0.55, 3.8, 1, rnd, fill);
  scrollShelves(k, 'x', hw, -hd + 0.5, hd - 1.2, 0.55, 3.8, -1, rnd, fill);
  scrollShelves(k, 'z', -hd, -hw + 0.5, -1.7, 0.55, 3.8, 1, rnd, fill);
  scrollShelves(k, 'z', -hd, 1.7, hw - 0.5, 0.55, 3.8, 1, rnd, fill);
  ladder(k, -hw + 1.05, 2.4, 3.9, -1, 0);

  // Minerva in her niche, between two small columns
  k.box(2.6, 4.4, 0.06, 0, 0.55, -hd + 0.04, M.plasterBlue);
  for (const sx of [-1, 1]) k.column(sx * 1.45, -hd + 0.45, 4.3, 0.17, M.marbleGreen, 0, M.marbleGold);
  k.box(3.5, 0.34, 0.7, 0, 4.3, -hd + 0.4, M.marble);
  plinth(k, 0, -hd + 0.75, 0.9, 1, 0.75, M.marbleGrey);
  statue(k, 0, 1, -hd + 0.75, 2.5, 0, M.marble, M.gold);

  // windows high above the shelves
  for (const z of [-3.6, 0, 3.6]) {
    k.window(-hw + 0.02, 4.55, z, 1.2, 1.3, 'x');
    k.window(hw - 0.02, 4.55, z, 1.2, 1.3, 'x');
    k.shaft([[hw - 0.1, 4.55, z - 0.6], [hw - 0.1, 4.55, z + 0.6], [hw - 0.1, 5.85, z + 0.6], [hw - 0.1, 5.85, z - 0.6]], [-0.8, -0.72, 0.1], 7.5, 0.8);
  }
  k.sunFrom = [0.75, 0.62, 0.1];

  // reading tables
  const tables: [number, number][] = [[0, -2.2], [0, 2.4]];
  for (const [x, z] of tables) {
    table(k, x, z, 2.6, 1.05, 0.78, M.timber, M.timberDark);
    for (let i = 0; i < 5; i++) k.inst('scroll', x - 1 + rnd() * 2, 0.78, z - 0.3 + rnd() * 0.6, { ry: rnd() * 3, tint: '#eadbb0' });
    k.box(0.55, 0.012, 0.3, x + 0.3, 0.78, z + 0.1, M.papyrus, 0.3);
    for (const sx of [-1, 1]) for (const e of [-0.7, 0.7]) stool(k, x + e, z + sx * 0.85);
  }
  oilLamp(k, -0.9, 0.78, -2.2, 0.9, 8);
  lampStand(k, -3.9, 5.3, 1.6, 1.2, 11);
  lampStand(k, 3.9, -4.9, 1.6, 1.2, 11);
  // a bucket of scrolls beside the door
  k.cyl(0.26, 0.24, 0.5, 3.6, 0, 5.2, M.timberLight, 10);
  for (let i = 0; i < 6; i++) k.inst('scroll', 3.6 + Math.sin(i) * 0.12, 0.36, 5.2 + Math.cos(i) * 0.12, { rx: Math.PI / 2 - 0.1, ry: i, tint: '#eadbb0' });

  k.fig({ role: 'librarian', x: -3, y: 0, z: 0, yaw: 0, act: 'roam', area: { x0: -3.7, z0: -5.2, x1: -2.4, z1: 4.6 }, focus: [-5, 0], speed: 0.8, gesture: 0.5 });
  if (v.b.workers > 2) k.fig({ role: 'librarian', x: 3.2, y: 0, z: -3, yaw: Math.PI / 2, gesture: 0.6 });
  const readers = clamp(Math.round(1 + v.pop / 50), 2, 5);
  people(k, readers, (i) => {
    const [tx, tz] = tables[i % 2];
    const side = i % 4 < 2 ? 1 : -1;
    const x = tx + (i > 1 ? 0.75 : -0.6) * (i % 2 ? 1 : -1);
    return { role: pickOf(CITIZENS, rnd()), x, y: 0, z: tz + side * 1.25, yaw: side > 0 ? Math.PI : 0, tint: CROWD_TINTS[i % CROWD_TINTS.length], gesture: 0.15 };
  });

  walkable(k, [rect(-hw + 0.75, -hd + 0.75, hw - 0.75, hd - 0.4)], [block(0, -2.2, 2.6, 2.4), block(0, 2.4, 2.6, 2.4), block(0, -hd + 0.75, 3.4, 1.2), circ(3.6, 5.2, 0.4), circ(-3.9, 5.3, 0.3), circ(3.9, -4.9, 0.3), block(-hw + 1, 2.4, 0.7, 0.7)]);
  k.start = { x: 0, z: hd - 1.4, yaw: Math.PI };
}

// ---------------------------------------------------------------- school

function school(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 61);
  const W = 8;
  const D = 9.5;
  const H = 4.2;
  const hw = W / 2;
  const hd = D / 2;
  k.flat(-hw, -hd, hw, hd, 0, M.paving);
  walls(k, W, D, H, { wall: M.plaster, dado: M.plasterOchre, dadoH: 1.2, band: M.plasterRed });
  beamCeiling(k, W, D, H, M.timberLight, M.timber);
  door(k, hd, 1.5, 2.6);
  for (const z of [-2, 1.4]) {
    k.window(hw - 0.02, 2.1, z, 1.1, 1.3, 'x', M.timber);
    k.shaft([[hw - 0.1, 2.1, z - 0.55], [hw - 0.1, 2.1, z + 0.55], [hw - 0.1, 3.4, z + 0.55], [hw - 0.1, 3.4, z - 0.55]], [-1, -0.62, 0.15], 5.5, 0.8);
  }
  k.sunFrom = [0.8, 0.55, 0.15];

  // the writing board on the far wall, scratched with rows of letters
  k.box(2.9, 1.4, 0.06, 0, 1.45, -hd + 0.03, M.timber);
  k.box(2.7, 1.2, 0.07, 0, 1.55, -hd + 0.035, M.wax);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) if (rnd() > 0.15) k.box(0.12 + rnd() * 0.1, 0.035, 0.075, -1.15 + c * 0.29, 1.75 + r * 0.25, -hd + 0.04, tint(M.papyrus, '#cdbf9a'));
  // the teacher's high-backed chair on a low platform, and his table
  k.box(2.6, 0.2, 1.6, -1.7, 0, -hd + 1.1, M.timber);
  k.box(0.6, 0.5, 0.55, -2.2, 0.2, -hd + 0.9, M.timberDark);
  k.box(0.6, 1.3, 0.08, -2.2, 0.2, -hd + 0.62, M.timberDark);
  table(k, 2, -hd + 1.1, 1.3, 0.7, 0.76);
  for (let i = 0; i < 4; i++) k.inst('scroll', 1.6 + i * 0.22, 0.76, -hd + 1.1 + (rnd() - 0.5) * 0.3, { ry: rnd(), tint: '#eadbb0' });
  k.inst('tablet', 2.4, 0.76, -hd + 1.2, { ry: 0.4 });
  k.cyl(0.22, 0.2, 0.45, 3.3, 0, -hd + 0.8, M.timberLight, 10);
  for (let i = 0; i < 5; i++) k.inst('scroll', 3.3 + Math.sin(i * 1.3) * 0.1, 0.3, -hd + 0.8 + Math.cos(i * 1.3) * 0.1, { rx: Math.PI / 2 - 0.12, ry: i, tint: '#eadbb0' });

  // benches and pupils
  const rows = [-0.9, 0.6, 2.1];
  const pupils = clamp(Math.round(4 + v.pop / 30), 4, 12);
  let placed = 0;
  for (const z of rows)
    for (const sx of [-1, 1]) {
      bench(k, sx * 1.95, z, 2.7, 0.42, 0.4, M.timber, true);
      for (let s = 0; s < 3 && placed < pupils; s++) {
        if (rnd() < 0.2) continue;
        const x = sx * 1.95 + (s - 1) * 0.85;
        k.fig({ role: pickOf(CITIZENS, rnd()), x, y: -0.22, z: z + 0.02, yaw: Math.PI + (rnd() - 0.5) * 0.5, scale: 0.68 + rnd() * 0.08, tint: pickOf(CROWD_TINTS, rnd()), gesture: rnd() < 0.3 ? 0.5 : 0 });
        k.inst('tablet', x + 0.36, 0.4, z - 0.05, { ry: rnd() * 0.8 });
        placed++;
      }
    }
  k.fig({ role: 'teacher', x: 0.3, y: 0, z: -hd + 2, yaw: 0, act: 'roam', area: { x0: -0.9, z0: -hd + 1.7, x1: 2.9, z1: -hd + 2.6 }, focus: [0, 2], speed: 0.8, gesture: 1 });
  if (v.b.workers > 2) k.fig({ role: 'teacher', x: -3.2, y: 0, z: 3.2, yaw: 2.2, gesture: 0.3 });

  lampStand(k, -3.4, -hd + 0.5, 1.5, 1.2, 9);
  lampStand(k, 3.4, 3.9, 1.5, 1.2, 9);
  const blocked: Zone[] = [block(-1.7, -hd + 1.1, 2.6, 1.6), block(2, -hd + 1.1, 1.3, 0.7), circ(3.3, -hd + 0.8, 0.35)];
  for (const z of rows) for (const sx of [-1, 1]) blocked.push(block(sx * 1.95, z, 2.7, 0.42, 0.15));
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.3, yaw: Math.PI };
}

// ---------------------------------------------------------------- clinic

function clinic(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 71);
  const W = 6.2;
  const D = 7.2;
  const H = 3.8;
  const hw = W / 2;
  const hd = D / 2;
  k.flat(-hw, -hd, hw, hd, 0, M.paving);
  walls(k, W, D, H, { wall: M.plaster, dado: M.plasterBlue, dadoH: 1.1, band: M.plasterOchre });
  beamCeiling(k, W, D, H, M.timberLight, M.timber, 1.4);
  door(k, hd, 1.4, 2.5);
  k.window(hw - 0.02, 1.7, -0.8, 1.2, 1.3, 'x', M.timber);
  k.shaft([[hw - 0.1, 1.7, -1.4], [hw - 0.1, 1.7, -0.2], [hw - 0.1, 3, -0.2], [hw - 0.1, 3, -1.4]], [-1, -0.7, 0.2], 4.4, 0.8);
  k.sunFrom = [0.8, 0.55, 0.2];

  // the cot, with a patient on it
  const cx = -hw + 0.65;
  const cz = -0.9;
  k.box(0.95, 0.1, 2.1, cx, 0.38, cz, M.timber);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.09, 0.62, 0.09, cx + sx * 0.42, 0, cz + sz * 0.98, M.timber);
  k.box(0.9, 0.5, 0.07, cx, 0.4, cz - 1.02, M.timber);
  k.box(0.85, 0.12, 2, cx, 0.48, cz, M.cloth);
  k.ball(0.22, cx, 0.64, cz - 0.78, M.clothOchre, { sy: 0.45, sx: 1.5 });
  k.box(0.87, 0.05, 1.1, cx, 0.6, cz + 0.42, M.clothRed);
  k.fig({ role: 'priest', x: cx, y: 0.7, z: cz + 0.85, yaw: 0, lie: true, tint: '#f3e3d2' });
  stool(k, cx + 0.9, cz + 0.2);

  // shelves of jars and flasks on the far wall
  for (let r = 0; r < 3; r++) potShelf(k, 0.6, 1 + r * 0.55, -hd + 0.18, 3.6, true, rnd, r === 1 ? 'bowl' : 'pot', ['#c8845c', '#6f93a8', '#7d9a6c', '#d9c690', '#a8603c'], 0.75);
  // table with instruments, mortar and a wash basin
  table(k, 1.9, 1.3, 0.8, 1.6, 0.78);
  for (let i = 0; i < 5; i++) k.box(0.02, 0.012, 0.16 + rnd() * 0.08, 1.7 + i * 0.07, 0.78, 0.9 + rnd() * 0.1, M.bronze, rnd() * 0.3);
  k.inst('bowl', 2, 0.78, 1.5, { tint: '#b9b6b0', s: 0.9 });
  k.cyl(0.02, 0.03, 0.2, 2.02, 0.84, 1.52, M.stoneDark, 5, { rz: 0.5 });
  k.inst('pot', 2.1, 0.78, 1.9, { tint: '#6f93a8', s: 0.7 });
  k.box(0.3, 0.012, 0.2, 1.75, 0.78, 1.85, M.cloth, 0.2);
  for (let i = 0; i < 3; i++) k.cyl(0.018, 0.018, 0.78, -1.6 + Math.sin(i * 2.1) * 0.2, 0, 2.6 + Math.cos(i * 2.1) * 0.2, M.bronze, 5);
  k.lathe([[0.05, 0], [0.24, 0.06], [0.3, 0.14], [0.28, 0.15]], -1.6, 0.74, 2.6, M.bronze, 12);
  k.waterDisc(-1.6, 0.86, 2.6, 0.26, 0);
  // herbs drying under the beams
  for (let i = 0; i < 7; i++) k.cyl(0.09, 0.02, 0.4, -2 + i * 0.5, H - 0.75, 1.42, tint(M.leaf, i % 2 ? '#6d7d3f' : '#8a8a4a'), 5);
  k.box(4, 0.04, 0.04, -0.5, H - 0.36, 1.42, M.timber);
  // a chest and a small shrine to the healing god
  k.box(0.9, 0.5, 0.5, 2.3, 0, -2.6, M.timberDark);
  k.box(0.94, 0.06, 0.54, 2.3, 0.5, -2.6, M.timber);
  k.box(0.5, 0.05, 0.3, -2.3, 1.5, -hd + 0.16, M.marble);
  statue(k, -2.3, 1.55, -hd + 0.16, 0.5, 0, M.marbleGold);

  brazier(k, 0.4, -1.6, 1.3, 9, 0.5);
  oilLamp(k, 1.75, 0.78, 0.75, 0.8, 6);
  k.fig({ role: 'doctor', x: cx + 0.85, y: 0, z: cz - 0.45, yaw: -1.9, gesture: 0.6 });
  if (v.b.workers > 1) k.fig({ role: 'doctor', x: 1.2, y: 0, z: 1.3, yaw: 1.57, gesture: 0.4 });
  k.fig({ role: pickOf(CITIZENS, rnd()), x: -0.6, y: 0, z: 2.4, yaw: 2.6 });

  walkable(k, [rect(-hw + 0.4, -hd + 0.5, hw - 0.4, hd - 0.4)], [block(cx, cz, 0.95, 2.2), block(cx + 0.9, cz + 0.2, 0.4, 0.4), block(1.9, 1.3, 0.8, 1.6), circ(-1.6, 2.6, 0.4), block(2.3, -2.6, 0.9, 0.5), circ(0.4, -1.6, 0.4)]);
  k.start = { x: 0.3, z: hd - 1.1, yaw: Math.PI };
}

// ---------------------------------------------------------------- barber

function barber(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 83);
  const W = 5.2;
  const D = 6.2;
  const H = 3.6;
  const hw = W / 2;
  const hd = D / 2;
  k.flat(-hw, -hd, hw, hd, 0, M.paving);
  walls(k, W, D, H, { wall: M.plasterWarm, dado: M.plasterRed, dadoH: 1.1, band: M.plasterOchre });
  beamCeiling(k, W, D, H, M.timberLight, M.timber, 1.3);
  // a shop: the whole front stands open to the street above a low counter
  door(k, hd, 1.3, 2.5, M.timberDark, M.timber, -1.1);
  k.pane([0.1, 1, hd - 0.02], [hw - 0.3, 1, hd - 0.02], [hw - 0.3, 2.5, hd - 0.02], [0.1, 2.5, hd - 0.02]);
  k.box(hw - 0.2, 0.1, 0.4, hw / 2 - 0.05, 0.95, hd - 0.2, M.stoneLight);
  k.shaft([[0.1, 1, hd - 0.1], [hw - 0.3, 1, hd - 0.1], [hw - 0.3, 2.5, hd - 0.1], [0.1, 2.5, hd - 0.1]], [-0.15, -0.6, -1], 3.6, 0.7);
  k.sunFrom = [-0.1, 0.55, 0.85];

  // the chair, the customer under his cloth, the barber at work
  const cx = -0.5;
  const cz = -0.7;
  k.box(0.6, 0.5, 0.6, cx, 0, cz, M.cloth);
  k.box(0.52, 0.04, 0.52, cx, 0.5, cz, M.timber);
  k.fig({ role: pickOf(CITIZENS, rnd()), x: cx, y: -0.36, z: cz, yaw: 0 });
  k.fig({ role: 'barber', x: cx - 0.1, y: 0, z: cz - 0.62, yaw: 0.15, gesture: 1 });
  // bronze mirror, shelf of flasks, basin, towels
  k.put(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 20).rotateX(Math.PI / 2), M.gold, cx, 1.75, -hd + 0.03);
  k.put(new THREE.TorusGeometry(0.31, 0.025, 6, 20), M.bronze, cx, 1.75, -hd + 0.03);
  k.box(0.06, 0.3, 0.03, cx, 1.16, -hd + 0.03, M.bronze);
  potShelf(k, 1.2, 1.35, -hd + 0.17, 1.8, true, rnd, 'pot', ['#6f93a8', '#c8845c', '#d9c690', '#7d9a6c'], 0.6);
  potShelf(k, 1.2, 1.85, -hd + 0.17, 1.8, true, rnd, 'bowl', ['#c8845c', '#d9ad45'], 0.7);
  for (let i = 0; i < 3; i++) k.cyl(0.018, 0.018, 0.8, 1.2 + Math.sin(i * 2.1) * 0.2, 0, -1.5 + Math.cos(i * 2.1) * 0.2, M.bronze, 5);
  k.lathe([[0.05, 0], [0.24, 0.06], [0.3, 0.14], [0.28, 0.15]], 1.2, 0.76, -1.5, M.bronze, 12);
  k.waterDisc(1.2, 0.88, -1.5, 0.26, 0);
  k.box(0.04, 0.05, 1.5, -hw + 0.05, 1.8, 0.4, M.timber);
  curtain(k, -hw + 0.09, 1.1, 0.1, 0.45, 0.7, 'x', M.cloth);
  curtain(k, -hw + 0.09, 1.25, 0.8, 0.4, 0.55, 'x', M.clothBlue);
  // small table of razors and shears
  table(k, 0.45, -1.2, 0.5, 0.5, 0.74);
  for (let i = 0; i < 4; i++) k.box(0.025, 0.01, 0.17, 0.3 + i * 0.09, 0.74, -1.2 + (rnd() - 0.5) * 0.1, M.iron, rnd() * 0.5);
  k.inst('bowl', 0.55, 0.74, -1.05, { tint: '#d9ad45', s: 0.6 });
  // those waiting their turn, with the day's gossip
  bench(k, hw - 0.3, 0.4, 0.4, 2.2, 0.45);
  k.fig({ role: pickOf(CITIZENS, rnd()), x: hw - 0.95, y: 0, z: 0, yaw: 0.3, gesture: 0.7 });
  if (v.pop > 40) k.fig({ role: pickOf(CITIZENS, rnd()), x: hw - 1.05, y: 0, z: 0.95, yaw: 2.9, tint: '#f3e3d2' });
  if (v.b.workers > 1) k.fig({ role: 'barber', x: 1.75, y: 0, z: -1.9, yaw: -0.6 });
  brazier(k, -1.9, -2.3, 1.2, 8, 0.5);
  oilLamp(k, 1.9, 1.39, -hd + 0.17, 0.8, 6);

  walkable(k, [rect(-hw + 0.4, -hd + 0.5, hw - 0.4, hd - 0.4)], [block(cx, cz - 0.3, 0.8, 1.4), circ(1.2, -1.5, 0.4), block(0.45, -1.2, 0.5, 0.5), block(hw - 0.3, 0.4, 0.4, 2.2), circ(-1.9, -2.3, 0.4), block(hw / 2, hd - 0.2, hw, 0.5), block(hw - 1, 0.5, 0.6, 1.6)]);
  k.start = { x: -1.1, z: hd - 1.1, yaw: Math.PI };
}

// ---------------------------------------------------------------- market

function market(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 97);
  k.open = 1;
  k.sky = true;
  const W = 18;
  const D = 18;
  const hw = W / 2;
  const hd = D / 2;
  const H = 4.4;
  k.flat(-hw, -hd, hw, hd, 0, M.paving);
  walls(k, W, D, H, { wall: M.plasterWarm, dado: M.plasterRed, dadoH: 1.2 });
  k.box(W + 0.6, 0.25, 0.5, 0, H, -hd - 0.2, M.roof);
  k.box(W + 0.6, 0.25, 0.5, 0, H, hd + 0.2, M.roof);
  for (const sx of [-1, 1]) k.box(0.5, 0.25, D, sx * (hw + 0.2), H, 0, M.roof);
  door(k, hd, 2.4, 3.2, M.stoneLight, M.timberDark);
  for (let i = 0; i < 7; i++) cypress(k, -hw - 3 + i * 4.2, -hd - 3.5 - (i % 2) * 2, 9 + (i % 3) * 1.5);

  // porticoes down both sides: tiled lean-to roofs on timber posts
  const pd = 2.7;
  for (const sx of [-1, 1]) {
    k.quad([sx * hw, 3.9, -hd], [sx * hw, 3.9, hd], [sx * (hw - pd), 3.1, hd], [sx * (hw - pd), 3.1, -hd], M.timberLight, [-sx * 0.2, -1, 0]);
    k.quad([sx * hw, 3.96, -hd], [sx * hw, 3.96, hd], [sx * (hw - pd - 0.15), 3.14, hd], [sx * (hw - pd - 0.15), 3.14, -hd], M.roof, [sx * 0.2, 1, 0]);
    k.box(0.18, 0.2, D, sx * (hw - pd + 0.05), 2.95, 0, M.timber);
    for (let z = -hd + 1; z <= hd - 1; z += 3.2) k.box(0.2, 3, 0.2, sx * (hw - pd + 0.05), 0, z, M.timber);
  }

  // counters under the porticoes, heaped with what the granary sent
  const stock = clamp(0.35 + v.b.food / 300, 0.35, 1);
  const goods: Col[] = ['#d2b25a', '#6d7335', '#5b2f55', '#b8433a', '#c98a4a', '#8a9a48', '#d9c690'];
  const counters: [number, number][] = [];
  for (const sx of [-1, 1]) for (const z of [-5.4, -0.6, 4.2]) counters.push([sx * (hw - 1.5), z]);
  counters.forEach(([x, z], ci) => {
    const sx = Math.sign(x);
    k.box(1, 0.85, 3, x, 0, z, M.plasterRed);
    k.box(1.14, 0.08, 3.14, x, 0.85, z, M.stoneLight);
    k.box(0.04, 0.5, 2.2, x - sx * 0.52, 0.2, z, M.plasterOchre);
    const n = Math.round(4 * stock);
    for (let i = 0; i < n; i++) basketOf(k, x - sx * 0.15 + (rnd() - 0.5) * 0.2, 0.93, z - 1.15 + i * 0.75, goods[(ci * 2 + i) % goods.length], 0.9);
    for (let i = 0; i < Math.round(3 * stock); i++) k.inst('pot', x + sx * 0.25, 0.93, z - 0.8 + i * 0.6 + rnd() * 0.2, { tint: '#c8845c', s: 0.9 + rnd() * 0.3 });
    amphoraRow(k, sx * (hw - 0.28), z + (ci % 2 ? 1 : -1) * 1.1, Math.round(3 * stock), false, -sx, 0, rnd);
    if (ci % 2 === 0) sackPile(k, x - sx * 0.05, z + 2.1, 2, 1, Math.round(1 + stock), rnd, false);
  });
  // a balance on the first counter
  const [bx, bz] = counters[1];
  k.cyl(0.02, 0.04, 0.6, bx, 0.93, bz + 1.2, M.bronze, 6);
  k.box(0.03, 0.03, 0.8, bx, 1.5, bz + 1.2, M.bronze);
  for (const e of [-1, 1]) {
    k.cyl(0.004, 0.004, 0.3, bx, 1.2, bz + 1.2 + e * 0.38, M.bronze, 4);
    k.lathe([[0, 0], [0.12, 0.02], [0.14, 0.05]], bx, 1.17, bz + 1.2 + e * 0.38, M.bronze, 8);
  }

  // two awning stalls at the far end of the court
  for (const [x, c1, c2] of [[-3.4, M.clothRed, M.cloth], [3.4, M.clothOchre, M.clothBlue]] as const) {
    const z = -hd + 2;
    table(k, x, z, 2.6, 1, 0.82, M.timberLight, M.timber);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.04, 0.05, sz > 0 ? 2.3 : 2.8, x + sx * 1.5, 0, z + sz * 0.9, M.timber, 6);
    for (let s = 0; s < 6; s++) k.quad([x - 1.6 + s * 0.533, 2.8, z - 0.95], [x - 1.6 + (s + 1) * 0.533, 2.8, z - 0.95], [x - 1.6 + (s + 1) * 0.533, 2.3, z + 0.95], [x - 1.6 + s * 0.533, 2.3, z + 0.95], s % 2 ? c1 : c2, [0, -1, 0]);
    for (let s = 0; s < 6; s++) k.quad([x - 1.6 + s * 0.533, 2.82, z - 0.95], [x - 1.6 + (s + 1) * 0.533, 2.82, z - 0.95], [x - 1.6 + (s + 1) * 0.533, 2.32, z + 0.95], [x - 1.6 + s * 0.533, 2.32, z + 0.95], s % 2 ? c1 : c2, [0, 1, 0]);
    for (let i = 0; i < Math.round(4 * stock); i++) basketOf(k, x - 0.95 + i * 0.63, 0.82, z + (rnd() - 0.5) * 0.3, goods[(i + (x > 0 ? 3 : 0)) % goods.length], 0.85);
    k.fig({ role: 'seller', x, y: 0, z: z - 0.95, yaw: 0, gesture: 0.8 });
  }

  // a round basin in the middle, where fish and hands are washed
  k.arcWall(1.5, 0, 0.6, 0, TAU, 20, M.stoneLight, false);
  k.arcWall(1.25, 0, 0.6, 0, TAU, 20, M.stone, true);
  k.annulus(1.25, 1.5, 0.6, 0, TAU, 20, M.marble);
  k.annulus(0, 1.25, 0.1, 0, TAU, 20, tint(M.tessera, '#5a9db5'));
  k.waterDisc(0, 0.45, 0, 1.25, 0);
  k.cyl(0.14, 0.2, 1.3, 0, 0, 0, M.marble, 10);
  k.lathe([[0.05, 0], [0.4, 0.08], [0.48, 0.16], [0.45, 0.17]], 0, 1.3, 0, M.marble, 14);

  torch(k, -hw + pd, 2.7, -2.4, 2.4, 20);
  torch(k, hw - pd, 2.7, 2.4, 2.4, 20);
  torch(k, 0, 1.9, 0, 1.6, 16);

  const sellers = clamp(v.b.workers, 1, 6);
  people(k, sellers, (i) => {
    const [x, z] = counters[i % counters.length];
    const sx = Math.sign(x);
    return { role: 'seller', x: x + sx * 0.85, y: 0, z: z + (rnd() - 0.5), yaw: -sx * 1.57, gesture: 0.6 };
  });
  const lanes = [
    { x0: -5.2, z0: -5.5, x1: -2.4, z1: 6 },
    { x0: 2.4, z0: -5.5, x1: 5.2, z1: 6 },
    { x0: -5, z0: 2.6, x1: 5, z1: 6.6 },
    { x0: -5, z0: -5.8, x1: 5, z1: -3 },
  ];
  const buyers = clamp(Math.round(4 + v.pop / 20), 4, v.coarse ? 10 : 18);
  people(k, buyers, (i) => {
    const a = lanes[i % lanes.length];
    const x = a.x0 + rnd() * (a.x1 - a.x0);
    const z = a.z0 + rnd() * (a.z1 - a.z0);
    const c = counters[Math.floor(rnd() * counters.length)];
    return { role: pickOf(SHOPPERS, rnd()), x, y: 0, z, yaw: rnd() * TAU, act: 'roam', area: a, focus: c, speed: 0.8 + rnd() * 0.4, gesture: 0.4, tint: pickOf(CROWD_TINTS, rnd()) };
  });

  const blocked: Zone[] = [circ(0, 0, 1.75), block(-3.4, -hd + 2, 3.2, 2.2), block(3.4, -hd + 2, 3.2, 2.2)];
  for (const [x, z] of counters) blocked.push(block(x + Math.sign(x) * 0.5, z, 2.2, 3.3));
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.4, yaw: Math.PI };
}
