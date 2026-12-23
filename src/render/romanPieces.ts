import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYER, setDetail } from './textures';

/** The tile pieces of a Roman-kin town: the wall, the gate, the bridge, whole, cracked (1) and broken (2). */
export const ROMAN_PIECES = ['wallPost', 'wallArm', 'wallPost1', 'wallPost2', 'wallArm1', 'wallArm2', 'gate', 'gate1', 'gate2', 'gateDoors', 'gateDoors1', 'gateDoors2', 'bridge'] as const;

/** Courses of masonry up the wall: the block scale of the stone texture. */
const BLOCK = 3;

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const stone = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(parts);
  setDetail(g, LAYER.stone, BLOCK);
  return g;
};
const timber = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(parts);
  setDetail(g, LAYER.timber, 6);
  return g;
};

/** Pieces point along +x and are turned to suit their neighbours. Sizes and joins are fixed: only the look changes. */
export function romanPieces(): Record<(typeof ROMAN_PIECES)[number], THREE.BufferGeometry> {
  const merlons = [-0.15, 0.15].flatMap((a) => [-0.15, 0.15].map((b) => box(0.12, 0.09, 0.12, a, 0.665, b)));
  const merlonAt = (a: number, b: number): THREE.BufferGeometry => box(0.12, 0.09, 0.12, a, 0.665, b);
  const gateMerlons = [-0.44, -0.28, 0.28, 0.44].flatMap((a) => [-0.17, 0.17].map((b) => ({ a, b })));
  const towers = [box(0.3, 0.86, 0.5, -0.36, 0.43, 0), box(0.3, 0.86, 0.5, 0.36, 0.43, 0), box(0.5, 0.3, 0.42, 0, 0.66, 0)];
  return {
    // a pier with a wider plinth at its foot and a coping course under the merlons
    wallPost: stone([box(0.46, 0.62, 0.46, 0, 0.31, 0), box(0.5, 0.07, 0.5, 0, 0.035, 0), box(0.5, 0.04, 0.5, 0, 0.64, 0), ...merlons]),
    // the curtain: plinth at the foot, coping under the parapet
    wallArm: stone([box(0.5, 0.52, 0.3, 0.25, 0.26, 0), box(0.5, 0.06, 0.34, 0.25, 0.03, 0), box(0.5, 0.04, 0.34, 0.25, 0.54, 0), box(0.5, 0.08, 0.06, 0.25, 0.56, 0.12), box(0.5, 0.08, 0.06, 0.25, 0.56, -0.12)]),
    gate: stone([...towers, ...gateMerlons.map((m) => box(0.1, 0.09, 0.12, m.a, 0.905, m.b))]),
    gateDoors: timber([box(0.03, 0.46, 0.2, -0.19, 0.24, 0.3), box(0.03, 0.46, 0.2, 0.19, 0.24, 0.3)]),
    wallPost1: stone([box(0.2, 0.62, 0.46, -0.13, 0.31, 0), box(0.2, 0.5, 0.46, 0.13, 0.25, 0), box(0.06, 0.34, 0.46, 0, 0.17, 0), merlonAt(-0.15, -0.15), merlonAt(-0.15, 0.15)]),
    wallPost2: stone([box(0.46, 0.34, 0.46, 0, 0.17, 0).rotateZ(0.14), box(0.14, 0.07, 0.12, 0.2, 0.035, 0.18), box(0.1, 0.06, 0.1, -0.2, 0.03, 0.2), box(0.12, 0.05, 0.14, 0.16, 0.025, -0.22), box(0.08, 0.05, 0.08, -0.22, 0.025, -0.16)]),
    wallArm1: stone([box(0.18, 0.52, 0.3, 0.09, 0.26, 0), box(0.1, 0.26, 0.3, 0.25, 0.13, 0), box(0.16, 0.5, 0.3, 0.42, 0.25, 0), box(0.18, 0.08, 0.06, 0.09, 0.56, 0.12), box(0.16, 0.08, 0.06, 0.42, 0.56, -0.12)]),
    // broken: the curtain is a low run of rubble, and a gate's doors lie as a barrier of planks, so a tile the raiders have not yet brought down still reads as shut
    wallArm2: stone([box(0.2, 0.14, 0.3, 0.1, 0.07, 0), box(0.12, 0.08, 0.28, 0.27, 0.04, 0.02), box(0.16, 0.11, 0.3, 0.42, 0.055, -0.02), box(0.1, 0.05, 0.1, 0.2, 0.025, 0.2)]),
    gateDoors2: timber([box(0.46, 0.05, 0.1, 0, 0.12, 0.28).rotateZ(0.12), box(0.4, 0.05, 0.1, 0, 0.04, 0.2).rotateZ(-0.05), box(0.1, 0.05, 0.38, 0.1, 0.03, 0.3)]),
    gate1: stone([...towers, ...gateMerlons.filter((m) => !(m.a === 0.28 && m.b === 0.17) && !(m.a === -0.44)).map((m) => box(0.1, 0.09, 0.12, m.a, 0.905, m.b))]),
    gateDoors1: timber([box(0.03, 0.46, 0.2, -0.19, 0.24, 0.3).rotateY(0.5), box(0.03, 0.4, 0.2, 0.19, 0.2, 0.3).rotateZ(0.3)]),
    gate2: stone([box(0.3, 0.38, 0.5, -0.36, 0.19, 0), box(0.3, 0.7, 0.5, 0.36, 0.35, 0).rotateZ(-0.06), box(0.14, 0.07, 0.12, -0.1, 0.035, 0.2), box(0.1, 0.06, 0.1, 0.1, 0.03, -0.2)]),
    // bridge: deck sides and parapets along the way, a pier down into the water
    bridge: stone([box(1, 0.1, 0.07, 0, 0.03, 0.47), box(1, 0.1, 0.07, 0, 0.03, -0.47), box(1, 0.06, 0.94, 0, -0.045, 0), box(0.24, 0.6, 0.7, 0, -0.36, 0)]),
  };
}
