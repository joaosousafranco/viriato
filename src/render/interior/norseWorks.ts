import * as THREE from 'three';
import { Col, Kit, M, Surf, rand, tint } from './kit';
import { EARTH, FUR, PELT, PLANK, SOAPSTONE, Shell, barrel, chest, enterHall, fireRing, folk, loom, ropedGround, shell, shield, stockfish } from './norse';
import {
  Visit,
  Zone,
  bench,
  block,
  brazier,
  circ,
  clamp,
  facing,
  heap,
  landscape,
  people,
  potShelf,
  rect,
  table,
  tool,
  torch,
  walkable,
} from './props';

// ---------------------------------------------------------------- workshops

const lantern = (k: Kit, s: Shell, x: number, z: number): void => {
  torch(k, x, 2, z, 1.4, 11);
  k.cyl(0.05, 0.07, 1.5, x, 0, z, M.timberDark, 6);
  s.blocked.push(circ(x, z, 0.2));
};

export function workshop(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 173);
  const kind = v.b.kind as string;
  const s = shell(k, { W: 7.6, D: 10, H: 2.6, walls: kind === 'smithy' || kind === 'pottery' ? 'stave' : 'wattle' });
  const { hw, hd } = s;
  k.daylit = 0.6;
  const crew = clamp(v.b.workers, 1, 4);
  let master = { x: 0, z: 0, yaw: 0, y: 0 };
  let role = 'engineer';

  if (kind === 'oilpress') {
    // the loom house: upright looms, spindles, fleeces and dyed cloth
    for (const [z, weave] of [[-3, M.clothRed], [-1.2, M.clothBlue], [0.6, M.cloth]] as const) {
      loom(k, -hw + 0.35, z, -1, weave);
      s.blocked.push(block(-hw + 0.35, z, 0.6, 1.5));
    }
    loom(k, hw - 0.35, -2.2, 1, M.clothOchre);
    s.blocked.push(block(hw - 0.35, -2.2, 0.6, 1.5));
    fireRing(k, s, 0.6, -0.4);
    for (let i = 0; i < 9; i++) k.ball(0.24, -1 + (i % 3) * 0.45, 0.16 + Math.floor(i / 6) * 0.25, -hd + 0.6 + (i % 2) * 0.3, PELT, { sy: 0.65 }, 7);
    for (let i = 0; i < 5; i++) k.box(0.9, 0.1, 0.5, hw - 0.6, i * 0.1, 0.4, [M.clothRed, M.clothBlue, M.clothGreen, M.clothOchre, M.cloth][i]);
    s.blocked.push(rect(-1.3, -hd, 0.3, -hd + 1.1), block(hw - 0.6, 0.4, 0.9, 0.5));
    bench(k, -0.6, 2, 1.6, 0.4);
    s.blocked.push(block(-0.6, 2, 1.6, 0.4));
    master = { x: -hw + 1.1, z: -1.2, yaw: -1.57, y: 0 };
    role = 'seller';
  } else if (kind === 'winery') {
    // the mead brewery: honeycomb, wort over the fire, vats working
    for (const [x, z] of [[-hw + 0.9, -hd + 1], [-hw + 0.9, -hd + 2.7], [-hw + 0.9, -hd + 4.4]] as const) {
      k.cyl(0.65, 0.55, 1.1, x, 0, z, M.timber, 14);
      for (const y of [0.15, 0.85]) k.cyl(0.66, 0.66, 0.07, x, y, z, M.iron, 14);
      k.cyl(0.58, 0.58, 0.02, x, 1.08, z, tint(M.gold, '#c48a22'), 14);
      s.blocked.push(circ(x, z, 0.7));
    }
    fireRing(k, s, 0.8, -2.4);
    k.lathe([[0, 0], [0.3, 0.06], [0.44, 0.3], [0.36, 0.52]], 0.8, 0.42, -2.4, M.iron, 14);
    k.steam.push({ x0: 0.6, z0: -2.6, x1: 1, z1: -2.2, y: 1, rise: 1.8, count: 4, size: 0.4 });
    for (let i = 0; i < 6; i++) barrel(k, hw - 0.5, -hd + 0.7 + i * 0.75);
    s.blocked.push(rect(hw - 1, -hd, hw, -hd + 4.8));
    table(k, 1.4, 1, 1.4, 0.8, 0.76, M.timber, M.timberDark);
    for (let i = 0; i < 3; i++) k.ball(0.14, 1 + i * 0.4, 0.82, 1, M.gold, { sy: 0.5 }, 7);
    k.lathe([[0.04, 0], [0.12, 0.12], [0.07, 0.3], [0.09, 0.34]], 1.9, 0.76, 1.2, SOAPSTONE, 9);
    s.blocked.push(block(1.4, 1, 1.4, 0.8));
    master = { x: 0.8, z: -1.4, yaw: Math.PI, y: 0 };
    role = 'attendant';
  } else if (kind === 'pottery') {
    // the soapstone carver: blocks of grey stone, bowls roughed out, chips underfoot
    for (const [x, z, r] of [[-2.4, -hd + 1, 0.55], [-1.3, -hd + 0.8, 0.4], [-2.6, -hd + 2.1, 0.35]] as const) {
      k.box(r * 1.8, r * 1.3, r * 1.4, x, 0, z, SOAPSTONE, rnd());
      s.blocked.push(circ(x, z, r + 0.1));
    }
    for (let i = 0; i < 70; i++) k.box(0.07, 0.025, 0.05, -1 + (rnd() - 0.5) * 2.4, 0, -1.4 + (rnd() - 0.5) * 2, SOAPSTONE, rnd() * 6);
    k.cyl(0.3, 0.34, 0.6, -0.4, 0, -1.6, M.timberDark, 10);
    k.lathe([[0.06, 0], [0.2, 0.06], [0.24, 0.18], [0.2, 0.18]], -0.4, 0.6, -1.6, SOAPSTONE, 12);
    bench(k, -0.4, -2.3, 0.6, 0.4);
    s.blocked.push(circ(-0.4, -1.6, 0.4), block(-0.4, -2.3, 0.6, 0.4));
    fireRing(k, s, 1.4, 0.4);
    for (let r = 0; r < 3; r++) potShelf(k, 1.3, 0.6 + r * 0.6, -hd + 0.18, 3.2, true, rnd, r % 2 ? 'bowl' : 'pot', ['#8b918c', '#7d847f', '#9aa09a']);
    s.blocked.push(rect(-0.4, -hd, 3, -hd + 0.6));
    table(k, -hw + 0.6, 1, 0.8, 2.2, 0.78, M.timber, M.timberDark);
    for (let i = 0; i < 5; i++) k.inst('bowl', -hw + 0.6, 0.78, 0.2 + i * 0.4, { tint: '#8b918c', s: 0.9 + rnd() * 0.3 });
    s.blocked.push(block(-hw + 0.6, 1, 0.8, 2.2));
    master = { x: -0.4, z: -2.35, yaw: 0, y: -0.25 };
  } else if (kind === 'carpenter') {
    // the silversmith: a small hearth with crucibles, bellows, moulds and brooches laid out
    k.box(1.4, 0.6, 1, 1.6, 0, -hd + 0.8, M.stoneDark);
    k.box(1.1, 0.06, 0.7, 1.6, 0.6, -hd + 0.8, M.charcoal);
    k.glowBox(0.45, 0.05, 0.3, 1.6, 0.66, -hd + 0.8, '#ff6a1a');
    k.lamp(1.6, 0.7, -hd + 0.8, 1.9, 11, 0.12);
    k.lathe([[0.03, 0], [0.08, 0.05], [0.09, 0.14]], 1.6, 0.68, -hd + 0.8, M.clay, 9);
    for (const e of [-1, 1]) k.box(0.4, 0.2, 0.55, 0.35, 0.45 + e * 0.11, -hd + 0.8, tint(M.sack, '#6e4f38'), 0, { rz: e * 0.12 });
    s.blocked.push(rect(0.1, -hd, 2.4, -hd + 1.4));
    table(k, -1.2, -1.4, 2.4, 0.9, 0.84, M.timber, M.timberDark);
    for (let i = 0; i < 7; i++) {
      k.torus(0.07, 0.022, -2.1 + i * 0.3, 0.87, -1.4, M.stoneLight, { rx: Math.PI / 2 });
      k.ball(0.028, -2.1 + i * 0.3, 0.87, -1.4, M.stoneLight, {}, 6);
    }
    for (let i = 0; i < 4; i++) k.box(0.2, 0.06, 0.14, -2 + i * 0.35, 0.84, -1.05, SOAPSTONE, rnd() - 0.5);
    s.blocked.push(block(-1.2, -1.4, 2.4, 0.9));
    k.cyl(0.26, 0.3, 0.6, -0.2, 0, 0.1, M.timberDark, 10);
    k.box(0.34, 0.12, 0.14, -0.2, 0.6, 0.1, M.iron);
    s.blocked.push(circ(-0.2, 0.1, 0.45));
    chest(k, -hw + 0.6, -hd + 0.6);
    s.blocked.push(block(-hw + 0.6, -hd + 0.6, 0.9, 0.5));
    fireRing(k, s, 1.8, 1.4);
    master = { x: -1.2, z: -2.1, yaw: 0, y: 0 };
  } else if (kind === 'smithy') {
    // the forge: a stone-backed hearth, bellows, anvil and quenching trough
    const fx = hw - 1.3;
    const fz = -hd + 1.1;
    k.box(1.7, 0.7, 1.1, fx, 0, fz, M.stoneDark);
    k.box(1.7, 1.2, 0.25, fx, 0.7, fz - 0.55, M.stone);
    k.box(1.3, 0.08, 0.75, fx, 0.7, fz, M.charcoal);
    k.glowBox(0.65, 0.05, 0.4, fx, 0.77, fz, '#ff5a14', 0.2);
    k.glowBox(0.28, 0.07, 0.22, fx + 0.1, 0.79, fz, '#ffb040', 0.7);
    k.lamp(fx, 0.83, fz, 2.1, 13, 0.15);
    k.steam.push({ x0: fx - 0.2, z0: fz - 0.2, x1: fx + 0.2, z1: fz + 0.2, y: 1.2, rise: 2, count: 3, size: 0.35 });
    for (const e of [-1, 1]) k.box(0.45, 0.22, 0.75, fx - 1.35, 0.6 + e * 0.13, fz, tint(M.sack, '#6e4f38'), 0, { rz: e * 0.14 });
    k.box(0.1, 0.6, 0.8, fx - 1.35, 0, fz, M.timberDark);
    k.cyl(0.3, 0.34, 0.6, 0.4, 0, -1.6, M.timberDark, 10);
    k.box(0.5, 0.2, 0.22, 0.4, 0.6, -1.6, M.iron);
    k.put(new THREE.CylinderGeometry(0, 0.09, 0.3, 6).rotateZ(-Math.PI / 2), M.iron, 0.8, 0.72, -1.6);
    k.box(1.2, 0.45, 0.55, -1.2, 0, -hd + 0.6, M.timberDark);
    k.waterRect(-1.72, -hd + 0.42, -0.68, -hd + 0.78, 0.42, 0);
    s.blocked.push(rect(fx - 1.7, -hd, hw, fz + 0.8), circ(0.4, -1.6, 0.55), block(-1.2, -hd + 0.6, 1.2, 0.55));
    for (let i = 0; i < 6; i++) k.box(0.02, 0.9, 0.09, -hw + 0.09, 0.9, -2 + i * 0.28, M.iron, 0, { rx: 0.04 });
    for (const [z, c] of [[0.6, '#8f2f22'], [1.7, '#2f4a5e']] as const) shield(k, -hw + 0.12, 1.6, z, c, 1);
    heap(k, hw - 0.7, 0.8, 0.55, 0.35, M.charcoal);
    s.blocked.push(circ(hw - 0.7, 0.8, 0.6));
    master = { x: 0.3, z: -0.9, yaw: Math.PI, y: 0 };
    k.daylit = 0.45;
  } else {
    // a trade nobody has drawn yet: a bench, barrels and a chest
    table(k, 1, -1.4, 2, 0.9, 0.8, M.timber, M.timberDark);
    for (let i = 0; i < 3; i++) barrel(k, hw - 0.5, -hd + 0.7 + i * 0.75);
    chest(k, -hw + 0.6, -hd + 0.6);
    s.blocked.push(block(1, -1.4, 2, 0.9), rect(hw - 1, -hd, hw, -hd + 2.6), block(-hw + 0.6, -hd + 0.6, 0.9, 0.5));
    master = { x: 1, z: -2.1, yaw: 0, y: 0 };
  }

  brazier(k, -hw + 0.6, hd - 0.9, 1.1, 10, 0.6);
  s.blocked.push(circ(-hw + 0.6, hd - 0.9, 0.4));
  lantern(k, s, hw - 0.5, hd - 0.7);
  const roam = { x0: -1.6, z0: 1.4, x1: 1.6, z1: hd - 1.8 };
  people(k, crew, (i) => {
    if (i === 0) return { role, x: master.x, y: master.y, z: master.z, yaw: master.yaw, gesture: 1 };
    return { role: i % 2 ? 'porter' : role, x: roam.x0 + 0.7 * i, y: 0, z: roam.z0 + 0.4 * i, yaw: 0, act: 'roam', area: roam, focus: [master.x, master.z], speed: 0.9 };
  });
  enterHall(k, s);
}

