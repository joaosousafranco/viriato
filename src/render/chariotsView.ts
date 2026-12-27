import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GameState } from '../sim/types';
import { Colour } from '../sim/races';
import { chariotsOf } from './chariots';

const CAPACITY = 16;
const TUNICS: Record<Colour, string> = { red: '#b8321f', white: '#efe8d6', blue: '#2f6d9e', green: '#4f8a3a' };
/** The sand of the track, just above the circus's floor. */
const SAND = 0.032;

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wheel = (x: number): THREE.BufferGeometry => new THREE.CylinderGeometry(0.04, 0.04, 0.012, 10).rotateZ(Math.PI / 2).translate(x, 0.04, -0.05);

/** The chariots of a race day: two horses, a light car in the stable's colour and its driver. They face +z. */
export function createChariotsView(scene: THREE.Scene): { sync(s: GameState, alpha: number): void } {
  const team = mergeGeometries([
    ...[-0.04, 0.04].flatMap((x) => [
      box(0.045, 0.055, 0.12, x, 0.085, 0.09),
      box(0.03, 0.07, 0.035, x, 0.13, 0.15),
      box(0.012, 0.06, 0.012, x - 0.012, 0.03, 0.05),
      box(0.012, 0.06, 0.012, x + 0.012, 0.03, 0.135),
    ]),
    box(0.008, 0.008, 0.14, 0, 0.06, 0.02),
    wheel(-0.06),
    wheel(0.06),
  ]);
  const car = mergeGeometries([box(0.1, 0.06, 0.06, 0, 0.075, -0.05), box(0.04, 0.08, 0.035, 0, 0.14, -0.055), box(0.03, 0.03, 0.03, 0, 0.2, -0.055)]);
  const horses = new THREE.InstancedMesh(team, new THREE.MeshLambertMaterial({ color: '#5a3b26' }), CAPACITY);
  const cars = new THREE.InstancedMesh(car, new THREE.MeshLambertMaterial(), CAPACITY);
  for (const mesh of [horses, cars]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1.15, 1.15, 1.15);
  const tint = new THREE.Color();
  return {
    sync(s, alpha) {
      const on = chariotsOf(s, s.speed ? alpha : 0).slice(0, CAPACITY);
      on.forEach((c, i) => {
        q.setFromAxisAngle(up, c.angle);
        m.compose(p.set(c.x, SAND, c.z), q, one);
        horses.setMatrixAt(i, m);
        cars.setMatrixAt(i, m);
        cars.setColorAt(i, tint.set(TUNICS[c.colour]));
      });
      for (const mesh of [horses, cars]) {
        mesh.count = on.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
    },
  };
}
