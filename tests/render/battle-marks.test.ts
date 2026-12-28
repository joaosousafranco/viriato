import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBattleMarks } from '../../src/render/battleMarks';
import { spawnRaid } from '../../src/sim/defence';
import { muster } from '../../src/sim/troops';
import { Raider, Soldier } from '../../src/sim/types';
import { beside, settled, town } from '../sim/helpers';

function war(forts: number) {
  const s = town();
  settled(s, 8, 14);
  for (let i = 0; i < forts; i++) {
    const fort = beside(s, 'fort', 8 + i * 4);
    fort.staffed = true;
    fort.workers = 10;
    fort.goods.arms = 8;
  }
  muster(s);
  spawnRaid(s, 3);
  return s;
}
const spot = (of: Soldier | Raider) => ({ x: of.x, z: of.y });
const counts = (scene: THREE.Scene) => scene.children.map((c) => (c as THREE.InstancedMesh).count);

describe('battle marks', () => {
  it('rings every picked man, however many forts', () => {
    const s = war(1);
    // as many as six full cohorts
    const picked = Array.from({ length: 72 }, () => ({ ...s.troops[0].men[0] }));
    const scene = new THREE.Scene();
    createBattleMarks(scene).sync(s, picked, spot);
    expect(counts(scene)).toContain(picked.length);
  });

  it('rings every living raider, picked men or not, and nothing once they are gone', () => {
    const s = war(1);
    const scene = new THREE.Scene();
    const marks = createBattleMarks(scene);
    s.raiders[2].hp = 0;
    marks.sync(s, [], spot);
    expect(counts(scene).filter((n) => n)).toEqual([2]);
    s.raiders = [];
    marks.sync(s, [], spot);
    expect(counts(scene).filter((n) => n)).toEqual([]);
  });
});