// ---------------------------------------------------------------- yards, byres, sheds and guard rooms

/** A four-legged beast, facing +z before turning: a cow, a sheep or a horse by its measurements. */
function beast(k: Kit, x: number, z: number, ry: number, kind: 'cow' | 'sheep' | 'horse', hide: Surf): void {
  const [len, high, girth] = kind === 'cow' ? [1.5, 0.75, 0.36] : kind === 'horse' ? [1.4, 0.95, 0.3] : [0.75, 0.38, 0.26];
  const at = (side: number, along: number): [number, number] => [x + side * Math.cos(ry) + along * Math.sin(ry), z - side * Math.sin(ry) + along * Math.cos(ry)];
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const [lx, lz] = at(a * girth * 0.6, b * len * 0.33);
      k.cyl(girth * 0.18, girth * 0.14, high, lx, 0, lz, kind === 'sheep' ? M.charcoal : hide, 6);
    }
  k.ball(girth, x, high + girth * 0.5, z, hide, { ry, sz: len / (2 * girth), sy: 0.95 }, 10);
  const [hx, hz] = at(0, len * 0.55);
  const up = kind === 'horse' ? 0.5 : kind === 'cow' ? 0.15 : 0.12;
  if (kind === 'horse') {
    const [nx, nz] = at(0, len * 0.46);
    k.put(new THREE.CylinderGeometry(girth * 0.3, girth * 0.48, 0.7, 7), hide, nx, high + girth + 0.22, nz, { ry, rx: 0.6 });
  }
  k.ball(girth * 0.5, hx, high + girth * 0.5 + up, hz, kind === 'sheep' ? M.charcoal : hide, { ry, sz: 1.5 }, 8);
  if (kind === 'cow') for (const e of [-1, 1]) {
    const [ox, oz] = at(e * 0.17, len * 0.55);
    k.put(new THREE.CylinderGeometry(0, 0.035, 0.2, 5), PELT, ox, high + girth * 0.5 + up + 0.17, oz, { ry, rz: -e * 0.8 });
  }
}

