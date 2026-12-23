import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NORSE_PIECES, norsePieces, pieceFor } from '../src/render/norsePieces';

const box = (g: THREE.BufferGeometry): THREE.Box3 => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('the Norse palisade, gatehouse and bridge', () => {
  const p = norsePieces();
  it('has every piece the Roman set has, in its own timber', () => {
    for (const n of NORSE_PIECES) expect(p[n], n).toBeDefined();
  });
  it('is chosen only by a Norse town: Rome keeps the pieces it has', () => {
    expect(pieceFor(true, 'wallPost')).toBe('wallPostN');
    expect(pieceFor(false, 'wallPost')).toBe('wallPost');
    expect(pieceFor(false, 'bridge')).toBe('bridge');
    expect(pieceFor(true, 'gateDoors')).toBe('gateDoors');
    expect(pieceFor(true, 'pipe')).toBe('pipe');
  });
  it('joins its neighbours: the stakes reach the edge of the tile, as the Roman curtain does', () => {
    expect(box(p.wallArmN).max.x).toBeGreaterThanOrEqual(0.45);
    expect(box(p.wallArmN).min.x).toBeLessThanOrEqual(0.06);
    // the post stays inside its tile
    expect(box(p.wallPostN).max.x).toBeLessThanOrEqual(0.5);
    expect(box(p.wallPostN).min.x).toBeGreaterThanOrEqual(-0.5);
  });
  it('is a tall stake fence: it stands as high as the Roman wall, or higher, and is pointed', () => {
    expect(box(p.wallPostN).max.y).toBeGreaterThanOrEqual(0.62);
    expect(box(p.wallArmN).max.y).toBeGreaterThanOrEqual(0.5);
  });
  it('leaves the road open through the gatehouse, under its timber tower', () => {
    const g = p.gateN;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      // nothing stands in the passage (the road runs along z) below the lintel
      if (Math.abs(pos.getX(i)) < 0.17 && pos.getY(i) < 0.55) throw new Error(`blocked at ${pos.getX(i)},${pos.getY(i)}`);
    }
    expect(box(g).max.y).toBeGreaterThanOrEqual(0.86);
    expect(box(p.gateRoofN).min.y).toBeGreaterThan(0.6);
  });
  it('carries the road over the water on planks, the whole way across the tile', () => {
    const b = box(p.bridgeN);
    expect(b.min.x).toBeLessThanOrEqual(-0.49);
    expect(b.max.x).toBeGreaterThanOrEqual(0.49);
    expect(b.min.y).toBeLessThan(-0.2);
  });
});
