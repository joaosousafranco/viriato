import * as THREE from 'three';
import { Col, Kit, M, Surf, rand, tint } from './kit';
import {
  CITIZENS,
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
  door,
  facing,
  heap,
  ladder,
  lampStand,
  oilLamp,
  pediment,
  people,
  pickOf,
  pitchedRoof,
  plinth,
  potShelf,
  potTint,
  rect,
  sackPile,
  scrollShelves,
  statue,
  stool,
  table,
  tool,
  walkable,
  wallX,
  wallZ,
  walls,
  wheel,
} from './props';

const frac = (v: number): number => v - Math.floor(v);

// ---------------------------------------------------------------- granary and warehouse

export function store(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 101);
  const goodsHouse = (v.b.kind as string) === 'warehouse';
  const W = 11;
  const D = 17;
  const H = 4.6;
  const hw = W / 2;
  const hd = D / 2;
  // a boarded floor raised on piers keeps the damp and the mice from the grain
  k.flat(-hw, -hd, hw, hd, 0, tint(M.timberLight, '#a58660'));
  walls(k, W, D, H, { wall: M.plasterWarm, dado: M.stone, dadoH: 1.6 });
  pitchedRoof(k, W, D, H, H + 2.6, M.timberLight, M.timberDark, M.plasterWarm, 3.4);
  door(k, hd, 2.4, 3, M.timberDark, M.timber);
  k.box(3.2, 0.1, 0.5, 0, 0, hd - 0.25, M.stone);
  // narrow slits for air, high up
  for (let z = -hd + 1.6; z < hd - 1; z += 2.75) {
    for (const sx of [-1, 1]) k.window(sx * (hw - 0.02), 3, z, 0.28, 1.1, 'x', M.stoneDark);
    k.shaft([[hw - 0.1, 3, z - 0.14], [hw - 0.1, 3, z + 0.14], [hw - 0.1, 4.1, z + 0.14], [hw - 0.1, 4.1, z - 0.14]], [-1, -0.6, 0.12], 7, 0.9);
  }
  k.sunFrom = [0.8, 0.55, 0.1];
  k.daylit = 0.7;

  const stock = goodsHouse ? 0.75 : clamp(0.2 + v.b.food / 1600, 0.2, 1);
  const blocked: Zone[] = [];
  if (goodsHouse) {
    // crates and bales down one side, racks of amphorae down the other
    for (let i = 0; i < 6; i++) {
      const z = -hd + 1.6 + i * 2.4;
      const high = 1 + Math.floor(rnd() * 3);
      for (let l = 0; l < high; l++) for (let c = 0; c < 2 - (l > 1 ? 1 : 0); c++) k.inst('crate', -hw + 0.8 + c * 0.78, l * 0.5, z + (rnd() - 0.5) * 0.2, { ry: (rnd() - 0.5) * 0.2, tint: pickOf(['#ffffff', '#e9dcc4', '#d8c6a6'], rnd()) });
      amphoraRow(k, hw - 0.3, z, 4, false, -1, 0, rnd);
      amphoraRow(k, hw - 0.75, z, 4, false, -1, 0, rnd);
    }
    for (let i = 0; i < 5; i++) k.box(1.1, 0.6, 0.7, -1.5 + i * 0.1, 0, -hd + 1 + i * 0.01, i % 2 ? M.cloth : M.clothBlue, 0, { sy: 1 });
    for (let i = 0; i < 4; i++) k.ball(0.45, 1.2 + (i % 2) * 0.95, 0.32 + Math.floor(i / 2) * 0.6, -hd + 1, i % 2 ? M.clothOchre : M.cloth, { sy: 0.7, sz: 1.3 });
    blocked.push(rect(-hw, -hd, -hw + 2, hd - 1.5), rect(hw - 1.5, -hd, hw, hd - 1.5), rect(-2.3, -hd, 2.6, -hd + 1.7));
  } else {
    // sacks down one side, the great jars down the other, loose grain at the far end
    const piles = Math.round(2 + stock * 4);
    for (let i = 0; i < piles; i++) sackPile(k, -hw + 1.3, -hd + 2.4 + i * 2.3, 3, 2, Math.round(1 + stock * 3), rnd, false);
    const jars = Math.round(3 + stock * 4);
    for (let i = 0; i < jars; i++) k.inst('dolium', hw - 0.95, 0, -hd + 2.2 + i * 1.75, { ry: rnd() * 6, tint: potTint(rnd()), s: 1 + rnd() * 0.12 });
    amphoraRow(k, hw - 0.3, hd - 2.2, 3, false, -1, 0, rnd);
    const hr = 1.2 + stock * 1.3;
    heap(k, 0.4, -hd + 1.9, hr, 0.5 + stock * 1.1, M.wheat);
    k.box(hr * 2 + 1.2, 0.7, 0.08, 0.4, 0, -hd + 1.9 + hr + 0.3, M.timber);
    tool(k, -2.2, -hd + 0.5, 1.5, 0, -0.2, 'blade');
    // the bronze-bound measure everything is counted in
    k.cyl(0.24, 0.2, 0.36, 2.2, 0, -hd + 4.4, M.timberLight, 10);
    k.cyl(0.25, 0.25, 0.04, 2.2, 0.3, -hd + 4.4, M.bronze, 10);
    blocked.push(rect(-hw, -hd, -hw + 2.3, hd - 1.2), rect(hw - 1.9, -hd, hw, hd - 1.4), rect(-3, -hd, 3.4, -hd + 2.4 + hr), circ(2.2, -hd + 4.4, 0.4));
  }
  // a hanging balance on the middle beam
  k.cyl(0.008, 0.008, 1.5, 0, H - 1.6, 1.5, M.iron, 4);
  k.box(1.3, 0.04, 0.04, 0, H - 1.62, 1.5, M.bronze);
  for (const e of [-1, 1]) {
    k.cyl(0.006, 0.006, 0.7, e * 0.6, H - 2.3, 1.5, M.iron, 4);
    k.lathe([[0, 0], [0.22, 0.03], [0.26, 0.08]], e * 0.6, H - 2.36, 1.5, M.bronze, 10);
  }
  ladder(k, -hw + 2.75, 3.3, 3.4, -1, 0);
  lampStand(k, -1.9, hd - 0.9, 1.6, 1.3, 13);
  lampStand(k, 1.9, hd - 0.9, 1.6, 1.3, 13);
  lampStand(k, 2.9, -1.4, 1.6, 1.3, 13);
  blocked.push(circ(2.9, -1.4, 0.3), block(-hw + 2.75, 3.3, 0.6, 0.6));

  const crew = clamp(v.b.workers, 1, 6);
  people(k, crew, (i) => {
    if (i < 2) return { role: i ? 'priest' : 'porter', tint: i ? '#c9a57a' : undefined, x: (i ? 1 : -1) * 0.8, y: 0, z: 2 - i * 4, yaw: 0, act: 'roam', area: { x0: -2.4, z0: -hd + 5.6, x1: 2.6, z1: hd - 2 }, focus: [i ? 5 : -5, 0], speed: 1 };
    const x = i % 2 ? hw - 2.4 : -hw + 2.8;
    const z = -hd + 3 + i * 2.1;
    return { role: i % 2 ? 'taxman' : 'priest', tint: i % 2 ? undefined : '#b9b08a', x, y: 0, z, yaw: facing(x, z, i % 2 ? hw : -hw, z), gesture: 0.5 };
  });
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.6, yaw: Math.PI };
}

// ---------------------------------------------------------------- offices and halls

