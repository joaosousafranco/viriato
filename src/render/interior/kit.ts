import * as THREE from 'three';
import { LAYER } from '../textures';

/**
 * A small toolkit for building rooms out of primitives. Everything solid ends up in ONE
 * geometry (one draw call), with the same per-vertex colour and detail layer the town's
 * models use. Lengths are metres; y is up; floors are at y = 0 unless a room says otherwise.
 */

export type V3 = [number, number, number];
export type Col = THREE.ColorRepresentation;
/** A surface: colour, detail layer and pattern repeats per metre. */
export interface Surf {
  c: Col;
  l: number;
  s: number;
}

const surf = (c: Col, l: number, s: number): Surf => ({ c, l, s });
/** The same finish in another colour. */
export const tint = (m: Surf, c: Col): Surf => ({ ...m, c });

export const M = {
  plaster: surf('#e6d9bb', LAYER.plaster, 0.16),
  plasterWarm: surf('#dcc69a', LAYER.plaster, 0.16),
  plasterRed: surf('#9a3f2e', LAYER.plaster, 0.16),
  plasterOchre: surf('#c99b4e', LAYER.plaster, 0.16),
  plasterDark: surf('#3a2f2a', LAYER.plaster, 0.16),
  plasterBlue: surf('#5f8296', LAYER.plaster, 0.16),
  daub: surf('#b79a6c', LAYER.plaster, 0.3),
  marble: surf('#ece7dc', LAYER.marble, 0.3),
  marbleGrey: surf('#b9b6b0', LAYER.marble, 0.3),
  marbleRed: surf('#a9584a', LAYER.marble, 0.3),
  marbleGreen: surf('#6f8a72', LAYER.marble, 0.3),
  marbleGold: surf('#d9b56a', LAYER.marble, 0.3),
  stone: surf('#b9b09c', LAYER.stone, 0.32),
  stoneDark: surf('#8d8676', LAYER.stone, 0.32),
  stoneLight: surf('#d2c9b4', LAYER.stone, 0.35),
  paving: surf('#aaa293', LAYER.paving, 0.3),
  tessera: surf('#ffffff', LAYER.stone, 5),
  timber: surf('#8a6642', LAYER.timber, 0.2),
  timberDark: surf('#5a4029', LAYER.timber, 0.2),
  timberLight: surf('#b08c5c', LAYER.timber, 0.2),
  thatch: surf('#b99a55', LAYER.thatch, 0.45),
  roof: surf('#b5653e', LAYER.roof, 0.36),
  terracotta: surf('#b86a44', LAYER.flat, 1),
  terracottaDark: surf('#8f4c30', LAYER.flat, 1),
  soil: surf('#8d7453', LAYER.soil, 0.25),
  sand: surf('#d6c08c', LAYER.soil, 0.2),
  cloth: surf('#e8dfc8', LAYER.cloth, 1.4),
  clothRed: surf('#9c3327', LAYER.cloth, 1.4),
  clothBlue: surf('#3f6485', LAYER.cloth, 1.4),
  clothGreen: surf('#58764a', LAYER.cloth, 1.4),
  clothOchre: surf('#c79a45', LAYER.cloth, 1.4),
  sack: surf('#b9a274', LAYER.cloth, 2.2),
  wheat: surf('#d2b25a', LAYER.wheat, 0.7),
  bronze: surf('#a07a35', LAYER.flat, 1),
  gold: surf('#d9ad45', LAYER.flat, 1),
  iron: surf('#4c4a4a', LAYER.flat, 1),
  dark: surf('#17110d', LAYER.flat, 1),
  charcoal: surf('#2a2420', LAYER.soil, 0.6),
  wax: surf('#2f2a22', LAYER.flat, 1),
  papyrus: surf('#d9c690', LAYER.cloth, 2),
  leaf: surf('#5d7a3c', LAYER.foliage, 0.8),
  grape: surf('#5b2f55', LAYER.flat, 1),
  olive: surf('#6d7335', LAYER.flat, 1),
  clay: surf('#a5714c', LAYER.soil, 0.5),
  skin: surf('#c9976e', LAYER.flat, 1),
} as const;