/** A wattle hurdle from one point to another along x or z. */
function hurdle(k: Kit, x0: number, z0: number, x1: number, z1: number, h = 0.85): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ry = Math.atan2(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.45));
  for (let i = 0; i <= n; i++) k.cyl(0.03, 0.04, h, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, M.timber, 5);
  for (const y of [h * 0.3, h * 0.6, h * 0.88]) k.box(0.045, 0.07, len, (x0 + x1) / 2, y, (z0 + z1) / 2, tint(M.thatch, '#8a7040'), ry);
}

function openYard(k: Kit, w: number, d: number, ground: Col): void {
  landscape(k, '#6b7c47');
  k.flat(-w / 2, -d / 2, w / 2, d / 2, 0, tint(M.soil, ground));
  k.size = { w, d };
  k.start = { x: 0, z: d / 2 - 1.2, yaw: Math.PI };
}

function yardEdge(k: Kit, w: number, d: number): void {
  const hw = w / 2;
  const hd = d / 2;
  hurdle(k, -hw, -hd, hw, -hd);
  hurdle(k, -hw, -hd, -hw, hd);
  hurdle(k, hw, -hd, hw, hd);
  hurdle(k, -hw, hd, -1.2, hd);
  hurdle(k, 1.2, hd, hw, hd);
}