export function office(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 131);
  const kind = v.b.kind as string;
  const W = 9;
  const D = 11.5;
  const H = 5;
  const hw = W / 2;
  const hd = D / 2;
  k.mosaic(-hw, -hd, hw, hd, 0, 0.6, (x, z, i, j) => (Math.min(hw - Math.abs(x), hd - Math.abs(z)) < 0.6 ? '#8d8676' : (i + j) % 2 ? '#d9d2c2' : '#b3aa98'), M.marble);
  walls(k, W, D, H, { wall: M.plaster, dado: kind === 'prefecture' ? M.plasterOchre : M.plasterRed, dadoH: 1.4, band: M.marbleGold });
  beamCeiling(k, W, D, H, M.timber, M.timberDark, 1.6, 0.24);
  door(k, hd, 1.9, 3.1, M.marble, M.timberDark);
  for (const z of [-2.6, 1.6]) {
    k.window(-hw + 0.02, 3, z, 1.1, 1.4, 'x');
    k.window(hw - 0.02, 3, z, 1.1, 1.4, 'x');
    k.shaft([[hw - 0.1, 3, z - 0.55], [hw - 0.1, 3, z + 0.55], [hw - 0.1, 4.4, z + 0.55], [hw - 0.1, 4.4, z - 0.55]], [-0.9, -0.7, 0.12], 6.5, 0.8);
  }
  k.sunFrom = [0.78, 0.6, 0.12];

  // the dais at the far end: the official's table and folding chair, records on the wall behind
  const dz = -hd + 1.5;
  k.box(5.4, 0.28, 2.6, 0, 0, dz, M.marbleGrey);
  table(k, 0, dz + 0.35, 2.2, 0.9, 1.06, M.marble, M.marbleGrey);
  for (const e of [-1, 1]) {
    k.put(new THREE.BoxGeometry(0.05, 0.75, 0.05).translate(0, 0.38, 0), M.bronze, e * 0.22, 0.28, dz - 0.5, { rz: 0.45 });
    k.put(new THREE.BoxGeometry(0.05, 0.75, 0.05).translate(0, 0.38, 0), M.bronze, e * 0.22 + 0.001, 0.28, dz - 0.5, { rz: -0.45 });
  }
  k.box(0.6, 0.06, 0.45, 0, 0.9, dz - 0.5, M.clothRed);
  scrollShelves(k, 'z', -hd, -1.9, 1.9, 1.5, 3.3, 1, rnd, 0.7);
  for (let i = 0; i < 4; i++) k.inst('scroll', -0.8 + i * 0.3, 1.06, dz + 0.3 + (rnd() - 0.5) * 0.4, { ry: rnd() * 2, tint: '#eadbb0' });
  k.inst('tablet', 0.7, 1.06, dz + 0.4, { ry: 0.3 });
  // a standard beside the dais, and a bust on its pillar
  k.cyl(0.03, 0.03, 3.2, -3.1, 0, dz + 0.9, M.timberDark, 6);
  k.box(0.9, 0.04, 0.04, -3.1, 3, dz + 0.9, M.gold);
  k.box(0.8, 0.9, 0.03, -3.1, 2.08, dz + 0.9, M.clothRed);
  k.box(0.8, 0.07, 0.035, -3.1, 2.03, dz + 0.9, M.gold);
  k.box(0.32, 1.35, 0.28, 3.2, 0, dz + 0.9, M.marble);
  k.ball(0.15, 3.2, 1.55, dz + 0.9, M.marble, { sy: 1.15 });
  k.ball(0.2, 3.2, 1.36, dz + 0.9, M.marble, { sy: 0.45 });
  lampStand(k, -2.2, dz + 1.2, 1.7, 1.3, 12);
  lampStand(k, 2.2, dz + 1.2, 1.7, 1.3, 12);

  const blocked: Zone[] = [rect(-2.9, -hd, 2.9, dz + 1.5), circ(-3.1, dz + 0.9, 0.3), block(3.2, dz + 0.9, 0.4, 0.4)];
  const clerk = kind === 'forum' ? 'taxman' : kind === 'prefecture' ? 'prefect' : kind === 'tradepost' || kind === 'dock' ? 'porter' : kind === 'engineer' ? 'engineer' : 'librarian';
  k.fig({ role: clerk, x: 0, y: 0.28, z: dz - 0.15, yaw: 0, gesture: 0.4 });

  if (kind === 'curia') {
    // the council sits facing itself across the floor
    for (const sx of [-1, 1]) {
      k.box(1, 0.45, 5.4, sx * (hw - 0.5), 0, 1.2, M.marble);
      k.box(0.5, 0.9, 5.4, sx * (hw - 0.25), 0, 1.2, M.marble);
      k.box(1, 0.45, 5.4, sx * (hw - 1.5), 0, 1.2, M.timber);
      blocked.push(block(sx * (hw - 1), 1.2, 2, 5.4));
    }
    const seats = clamp(Math.round(4 + v.pop / 40), 4, 10);
    people(k, seats, (i) => {
      const sx = i % 2 ? 1 : -1;
      return { role: pickOf(CITIZENS, rnd()), x: sx * (hw - 1.5), y: 0.05, z: -1 + Math.floor(i / 2) * 1.05, yaw: -sx * 1.57, gesture: rnd() < 0.4 ? 0.6 : 0, tint: pickOf(['#ffffff', '#f6ecc9', '#f2dede'], rnd()) };
    });
    k.fig({ role: 'taxman', x: 0, y: 0, z: 1, yaw: 0, act: 'roam', area: { x0: -1.2, z0: -1.4, x1: 1.2, z1: 3 }, focus: [0, dz], speed: 0.7, gesture: 1 });
  } else {
    // working tables down the sides, benches for those who wait
    for (const [x, z] of [[-hw + 1.1, 0.4], [hw - 1.1, -1.4]] as const) {
      table(k, x, z, 1, 2.2, 0.78);
      for (let i = 0; i < 4; i++) k.inst('scroll', x + (rnd() - 0.5) * 0.5, 0.78, z - 0.8 + i * 0.5, { ry: rnd() * 3, tint: '#eadbb0' });
      k.inst('tablet', x, 0.78, z + 0.2, { ry: rnd() });
      stool(k, x - Math.sign(x) * 0.95, z);
      blocked.push(block(x, z, 1, 2.2), block(x - Math.sign(x) * 0.95, z, 0.4, 0.4));
    }
    bench(k, -hw + 0.35, 3.6, 0.45, 2.4);
    bench(k, hw - 0.35, 2.9, 0.45, 2.4);
    blocked.push(block(-hw + 0.35, 3.6, 0.45, 2.4), block(hw - 0.35, 2.9, 0.45, 2.4));
    const staff = clamp(v.b.workers - 1, 1, 4);
    people(k, staff, (i) => {
      if (i === 0) return { role: clerk, x: -hw + 2.05, y: 0, z: 0.4, yaw: -1.57, gesture: 0.5 };
      if (i === 1) return { role: clerk, x: hw - 2.05, y: 0, z: -1.4, yaw: 1.57, gesture: 0.3 };
      return { role: clerk, x: 0, y: 0, z: 1 + i, yaw: 0, act: 'roam', area: { x0: -1.6, z0: -1.6, x1: 1.6, z1: 3.6 }, focus: [0, dz], speed: 0.9, gesture: 0.4 };
    });
    k.fig({ role: pickOf(CITIZENS, rnd()), x: -hw + 1.1, y: 0, z: 3.4, yaw: 1.2 });
    if (v.pop > 60) k.fig({ role: pickOf(CITIZENS, rnd()), x: 0.8, y: 0, z: -1.5, yaw: Math.PI, gesture: 0.6, tint: '#f3e3d2' });
  }

  if (kind === 'forum') {
    // the tax chest, iron-bound, and the day's takings being counted
    k.box(1.2, 0.7, 0.7, hw - 0.9, 0, 3, M.timberDark);
    for (const e of [-0.4, 0, 0.4]) k.box(0.07, 0.74, 0.74, hw - 0.9 + e, 0, 3, M.iron);
    k.box(0.14, 0.14, 0.04, hw - 0.9, 0.42, 2.64, M.bronze);
    for (let i = 0; i < 6; i++) k.cyl(0.05, 0.05, 0.03 + rnd() * 0.08, -0.6 + rnd() * 0.5, 1.06, dz + 0.5 + rnd() * 0.25, M.gold, 8);
    blocked.push(block(hw - 0.9, 3, 1.2, 0.7));
  } else if (kind === 'prefecture') {
    // the watch: fire buckets, hooks and axes ready by the door
    k.box(0.4, 0.05, 3, -hw + 0.22, 1.6, -3, M.timber);
    for (let i = 0; i < 7; i++) k.inst('bucket', -hw + 0.24, 1.65, -4.2 + i * 0.4, { tint: i % 3 ? '#ffffff' : '#e9dcc4' });
    for (let i = 0; i < 3; i++) tool(k, hw - 0.2, 0.6 + i * 0.4, 2.3, 0.14, 0, i === 1 ? 'pick' : 'blade');
    ladder(k, hw - 0.35, 4.4, 3.6, 1, 0);
    k.inst('dolium', -hw + 0.8, 0, 5, { tint: '#c8845c' });
    blocked.push(circ(-hw + 0.8, 5, 0.7));
  } else if (kind === 'tradepost' || kind === 'dock') {
    // goods in and goods out: bales, jars, and a painted map of the roads and the sea
    k.box(2.6, 1.5, 0.04, 0, 3.4, -hd + 0.03, M.plasterOchre);
    k.box(1.1, 0.9, 0.05, -0.5, 3.6, -hd + 0.035, M.plasterBlue);
    for (let i = 0; i < 4; i++) k.inst('crate', -hw + 0.7, Math.floor(i / 2) * 0.5, -2.6 + (i % 2) * 0.8, { ry: 1.57 + (rnd() - 0.5) * 0.2 });
    amphoraRow(k, hw - 0.3, 4.6, 4, false, -1, 0, rnd);
    sackPile(k, -hw + 0.8, 5, 2, 1, 2, rnd, false);
    k.cyl(0.02, 0.04, 0.5, 0.2, 1.06, dz + 0.1, M.bronze, 6);
    k.box(0.7, 0.03, 0.03, 0.2, 1.54, dz + 0.1, M.bronze);
    for (const e of [-1, 1]) k.lathe([[0, 0], [0.1, 0.02], [0.12, 0.05]], 0.2 + e * 0.33, 1.26, dz + 0.1, M.bronze, 8);
    blocked.push(block(-hw + 0.7, -2.2, 1, 1.8), block(-hw + 0.8, 5, 1, 1.4));
  } else if (kind === 'engineer') {
    // the surveyor's cross on its staff, a plan pinned out, and a model arch
    k.cyl(0.025, 0.03, 1.9, -1.9, 0, 3, M.timberDark, 6);
    k.box(0.9, 0.035, 0.035, -1.9, 1.9, 3, M.iron);
    k.box(0.035, 0.035, 0.9, -1.9, 1.9, 3, M.iron);
    for (const [ex, ez] of [[-0.43, 0], [0.43, 0], [0, -0.43], [0, 0.43]] as const) {
      k.cyl(0.003, 0.003, 0.5, -1.9 + ex, 1.4, 3 + ez, M.dark, 3);
      k.cyl(0.02, 0, 0.06, -1.9 + ex, 1.34, 3 + ez, M.bronze, 5);
    }
    k.box(1.3, 0.012, 0.8, hw - 1.1, 0.79, -1.4, M.papyrus, 0.1);
    for (let i = 0; i < 5; i++) k.box(0.9 - i * 0.12, 0.014, 0.012, hw - 1.1, 0.795, -1.7 + i * 0.14, M.dark, 0.1);
    for (const e of [-1, 1]) k.box(0.16, 0.5, 0.2, e * 0.32 + 1.6, 0, 3.4, M.stoneLight);
    k.put(new THREE.TorusGeometry(0.32, 0.08, 4, 10, Math.PI), M.stoneLight, 1.6, 0.5, 3.4);
    for (let i = 0; i < 4; i++) tool(k, -hw + 0.2, -3.6 + i * 0.25, 2.4, -0.12, 0);
    blocked.push(circ(-1.9, 3, 0.4), block(1.6, 3.4, 1, 0.4));
  }

  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.4, yaw: Math.PI };
}