export interface FigSpec {
  role: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 1 is an adult (about 1.7 m). */
  scale?: number;
  act?: 'idle' | 'roam' | 'duel' | 'cheer';
  /** roam: the rectangle wandered in. */
  area?: { x0: number; z0: number; x1: number; z1: number };
  /** roam: what to turn towards when standing; duel: the centre the pair circles. */
  focus?: [number, number];
  speed?: number;
  /** 0..1: how freely the figure moves its arms when standing. */
  gesture?: number;
  /** duel: 0 or 1, which side of the pair. */
  side?: number;
  /** duel: a number in 0..1 shared by both fighters of a pair. */
  pair?: number;
  /** Lying on the back, head towards where `yaw` points away from. */
  lie?: boolean;
  tint?: Col;
}

export interface LampSpec {
  x: number;
  y: number;
  z: number;
  /** Brightness at night; by day lamps burn low. */
  power: number;
  range: number;
  /** Flame size in metres. 0 for a light with no visible flame. */
  flame: number;
}

export interface WaterSpec {
  geo: THREE.BufferGeometry;
  /** 0 cold and clear, 1 warm and green. */
  warm: number;
}

export interface SteamSpec {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  rise: number;
  count: number;
  /** Puff size, 1 for a bath hall, much less for incense. */
  size?: number;
}

interface Place {
  ry?: number;
  rx?: number;
  rz?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  tint?: Col;
}

const tmpColor = new THREE.Color();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const vPos = new THREE.Vector3();
const vScale = new THREE.Vector3();

function matrix(x: number, y: number, z: number, o: Place = {}): THREE.Matrix4 {
  euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ');
  quat.setFromEuler(euler);
  const s = o.s ?? 1;
  return new THREE.Matrix4().compose(vPos.set(x, y, z), quat, vScale.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1)));
}

