import * as THREE from 'three';
import { byId } from '../sim/build';
import { BERTHS } from '../sim/fleet';
import { quaysides } from '../sim/sea';
import { sailing } from '../sim/seasons';
import { SHIP_SPEED } from '../sim/ships';
import { partnerById } from '../sim/partners';
import { GameState, KINDS, MAP_SIZE, Ship } from '../sim/types';
import { ROME_ART } from './modelUrl';
import { facing, loadModel, modelMaterial } from './models';
import { WATER_LEVEL } from './scene';

const CAPACITY = 36;
/** A longship is a little bigger than a merchant's. */
const LONGSHIP = 1.2;
/** Where the ships lie along a quay, in tiles from its middle, one for each berth. */
const SLOTS = [-0.7, 0.7];
const POSTS = 16;
const STAND_OFF = 0.34;
const AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]];

/** The merchant ships on the water. */
export async function createShipsView(scene: THREE.Scene, art = 'models'): Promise<{ sync(s: GameState, alpha: number): void }> {
  const batch = (geo: THREE.BufferGeometry): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(geo, modelMaterial(), CAPACITY);
    m.count = 0;
    m.castShadow = true;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  // a model a civilization has not got yet is the town's own ship in its place
  const sailGeo = await loadModel('ship', art);
  const own = async (name: string, folder = art): Promise<THREE.BufferGeometry> => loadModel(name, folder).catch(() => sailGeo);
  const norse = art.endsWith('/norse');
  // the longship under sail, at her berth with the sail furled, and hauled out for the winter
  const mesh = batch(sailGeo);
  const moored = batch(norse ? await own('ship_moored') : sailGeo);
  const hauled = batch(norse ? await own('ship_hauled') : sailGeo);
  // merchants calling at the dock are the partner's own: a knarr for the Norse, a lateen-rigged ship for al-Andalus, Rome's merchantman for Rome
  const merchants: Record<string, THREE.InstancedMesh> = norse ? { norse: batch(await own('knarr')), andalus: batch(await own('ship', 'models/andalus')), rome: batch(await own('ship', ROME_ART)) } : {};
  const merchantFor = (o: Ship): THREE.InstancedMesh => merchants[partnerById(o.partner)?.civ] ?? mesh;
  const batches = [mesh, moored, hauled, ...Object.values(merchants)];
  // a mooring post and a coil of rope, for a berth with no ship in it
  const post = new THREE.BufferGeometry();
  {
    const stake = new THREE.CylinderGeometry(0.035, 0.045, 0.34, 6).translate(0, 0.17, 0);
    const coil = new THREE.TorusGeometry(0.07, 0.022, 5, 10).rotateX(Math.PI / 2).translate(0.1, 0.03, 0);
    const parts = [stake, coil].map((g) => g.toNonIndexed());
    const pos: number[] = [];
    const nor: number[] = [];
    for (const g of parts) {
      pos.push(...(g.attributes.position.array as Float32Array));
      nor.push(...(g.attributes.normal.array as Float32Array));
    }
    post.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    post.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  const posts = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: '#6b4a2b' }), POSTS);
  posts.count = 0;
  posts.frustumCulled = false;
  posts.castShadow = true;
  scene.add(posts);
  const heading = new Map<number, number>();
  /** How far each ship has stood off from the bank, 0..1: it lies just clear of the shallows. */
  const off = new Map<number, number>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const keel = new THREE.Vector3(0, 0, 1);
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  let last = performance.now();

  /** Which way the ship should point: along its course, or alongside the quay once it lies there. */
  const bearing = (s: GameState, o: Ship, now: number): number => {
    const dock = o.wait ? byId(s, o.dock) : undefined;
    if (dock) {
      const along = facing(s, dock) % 2 ? 0 : Math.PI / 2;
      // whichever way along the quay is the shorter swing
      return Math.cos(along - now) >= 0 ? along : along + Math.PI;
    }
    if (!o.path.length) return now;
    // look a few tiles ahead so the stair-step of the water tiles does not set it swinging
    const to = o.path[Math.min(3, o.path.length - 1)];
    return Math.atan2((to % MAP_SIZE) - o.x, Math.floor(to / MAP_SIZE) - o.y);
  };

  return {
    sync(s, alpha) {
      const now = performance.now();
      const ease = Math.min(1, (now - last) / 300);
      last = now;
      const fill = new Map<THREE.InstancedMesh, number>(batches.map((b) => [b, 0]));
      const add = (to: THREE.InstancedMesh, mm: THREE.Matrix4): void => {
        const k = fill.get(to)!;
        if (k >= CAPACITY) return;
        to.setMatrixAt(k, mm);
        fill.set(to, k + 1);
      };
      for (const o of s.ships.slice(0, CAPACITY)) {
        let x = o.x;
        let z = o.y;
        if (!o.wait && o.path.length && s.speed) {
          const dx = (o.path[0] % MAP_SIZE) - o.x;
          const dz = Math.floor(o.path[0] / MAP_SIZE) - o.y;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) {
            x += (dx / d) * Math.min(d, SHIP_SPEED * alpha);
            z += (dz / d) * Math.min(d, SHIP_SPEED * alpha);
          }
        }
        let a = heading.get(o.id) ?? bearing(s, o, 0);
        const want = bearing(s, o, a);
        a += Math.atan2(Math.sin(want - a), Math.cos(want - a)) * ease;
        heading.set(o.id, a);
        const dock = byId(s, o.dock);
        const near = o.wait > 0 || (!o.returning && o.path.length <= 4);
        const out = (off.get(o.id) ?? 0) + ((near ? 1 : 0) - (off.get(o.id) ?? 0)) * ease;
        off.set(o.id, out);
        // away from the dock, whose quay faces north, west, south or east by its quarter turns
        const [ox, oz] = dock ? AWAY[facing(s, dock)] : [0, 0];
        const t = now / 1000 + o.id;
        p.set(x + 0.5 + ox * out * STAND_OFF, WATER_LEVEL + Math.sin(t * 1.6) * 0.006, z + 0.5 + oz * out * STAND_OFF);
        q.setFromAxisAngle(up, a).multiply(roll.setFromAxisAngle(keel, Math.sin(t * 1.1) * 0.025));
        add(merchantFor(o), m.compose(p, q, one));
      }
      // longships: out on the water, home at their berths, or drawn up on the shore for the winter
      const put = (to: THREE.InstancedMesh, x: number, y: number, z: number, a: number, k = LONGSHIP): void => {
        p.set(x, y, z);
        q.setFromAxisAngle(up, a);
        add(to, m.compose(p, q, one.set(k, k, k)));
        one.set(1, 1, 1);
      };
      const season = sailing(s.tick);
      for (const v of s.voyages) {
        if (v.phase === 'away' || v.phase === 'landing') continue; // a landing ship is already in her berth
        let x = v.x;
        let z = v.y;
        if (v.path.length && s.speed && v.phase !== 'boarding') {
          const dx = (v.path[0] % MAP_SIZE) - v.x;
          const dz = Math.floor(v.path[0] / MAP_SIZE) - v.y;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) {
            x += (dx / d) * Math.min(d, SHIP_SPEED * alpha);
            z += (dz / d) * Math.min(d, SHIP_SPEED * alpha);
          }
        }
        const to = v.path[Math.min(3, v.path.length - 1)];
        const want = to === undefined ? (heading.get(-v.id) ?? 0) : Math.atan2((to % MAP_SIZE) - v.x, Math.floor(to / MAP_SIZE) - v.y);
        let a = heading.get(-v.id) ?? want;
        a += Math.atan2(Math.sin(want - a), Math.cos(want - a)) * ease;
        heading.set(-v.id, a);
        const t = now / 1000 + v.id;
        put(mesh, x + 0.5, WATER_LEVEL + Math.sin(t * 1.6) * 0.006, z + 0.5, a);
      }
      let np = 0;
      for (const shed of s.buildings) {
        if (shed.kind !== 'boatshed') continue;
        const turns = facing(s, shed);
        const side = quaysides(s, shed.x, shed.y, KINDS.boatshed.size).find((k) => k.turns === turns);
        if (!side) continue;
        const [ox, oz] = AWAY[turns];
        // along the quay: east-west when the quay faces north or south
        const [ax, az] = ox ? [0, 1] : [1, 0];
        const heading0 = ox ? 0 : Math.PI / 2;
        const cx = (side.tile % MAP_SIZE) + 0.5;
        const cz = Math.floor(side.tile / MAP_SIZE) + 0.5;
        const home = shed.fleet?.ships ?? 0;
        for (let i = 0; i < BERTHS; i++) {
          const slot = SLOTS[i];
          if (i < home) {
            // in season she lies at the quay
            if (season) put(moored, cx + ax * slot + ox * STAND_OFF, WATER_LEVEL, cz + az * slot + oz * STAND_OFF, heading0);
            // (in winter the shed's own model shows the hulls drawn up in their berths)
          } else if (season && np < POSTS) {
            // an empty berth: a post and a coil of rope at the water's edge
            posts.setMatrixAt(np++, m.compose(p.set(cx + ax * slot + ox * 0.42, WATER_LEVEL, cz + az * slot + oz * 0.42), q.identity(), one));
          }
        }
      }
      posts.count = np;
      posts.instanceMatrix.needsUpdate = true;
      for (const [b, k] of fill) {
        b.count = k;
        b.instanceMatrix.needsUpdate = true;
      }
      if (heading.size > CAPACITY * 2) {
        heading.clear();
        off.clear();
      }
    },
  };
}
