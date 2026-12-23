import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The tile pieces a Norse town draws its own way: timber stakes, a timber gate tower, a plank bridge. */
export const NORSE_PIECES = ['wallPostN', 'wallArmN', 'gateN', 'gateRoofN', 'bridgeN'] as const;
const SWAPPED = new Set(['wallPost', 'wallArm', 'gate', 'bridge']);

/** The name of the piece to draw for a tile piece: a Norse town's own, or the one every town has. */
export const pieceFor = (norse: boolean, name: string): string => (norse && SWAPPED.has(name) ? `${name}N` : name);

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** A stake: a round post with a sharpened top, standing on the ground. */
const stake = (x: number, z: number, h: number, r = 0.05): THREE.BufferGeometry[] => [
  new THREE.CylinderGeometry(r, r * 1.15, h, 6).translate(x, h / 2, z),
  new THREE.ConeGeometry(r, r * 2.6, 6).translate(x, h + r * 1.3, z),
];

/** Pieces point along +x and are turned to suit their neighbours, as the Roman ones are. */
export function norsePieces(): Record<(typeof NORSE_PIECES)[number], THREE.BufferGeometry> {
  // the palisade: a ring of stakes on every tile and a close row of them reaching to each neighbour, bound by a rail
  const post = mergeGeometries([...stake(0, 0, 0.62, 0.08), ...stake(0.11, 0.1, 0.52), ...stake(-0.11, -0.1, 0.56), ...stake(0.1, -0.12, 0.48), ...stake(-0.1, 0.12, 0.5)]);
  const arm = mergeGeometries([0.1, 0.2, 0.3, 0.4, 0.5].flatMap((x, k) => [...stake(x - 0.02, 0.06, 0.5 + (k % 2) * 0.06), ...stake(x - 0.02, -0.06, 0.46 + ((k + 1) % 2) * 0.06)]).concat([box(0.5, 0.05, 0.05, 0.25, 0.3, 0.1), box(0.5, 0.05, 0.05, 0.25, 0.3, -0.1)]));
  // the gatehouse: two timber towers either side of the road, a platform and a lintel between them; the roof is its own piece
  const gate = mergeGeometries([
    box(0.26, 0.74, 0.46, -0.37, 0.37, 0),
    box(0.26, 0.74, 0.46, 0.37, 0.37, 0),
    box(0.9, 0.08, 0.46, 0, 0.7, 0),
    box(0.9, 0.06, 0.06, 0, 0.84, 0.2),
    box(0.9, 0.06, 0.06, 0, 0.84, -0.2),
    ...[-0.4, 0.4].flatMap((x) => [-0.2, 0.2].map((z) => box(0.05, 0.12, 0.05, x, 0.8, z))),
  ]);
  const gateRoof = mergeGeometries([new THREE.ConeGeometry(0.4, 0.22, 4).rotateY(Math.PI / 4).scale(1, 1, 0.9).translate(-0.37, 0.85, 0), new THREE.ConeGeometry(0.4, 0.22, 4).rotateY(Math.PI / 4).scale(1, 1, 0.9).translate(0.37, 0.85, 0)]);
  // the bridge: planks across the water between rails, on timber piles driven into the bed
  const planks = Array.from({ length: 8 }, (_, k) => box(0.11, 0.05, 0.82, -0.44 + k * 0.126, 0, 0));
  const bridge = mergeGeometries([
    ...planks,
    box(1, 0.05, 0.05, 0, 0.18, 0.42),
    box(1, 0.05, 0.05, 0, 0.18, -0.42),
    box(1, 0.06, 0.05, 0, -0.04, 0.34),
    box(1, 0.06, 0.05, 0, -0.04, -0.34),
    ...[-0.4, 0, 0.4].flatMap((x) => [-0.42, 0.42].map((z) => box(0.05, 0.2, 0.05, x, 0.09, z))),
    ...[-0.3, 0.3].flatMap((x) => [-0.34, 0.34].map((z) => new THREE.CylinderGeometry(0.045, 0.05, 0.5, 6).translate(x, -0.25, z))),
  ]);
  return { wallPostN: post, wallArmN: arm, gateN: gate, gateRoofN: gateRoof, bridgeN: bridge };
}