// ---------------------------------------------------------------- houses

export function house(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 151);
  const L = clamp(v.b.level, 1, 8);
  const tier = L <= 2 ? 0 : L <= 4 ? 1 : 2;
  const grand = L >= 7;
  const W = [6, 6.6, 8, 8.6, 10, 10.6, 12, 13][L - 1];
  const D = W * 1.25;
  const H = [2.9, 3.1, 3.7, 3.9, 4.6, 4.8, 5.2, 5.4][L - 1];
  const hw = W / 2;
  const hd = D / 2;
  // the opening in the roof and the basin under it
  const ow = W * (tier === 0 ? 0.11 : 0.17);
  const od = D * (tier === 0 ? 0.1 : 0.15);
  const oz = -0.4;

  const wallS = [M.daub, M.plasterWarm, M.plaster][tier];
  if (tier === 0) k.flat(-hw, -hd, hw, hd, 0, M.soil);
  else if (tier === 1) k.flat(-hw, -hd, hw, hd, 0, M.paving);
  else
    k.mosaic(-hw, -hd, hw, hd, 0, 0.3, (x, z) => {
      if (Math.abs(x) < ow + 0.15 && Math.abs(z - oz) < od + 0.15) return null;
      const e = Math.min(hw - Math.abs(x), hd - Math.abs(z));
      if (e < 0.3) return '#2c2c30';
      if (e < 0.6) return '#ebe4d2';
      const dp = Math.max(Math.abs(x) - ow, Math.abs(z - oz) - od);
      if (dp < 0.6) return '#2c2c30';
      if (dp < 1.2) return grand ? ((((Math.floor(x / 0.3) + Math.floor(z / 0.3)) % 2) + 2) % 2 ? '#93402f' : '#ebe4d2') : '#ebe4d2';
      if (dp < 1.5) return '#2c2c30';
      const a = frac(x / 1.2);
      const b = frac(z / 1.2);
      if (Math.abs(a - 0.5) < 0.13 && Math.abs(b - 0.5) < 0.13) return grand ? '#3c6a80' : '#2c2c30';
      return '#ebe4d2';
    });

  // walls; behind the far wall, from stone houses up, the master's study opens off the hall
  const tw = W * 0.34;
  const th = H * 0.72;
  const td = 2.6;
  const dado = tier === 0 ? undefined : tier === 1 ? M.plasterOchre : grand ? M.plasterDark : M.plasterRed;
  walls(k, W, D, H, { wall: wallS, dado, dadoH: tier === 2 ? 1.2 : 0.9, band: tier === 2 ? M.marbleGold : undefined, skip: tier > 0 ? ['back'] : [] });
  if (tier > 0) {
    for (const sx of [-1, 1]) {
      wallZ(k, -hd, sx * hw, (sx * tw) / 2, 0, dado ? 1 : 0, dado ?? wallS, 1);
      wallZ(k, -hd, sx * hw, (sx * tw) / 2, dado ? 1 : 0, H, wallS, 1);
      wallX(k, (sx * tw) / 2, -hd - td, -hd, 0, th, tier === 2 ? M.plasterRed : M.plasterOchre, -sx);
    }
    wallZ(k, -hd, -tw / 2, tw / 2, th, H, wallS, 1);
    wallZ(k, -hd - td, -tw / 2, tw / 2, 0, th, tier === 2 ? M.plasterOchre : M.plasterWarm, 1);
    k.flat(-tw / 2, -hd - td, tw / 2, -hd, th, M.timberDark, false);
    k.flat(-tw / 2, -hd - td, tw / 2, -hd, 0, tier === 2 ? M.marble : M.paving);
    k.box(tw + 0.3, 0.2, 0.2, 0, th, -hd + 0.05, tier === 2 ? M.marble : M.timber);
    table(k, 0, -hd - 1.3, 1.4, 0.7, 0.76, tier === 2 ? M.marble : M.timber, M.timberDark);
    for (let i = 0; i < 3; i++) k.inst('scroll', -0.4 + i * 0.35, 0.76, -hd - 1.3, { ry: rnd() * 2, tint: '#eadbb0' });
    if (tier === 2) k.box(tw * 0.5, th * 0.4, 0.04, 0, th * 0.4, -hd - td + 0.03, M.plasterBlue);
    curtain(k, -tw / 2 + 0.35, 0.3, -hd + 0.12, 0.7, th - 0.3, 'z', tier === 2 ? M.clothRed : M.clothOchre);
    curtain(k, tw / 2 - 0.35, 0.3, -hd + 0.12, 0.7, th - 0.3, 'z', tier === 2 ? M.clothRed : M.clothOchre);
  }
  if (tier === 0) {
    // posts and rails show in a wattle wall
    for (let x = -hw; x <= hw + 0.01; x += W / 4) for (const z of [-hd + 0.06, hd - 0.06]) k.box(0.16, H, 0.12, x, 0, z, M.timber);
    for (let z = -hd; z <= hd + 0.01; z += D / 5) for (const sx of [-1, 1]) k.box(0.12, H, 0.16, sx * (hw - 0.06), 0, z, M.timber);
    for (const sx of [-1, 1]) k.box(0.08, 0.12, D, sx * (hw - 0.05), H * 0.55, 0, M.timber);
  }
  if (tier === 2) {
    // painted panels between dado and frieze
    const n = Math.round(D / 2.4);
    for (let i = 0; i < n; i++) {
      const z = -hd + (D * (i + 0.5)) / n;
      for (const sx of [-1, 1]) {
        k.box(0.03, H - 2.3, D / n - 0.5, sx * (hw - 0.015), 1.5, z, i % 2 ? M.plasterRed : M.plasterOchre);
        k.box(0.04, H - 3.1, D / n - 1.2, sx * (hw - 0.02), 1.9, z, i % 2 ? M.plasterDark : M.plasterRed);
      }
    }
  }
  door(k, hd, tier === 0 ? 1.1 : 1.5, tier === 0 ? 2 : 2.6, M.timberDark, M.timber);

  // roof: four slabs round the opening, sky above
  const under = [M.thatch, M.timberLight, M.timberDark][tier];
  k.flat(-hw, -hd, hw, oz - od, H, under, false);
  k.flat(-hw, oz + od, hw, hd, H, under, false);
  k.flat(-hw, oz - od, -ow, oz + od, H, under, false);
  k.flat(ow, oz - od, hw, oz + od, H, under, false);
  const rim = tier === 0 ? M.thatch : M.roof;
  wallZ(k, oz - od, -ow, ow, H, H + 0.5, rim, 1);
  wallZ(k, oz + od, -ow, ow, H, H + 0.5, rim, -1);
  wallX(k, -ow, oz - od, oz + od, H, H + 0.5, rim, 1);
  wallX(k, ow, oz - od, oz + od, H, H + 0.5, rim, -1);
  const beam = tier === 2 ? M.timberDark : M.timber;
  for (const z of [oz - od - 0.12, oz + od + 0.12]) k.box(W, 0.24, 0.22, 0, H - 0.24, z, beam);
  for (const x of [-ow - 0.12, ow + 0.12]) k.box(0.22, 0.2, D, x, H - 0.2, 0, beam);
  for (let z = -hd + 1.3; z < hd - 0.5; z += 1.5) if (Math.abs(z - oz) > od + 0.5) k.box(W, 0.16, 0.14, 0, H - 0.16, z, beam);
  k.sky = true;
  k.daylit = 0.9;
  k.sunFrom = [0.25, 0.9, 0.2];
  k.shaft([[-ow, H, oz - od], [ow, H, oz - od], [ow, H, oz + od], [-ow, H, oz + od]], [0.22, -1, 0.14], H + 0.4, 0.9);

  // the basin that catches the rain
  const curb = [M.stoneDark, M.stone, M.marble][tier];
  const ch = tier === 0 ? 0.2 : 0.16;
  const wy = tier === 2 ? -0.12 : 0.08;
  if (tier === 2) {
    k.flat(-ow, oz - od, ow, oz + od, -0.4, tint(M.tessera, '#5a9db5'));
    wallX(k, -ow, oz - od, oz + od, -0.4, 0, M.marble, 1);
    wallX(k, ow, oz - od, oz + od, -0.4, 0, M.marble, -1);
    wallZ(k, oz - od, -ow, ow, -0.4, 0, M.marble, 1);
    wallZ(k, oz + od, -ow, ow, -0.4, 0, M.marble, -1);
  }
  k.box(2 * ow + 0.5, ch, 0.25, 0, 0, oz - od - 0.125, curb);
  k.box(2 * ow + 0.5, ch, 0.25, 0, 0, oz + od + 0.125, curb);
  k.box(0.25, ch, 2 * od, -ow - 0.125, 0, oz, curb);
  k.box(0.25, ch, 2 * od, ow + 0.125, 0, oz, curb);
  k.waterRect(-ow, oz - od, ow, oz + od, wy, 0);
  const blocked: Zone[] = [block(0, oz, 2 * ow + 0.5, 2 * od + 0.5, 0.15)];

  // what holds the roof up at the corners of the opening
  const corners: [number, number][] = [[-ow - 0.3, oz - od - 0.3], [ow + 0.3, oz - od - 0.3], [-ow - 0.3, oz + od + 0.3], [ow + 0.3, oz + od + 0.3]];
  if (grand) corners.push([-ow - 0.3, oz], [ow + 0.3, oz]);
  for (const [x, z] of corners) {
    if (tier === 2) {
      k.column(x, z, H - 0.24, 0.2, M.marble, 0, M.marbleGold);
      if (grand) k.cyl(0.205, 0.215, 1.2, x, 0.16, z, M.marbleRed, 14);
    } else if (tier === 1) k.box(0.2, H - 0.24, 0.2, x, 0, z, M.timber);
    else k.cyl(0.07, 0.09, H - 0.24, x, 0, z, M.timberDark, 6);
    blocked.push(circ(x, z, 0.35));
  }

  // the household shrine
  const lx = -hw + 0.3;
  const lz = hd - 2.2;
  if (tier === 0) {
    k.box(0.35, 0.05, 0.6, lx - 0.1, 1.2, lz, M.timber);
    statue(k, lx - 0.1, 1.25, lz - 0.1, 0.28, Math.PI / 2, M.terracotta);
    oilLamp(k, lx - 0.1, 1.25, lz + 0.15, 0.5, 5);
  } else {
    const s = tier === 2 ? M.marble : M.plaster;
    k.box(0.55, 1, 0.9, lx, 0, lz, s);
    k.box(0.06, 0.9, 0.8, lx - 0.24, 1, lz, tier === 2 ? M.plasterRed : M.plasterOchre);
    for (const e of [-1, 1]) k.cyl(0.045, 0.05, 0.85, lx + 0.15, 1, lz + e * 0.36, s, 8);
    k.box(0.6, 0.1, 0.95, lx, 1.85, lz, s);
    pediment(k, lx, 1.95, lz, 1, 0.28, 0.6, tier === 2 ? M.marbleRed : M.roof, 'x');
    statue(k, lx + 0.02, 1, lz - 0.16, 0.42, Math.PI / 2, tier === 2 ? M.gold : M.bronze);
    statue(k, lx + 0.02, 1, lz + 0.16, 0.42, Math.PI / 2, tier === 2 ? M.gold : M.bronze);
    oilLamp(k, lx + 0.14, 1, lz, 0.6, 6);
    blocked.push(block(lx, lz, 0.6, 1));
  }
  k.fig({ role: pickOf(CITIZENS, rnd()), x: lx + 1, y: 0, z: lz, yaw: -1.57, gesture: 0.7 });

  // furniture, by standing
  if (tier === 0) {
    k.box(1, 0.22, 1.9, hw - 0.7, 0, -hd + 1.3, M.thatch);
    k.box(0.9, 0.06, 1.2, hw - 0.7, 0.22, -hd + 1.5, M.cloth);
    for (let i = 0; i < 4; i++) k.inst('pot', -hw + 0.5 + rnd() * 0.3, 0, -hd + 0.6 + i * 0.45, { tint: potTint(rnd()), s: 1 + rnd() * 0.6 });
    stool(k, 1.4, hd - 1.6);
    // the hearth: a ring of stones on the earth floor
    const hx = hw - 1.2;
    const hz = 1.2;
    for (let i = 0; i < 8; i++) k.ball(0.13, hx + Math.sin(i * 0.785) * 0.42, 0.04, hz + Math.cos(i * 0.785) * 0.42, M.stoneDark, { sy: 0.7 }, 6);
    k.cyl(0.36, 0.36, 0.05, hx, 0, hz, M.charcoal, 10);
    k.glowBox(0.3, 0.03, 0.3, hx, 0.05, hz, '#ff7a2a', 0.5);
    k.lamp(hx, 0.07, hz, 1.5, 10, 0.16);
    k.steam.push({ x0: hx - 0.1, z0: hz - 0.1, x1: hx + 0.1, z1: hz + 0.1, y: 0.5, rise: H, count: 3, size: 0.25 });
    tool(k, -hw + 0.2, 1.2, 1.6, -0.14, 0, 'blade');
    blocked.push(block(hw - 0.7, -hd + 1.3, 1, 1.9), circ(hx, hz, 0.6), circ(1.4, hd - 1.6, 0.3));
  } else if (tier === 1) {
    table(k, hw - 1.2, 1.6, 1, 1.7, 0.76);
    stool(k, hw - 2, 1.2);
    stool(k, hw - 2, 2.1);
    for (let i = 0; i < 3; i++) k.inst('bowl', hw - 1.2 + (rnd() - 0.5) * 0.4, 0.76, 1.1 + i * 0.5, { tint: potTint(rnd()) });
    k.box(1.1, 0.55, 0.6, -hw + 0.75, 0, -hd + 0.5, M.timberDark);
    amphoraRow(k, hw - 0.28, -hd + 1.4, 3, false, -1, 0, rnd);
    // an upright loom against the wall
    const zx = -hw + 0.25;
    for (const e of [-1, 1]) k.box(0.08, 2, 0.08, zx, 0, -1.8 + e * 0.6, M.timber, 0, { rz: -0.1 });
    k.box(0.08, 0.08, 1.4, zx - 0.1, 1.95, -1.8, M.timber);
    k.box(0.02, 1.4, 1.1, zx - 0.02, 0.5, -1.8, M.cloth, 0, { rz: -0.1 });
    for (let i = 0; i < 6; i++) k.ball(0.04, zx + 0.08, 0.42, -2.3 + i * 0.2, M.terracotta, {}, 5);
    lampStand(k, hw - 0.5, -0.9, 1.4, 1.2, 9);
    lampStand(k, -hw + 0.5, 0.6, 1.4, 1.2, 9);
    blocked.push(block(hw - 1.4, 1.6, 1.8, 1.9), block(-hw + 0.75, -hd + 0.5, 1.1, 0.6), circ(hw - 0.5, -0.9, 0.3), circ(-hw + 0.5, 0.6, 0.3), block(-hw + 0.3, -1.8, 0.5, 1.5));
  } else {
    // dining couches, a marble table at the head of the basin, lamps, a strongbox
    for (const [x, z, c] of [[hw - 0.75, 1.9, M.clothRed], [hw - 0.75, -2.4, M.clothBlue]] as const) {
      k.box(0.9, 0.42, 2, x, 0, z, M.timberDark);
      k.box(0.86, 0.14, 1.96, x, 0.42, z, c);
      k.ball(0.2, x, 0.62, z - 0.75, M.clothOchre, { sx: 1.6, sy: 0.6 });
      k.box(0.9, 0.55, 0.08, x, 0.3, z - 1, M.timberDark);
      blocked.push(block(x, z, 0.9, 2));
    }
    const tz = oz - od - 1;
    k.box(1.3, 0.07, 0.7, 0, 0.86, tz, M.marble);
    for (const e of [-1, 1]) k.box(0.12, 0.86, 0.6, e * 0.5, 0, tz, M.marbleGrey);
    k.inst('bowl', -0.3, 0.93, tz, { tint: '#d9ad45' });
    k.inst('pot', 0.3, 0.93, tz, { tint: '#6f93a8', s: 0.9 });
    k.box(1, 0.6, 0.6, -hw + 0.6, 0, -2.6, M.timberDark);
    for (const e of [-0.35, 0, 0.35]) k.box(0.06, 0.64, 0.64, -hw + 0.6 + e, 0, -2.6, M.bronze);
    lampStand(k, ow + 0.9, oz + od + 0.9, 1.7, 1.3, 11);
    lampStand(k, -ow - 0.9, oz - od - 0.9, 1.7, 1.3, 11);
    for (const z of [-hd * 0.45, hd * 0.2]) {
      for (const sx of [-1, 1]) {
        k.box(0.05, 2.2, 1, sx * (hw - 0.03), 0, z + (sx > 0 ? 0 : 1.6), M.dark);
        curtain(k, sx * (hw - 0.1), 0.2, z + (sx > 0 ? 0 : 1.6) - 0.3, 0.5, 2, 'x', sx > 0 ? M.clothGreen : M.clothBlue);
      }
    }
    blocked.push(block(0, tz, 1.3, 0.7), block(-hw + 0.6, -2.6, 1, 0.6), circ(ow + 0.9, oz + od + 0.9, 0.3), circ(-ow - 0.9, oz - od - 0.9, 0.3));
    if (grand) {
      plinth(k, -ow - 1.3, oz + 0.2, 0.6, 0.9, 0.6, M.marbleGrey);
      statue(k, -ow - 1.3, 0.9, oz + 0.2, 1.7, Math.PI / 2, M.marble);
      blocked.push(block(-ow - 1.3, oz + 0.2, 0.7, 0.7));
      for (const [x, z] of [[-hw + 0.6, hd - 0.7], [hw - 0.6, hd - 0.7], [hw - 0.6, -hd + 0.7]] as const) {
        k.cyl(0.26, 0.18, 0.4, x, 0, z, M.terracotta, 10);
        k.ball(0.42, x, 0.75, z, M.leaf, { sy: 1.2 }, 8);
        blocked.push(circ(x, z, 0.4));
      }
      // a little bronze figure pouring water into the basin
      k.cyl(0.1, 0.14, 0.5, 0, wy, oz, M.marble, 8);
      statue(k, 0, wy + 0.5, oz, 0.6, 0, M.bronze);
    }
  }

  const family = clamp(1 + Math.ceil(v.b.pop / 12), 2, 5);
  const front = { x0: -hw + 1.6, z0: oz + od + 0.9, x1: hw - 1.9, z1: hd - 1.2 };
  people(k, family - 1, (i) => {
    if (i === 0) return { role: pickOf(CITIZENS, rnd()), x: 0.5, y: 0, z: front.z0 + 0.5, yaw: 0, act: 'roam', area: front, focus: [0, oz], speed: 0.8, gesture: 0.3 };
    if (i === 1) return { role: pickOf(CITIZENS, rnd()), x: -1, y: 0, z: front.z1 - 0.3, yaw: 2, act: 'roam', area: front, focus: [0, hd], speed: 1.3, scale: 0.68, tint: '#f6ecc9' };
    const x = (i % 2 ? -1 : 1) * (ow + 1.1);
    return { role: pickOf(CITIZENS, rnd()), x, y: 0, z: oz - 0.5 + i * 0.3, yaw: facing(x, oz, 0, oz), gesture: 0.3, tint: '#f3e3d2' };
  });

  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.2, yaw: Math.PI };
}

