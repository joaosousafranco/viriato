import * as THREE from 'three';
import { byId } from '../sim/build';
import { SHIP_SPEED } from '../sim/ships';
import { GameState, MAP_SIZE, Ship } from '../sim/types';
import { facing, loadModel, modelMaterial } from './models';
import { WATER_LEVEL } from './scene';

const CAPACITY = 12;
const STAND_OFF = 0.34;
const AWAY = [[0, -1], [-1, 0], [0, 1], [1, 0]];

/** The merchant ships on the water. */
export async function createShipsView(scene: THREE.Scene, art = 'models'): Promise<{ sync(s: GameState, alpha: number): void }> {
  const mesh = new THREE.InstancedMesh(await loadModel('ship', art), modelMaterial(), CAPACITY);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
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
      let n = 0;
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
        mesh.setMatrixAt(n++, m.compose(p, q, one));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (heading.size > CAPACITY * 2) {
        heading.clear();
        off.clear();
      }
    },
  };
}