export function barn(k: Kit, v: Visit): void {
  const kind = v.b.kind as string;
  if (kind === 'fort' || kind === 'tower') return guardRoom(k, v);
  if (kind === 'vineyard') return beeYard(k, v);
  if (kind === 'circus') return horseRing(k, v);
  const rnd = rand(v.b.id + 191);
  const s = shell(k, { W: 8.6, D: 12.5, H: 2.6, walls: 'wattle' });
  const { hw, hd } = s;
  k.daylit = 0.7;
  const crew = clamp(v.b.workers, 1, 4);
  let area = { x0: -1.4, z0: -0.6, x1: 1.4, z1: hd - 2 };
  if (kind !== 'boatshed') for (let i = 0; i < 10; i++) k.cyl(0.3 + rnd() * 0.4, 0.3, 0.012, -hw + 1 + rnd() * (2 * hw - 2), 0.004, -hd + 1 + rnd() * (2 * hd - 2), tint(M.thatch, '#c2a660'), 7);

  if (kind === 'pigfarm') {
    // the byre: cattle in their stalls along both walls, hay at the end
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = -hd + 1.6 + i * 1.9;
        beast(k, sx * (hw - 1.2), z, sx * -1.57, 'cow', tint(M.sack, i % 2 ? '#7a4f34' : '#453329'));
        hurdle(k, sx * (hw - 2.1), z + 0.95, sx * hw, z + 0.95, 1.1);
      }
      s.blocked.push(rect(sx > 0 ? hw - 2.2 : -hw, -hd, sx > 0 ? hw : -hw + 2.2, -hd + 6.6));
    }
    heap(k, 0, -hd + 1.2, 1.3, 0.9, M.thatch);
    s.blocked.push(circ(0, -hd + 1.2, 1.35));
    for (let i = 0; i < 3; i++) k.inst('bucket', -hw + 0.5, 0, 1.6 + i * 0.5, { tint: '#b79a78' });
    s.blocked.push(rect(-hw, 1.3, -hw + 0.8, 2.9));
  } else if (kind === 'olivegrove') {
    // the sheepfold: the flock behind hurdles, the wool sacked up
    hurdle(k, -hw, -1, -0.9, -1);
    hurdle(k, 0.9, -1, hw, -1);
    for (let i = 0; i < 11; i++) beast(k, -hw + 1 + (i % 4) * 2.2 + rnd() * 0.4, -hd + 1 + Math.floor(i / 4) * 1.6 + rnd() * 0.4, rnd() * 6, 'sheep', PELT);
    for (let i = 0; i < 6; i++) k.ball(0.32, hw - 0.6, 0.22 + Math.floor(i / 3) * 0.4, 1 + (i % 3) * 0.6, PELT, { sy: 0.7 }, 7);
    tool(k, -hw + 0.2, 1.2, 1.7, -0.12, 0, 'none');
    s.blocked.push(rect(-hw, -hd, hw, -0.85), block(hw - 0.6, 1.6, 0.8, 2));
    area = { x0: -2, z0: -0.2, x1: 1.8, z1: hd - 2 };
  } else if (kind === 'farm') {
    // the barley: sheaves, sacks and the hand quern
    for (let i = 0; i < 10; i++) {
      const x = -hw + 0.9 + (i % 5) * 0.85;
      const z = -hd + 0.8 + Math.floor(i / 5) * 0.9;
      k.cyl(0.1, 0.3, 0.9, x, 0, z, M.wheat, 7);
      k.cyl(0.26, 0.1, 0.32, x, 0.9, z, tint(M.wheat, '#dcc06a'), 7);
    }
    s.blocked.push(rect(-hw, -hd, -hw + 4.8, -hd + 2.3));
    for (let i = 0; i < 5; i++) k.inst('sack', hw - 0.6, 0, -hd + 0.8 + i * 0.55, { ry: 1.57 });
    heap(k, 2, -hd + 1.2, 0.9, 0.55, M.wheat);
    s.blocked.push(rect(1, -hd, hw, -hd + 3));
    k.cyl(0.3, 0.32, 0.18, -2, 0, 1.6, M.stone, 12);
    k.cyl(0.28, 0.3, 0.16, -2, 0.19, 1.6, M.stoneDark, 12);
    k.cyl(0.025, 0.025, 0.2, -1.82, 0.35, 1.6, M.timber, 5);
    s.blocked.push(circ(-2, 1.6, 0.45));
    for (let i = 0; i < 4; i++) tool(k, hw - 0.18, 0.6 + i * 0.4, 1.7, 0.12, 0, i % 2 ? 'blade' : 'rake');
  } else if (kind === 'fishery' || kind === 'fishrack') {
    // drying racks hung with split fish, nets and tubs of salt
    const racks = kind === 'fishrack' ? [-2.8, -1.4, 1.4, 2.8] : [-2.6, 2.6];
    for (const x of racks) {
      for (const z of [-hd + 0.6, -hd + 2, -hd + 3.4]) k.cyl(0.05, 0.06, 1.9, x, 0, z, M.timberDark, 6);
      stockfish(k, x, 1.85, -hd + 0.7, -hd + 3.3);
      stockfish(k, x, 1.1, -hd + 0.8, -hd + 3.2);
      s.blocked.push(block(x, -hd + 2, 0.4, 3));
    }
    for (let i = 0; i < 4; i++) barrel(k, hw - 0.5, 0 + i * 0.75);
    s.blocked.push(rect(hw - 1, -0.5, hw, 2.8));
    if (kind === 'fishery') {
      k.quad([-hw + 0.1, 2.3, -0.5], [-hw + 0.1, 2.3, 2.5], [-hw + 0.9, 0.3, 2.7], [-hw + 0.9, 0.3, -0.7], { c: '#7d8a80', l: M.cloth.l, s: 3 }, [1, 0, 0]);
      for (let i = 0; i < 5; i++) k.ball(0.06, -hw + 0.95, 0.32, -0.6 + i * 0.8, M.timberLight, {}, 6);
      s.blocked.push(rect(-hw, -0.8, -hw + 1.2, 2.8));
    } else {
      table(k, -hw + 0.8, 0.8, 1, 2, 0.8, M.timber, M.timberDark);
      for (let i = 0; i < 4; i++) k.ball(0.1, -hw + 0.8, 0.85, 0.2 + i * 0.4, tint(M.sack, '#d8cdb0'), { sx: 2.4, sy: 0.3 }, 6);
      s.blocked.push(block(-hw + 0.8, 0.8, 1, 2));
    }
  } else if (kind === 'lumberyard') {
    // logs ranked up, a saw-bench, axes and chips
    for (const x of [-2.4, 2.4]) {
      for (let l = 0; l < 3; l++) for (let i = 0; i < 5 - l; i++) k.inst('log', x + (i - (4 - l) / 2) * 0.38, l * 0.32, -hd + 1.6, { ry: (rnd() - 0.5) * 0.06, tint: '#e2d2ba' });
      s.blocked.push(block(x, -hd + 1.6, 2.1, 2.7));
    }
    for (const e of [-1, 1]) k.box(0.12, 0.7, 0.5, e * 0.9, 0, -0.9, M.timberDark);
    k.box(2.6, 0.24, 0.24, 0, 0.7, -0.9, M.timberLight);
    s.blocked.push(block(0, -0.9, 2.6, 0.5));
    for (let i = 0; i < 4; i++) tool(k, hw - 0.18, 0 + i * 0.4, 1.4, 0.12, 0, 'blade');
    for (let i = 0; i < 90; i++) k.box(0.09, 0.02, 0.05, (rnd() - 0.5) * 4, 0.005, -1 + (rnd() - 0.5) * 3, M.timberLight, rnd() * 6);
    area = { x0: -1.8, z0: 0, x1: 1.8, z1: hd - 2 };
  } else if (kind === 'mine') {
    // bog iron heaped, the clay bloomery alight, peat stacked to feed it
    heap(k, -2.4, -hd + 1.7, 1.4, 0.8, tint(M.soil, '#7a3f26'));
    s.blocked.push(circ(-2.4, -hd + 1.7, 1.45));
    k.cyl(0.35, 0.6, 1.3, 1.6, 0, -hd + 1.6, M.clay, 14);
    k.glowBox(0.24, 0.22, 0.06, 1.6, 0.06, -hd + 2.16, '#ff6a1e');
    k.lamp(1.6, 0.25, -hd + 2.4, 1.8, 11, 0);
    k.steam.push({ x0: 1.45, z0: -hd + 1.45, x1: 1.75, z1: -hd + 1.75, y: 1.4, rise: 1.8, count: 4, size: 0.45 });
    s.blocked.push(circ(1.6, -hd + 1.6, 0.75));
    for (let i = 0; i < 18; i++) k.box(0.45, 0.18, 0.24, hw - 0.5, Math.floor(i / 6) * 0.19, -1.5 + (i % 6) * 0.5, tint(M.soil, '#3d2e20'), 1.57 + (rnd() - 0.5) * 0.1);
    s.blocked.push(block(hw - 0.5, -0.25, 0.6, 3.1));
    for (let i = 0; i < 4; i++) tool(k, -hw + 0.18, 0 + i * 0.4, 1.5, -0.12, 0, 'pick');
  } else if (kind === 'claypit') {
    // the soapstone quarry's shed: grey blocks, sledge and wedges
    for (let i = 0; i < 9; i++) k.box(0.7 + rnd() * 0.3, 0.45, 0.55, -2.6 + (i % 3) * 1, Math.floor(i / 6) * 0.46, -hd + 0.8 + (Math.floor(i / 3) % 2) * 0.8, SOAPSTONE, (rnd() - 0.5) * 0.3);
    s.blocked.push(rect(-hw, -hd, 0.3, -hd + 2.1));
    heap(k, 2.6, -hd + 1.4, 1, 0.55, tint(SOAPSTONE, '#7b827d'));
    s.blocked.push(circ(2.6, -hd + 1.4, 1.05));
    for (const e of [-1, 1]) k.box(0.1, 0.12, 1.8, 2.2 + e * 0.35, 0.02, 0.2, M.timber);
    k.box(0.9, 0.4, 0.9, 2.2, 0.14, 0.2, SOAPSTONE, 0.2);
    s.blocked.push(block(2.2, 0.2, 1, 1.9));
    for (let i = 0; i < 4; i++) tool(k, -hw + 0.18, 0 + i * 0.4, 1.5, -0.12, 0, 'pick');
  } else if (kind === 'boatshed') {
    // a boat on the stocks: keel, stem and stern posts, and planking half up
    k.flat(-hw, -hd, hw, hd, 0.003, PLANK);
    const zc = -1.4;
    const L = 7.5;
    for (const z of [-2.6, 0, 2.6]) k.box(2, 0.3, 0.35, 0, 0, zc + z, M.timberDark);
    k.box(0.16, 0.2, L, 0, 0.3, zc, M.timber);
    for (const e of [-1, 1]) {
      k.box(0.16, 1.5, 0.18, 0, 0.35, zc + e * (L / 2 + 0.25), M.timber, 0, { rx: e * 0.45 });
      k.ball(0.14, 0, 2, zc + e * (L / 2 + 0.95), M.timber, { sy: 1.4 }, 7);
    }
    const beam = (t: number): number => 0.15 + 1.15 * Math.sin(Math.PI * clamp(t, 0, 1));
    const N = 10;
    for (let i = 0; i < N; i++) {
      const t0 = i / N;
      const t1 = (i + 1) / N;
      const z0 = zc - L / 2 + t0 * L;
      const z1 = zc - L / 2 + t1 * L;
      for (const side of [-1, 1]) {
        const strakes = side < 0 ? 4 : 2;
        for (let p = 0; p < strakes; p++) {
          const a = p / 4;
          const b = (p + 0.92) / 4;
          const at = (t: number, z: number, f: number): [number, number, number] => [side * beam(t) * Math.sqrt(f), 0.45 + f * 0.95, z];
          k.quad(at(t0, z0, a), at(t1, z1, a), at(t1, z1, b), at(t0, z0, b), tint(M.timber, p % 2 ? '#8a6642' : '#76553a'), [side, -0.4, 0]);
        }
        if (i % 2) k.box(0.08, 1, 0.1, side * beam(t0) * 0.6, 0.4, z0, M.timberLight, 0, { rz: -side * 0.6 });
      }
    }
    s.blocked.push(block(0, zc, 2.9, L + 1.2));
    for (let i = 0; i < 6; i++) k.box(0.3, 0.05, 3.4, hw - 0.6, i * 0.07, -1.6, i % 2 ? M.timber : M.timberLight);
    s.blocked.push(block(hw - 0.6, -1.6, 0.6, 3.6));
    for (let i = 0; i < 4; i++) tool(k, -hw + 0.18, 0 + i * 0.4, 1.3, -0.12, 0, 'blade');
    area = { x0: -1.6, z0: 3.2, x1: 2.6, z1: hd - 1.6 };
  } else {
    // any other yard: straw, barrels and tools
    heap(k, -hw + 2, -hd + 2, 1.8, 1.2, M.thatch);
    for (let i = 0; i < 4; i++) barrel(k, hw - 0.5, -hd + 0.8 + i * 0.75);
    s.blocked.push(rect(-hw, -hd, -hw + 4, -hd + 4), rect(hw - 1, -hd, hw, -hd + 3.5));
  }

  for (const sx of [-1, 1]) lantern(k, s, sx * (hw - 0.6), hd - 0.8);
  folk(k, crew, rnd, area, [0, -hd], kind === 'fishery' || kind === 'fishrack' ? ['seller', 'porter', 'settler'] : ['porter', 'settler', 'attendant']);
  enterHall(k, s);
}

