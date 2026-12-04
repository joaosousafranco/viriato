import * as THREE from 'three';
import { GameState, MAP_SIZE, WalkerRole } from '../sim/types';
import { WALK_SPEED } from '../sim/walkers';
import { loadModel, modelMaterial } from './models';

const ROLES: WalkerRole[] = ['settler', 'cart', 'buyer', 'seller', 'prefect', 'priest', 'taxman'];
const CAPACITY = 256;

export async function createWalkersView(scene: THREE.Scene): Promise<{ sync(s: GameState, alpha: number, time: number): void }> {
  const meshes = new Map<WalkerRole, THREE.InstancedMesh>();
  await Promise.all(
    ROLES.map(async (role) => {
      const mesh = new THREE.InstancedMesh(await loadModel(`walker_${role}`), modelMaterial(), CAPACITY);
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
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();

  return {
    sync(s, alpha, time) {
      const counts = new Map<WalkerRole, number>();
      const alive = new Set<number>();
      for (const w of s.walkers) {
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
            const stepLen = Math.min(d, WALK_SPEED * alpha * (s.speed ? 1 : 0));
            x += (dx / d) * stepLen;
            z += (dz / d) * stepLen;
            heading.set(w.id, Math.atan2(dx, dz));
          }
        }
        // Keep to the side of the road so two-way traffic does not overlap.
        const a = heading.get(w.id) ?? 0;
        const side = 0.16;
        p.set(x + 0.5 + Math.cos(a) * side, 0.015 + (moving ? Math.abs(Math.sin(time * 9 + w.id)) * 0.014 : 0), z + 0.5 - Math.sin(a) * side);
        q.setFromAxisAngle(up, a);
        m.compose(p, q, one);
        mesh.setMatrixAt(i, m);
        counts.set(w.role, i + 1);
      }
      for (const [role, mesh] of meshes) {
        mesh.count = counts.get(role) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (heading.size > alive.size + 64) for (const id of heading.keys()) if (!alive.has(id)) heading.delete(id);
    },
  };
}
