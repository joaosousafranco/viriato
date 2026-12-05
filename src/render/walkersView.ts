import * as THREE from 'three';
import { GameState, MAP_SIZE, WalkerRole } from '../sim/types';
import { RAIDER_SPEED } from '../sim/defence';
import { WALK_SPEED } from '../sim/walkers';
import { loadModel } from './models';
import { applyDetail } from './textures';

type Figure = WalkerRole | 'raider';
const ROLES: Figure[] = ['raider', 'charioteer', 'engineer', 'soldier', 'porter', 'caravan', 'settler', 'homeless', 'cart', 'buyer', 'seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber'];
const CAPACITY = 256;
/** Models are built 0.27 tall; a tile is about ten metres, so a person stands about 0.165. */
const SCALE = 0.62;
/** Ground covered by one full stride (two steps): matches the leg swing so feet do not slide. */
const STRIDE = 0.15;

export async function createWalkersView(scene: THREE.Scene): Promise<{ sync(s: GameState, alpha: number): void }> {
  const meshes = new Map<Figure, THREE.InstancedMesh>();
  const phases = new Map<Figure, THREE.InstancedBufferAttribute>();
  const material = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { sway: 0, grime: 0, bump: 0, walk: true, plain: true });
  await Promise.all(
    ROLES.map(async (role) => {
      // Each role owns its geometry so it can carry a per-walker stride phase.
      const geo = (await loadModel(`walker_${role}`)).clone();
      const phase = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
      phase.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('walk', phase);
      phases.set(role, phase);
      const mesh = new THREE.InstancedMesh(geo, material, CAPACITY);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      meshes.set(role, mesh);
      scene.add(mesh);
    }),
  );
  const heading = new Map<number, number>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3(SCALE, SCALE, SCALE);
  const p = new THREE.Vector3();

  return {
    sync(s, alpha) {
      const counts = new Map<Figure, number>();
      const alive = new Set<number>();
      const people: { id: number; role: Figure; x: number; y: number; path: number[]; speed: number; free: boolean }[] = [];
      for (const w of s.walkers) people.push({ id: w.id, role: w.role, x: w.x, y: w.y, path: w.path, speed: WALK_SPEED, free: false });
      for (const r of s.raiders) people.push({ id: r.id, role: 'raider', x: r.x, y: r.y, path: r.work < 0 ? [] : r.path, speed: RAIDER_SPEED, free: true });
      for (const w of people) {
        const mesh = meshes.get(w.role);
        if (!mesh) continue;
        const i = counts.get(w.role) ?? 0;
        if (i >= CAPACITY) continue;
        alive.add(w.id);
        let x = w.x;
        let z = w.y;
        let moving = false;
        if (w.path.length) {
          const dx = (w.path[0] % MAP_SIZE) - w.x;
          const dz = Math.floor(w.path[0] / MAP_SIZE) - w.y;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) {
            moving = true;
            const stepLen = Math.min(d, w.speed * alpha * (s.speed ? 1 : 0));
            x += (dx / d) * stepLen;
            z += (dz / d) * stepLen;
            heading.set(w.id, Math.atan2(dx, dz));
          }
        }
        // Keep to the side of the road so two-way traffic does not overlap.
        const a = heading.get(w.id) ?? 0;
        const side = w.free ? (w.id % 5) * 0.07 - 0.14 : 0.16;
        p.set(x + 0.5 + Math.cos(a) * side, 0.013, z + 0.5 - Math.sin(a) * side);
        // One full stride every STRIDE tiles, so the feet keep pace with the ground at any game speed.
        phases.get(w.role)!.setX(i, moving ? ((x + z) / STRIDE) * Math.PI * 2 + w.id : 0);
        q.setFromAxisAngle(up, a);
        m.compose(p, q, size);
        mesh.setMatrixAt(i, m);
        counts.set(w.role, i + 1);
      }
      for (const [role, mesh] of meshes) {
        mesh.count = counts.get(role) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        phases.get(role)!.needsUpdate = true;
      }
      if (heading.size > alive.size + 64) for (const id of heading.keys()) if (!alive.has(id)) heading.delete(id);
    },
  };
}