// ---------------------------------------------------------------- workshops

function shell(k: Kit, W: number, D: number, H: number, earth: boolean, wall: Surf = M.daub): void {
  const hw = W / 2;
  const hd = D / 2;
  k.flat(-hw, -hd, hw, hd, 0, earth ? M.soil : M.paving);
  walls(k, W, D, H, { wall, dado: M.stone, dadoH: 1 });
  beamCeiling(k, W, D, H, M.timberLight, M.timber, 1.4);
  door(k, hd, 1.9, 2.7, M.timberDark, M.timber);
  for (const z of [-2.2, 1.4]) {
    k.window(-hw + 0.02, 2.1, z, 1.2, 1.2, 'x', M.timber);
    k.shaft([[-hw + 0.1, 2.1, z - 0.6], [-hw + 0.1, 2.1, z + 0.6], [-hw + 0.1, 3.3, z + 0.6], [-hw + 0.1, 3.3, z - 0.6]], [1, -0.62, 0.15], 6, 0.8);
  }
  k.sunFrom = [-0.8, 0.55, 0.15];
}

/** A lever press against the right wall: uprights, the long beam, the bed with its stack of pressing mats, a stone weight. */
function leverPress(k: Kit, x: number, z0: number, z1: number, juice: Col): Zone {
  const len = z1 - z0;
  for (const e of [-1, 1]) k.box(0.22, 2.3, 0.22, x + e * 0.4, 0, z0, M.timberDark);
  k.box(1.1, 0.2, 0.22, x, 2.1, z0, M.timberDark);
  k.put(new THREE.BoxGeometry(0.3, 0.34, len + 0.6).translate(0, 0, len / 2), M.timber, x, 1.5, z0, { rx: 0.06 });
  k.cyl(0.85, 0.9, 0.3, x, 0, z0 + 1.3, M.stone, 14);
  for (let i = 0; i < 5; i++) k.cyl(0.6, 0.6, 0.12, x, 0.3 + i * 0.14, z0 + 1.3, tint(M.thatch, i % 2 ? '#a88f52' : '#8f7a45'), 12);
  k.box(0.7, 0.1, 0.7, x, 1, z0 + 1.3, M.timberDark);
  // spout and the tank that catches the juice
  k.box(0.16, 0.08, 0.9, x - 0.9, 0.16, z0 + 1.3, M.stone, 1.57);
  k.box(1, 0.3, 1, x - 1.6, 0, z0 + 1.3, M.stone);
  k.box(0.8, 0.02, 0.8, x - 1.6, 0.3, z0 + 1.3, { c: juice, l: 0, s: 1 });
  // stone weight and windlass at the free end
  k.box(0.7, 0.8, 0.7, x, 0, z1, M.stoneDark);
  k.cyl(0.012, 0.012, 0.75, x, 0.8, z1, M.sack, 4);
  k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 8).rotateZ(Math.PI / 2), M.timber, x, 1, z1 - 0.6);
  for (const e of [-1, 1]) k.box(0.1, 1.1, 0.1, x + e * 0.5, 0, z1 - 0.6, M.timberDark);
  return rect(x - 2.2, z0 - 0.3, x + 0.8, z1 + 0.5);
}

