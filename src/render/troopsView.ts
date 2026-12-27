import * as THREE from 'three';
import { GameState, MAP_SIZE } from '../sim/types';
import { marchShow } from './marchShow';
import { loadModel, modelMaterial } from './models';

const CAPACITY = 64;

/** The standards of the cohorts: a banner planted on each tile the player chose. The soldiers are drawn with the walkers. */
export async function createTroopsView(scene: THREE.Scene, art = 'models'): Promise<{ sync(s: GameState, seconds: number): void }> {
  const geo = await loadModel('standard', art).catch(() => null);
  if (!geo) return { sync() {} };
  const mesh = new THREE.InstancedMesh(geo, modelMaterial(), CAPACITY);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  scene.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  return {
    sync(s, seconds) {
      let n = 0;
      for (const t of s.troops) {
        if (t.standard === null || n >= CAPACITY) continue;
        // the cloth stirs in the wind
        q.setFromAxisAngle(up, Math.sin(seconds * 1.3 + t.fort) * 0.12);
        p.set((t.standard % MAP_SIZE) + 0.5, 0, Math.floor(t.standard / MAP_SIZE) + 0.5);
        mesh.setMatrixAt(n++, m.compose(p, q, one));
      }
      // the standard goes at the head of a column marching to a hillfort
      for (const head of marchShow(s, 0)) {
        if (!head.bearer || n >= CAPACITY) continue;
        q.setFromAxisAngle(up, head.heading);
        p.set(head.x + 0.5, 0, head.y + 0.5);
        mesh.setMatrixAt(n++, m.compose(p, q, one));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