/** Straw skeps on benches inside a wattle fence, under the sky. */
function beeYard(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 193);
  const w = 10;
  const d = 11;
  openYard(k, w, d, '#758049');
  yardEdge(k, w, d);
  const blocked: Zone[] = [];
  for (const z of [-4, -1.8, 0.4])
    for (const sx of [-1, 1]) {
      bench(k, sx * 2.8, z, 3, 0.7, 0.4);
      for (let i = 0; i < 4; i++) {
        const x = sx * 2.8 - 1.1 + i * 0.73;
        for (let r = 0; r < 4; r++) k.torus(0.26 - r * r * 0.016, 0.055, x, 0.45 + r * 0.095, z, tint(M.thatch, r % 2 ? '#a88f52' : '#96803f'), { rx: Math.PI / 2 }, 12);
        k.ball(0.11, x, 0.8, z, M.thatch, { sy: 0.6 }, 7);
        k.box(0.07, 0.04, 0.02, x, 0.43, z + 0.31, M.dark);
      }
      blocked.push(block(sx * 2.8, z, 3, 0.7));
    }
  for (let i = 0; i < 40; i++) k.ball(0.06 + rnd() * 0.05, (rnd() - 0.5) * (w - 1), 0.04, -d / 2 + 0.4 + rnd() * 3, tint(M.leaf, i % 3 ? '#c9a23a' : '#8a5f9a'), {}, 5);
  barrel(k, 3.8, 3.2);
  blocked.push(circ(3.8, 3.2, 0.4));
  folk(k, clamp(v.b.workers, 1, 4), rnd, { x0: -0.9, z0: -3.5, x1: 0.9, z1: 3 }, [3, -2], ['porter', 'seller', 'attendant']);
  walkable(k, [rect(-w / 2 + 0.3, -d / 2 + 0.3, w / 2 - 0.3, d / 2 - 0.3)], blocked);
}

