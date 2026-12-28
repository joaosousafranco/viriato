import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createWalkersView } from '../../src/render/walkersView';
import { APPROACH_SPEED, WALK_SPEED } from '../../src/sim/walkers';
import { coreOf, createLevel, levelById } from '../../src/sim/levels';
import { Walker, idx } from '../../src/sim/types';

vi.mock('../../src/render/models', () => ({ loadModel: async () => new THREE.BoxGeometry(), facing: () => 0 }));
vi.mock('../../src/render/textures', () => ({ applyDetail: (m: unknown) => m }));

/** Where the one figure in the scene was drawn. */
function drawn(scene: THREE.Scene): THREE.Vector3 {
  const m = new THREE.Matrix4();
  const mesh = scene.children.find((c) => c instanceof THREE.InstancedMesh && c.count === 1) as THREE.InstancedMesh;
  mesh.getMatrixAt(0, m);
  return new THREE.Vector3().setFromMatrixPosition(m);
}

describe('newcomers and traders are drawn at the pace they move', () => {
  const core = coreOf(levelById('fjord'));
  const off = { x: core.x - 10, y: core.y + 5 };
  const inside = { x: core.x + 5, y: core.y + 5 };

  for (const role of ['settler', 'homeless', 'caravan', 'envoy'] as const)
    for (const [where, from, pace] of [['on the long road in', off, APPROACH_SPEED], ['on the town land', inside, WALK_SPEED]] as const)
      it(`${role} ${where}`, async () => {
        const s = createLevel('fjord');
        const w = { id: 7, role, x: from.x, y: from.y, path: [idx(from.x, from.y + 1), idx(from.x, from.y + 2)], home: 0, tired: 0 } as unknown as Walker;
        s.walkers = [w];
        s.speed = 1;
        const scene = new THREE.Scene();
        const view = await createWalkersView(scene);
        view.sync(s, 0);
        const before = drawn(scene).z;
        view.sync(s, 0.5);
        expect(drawn(scene).z - before).toBeCloseTo(pace * 0.5, 5);
      });
});