export function workshop(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 173);
  const kind = v.b.kind as string;
  const W = 9;
  const D = 10.5;
  const H = 4.3;
  const hw = W / 2;
  const hd = D / 2;
  shell(k, W, D, H, kind === 'pottery' || kind === 'smithy' || kind === 'carpenter', kind === 'smithy' ? M.stone : M.daub);
  const blocked: Zone[] = [];
  const crew = clamp(v.b.workers, 1, 5);
  const craftsman = 'engineer';
  /** Where the hands not busy at the main fixture stand or wander. */
  let roam = { x0: -2.4, z0: -1.5, x1: 1.8, z1: 3.4 };
  let master: { x: number; z: number; yaw: number; y?: number } = { x: 0, z: 0, yaw: 0 };

  // every shop has a bench under the windows
  table(k, -hw + 0.7, -0.4, 0.9, 3.6, 0.82, M.timber, M.timberDark);
  blocked.push(block(-hw + 0.7, -0.4, 0.9, 3.6));

  if (kind === 'pottery') {
    // the kiln, its fire mouth glowing
    const kx = hw - 1.7;
    const kz = -hd + 1.7;
    k.cyl(1.35, 1.45, 1.1, kx, 0, kz, M.clay, 16);
    k.ball(1.35, kx, 1.1, kz, M.clay, { sy: 0.85 }, 14);
    k.cyl(0.25, 0.3, 0.5, kx, 2.15, kz, M.clay, 8);
    k.box(0.7, 0.6, 0.3, kx - 0.4, 0, kz + 1.25, M.stoneDark, -0.3);
    k.glowBox(0.42, 0.36, 0.1, kx - 0.44, 0.06, kz + 1.38, '#ff6a1e', -0.3);
    k.lamp(kx - 0.5, 0.2, kz + 1.6, 1.8, 11, 0);
    k.steam.push({ x0: kx - 0.1, z0: kz - 0.1, x1: kx + 0.1, z1: kz + 0.1, y: 2.7, rise: 1.6, count: 3, size: 0.3 });
    for (let i = 0; i < 5; i++) k.inst('log', kx - 1.9, 0.02 + Math.floor(i / 3) * 0.3, kz + 1.6 + (i % 3) * 0.34, { ry: 1.57, s: 0.45, tint: '#d9c9b0' });
    // the wheel
    const wx = -0.6;
    const wz = 0.6;
    k.cyl(0.06, 0.08, 0.5, wx, 0, wz, M.timberDark, 6);
    k.cyl(0.5, 0.5, 0.08, wx, 0.08, wz, M.timber, 14);
    k.cyl(0.32, 0.32, 0.05, wx, 0.5, wz, M.timber, 14);
    k.inst('pot', wx, 0.55, wz, { tint: '#b79a86', s: 1.2 });
    stool(k, wx, wz - 0.7, M.timber, 0.4);
    master = { x: wx, z: wz - 0.72, yaw: 0, y: -0.3 };
    heap(k, -2.9, 3.6, 0.7, 0.45, M.clay);
    k.cyl(0.4, 0.34, 0.4, -1.8, 0, 3.9, M.terracotta, 12);
    k.waterDisc(-1.8, 0.34, 3.9, 0.36, 0);
    // drying shelves and finished ware
    for (let r = 0; r < 4; r++) potShelf(k, 0.2, 0.7 + r * 0.6, -hd + 0.18, 3.6, true, rnd, r % 2 ? 'bowl' : 'pot', ['#b79a86', '#c8845c', '#b8704a']);
    for (let i = 0; i < 9; i++) k.inst('pot', -hw + 0.5 + (i % 3) * 0.33, 0.82, -1.8 + Math.floor(i / 3) * 0.4, { tint: '#b79a86', s: 0.9 });
    amphoraRow(k, hw - 0.3, 2.6, 5, false, -1, 0, rnd);
    blocked.push(circ(kx, kz, 1.9), circ(wx, wz, 0.65), circ(-2.9, 3.6, 0.8), circ(-1.8, 3.9, 0.5), rect(-1.7, -hd, 2.2, -hd + 0.6));
    roam = { x0: -2.6, z0: 1.6, x1: 2.6, z1: 3 };
  } else if (kind === 'oilpress' || kind === 'winery') {
    const wine = kind === 'winery';
    blocked.push(leverPress(k, hw - 0.9, -hd + 0.8, 1.4, wine ? '#5a1f2c' : '#8a7a22'));
    if (wine) {
      // the treading floor, knee-deep in grapes
      const tx = -1.2;
      const tz = -hd + 1.5;
      k.box(3.4, 0.6, 2.4, tx, 0, tz, M.stoneLight);
      k.box(3.1, 0.12, 2.1, tx, 0.5, tz, M.grape);
      for (let i = 0; i < 16; i++) k.ball(0.14, tx - 1.3 + rnd() * 2.6, 0.62, tz - 0.8 + rnd() * 1.6, tint(M.grape, rnd() < 0.5 ? '#6b3a66' : '#4a2446'), { sy: 0.6 }, 5);
      for (const e of [-1, 1]) k.box(0.12, 0.3, 2.4, tx + e * 1.64, 0.6, tz, M.stoneLight);
      k.box(3.4, 0.3, 0.12, tx, 0.6, tz - 1.14, M.stoneLight);
      k.box(0.2, 0.1, 0.7, tx + 0.8, 0.3, tz + 1.5, M.stone);
      k.box(1, 0.35, 0.9, tx + 0.8, 0, tz + 2.1, M.stone);
      k.box(0.8, 0.02, 0.7, tx + 0.8, 0.35, tz + 2.1, { c: '#5a1f2c', l: 0, s: 1 });
      blocked.push(rect(tx - 1.9, -hd, tx + 1.9, tz + 2.7));
      master = { x: tx + 2.6, z: tz + 2.1, yaw: -1.57 };
      // the treaders, tunics hitched up, never standing still
      for (const e of [-1, 1]) k.fig({ role: 'priest', x: tx + e * 0.7, y: 0.48, z: tz + e * 0.2, yaw: 0, act: 'roam', area: { x0: tx - 1.3, z0: tz - 0.7, x1: tx + 1.3, z1: tz + 0.7 }, speed: 0.55, tint: e > 0 ? '#c9a57a' : '#b9b08a' });
      for (let i = 0; i < 3; i++) basketOf(k, -hw + 0.6 + i * 0.1, 0.82, -1.6 + i * 0.7, '#5b2f55');
    } else {
      // the crushing mill: two stone wheels turning in a stone bowl
      const mx = -1.4;
      const mz = -hd + 1.7;
      k.lathe([[0.3, 0], [1, 0.1], [1.1, 0.75], [0.95, 0.75], [0.8, 0.35], [0.25, 0.4], [0.25, 0.8]], mx, 0, mz, M.stone, 16);
      for (const e of [-1, 1]) k.ball(0.42, mx + e * 0.55, 0.72, mz, M.stoneDark, { sx: 0.6 }, 10);
      k.box(1.9, 0.09, 0.09, mx, 0.8, mz, M.timberDark);
      k.cyl(0.05, 0.05, 0.5, mx, 0.8, mz, M.iron, 6);
      heap(k, mx + 1.9, mz + 0.2, 0.5, 0.35, M.olive);
      blocked.push(circ(mx, mz, 1.5), circ(mx + 1.9, mz + 0.2, 0.6));
      master = { x: mx, z: mz + 1.55, yaw: Math.PI };
      for (let i = 0; i < 3; i++) basketOf(k, -hw + 0.6 + i * 0.1, 0.82, -1.6 + i * 0.7, '#6d7335');
    }
    // the big jars sunk to their shoulders in the floor
    for (let i = 0; i < 5; i++) {
      k.inst('dolium', -2.9 + i * 1.25, -0.72, 3.9, { tint: potTint(rnd()), ry: rnd() * 6 });
      blocked.push(circ(-2.9 + i * 1.25, 3.9, 0.6));
    }
    amphoraRow(k, -hw + 0.3, 2.6, 3, false, 1, 0, rnd);
  } else if (kind === 'carpenter') {
    table(k, 0.6, -0.6, 2.6, 1, 0.84, M.timber, M.timberDark);
    k.box(2.2, 0.06, 0.26, 0.6, 0.84, -0.6, M.timberLight, 0.08);
    k.box(0.28, 0.1, 0.09, 1.2, 0.9, -0.6, M.timberDark, 0.08);
    for (let i = 0; i < 7; i++) k.cyl(0.07 + rnd() * 0.06, 0.07, 0.008, -0.6 + rnd() * 2.4, 0.004, -1.6 + rnd() * 2.2, M.timberLight, 6);
    // planks stacked, logs waiting, a wheel half made
    for (let i = 0; i < 7; i++) k.box(0.32, 0.05, 3.2, hw - 0.6 + (rnd() - 0.5) * 0.08, i * 0.055, -2.4, tint(M.timberLight, i % 2 ? '#b08c5c' : '#c29c68'));
    for (let i = 0; i < 6; i++) k.inst('log', hw - 0.7 - (i % 3) * 0.36 - (i > 2 ? 0.18 : 0), i > 2 ? 0.3 : 0, 2.6, { tint: pickOf(['#ffffff', '#e2d2ba'], rnd()), s: 0.9 });
    wheel(k, -1.6, 0, -hd + 0.25, 0.62, 0, 0.14);
    wheel(k, -0.2, 0, -hd + 0.3, 0.62, 0, 0.18, M.timberLight);
    // saw horse with a beam on it
    for (const e of [-1, 1]) {
      k.put(new THREE.BoxGeometry(0.07, 0.9, 0.07).translate(0, 0.45, 0), M.timber, -1.2 + e * 0.6, 0, 2.4, { rx: 0.3 });
      k.put(new THREE.BoxGeometry(0.07, 0.9, 0.07).translate(0, 0.45, 0), M.timber, -1.2 + e * 0.6, 0, 2.9, { rx: -0.3 });
    }
    k.box(2, 0.16, 0.16, -1.2, 0.78, 2.65, M.timberLight);
    k.box(0.5, 0.012, 0.09, -0.8, 0.95, 2.65, M.iron, 0.5);
    // tools on a board
    k.box(2, 1, 0.04, 2, 1.4, -hd + 0.03, M.timberDark);
    for (let i = 0; i < 5; i++) k.box(0.05, 0.5 + rnd() * 0.3, 0.03, 1.3 + i * 0.35, 1.55, -hd + 0.06, i % 2 ? M.iron : M.timberLight);
    // a chest nearly finished
    k.box(1, 0.5, 0.55, 2.2, 0, 1.2, M.timberLight);
    blocked.push(block(0.6, -0.6, 2.6, 1), rect(hw - 1.1, -4.2, hw, -0.6), rect(hw - 1.7, 1.2, hw, 4), rect(-2.4, -hd, 0.6, -hd + 0.7), block(-1.2, 2.65, 2.2, 0.9), block(2.2, 1.2, 1, 0.55));
    master = { x: 0.6, z: -1.35, yaw: 0 };
    roam = { x0: -2.6, z0: 0.3, x1: 1.4, z1: 1.8 };
  } else if (kind === 'smithy') {
    // the forge under its hood
    const fx = hw - 1.4;
    const fz = -hd + 1.1;
    k.box(1.9, 0.95, 1.2, fx, 0, fz, M.stoneDark);
    k.box(1.5, 0.08, 0.85, fx, 0.95, fz, M.charcoal);
    k.glowBox(0.7, 0.05, 0.45, fx, 1.02, fz, '#ff5a14', 0.2);
    k.glowBox(0.3, 0.07, 0.25, fx + 0.1, 1.04, fz, '#ffb040', 0.7);
    k.lamp(fx, 1.08, fz, 2.1, 13, 0.15);
    k.cyl(0.3, 1.25, 1.3, fx, 2.2, fz, M.plasterDark, 4, { ry: Math.PI / 4 });
    k.cyl(0.3, 0.3, 0.9, fx, 3.5, fz, M.plasterDark, 4, { ry: Math.PI / 4 });
    // bellows
    k.put(new THREE.BoxGeometry(0.6, 0.06, 0.9), M.timber, fx - 1.5, 0.85, fz, { rz: 0.1 });
    k.put(new THREE.BoxGeometry(0.6, 0.06, 0.9), M.timber, fx - 1.5, 1.12, fz, { rz: -0.14 });
    k.box(0.5, 0.24, 0.8, fx - 1.5, 0.87, fz, tint(M.sack, '#6e4f38'));
    k.box(0.12, 0.85, 0.9, fx - 1.5, 0, fz, M.timberDark);
    // anvil on its stump, quench trough
    const ax = 0.7;
    const az = -1.4;
    k.cyl(0.3, 0.34, 0.6, ax, 0, az, M.timberDark, 10);
    k.box(0.52, 0.2, 0.22, ax, 0.6, az, M.iron);
    k.put(new THREE.CylinderGeometry(0, 0.09, 0.3, 6).rotateZ(-Math.PI / 2), M.iron, ax + 0.4, 0.72, az);
    k.box(0.3, 0.1, 0.16, ax, 0.5, az, M.iron);
    k.box(1.3, 0.5, 0.6, -0.9, 0, -hd + 0.7, M.stone);
    k.waterRect(-1.45, -hd + 0.5, -0.35, -hd + 0.9, 0.46, 0);
    // what the smith makes: blades and a shield on the wall, bar stock in the corner
    for (let i = 0; i < 5; i++) k.box(0.05, 0.75, 0.015, -hw + 0.035, 1.6, 2.6 + i * 0.22, M.iron, 0, { rx: 0.05 });
    k.put(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16).rotateZ(Math.PI / 2), M.clothRed, -hw + 0.05, 2.4, 3.9, { sz: 0.75 });
    k.ball(0.09, -hw + 0.1, 2.4, 3.9, M.gold, {}, 6);
    for (let i = 0; i < 6; i++) tool(k, hw - 0.15 - i * 0.02, 3 + i * 0.12, 1.7, 0.1, 0);
    for (let i = 0; i < 4; i++) k.box(0.03, 0.012, 0.3, -hw + 0.5 + i * 0.12, 0.82, 0.2 + rnd() * 0.3, M.iron, rnd());
    k.box(0.14, 0.09, 0.1, -hw + 0.7, 0.86, -1.2, M.iron);
    heap(k, 2.6, 3.9, 0.5, 0.3, M.charcoal);
    blocked.push(rect(fx - 2, -hd, hw, fz + 0.9), circ(ax, az, 0.55), block(-0.9, -hd + 0.7, 1.3, 0.6), circ(2.6, 3.9, 0.6));
    master = { x: ax - 0.1, z: az + 0.7, yaw: Math.PI };
    roam = { x0: -2.6, z0: 0.6, x1: 2.4, z1: 3 };
    k.daylit = 0.7;
  } else {
    // a trade nobody has drawn yet: benches, shelves, goods in and out
    table(k, 1, -0.8, 2.2, 1, 0.82, M.timber, M.timberDark);
    for (let r = 0; r < 3; r++) potShelf(k, 0, 0.9 + r * 0.6, -hd + 0.18, 4.4, true, rnd);
    sackPile(k, hw - 0.8, -2.8, 3, 1, 2, rnd, false);
    for (let i = 0; i < 4; i++) k.inst('crate', hw - 0.7, Math.floor(i / 2) * 0.5, 1.6 + (i % 2) * 0.8, { ry: 1.57 });
    amphoraRow(k, hw - 0.3, 3.9, 3, false, -1, 0, rnd);
    for (let i = 0; i < 3; i++) k.inst('bowl', 0.4 + i * 0.5, 0.82, -0.8, { tint: potTint(rnd()) });
    blocked.push(block(1, -0.8, 2.2, 1), rect(hw - 1.5, -4, hw, 4.6), rect(-2.3, -hd, 2.3, -hd + 0.6));
    master = { x: 1, z: -1.55, yaw: 0 };
    roam = { x0: -2.6, z0: 0.4, x1: 2, z1: 3.4 };
  }

  brazier(k, -hw + 0.7, hd - 0.9, 1.2, 10, 0.6);
  lampStand(k, hw - 0.5, hd - 0.7, 1.5, 1.2, 10);
  blocked.push(circ(-hw + 0.7, hd - 0.9, 0.4), circ(hw - 0.5, hd - 0.7, 0.3));
  people(k, crew, (i) => {
    if (i === 0) return { role: craftsman, x: master.x, y: master.y ?? 0, z: master.z, yaw: master.yaw, gesture: 1 };
    if (i === 1) return { role: craftsman, x: -hw + 1.55, y: 0, z: -0.4, yaw: -1.57, gesture: 0.6, tint: '#f3e3d2' };
    if (i === 3) return { role: 'priest', x: -hw + 1.55, y: 0, z: 1, yaw: -1.3, gesture: 0.4, tint: '#c9a57a' };
    return { role: 'porter', x: roam.x0 + 0.5 * i, y: 0, z: roam.z0 + 0.3 * i, yaw: 0, act: 'roam', area: roam, focus: [master.x, master.z], speed: 0.9 };
  });
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.2, yaw: Math.PI };
}

