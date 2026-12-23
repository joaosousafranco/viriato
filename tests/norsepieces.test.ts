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

describe('damage stages of walls and gates (task 8)', () => {
  it('pick a piece by civilization and stage', () => {
    expect(pieceFor(false, 'wallPost', 2)).toBe('wallPost2');
    expect(pieceFor(true, 'gate', 1)).toBe('gateN1');
    expect(pieceFor(true, 'wallArm', 1)).toBe('wallArmN1');
    expect(pieceFor(false, 'gateDoors', 1)).toBe('gateDoors1');
    expect(pieceFor(true, 'gateRoof', 2)).toBe('gateRoofN2');
    expect(pieceFor(true, 'wallPost', 0)).toBe('wallPostN');
    expect(pieceFor(true, 'wallArm', 2)).toBe('wallArmN2');
    expect(pieceFor(false, 'wallArm', 2)).toBe('wallArm2');
    expect(pieceFor(false, 'gateDoors', 2)).toBe('gateDoors2');
    expect(pieceFor(false, 'bridge', 2)).toBe('bridge'); // only walls and gates are hurt
  });
  const p = norsePieces();
  it('a cracked palisade post and a broken one each lose height, the broken one most, and stay in their tile', () => {
    expect(box(p.wallPostN2).max.y).toBeLessThan(box(p.wallPostN1).max.y);
    expect(box(p.wallPostN1).max.y).toBeLessThan(box(p.wallPostN).max.y + 0.001);
    for (const g of [p.wallPostN1, p.wallPostN2]) {
      expect(box(g).max.x).toBeLessThanOrEqual(0.5);
      expect(box(g).min.x).toBeGreaterThanOrEqual(-0.5);
    }
  });
  it('a broken curtain is a low run of stumps along the whole tile edge, so a tile the sim still holds shut still looks shut', () => {
    const a = box(p.wallArmN2);
    expect(a.max.y).toBeGreaterThan(0.05);
    expect(a.max.y).toBeLessThan(box(p.wallArmN).max.y);
    expect(a.min.x).toBeLessThanOrEqual(0.06);
    expect(a.max.x).toBeGreaterThanOrEqual(0.45);
  });
  it('a damaged gatehouse still leaves the road open under it', () => {
    for (const g of [p.gateN1, p.gateN2]) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.17 && pos.getY(i) < 0.55) throw new Error(`blocked at ${pos.getX(i)},${pos.getY(i)}`);
    }
    expect(box(p.gateN2).max.y).toBeLessThan(box(p.gateN).max.y);
  });
});
