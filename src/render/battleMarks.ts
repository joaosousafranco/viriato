// Marks of the orders given in a fight: a ring under each picked man, green to red with his health, a ring under
// each raider being hunted, and a small flag where a man was told to stand.

import * as THREE from 'three';
import { SOLDIER_HP } from '../sim/troops';
import { GameState, MAP_SIZE, Raider, Soldier } from '../sim/types';

const CAPACITY = 64;
/** About the chest of a figure: where a finger aims. */
const CHEST = 0.09;

type Spot = (of: Soldier | Raider) => { x: number; z: number } | undefined;

const point = new THREE.Vector3();

/** Where on the screen something standing at (x, z) on the map is, in the same pixels as a tap. */
export function onScreen(camera: THREE.Camera, canvas: HTMLElement, x: number, z: number): { x: number; y: number } {
  const box = canvas.getBoundingClientRect();
  point.set(x, CHEST, z).project(camera);
  // behind the eye a point projects back onto the screen: put it out of reach
  if (point.z > 1) return { x: -1e6, y: -1e6 };
  return { x: box.left + ((point.x + 1) / 2) * box.width, y: box.top + ((1 - point.y) / 2) * box.height };
}

export function createBattleMarks(scene: THREE.Scene): { sync(s: GameState, picked: readonly Soldier[], spot: Spot): void } {
  const instanced = (geo: THREE.BufferGeometry, color: string, through = false): THREE.InstancedMesh => {
    // the rings show through walls and roofs: a picked man must not be lost behind a house
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: !through, depthWrite: !through, transparent: through });
    const mesh = new THREE.InstancedMesh(geo, material, CAPACITY);
    if (through) mesh.renderOrder = 10;
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const flat = (inner: number, outer: number): THREE.BufferGeometry => new THREE.RingGeometry(inner, outer, 20).rotateX(-Math.PI / 2);
  const rings = instanced(flat(0.14, 0.21), '#ffffff', true);
  const hunted = instanced(flat(0.2, 0.28), '#e0392b', true);
  const poles = instanced(new THREE.BoxGeometry(0.03, 0.55, 0.03).translate(0, 0.275, 0), '#4a3320');
  const flags = instanced(new THREE.BoxGeometry(0.24, 0.14, 0.012).translate(0.135, 0.47, 0), '#f2c14e');
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number): number => {
    const i = mesh.count;
    if (i < CAPACITY) {
      mesh.setMatrixAt(i, m.makeTranslation(x, y, z));
      mesh.count++;
    }
    return i;
  };

  return {
    sync(s, picked, spot) {
      rings.count = hunted.count = poles.count = flags.count = 0;
      if (s.raiders.length) {
        for (const man of picked) {
          const at = spot(man);
          if (!at) continue;
          const i = put(rings, at.x, 0.03, at.z);
          if (i < CAPACITY) rings.setColorAt(i, tint.setHSL(Math.max(0, Math.min(1, man.hp / SOLDIER_HP)) * 0.33, 0.9, 0.5));
        }
        const prey = new Set<number>();
        for (const t of s.troops)
          for (const man of t.men) {
            if (man.foe !== undefined) prey.add(man.foe);
            if (man.post === undefined) continue;
            const x = (man.post % MAP_SIZE) + 0.5;
            const z = Math.floor(man.post / MAP_SIZE) + 0.5;
            put(poles, x, 0, z);
            put(flags, x, 0, z);
          }
        for (const r of s.raiders) {
          const at = prey.has(r.id) ? spot(r) : undefined;
          if (at) put(hunted, at.x, 0.025, at.z);
        }
      }
      for (const mesh of [rings, hunted, poles, flags]) mesh.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    },
  };
}
