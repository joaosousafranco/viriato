import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAYER } from '../src/render/textures';
import { ROMAN_PIECES, romanPieces } from '../src/render/romanPieces';

const bounds = (g: THREE.BufferGeometry): THREE.Box3 => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
const DOORS = ['gateDoors', 'gateDoors1', 'gateDoors2'];

describe('the Roman wall, gate and bridge pieces', () => {
  const p = romanPieces();
  it('has every piece, each with a detail layer and a flat normal for the texture shader', () => {
    for (const n of ROMAN_PIECES) {
      expect(p[n], n).toBeDefined();
      expect(p[n].attributes.detail, n).toBeDefined();
      expect(p[n].attributes.fnormal, n).toBeDefined();
    }
  });
  it('is stone on every vertex of a stone piece and timber on every door', () => {
    for (const n of ROMAN_PIECES) {
      const d = p[n].attributes.detail;
      for (let i = 0; i < d.count; i++) expect(d.getX(i), n).toBe(DOORS.includes(n) ? LAYER.timber : LAYER.stone);
    }
  });
  it('still joins its neighbours at the edge of the tile', () => {
    expect(bounds(p.wallArm).max.x).toBeGreaterThanOrEqual(0.5);
    expect(bounds(p.wallArm).min.x).toBeLessThanOrEqual(0.06);
    expect(bounds(p.wallPost).max.x).toBeLessThanOrEqual(0.5);
    expect(bounds(p.wallPost).min.x).toBeGreaterThanOrEqual(-0.5);
    expect(bounds(p.wallPost).max.z).toBeLessThanOrEqual(0.5);
    expect(bounds(p.wallArm).max.z).toBeLessThanOrEqual(0.5);
  });
  it('keeps the heights it had', () => {
    expect(bounds(p.wallPost).max.y).toBeCloseTo(0.71, 3);
    expect(bounds(p.wallArm).max.y).toBeCloseTo(0.6, 3);
    expect(bounds(p.gate).max.y).toBeCloseTo(0.95, 3);
  });
  it('leaves the road open through the gate, under the arch', () => {
    const pos = p.gate.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) < 0.17 && pos.getY(i) < 0.5) throw new Error(`blocked at ${pos.getX(i)},${pos.getY(i)}`);
    }
  });
  it('keeps broken stages lower than whole ones', () => {
    expect(bounds(p.wallArm2).max.y).toBeLessThan(bounds(p.wallArm).max.y);
    expect(bounds(p.wallPost2).max.y).toBeLessThan(bounds(p.wallPost).max.y);
  });
  it('keeps every piece inside its tile and sitting on the ground, so nothing pokes into a neighbour', () => {
    for (const n of ROMAN_PIECES) {
      const b = bounds(p[n]);
      expect(b.min.z, n).toBeGreaterThanOrEqual(-0.51);
      expect(b.max.z, n).toBeLessThanOrEqual(0.51);
      expect(b.min.x, n).toBeGreaterThanOrEqual(-0.56); // gate towers always reached 0.01 past the edge, and the fallen tower leans 0.05 past it
      expect(b.max.x, n).toBeLessThanOrEqual(0.56);
      if (n !== 'bridge') expect(b.min.y, n).toBeGreaterThanOrEqual(-0.05);
    }
  });
  it('gives every vertex a detail value and a flat normal, with no empty pieces', () => {
    for (const n of ROMAN_PIECES) {
      const a = p[n].attributes;
      expect(a.position.count, n).toBeGreaterThan(0);
      expect(a.detail.count, n).toBe(a.position.count);
      expect(a.fnormal.count, n).toBe(a.position.count);
    }
  });
  it('builds the same shapes every time', () => {
    const q = romanPieces();
    for (const n of ROMAN_PIECES) expect(Array.from(q[n].attributes.position.array), n).toEqual(Array.from(p[n].attributes.position.array));
  });
});