/** A roped ring where stallions are set against each other, their handlers at the halters. */
function horseRing(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 197);
  const w = 18;
  const d = 22;
  openYard(k, w, d, '#7d7048');
  ropedGround(k, 4.5, 6);
  beast(k, -0.6, -1.4, 0.5, 'horse', tint(M.sack, '#3a2b22'));
  beast(k, 0.6, 0.4, 0.5 + Math.PI, 'horse', tint(M.sack, '#8a5a32'));
  for (const sx of [-1, 1]) {
    beast(k, sx * 7.2, -7, sx * -1.2, 'horse', tint(M.sack, sx > 0 ? '#c8b48c' : '#6a452c'));
    k.cyl(0.07, 0.09, 1.3, sx * 7.2, 0, -5.8, M.timber, 6);
    k.cyl(0.06, 0.08, 2.4, sx * 5, 0, -8.5, M.timberDark, 6);
    torch(k, sx * 5, 2.8, -8.5, 2, 18);
  }
  for (const [x, z, f] of [[-1.9, -1.2, 1.2], [2, 0.3, -1.6]] as const) k.fig({ role: 'charioteer', x, y: 0, z, yaw: f, gesture: 1 });
  const crowd = clamp(Math.round(14 + v.pop / 8), 14, v.coarse ? 30 : 56);
  for (let i = 0; i < crowd; i++) {
    const side = i % 3;
    const t = ((i * 7) % 19) / 19;
    const x = side === 2 ? -5 + t * 10 : (side ? 1 : -1) * (5.2 + (i % 2) * 0.7);
    const z = side === 2 ? -6.8 - (i % 2) * 0.6 : -5.5 + t * 11;
    k.fig({ role: ['settler', 'buyer', 'seller', 'taxman', 'porter'][Math.floor(rnd() * 5)], x, y: 0, z, yaw: facing(x, z, 0, 0), act: 'cheer', gesture: 0.6 });
  }
  walkable(k, [rect(-w / 2 + 0.4, -d / 2 + 0.4, w / 2 - 0.4, d / 2 - 0.4)], [rect(-4.8, -6.3, 4.8, 6.3), circ(-7.2, -7, 1), circ(7.2, -7, 1)]);
}