// ---------------------------------------------------------------- barns, sheds and guardrooms

export function barn(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 191);
  const kind = v.b.kind as string;
  const soldier = kind === 'fort' || kind === 'tower';
  const W = 10;
  const D = 14;
  const H = 3.4;
  const hw = W / 2;
  const hd = D / 2;
  k.flat(-hw, -hd, hw, hd, 0, soldier ? M.paving : M.soil);
  walls(k, W, D, H, soldier ? { wall: M.stone, dado: M.stoneDark, dadoH: 1.2 } : { wall: M.daub });
  pitchedRoof(k, W, D, H, H + 2.5, soldier ? M.timberLight : M.thatch, M.timberDark, soldier ? M.stone : M.daub, 2.8);
  if (!soldier) {
    for (let z = -hd; z <= hd + 0.01; z += D / 5) for (const sx of [-1, 1]) k.box(0.14, H, 0.2, sx * (hw - 0.07), 0, z, M.timber);
    for (const sx of [-1, 1]) k.box(0.08, 0.14, D, sx * (hw - 0.05), H * 0.5, 0, M.timber);
    for (let i = 0; i < 9; i++) k.cyl(0.3 + rnd() * 0.4, 0.3, 0.012, -hw + 1 + rnd() * (W - 2), 0.004, -hd + 1 + rnd() * (D - 2), tint(M.thatch, '#c2a660'), 7);
  }
  door(k, hd, 2.8, 2.8, M.timberDark, M.timber);
  for (const z of [-3.5, 0.5]) {
    k.window(-hw + 0.02, 2, z, 0.9, 0.9, 'x', M.timber);
    k.shaft([[-hw + 0.1, 2, z - 0.45], [-hw + 0.1, 2, z + 0.45], [-hw + 0.1, 2.9, z + 0.45], [-hw + 0.1, 2.9, z - 0.45]], [1, -0.55, 0.15], 6.5, 0.8);
  }
  k.sunFrom = [-0.6, 0.6, 0.5];
  k.daylit = 0.75;
  const blocked: Zone[] = [];
  const crew = clamp(v.b.workers, 1, 5);
  const produce: Record<string, Col> = { farm: '#d2b25a', orchard: '#b8433a', olivegrove: '#6d7335', vineyard: '#5b2f55', fishery: '#9aa3a8', pigfarm: '#c98a4a', mine: '#5a5550', claypit: '#a5714c' };

  if (soldier) {
    // a guardroom: bunks, shields and spears to hand, a table for dice
    for (const z of [-hd + 1.3, -hd + 3.6]) {
      k.box(0.95, 0.4, 2, -hw + 0.7, 0, z, M.timber);
      k.box(0.9, 0.1, 1.9, -hw + 0.7, 0.4, z, M.cloth);
      k.box(0.92, 0.05, 1, -hw + 0.7, 0.5, z + 0.4, M.clothRed);
      blocked.push(block(-hw + 0.7, z, 0.95, 2));
    }
    for (let i = 0; i < 6; i++) {
      const z = -3.6 + i * 1.05;
      k.put(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16).rotateZ(Math.PI / 2), M.clothRed, hw - 0.12, 1.3, z, { sy: 1.5, rz: 0.12 });
      k.ball(0.09, hw - 0.2, 1.3, z, M.gold, {}, 6);
      k.put(new THREE.BoxGeometry(0.02, 1, 0.05), M.gold, hw - 0.17, 1.3, z, { rz: 0.12 });
    }
    k.box(0.1, 0.08, 2.6, hw - 0.3, 1.9, 3.6, M.timber);
    k.box(0.1, 0.08, 2.6, hw - 0.3, 0.3, 3.6, M.timber);
    for (let i = 0; i < 7; i++) {
      k.cyl(0.018, 0.02, 2.1, hw - 0.3, 0, 2.5 + i * 0.36, M.timberLight, 5);
      k.cyl(0, 0.03, 0.3, hw - 0.3, 2.1, 2.5 + i * 0.36, M.iron, 5);
    }
    table(k, 0.4, -1.2, 1.4, 0.9, 0.76);
    stool(k, 0.4, -0.4);
    stool(k, 0.4, -2);
    for (let i = 0; i < 3; i++) k.box(0.03, 0.03, 0.03, 0.3 + i * 0.1, 0.76, -1.2 + rnd() * 0.2, M.marble, rnd());
    k.inst('pot', 0.9, 0.76, -1.1, { tint: '#c8845c' });
    // the standard, and a helmet on its stand
    k.cyl(0.03, 0.03, 3, -1.6, 0, -hd + 0.5, M.timberDark, 6);
    k.box(0.8, 0.8, 0.03, -1.6, 2.1, -hd + 0.5, M.clothRed);
    k.box(0.9, 0.05, 0.05, -1.6, 2.9, -hd + 0.5, M.gold);
    k.cyl(0.04, 0.06, 1.3, 1.8, 0, -hd + 0.6, M.timber, 6);
    k.ball(0.15, 1.8, 1.4, -hd + 0.6, M.bronze, { sy: 1.05 }, 10);
    k.box(0.04, 0.2, 0.3, 1.8, 1.5, -hd + 0.6, M.clothRed);
    k.inst('dolium', hw - 0.9, 0, -hd + 0.9, { tint: '#c8845c' });
    blocked.push(block(0.4, -1.2, 1.4, 2.2), rect(hw - 0.9, -4.4, hw, 5.2), circ(hw - 0.9, -hd + 0.9, 0.7), circ(-1.6, -hd + 0.5, 0.3), circ(1.8, -hd + 0.6, 0.3));
  } else {
    // straw at the far end, tools along the wall, the season's work stacked by the door
    heap(k, -hw + 2, -hd + 2, 2.1, 1.5, M.thatch);
    heap(k, -hw + 3.6, -hd + 1.4, 1.3, 0.9, tint(M.thatch, '#c9aa5c'));
    tool(k, -hw + 3.9, -hd + 2.9, 1.7, 0.1, -0.5, 'fork');
    const heads = ['rake', 'blade', 'fork', 'blade', 'none'] as const;
    for (let i = 0; i < 5; i++) tool(k, hw - 0.18, -hd + 1.2 + i * 0.4, 1.7 + (i % 2) * 0.3, 0.13, 0, kind === 'mine' || kind === 'claypit' ? 'pick' : heads[i]);
    wheel(k, hw - 0.3, 0, 0.2, 0.6, Math.PI / 2, 0.16);
    k.box(0.6, 0.32, 2.2, -hw + 0.5, 0, 3.4, M.timber);
    k.box(0.44, 0.03, 2.04, -hw + 0.5, 0.3, 3.4, kind === 'pigfarm' ? M.clay : M.thatch);
    blocked.push(rect(-hw, -hd, -hw + 4.8, -hd + 4.2), rect(hw - 0.9, -hd, hw, 1.1), block(-hw + 0.5, 3.4, 0.6, 2.2));
    const c = produce[kind] ?? '#d2b25a';
    if (kind === 'lumberyard') {
      for (let l = 0; l < 3; l++) for (let i = 0; i < 5 - l; i++) k.inst('log', 1.2 + (i - (4 - l) / 2) * 0.38, l * 0.32, -hd + 2, { tint: pickOf(['#ffffff', '#e2d2ba', '#f0e2cc'], rnd()), ry: (rnd() - 0.5) * 0.06 });
      k.box(1.9, 0.14, 0.012, 3, 1.8, -hd + 0.06, M.iron);
      for (const e of [-1, 1]) k.box(0.05, 0.3, 0.05, 3 + e * 0.95, 1.72, -hd + 0.06, M.timber);
      blocked.push(rect(-0.2, -hd, 2.6, -hd + 3.5));
    } else if (kind === 'claypit') {
      for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if (l < 3 || rnd() < 0.5) k.inst('brick', 1 + i * 0.46, l * 0.09, -hd + 0.8 + j * 0.32, { tint: pickOf(['#c8845c', '#b8704a', '#d19a70'], rnd()), ry: (rnd() - 0.5) * 0.06 });
      heap(k, 3.2, -hd + 2.6, 0.9, 0.6, M.clay);
      blocked.push(rect(0.6, -hd, hw, -hd + 3.6));
    } else if (kind === 'mine') {
      heap(k, 1.6, -hd + 1.6, 1.2, 0.8, tint(M.stoneDark, '#5a5550'));
      for (let i = 0; i < 10; i++) k.ball(0.1, 1 + rnd() * 1.4, 0.55 + rnd() * 0.2, -hd + 1.1 + rnd() * 1, rnd() < 0.3 ? M.gold : M.stoneDark, { sy: 0.7 }, 5);
      for (let i = 0; i < 3; i++) basketOf(k, 3.4, 0, -hd + 0.8 + i * 0.7, '#5a5550');
      blocked.push(rect(0.2, -hd, hw, -hd + 3));
    } else if (kind === 'fishery') {
      // nets hung to dry, and jars of fish sauce
      for (let i = 0; i < 3; i++) k.quad([0.6 + i * 1.2, H - 0.2, -hd + 0.3], [1.7 + i * 1.2, H - 0.2, -hd + 0.3], [1.9 + i * 1.2, 0.8, -hd + 0.9], [0.4 + i * 1.2, 0.8, -hd + 0.9], { c: '#7d8a80', l: M.cloth.l, s: 3 }, [0, 0, 1]);
      amphoraRow(k, 2.2, -hd + 0.3, 6, true, 0, 1, rnd);
      for (let i = 0; i < 2; i++) tool(k, 0.2 + i * 0.2, -hd + 0.25, 2.6, 0, -0.1, 'blade');
      blocked.push(rect(-0.2, -hd, hw, -hd + 1.4));
    } else if (kind === 'circus') {
      // stalls for the teams, and the colours of the four factions
      for (let i = 0; i < 3; i++) {
        k.box(0.1, 1.4, 2.4, 0.6 + i * 1.5, 0, -hd + 1.3, M.timber);
        k.box(1.4, 0.08, 0.1, 1.35 + i * 1.5 - 0.75, 1.3, -hd + 2.5, M.timber);
      }
      ['#9c3327', '#3f6485', '#58764a', '#e8dfc8'].forEach((c2, i) => curtain(k, hw - 0.1, 1.2, 2 + i * 0.7, 0.5, 0.9, 'x', { c: c2, l: M.cloth.l, s: 1.4 }));
      wheel(k, hw - 0.35, 0, 5.4, 0.55, Math.PI / 2, 0.2, M.timberLight);
      blocked.push(rect(0.2, -hd, hw, -hd + 2.8));
    } else if (kind === 'farm') {
      // sheaves stood up to dry, a plough, a hand mill
      for (let i = 0; i < 7; i++) {
        const x = 0.8 + (i % 4) * 0.8;
        const z = -hd + 1 + Math.floor(i / 4) * 0.9;
        k.cyl(0.1, 0.3, 1, x, 0, z, M.wheat, 7);
        k.cyl(0.26, 0.1, 0.35, x, 1, z, tint(M.wheat, '#dcc06a'), 7);
      }
      k.put(new THREE.BoxGeometry(0.1, 0.1, 2.2), M.timber, 2.2, 0.5, 2.2, { rx: 0.2 });
      k.put(new THREE.BoxGeometry(0.1, 0.9, 0.1), M.timber, 2.2, 0.55, 3.1, { rx: -0.5 });
      k.put(new THREE.BoxGeometry(0.14, 0.05, 0.5), M.iron, 2.2, 0.08, 3, { rx: 0.5 });
      k.cyl(0.3, 0.32, 0.18, -1.2, 0, 4.6, M.stone, 12);
      k.cyl(0.28, 0.3, 0.16, -1.2, 0.19, 4.6, M.stoneDark, 12);
      blocked.push(rect(0.3, -hd, 4, -hd + 2.6), block(2.2, 2.6, 0.6, 2.2), circ(-1.2, 4.6, 0.45));
    } else if (kind === 'pigfarm') {
      // hams hung in the smoke under the roof
      k.box(3.4, 0.08, 0.08, 1.8, H - 0.3, -hd + 1.6, M.timber);
      for (let i = 0; i < 6; i++) k.ball(0.17, 0.4 + i * 0.56, H - 0.75, -hd + 1.6, tint(M.clay, '#a5604c'), { sy: 1.5, sz: 0.7 }, 7);
      for (const e of [0, 1]) k.box(2.6, 0.9, 0.08, 2.4, 0, -hd + 2.6 + e * 0.001, M.timber);
      blocked.push(rect(1, -hd, hw, -hd + 2.9));
    }
    // baskets or sacks of what the place produces
    const n = clamp(Math.round(3 + v.b.food / 30), 3, 8);
    if (kind === 'farm') sackPile(k, hw - 1, 3.6, 3, 2, 2, rnd, false);
    else if (!['lumberyard', 'claypit', 'mine'].includes(kind)) for (let i = 0; i < n; i++) basketOf(k, hw - 0.7 - (i % 2) * 0.62, 0, 2.2 + Math.floor(i / 2) * 0.66, c);
    blocked.push(rect(hw - 1.9, 1.6, hw, 5));
    if (kind === 'orchard' || kind === 'olivegrove' || kind === 'vineyard') ladder(k, -hw + 0.4, 0.2, 3, -1, 0);
  }

  torchLike(k, -hw + 0.6, hd - 0.8);
  torchLike(k, hw - 0.6, hd - 0.8);
  blocked.push(circ(-hw + 0.6, hd - 0.8, 0.3), circ(hw - 0.6, hd - 0.8, 0.3));
  const role = soldier ? 'soldier' : kind === 'circus' ? 'charioteer' : 'porter';
  const aisle = { x0: -1.8, z0: -1.6, x1: 2.6, z1: 4.6 };
  // on a race day the stables empty into shouting: everyone waves the team on
  const cheer = kind === 'circus' && v.cheer;
  people(k, crew, (i) => {
    if (cheer) return { role: i % 2 ? role : 'settler', x: -1.6 + i * 0.6, y: 0, z: 1.5 + (i % 3) * 0.7, yaw: 0, gesture: 1 };
    if (i < 2) return { role: i || soldier ? role : 'priest', x: -0.5 + i, y: 0, z: 1 + i * 2, yaw: 0, act: 'roam', area: soldier ? { x0: -2.6, z0: 0.6, x1: 2.6, z1: 5 } : aisle, focus: [0, -hd], speed: 0.9, gesture: 0.3, tint: i || soldier ? undefined : '#c9a57a' };
    const x = soldier ? 0.4 + (i % 2 ? 0.75 : -0.75) : -1.6 + i * 0.5;
    const z = soldier ? -1.2 : -hd + 4.6;
    return { role: soldier ? role : i % 2 ? 'priest' : 'settler', x, y: 0, z, tint: soldier ? undefined : '#b9b08a', yaw: soldier ? facing(x, z, 0.4, -1.2) : Math.PI, gesture: 0.6 };
  });
  walkable(k, [rect(-hw + 0.4, -hd + 0.4, hw - 0.4, hd - 0.4)], blocked);
  k.start = { x: 0, z: hd - 1.4, yaw: Math.PI };
}

/** A covered lantern on a post: the only flame anyone lets near straw. */
function torchLike(k: Kit, x: number, z: number): void {
  k.cyl(0.04, 0.05, 1.7, x, 0, z, M.timberDark, 6);
  k.box(0.2, 0.04, 0.2, x, 1.7, z, M.iron);
  for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.box(0.015, 0.26, 0.015, x + ex * 0.09, 1.74, z + ez * 0.09, M.iron);
  k.box(0.22, 0.03, 0.22, x, 2, z, M.iron);
  k.lamp(x, 1.76, z, 1.3, 12, 0.07);
}