export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private det: number[] = [];
  private fno: number[] = [];
  private glowPos: number[] = [];
  private glowCol: number[] = [];
  private panePos: number[] = [];
  private shaftPos: number[] = [];
  private shaftCol: number[] = [];
  private protos = new Map<string, THREE.BufferGeometry>();
  private insts = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>();

  figs: FigSpec[] = [];
  lamps: LampSpec[] = [];
  waters: WaterSpec[] = [];
  steam: SteamSpec[] = [];
  /** The floor plan in metres, for rooms that say. */
  size?: { w: number; d: number };
  /** Where the player appears, and which way they look (0 = towards +z). */
  start = { x: 0, z: 0, yaw: Math.PI };
  /** Floor height at a point, or null where nobody can stand. */
  floorAt: (x: number, z: number) => number | null = () => 0;
  /** 1 under the open sky, 0 in a closed room. */
  open = 0;
  /** Draw the sky (for open-air places and rooms with a hole in the roof). */
  sky = false;
  /** Where daylight comes from in a closed room. */
  sunFrom: V3 = [0.3, 0.8, 0.5];
  /** How much daylight the windows let in. */
  daylit = 1;
  /** Colour seen far away under the horizon in open-air places. */
  ground: Col | null = null;
  /** Called every frame for anything a room wants to animate itself. */
  tick: ((t: number, dt: number) => void) | null = null;
  /** Extra objects a room builds by hand. */
  extras: THREE.Object3D[] = [];

  // ---- raw triangles

  private tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, f: V3, s: Surf): void {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.nor.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.fno.push(f[0], f[1], f[2], f[0], f[1], f[2], f[0], f[1], f[2]);
    tmpColor.set(s.c);
    for (let i = 0; i < 3; i++) {
      this.col.push(tmpColor.r, tmpColor.g, tmpColor.b);
      this.det.push(s.l, s.s);
    }
  }

  /** A flat four-sided face. `face` is a direction the visible side should look towards. */
  quad(a: V3, b: V3, c: V3, d: V3, s: Surf, face?: V3): void {
    let n = faceNormal(a, b, c);
    if (face && n[0] * face[0] + n[1] * face[1] + n[2] * face[2] < 0) {
      [b, d] = [d, b];
      n = [-n[0], -n[1], -n[2]];
    }
    this.tri(a, b, c, n, n, n, n, s);
    this.tri(a, c, d, n, n, n, n, s);
  }

  /** Add any three.js geometry. Smooth normals are kept for shading; the pattern uses true face normals. */
  add(geo: THREE.BufferGeometry, s: Surf, m?: THREE.Matrix4): void {
    if (m) geo.applyMatrix4(m);
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const idx = geo.index;
    const count = idx ? idx.count : p.count;
    const at = (i: number): number => (idx ? idx.getX(i) : i);
    const P = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)];
    const N = (i: number): V3 => [n.getX(i), n.getY(i), n.getZ(i)];
    for (let i = 0; i + 2 < count; i += 3) {
      const a = at(i);
      const b = at(i + 1);
      const c = at(i + 2);
      const pa = P(a);
      const pb = P(b);
      const pc = P(c);
      const f = faceNormal(pa, pb, pc);
      if (!Number.isFinite(f[0])) continue; // degenerate sliver
      this.tri(pa, pb, pc, N(a), N(b), N(c), f, s);
    }
    geo.dispose();
  }

  put(geo: THREE.BufferGeometry, s: Surf, x: number, y: number, z: number, o: Place = {}): void {
    this.add(geo, s, matrix(x, y, z, o));
  }

  // ---- primitives (x, z centre; y is the BOTTOM)

  box(w: number, h: number, d: number, x: number, y: number, z: number, s: Surf, ry = 0, o: Place = {}): void {
    this.put(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), s, x, y, z, { ...o, ry });
  }

  cyl(rTop: number, rBottom: number, h: number, x: number, y: number, z: number, s: Surf, seg = 12, o: Place = {}): void {
    this.put(new THREE.CylinderGeometry(rTop, rBottom, h, seg).translate(0, h / 2, 0), s, x, y, z, o);
  }

  /** A sphere centred at (x, y, z), optionally squashed. */
  ball(r: number, x: number, y: number, z: number, s: Surf, o: Place = {}, seg = 10): void {
    this.put(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), s, x, y, z, o);
  }

  /** Turn a profile of [radius, height] points round the vertical axis: jars, bowls, urns. */
  lathe(profile: [number, number][], x: number, y: number, z: number, s: Surf, seg = 12, o: Place = {}): void {
    this.put(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg), s, x, y, z, o);
  }

  torus(r: number, tube: number, x: number, y: number, z: number, s: Surf, o: Place = {}, seg = 20): void {
    this.put(new THREE.TorusGeometry(r, tube, 6, seg), s, x, y, z, o);
  }

  /** A classical column: base, tapering shaft and capital. */
  column(x: number, z: number, h: number, r: number, s: Surf, y = 0, capital: Surf = s): void {
    this.box(r * 2.9, r * 0.35, r * 2.9, x, y, z, s);
    this.cyl(r * 1.15, r * 1.3, r * 0.35, x, y + r * 0.35, z, s, 14);
    const shaft = h - r * 1.9;
    this.cyl(r * 0.84, r, shaft, x, y + r * 0.7, z, s, 14);
    this.cyl(r * 1.3, r * 0.86, r * 0.7, x, y + r * 0.7 + shaft, z, capital, 14);
    this.box(r * 2.8, r * 0.5, r * 2.8, x, y + h - r * 0.5, z, capital);
  }

  /** A level rectangle facing up (a floor) or down (a ceiling). */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, s: Surf, up = true): void {
    this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], s, [0, up ? 1 : -1, 0]);
  }

  /** A floor of little coloured squares. `pick` returns the colour of each, or null to leave a hole. */
  mosaic(x0: number, z0: number, x1: number, z1: number, y: number, cell: number, pick: (cx: number, cz: number, i: number, j: number) => Col | null, s: Surf = M.tessera): void {
    const nx = Math.max(1, Math.round((x1 - x0) / cell));
    const nz = Math.max(1, Math.round((z1 - z0) / cell));
    const dx = (x1 - x0) / nx;
    const dz = (z1 - z0) / nz;
    for (let j = 0; j < nz; j++) {
      // join runs of the same colour along x into one quad
      let run: Col | null = null;
      let from = 0;
      for (let i = 0; i <= nx; i++) {
        const c = i < nx ? pick(x0 + (i + 0.5) * dx, z0 + (j + 0.5) * dz, i, j) : null;
        if (i < nx && c === run) continue;
        if (run !== null) this.flat(x0 + from * dx, z0 + j * dz, x0 + i * dx, z0 + (j + 1) * dz, y, tint(s, run));
        run = c;
        from = i;
      }
    }
  }

  /** A level ring sector facing up. Angles are measured from +z towards +x. sx, sz stretch it into an ellipse. */
  annulus(r0: number, r1: number, y: number, a0: number, a1: number, seg: number, s: Surf | ((i: number) => Surf), sx = 1, sz = 1, up = true, cx = 0, cz = 0): void {
    for (let i = 0; i < seg; i++) {
      const p = a0 + ((a1 - a0) * i) / seg;
      const q = a0 + ((a1 - a0) * (i + 1)) / seg;
      this.quad(
        [cx + Math.sin(p) * r0 * sx, y, cz + Math.cos(p) * r0 * sz],
        [cx + Math.sin(p) * r1 * sx, y, cz + Math.cos(p) * r1 * sz],
        [cx + Math.sin(q) * r1 * sx, y, cz + Math.cos(q) * r1 * sz],
        [cx + Math.sin(q) * r0 * sx, y, cz + Math.cos(q) * r0 * sz],
        typeof s === 'function' ? s(i) : s,
        [0, up ? 1 : -1, 0],
      );
    }
  }

  /** A curved upright wall. `inward` makes its visible side face the centre. */
  arcWall(r: number, y0: number, y1: number, a0: number, a1: number, seg: number, s: Surf | ((i: number) => Surf), inward: boolean, sx = 1, sz = 1, cx = 0, cz = 0): void {
    for (let i = 0; i < seg; i++) {
      const p = a0 + ((a1 - a0) * i) / seg;
      const q = a0 + ((a1 - a0) * (i + 1)) / seg;
      const mid = (p + q) / 2;
      const k = inward ? -1 : 1;
      this.quad(
        [cx + Math.sin(p) * r * sx, y0, cz + Math.cos(p) * r * sz],
        [cx + Math.sin(q) * r * sx, y0, cz + Math.cos(q) * r * sz],
        [cx + Math.sin(q) * r * sx, y1, cz + Math.cos(q) * r * sz],
        [cx + Math.sin(p) * r * sx, y1, cz + Math.cos(p) * r * sz],
        typeof s === 'function' ? s(i) : s,
        [Math.sin(mid) * k, 0, Math.cos(mid) * k],
      );
    }
  }

  /** The inside of a barrel vault running along z. */
  vault(x: number, z0: number, z1: number, springY: number, r: number, s: Surf | ((i: number) => Surf), seg = 18): void {
    for (let i = 0; i < seg; i++) {
      const p = (Math.PI * i) / seg;
      const q = (Math.PI * (i + 1)) / seg;
      const mid = (p + q) / 2;
      this.quad(
        [x + Math.cos(p) * r, springY + Math.sin(p) * r, z0],
        [x + Math.cos(q) * r, springY + Math.sin(q) * r, z0],
        [x + Math.cos(q) * r, springY + Math.sin(q) * r, z1],
        [x + Math.cos(p) * r, springY + Math.sin(p) * r, z1],
        typeof s === 'function' ? s(i) : s,
        [-Math.cos(mid), -Math.sin(mid), 0],
      );
    }
  }

  /** An upright half disc: the wall that closes the end of a vault. Faces along z. */
  lunette(x: number, y: number, z: number, r: number, s: Surf, faceZ: number, inner = 0, seg = 18): void {
    for (let i = 0; i < seg; i++) {
      const p = (Math.PI * i) / seg;
      const q = (Math.PI * (i + 1)) / seg;
      this.quad(
        [x + Math.cos(p) * inner, y + Math.sin(p) * inner, z],
        [x + Math.cos(p) * r, y + Math.sin(p) * r, z],
        [x + Math.cos(q) * r, y + Math.sin(q) * r, z],
        [x + Math.cos(q) * inner, y + Math.sin(q) * inner, z],
        s,
        [0, 0, faceZ],
      );
    }
  }

  /** The inside of part of a dome centred at (x, y, z); angles as for annulus. */
  dome(x: number, y: number, z: number, r: number, a0: number, a1: number, s: Surf | ((i: number, j: number) => Surf), seg = 12, rings = 6): void {
    for (let j = 0; j < rings; j++) {
      const e0 = (Math.PI / 2) * (j / rings);
      const e1 = (Math.PI / 2) * ((j + 1) / rings);
      for (let i = 0; i < seg; i++) {
        const p = a0 + ((a1 - a0) * i) / seg;
        const q = a0 + ((a1 - a0) * (i + 1)) / seg;
        const at = (a: number, e: number): V3 => [x + Math.sin(a) * Math.cos(e) * r, y + Math.sin(e) * r, z + Math.cos(a) * Math.cos(e) * r];
        const mid = (p + q) / 2;
        const me = (e0 + e1) / 2;
        const surface = typeof s === 'function' ? s(i, j) : s;
        const face: V3 = [-Math.sin(mid) * Math.cos(me), -Math.sin(me), -Math.cos(mid) * Math.cos(me)];
        if (j === rings - 1) {
          const n = faceNormal(at(p, e0), at(q, e0), at(p, e1));
          const flip = n[0] * face[0] + n[1] * face[1] + n[2] * face[2] < 0;
          const k: V3 = flip ? [-n[0], -n[1], -n[2]] : n;
          if (flip) this.tri(at(p, e0), at(p, e1), at(q, e0), k, k, k, k, surface);
          else this.tri(at(p, e0), at(q, e0), at(p, e1), k, k, k, k, surface);
        } else this.quad(at(p, e0), at(q, e0), at(q, e1), at(p, e1), surface, face);
      }
    }
  }

  // ---- things that are not lit like stone

  /** Something that shines by itself: embers, a furnace mouth. */
  glowBox(w: number, h: number, d: number, x: number, y: number, z: number, c: Col, ry = 0): void {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0).applyMatrix4(matrix(x, y, z, { ry })).toNonIndexed();
    const p = g.attributes.position;
    tmpColor.set(c);
    for (let i = 0; i < p.count; i++) {
      this.glowPos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.glowCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
    g.dispose();
  }

  /** An opening that shows the sky: a window or an open door. */
  pane(a: V3, b: V3, c: V3, d: V3): void {
    this.panePos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }

  /** An upright window in a wall: sky pane with a plain frame. `axis` is the wall's normal: 'x' or 'z'. */
  window(x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', frame: Surf | null = M.stoneLight): void {
    const hw = w / 2;
    if (axis === 'z') {
      this.pane([x - hw, y, z], [x + hw, y, z], [x + hw, y + h, z], [x - hw, y + h, z]);
      if (frame) {
        this.box(w + 0.24, 0.12, 0.16, x, y - 0.12, z, frame);
        this.box(w + 0.24, 0.12, 0.16, x, y + h, z, frame);
        this.box(0.12, h, 0.16, x - hw - 0.06, y, z, frame);
        this.box(0.12, h, 0.16, x + hw + 0.06, y, z, frame);
      }
    } else {
      this.pane([x, y, z - hw], [x, y, z + hw], [x, y + h, z + hw], [x, y + h, z - hw]);
      if (frame) {
        this.box(0.16, 0.12, w + 0.24, x, y - 0.12, z, frame);
        this.box(0.16, 0.12, w + 0.24, x, y + h, z, frame);
        this.box(0.16, h, 0.12, x, y, z - hw - 0.06, frame);
        this.box(0.16, h, 0.12, x, y, z + hw + 0.06, frame);
      }
    }
  }

  /** A beam of daylight falling from an opening: `corners` go round the opening, `dir` is where the light travels. */
  shaft(corners: V3[], dir: V3, len: number, strength = 1): void {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const far = (p: V3): V3 => [p[0] + (dir[0] / l) * len, p[1] + (dir[1] / l) * len, p[2] + (dir[2] / l) * len];
    const pushV = (p: V3, k: number): void => {
      this.shaftPos.push(p[0], p[1], p[2]);
      this.shaftCol.push(k, k * 0.93, k * 0.78);
    };
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      const fa = far(a);
      const fb = far(b);
      pushV(a, strength);
      pushV(b, strength);
      pushV(fb, 0);
      pushV(a, strength);
      pushV(fb, 0);
      pushV(fa, 0);
    }
  }

  // ---- repeated props, drawn instanced

  /** Describe a prop once; place it many times with `inst`. Give its surfaces pale colours so instances can be tinted. */
  proto(name: string, make: (k: Kit) => void): void {
    if (this.protos.has(name)) return;
    const k = new Kit();
    make(k);
    this.protos.set(name, k.solid());
  }

  inst(name: string, x: number, y: number, z: number, o: Place = {}): void {
    if (!this.insts.has(name)) this.insts.set(name, []);
    this.insts.get(name)!.push({ m: matrix(x, y, z, o), c: new THREE.Color(o.tint ?? '#ffffff') });
  }

  // ---- people, light, water

  fig(f: FigSpec): void {
    this.figs.push(f);
  }

  lamp(x: number, y: number, z: number, power = 1, range = 9, flame = 0.09): void {
    this.lamps.push({ x, y, z, power, range, flame });
  }

  /** A sheet of water. Angles/ellipse as for annulus when round. */
  water(geo: THREE.BufferGeometry, warm = 0): void {
    this.waters.push({ geo, warm });
  }

  waterRect(x0: number, z0: number, x1: number, z1: number, y: number, warm = 0): void {
    this.water(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), warm);
  }

  waterDisc(x: number, y: number, z: number, r: number, warm = 0): void {
    this.water(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2).translate(x, y, z), warm);
  }

  // ---- output

  private solid(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('detail', new THREE.Float32BufferAttribute(this.det, 2));
    g.setAttribute('fnormal', new THREE.Float32BufferAttribute(this.fno, 3));
    return g;
  }

  /** Turn everything collected so far into meshes. */
  build(mats: { solid: THREE.Material; glow: THREE.Material; pane: THREE.Material; shaft: THREE.Material }): THREE.Group {
    const group = new THREE.Group();
    const room = new THREE.Mesh(this.solid(), mats.solid);
    room.frustumCulled = false;
    group.add(room);
    for (const [name, list] of this.insts) {
      const im = new THREE.InstancedMesh(this.protos.get(name)!, mats.solid, list.length);
      list.forEach((it, i) => {
        im.setMatrixAt(i, it.m);
        im.setColorAt(i, it.c);
      });
      im.frustumCulled = false;
      group.add(im);
    }
    if (this.glowPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.glowPos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.glowCol, 3));
      const m = new THREE.Mesh(g, mats.glow);
      m.frustumCulled = false;
      group.add(m);
    }
    if (this.panePos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.panePos, 3));
      const m = new THREE.Mesh(g, mats.pane);
      m.frustumCulled = false;
      group.add(m);
    }
    if (this.shaftPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.shaftPos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.shaftCol, 3));
      const m = new THREE.Mesh(g, mats.shaft);
      m.frustumCulled = false;
      m.renderOrder = 8;
      group.add(m);
    }
    for (const o of this.extras) group.add(o);
    return group;
  }
}

function faceNormal(a: V3, b: V3, c: V3): V3 {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const x = uy * vz - uz * vy;
  const y = uz * vx - ux * vz;
  const z = ux * vy - uy * vx;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** Deterministic pseudo-random numbers, so a room looks the same every visit. */
export function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