/** Bunks, shields and spears by the door, a board game on the table. */
function guardRoom(k: Kit, v: Visit): void {
  const rnd = rand(v.b.id + 199);
  const s = shell(k, { W: 7.6, D: 10.5, H: 2.6, floor: 'plank' });
  const { hw, hd } = s;
  for (const z of [-hd + 1.3, -hd + 3.6, -hd + 5.9]) {
    k.box(1, 0.35, 2, -hw + 0.7, 0, z, M.timber);
    k.box(0.92, 0.09, 1.9, -hw + 0.7, 0.35, z, M.thatch);
    k.box(0.94, 0.06, 1.1, -hw + 0.7, 0.44, z + 0.3, FUR);
    s.blocked.push(block(-hw + 0.7, z, 1, 2));
  }
  const paint = ['#8f2f22', '#d9c9a0', '#2f4a5e', '#46603a', '#b58a2e'];
  for (let i = 0; i < 5; i++) shield(k, hw - 0.12, 1.5, -3.6 + i * 1, paint[i], -1);
  for (let i = 0; i < 7; i++) {
    k.cyl(0.018, 0.02, 2.2, hw - 0.3, 0, 1.6 + i * 0.3, M.timberLight, 5);
    k.cyl(0, 0.035, 0.32, hw - 0.3, 2.2, 1.6 + i * 0.3, M.iron, 5);
  }
  k.box(0.08, 0.07, 2.2, hw - 0.3, 1.3, 2.5, M.timberDark);
  s.blocked.push(rect(hw - 0.7, -4.2, hw, 3.8));
  fireRing(k, s, 0.4, -2.6);
  table(k, 0.4, 0, 1.2, 1, 0.7, M.timber, M.timberDark);
  k.box(0.5, 0.03, 0.5, 0.4, 0.7, 0, M.timberLight);
  for (let i = 0; i < 9; i++) k.cyl(0.02, 0.025, 0.07, 0.25 + (i % 3) * 0.15, 0.73, -0.15 + Math.floor(i / 3) * 0.15, rnd() < 0.5 ? PELT : M.charcoal, 6);
  for (const e of [-1, 1]) bench(k, 0.4, e * 0.9, 1.1, 0.35, 0.4);
  s.blocked.push(block(0.4, 0, 1.2, 2.2));
  chest(k, 1.8, -hd + 0.5);
  barrel(k, hw - 0.6, -hd + 0.7);
  s.blocked.push(block(1.8, -hd + 0.5, 0.9, 0.5), circ(hw - 0.6, -hd + 0.7, 0.4));
  k.cyl(0.05, 0.06, 1.3, -1.4, 0, -hd + 0.6, M.timber, 6);
  k.ball(0.15, -1.4, 1.42, -hd + 0.6, M.iron, { sy: 1.1 }, 10);
  k.box(0.04, 0.14, 0.02, -1.4, 1.3, -hd + 0.75, M.iron);
  s.blocked.push(circ(-1.4, -hd + 0.6, 0.3));
  k.box(2.2, 0.08, 2.2, hw - 1.6, 0, hd - 1.6, EARTH);
  for (const sx of [-1, 1]) lantern(k, s, sx * (hw - 0.6), hd - 0.8);
  people(k, clamp(v.b.workers, 2, 5), (i) => {
    if (i < 2) return { role: 'soldier', x: 0.4, y: -0.3, z: i ? -0.85 : 0.85, yaw: i ? 0 : Math.PI, gesture: 0.8 };
    return { role: 'soldier', x: -0.8 + (i - 2) * 0.6, y: 0, z: 2.4, yaw: 0, act: 'roam', area: { x0: -1.8, z0: 1.6, x1: 1.8, z1: hd - 1.8 }, focus: [0, 0], speed: 0.9 };
  });
  enterHall(k, s);
}
