import { beforeEach, describe, expect, it, vi } from 'vitest';
import { figureUrls } from '../../src/render/interiors';
import { Kit, M } from '../../src/render/interior/kit';
import { buildRoom } from '../../src/render/interior/rooms';
import { civById, CivId } from '../../src/sim/civs';
import { Building, KINDS, Kind } from '../../src/sim/types';
import { interiorOf } from '../../src/ui/enter';
import { LAYER } from '../../src/render/textures';

const roman = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('../../src/render/interior/props', async (original) => {
  const real = await original<typeof import('../../src/render/interior/props')>();
  return {
    ...real,
    pediment: (...a: Parameters<typeof real.pediment>) => (roman.calls.push('pediment'), real.pediment(...a)),
    cypress: (...a: Parameters<typeof real.cypress>) => (roman.calls.push('cypress'), real.cypress(...a)),
    statue: (...a: Parameters<typeof real.statue>) => (roman.calls.push('statue'), real.statue(...a)),
  };
});

const PAINTED = [M.plaster, M.plasterWarm, M.plasterRed, M.plasterOchre, M.plasterDark, M.plasterBlue].map((s) => s.c);
let surfaces: { c: unknown; l: number }[] = [];

beforeEach(() => {
  roman.calls.length = 0;
  surfaces = [];
  vi.restoreAllMocks();
  const proto = Kit.prototype as unknown as { tri: (...a: unknown[]) => void };
  const tri = proto.tri;
  vi.spyOn(proto, 'tri').mockImplementation(function (this: Kit, ...a: unknown[]) {
    surfaces.push(a[7] as { c: unknown; l: number });
    tri.apply(this, a);
  });
});

const building = (kind: Kind, level = 1): Building => ({ id: 7, kind, x: 0, y: 0, level, pop: 24, workers: 10, food: 400 }) as unknown as Building;

function room(kind: Kind, civ: CivId = 'norse', level = 1): Kit {
  const k = new Kit();
  buildRoom(k, interiorOf(kind), { b: building(kind, level), pop: 300, coarse: false, civ });
  return k;
}

const enterableKinds = civById('norse').kinds.filter((k) => k === 'house' || (KINDS[k]?.workers ?? 0) > 0);
const cases: [Kind, number][] = [
  ...enterableKinds.filter((k) => k !== 'house').map((k): [Kind, number] => [k, 1]),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((l): [Kind, number] => ['house', l]),
];

/** Share of the room's floor that can be walked to from the door. */
function reach(k: Kit): number {
  const step = 0.25;
  const { w, d } = k.size!;
  const seen = new Set<string>();
  const todo: [number, number][] = [[Math.round(k.start.x / step), Math.round(k.start.z / step)]];
  while (todo.length) {
    const [i, j] = todo.pop()!;
    const key = `${i},${j}`;
    if (seen.has(key) || Math.abs(i * step) > w / 2 || Math.abs(j * step) > d / 2 || k.floorAt(i * step, j * step) === null) continue;
    seen.add(key);
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return (seen.size * step * step) / (w * d);
}

describe('a Norse town’s rooms', () => {
  it.each(cases)('%s (level %i) is built the Norse way and can be walked', (kind, level) => {
    const column = vi.spyOn(Kit.prototype, 'column');
    const mosaic = vi.spyOn(Kit.prototype, 'mosaic');
    const inst = vi.spyOn(Kit.prototype, 'inst');
    const k = room(kind, 'norse', level);

    expect(column).not.toHaveBeenCalled();
    expect(mosaic).not.toHaveBeenCalled();
    expect(inst.mock.calls.map((c) => c[0]).filter((n) => ['amphora', 'dolium', 'scroll', 'tablet'].includes(n))).toEqual([]);
    expect(roman.calls).toEqual([]);
    expect(surfaces.length).toBeGreaterThan(0);
    expect(surfaces.filter((s) => s.l === LAYER.marble || s.l === LAYER.roof || PAINTED.includes(s.c as string))).toEqual([]);

    expect(k.floorAt(k.start.x, k.start.z)).not.toBeNull();
    expect(reach(k)).toBeGreaterThanOrEqual(0.4);

    const dressed = figureUrls('models/norse');
    for (const f of k.figs) expect(dressed).toContain(`models/norse/walker_${f.role}.glb`);
  });

  it('has people in it', () => {
    for (const [kind, level] of cases) expect(room(kind, 'norse', level).figs.length, `${kind} ${level}`).toBeGreaterThan(0);
  });

  it('has no pool in the bath-house or the home', () => {
    expect(room('baths').waters).toEqual([]);
    for (let l = 1; l <= 8; l++) expect(room('house', 'norse', l).waters).toEqual([]);
  });

  it('grows the home from a pit house to a longhouse to a hall', () => {
    const size = (l: number): number => {
      const k = room('house', 'norse', l);
      return k.size!.w * k.size!.d;
    };
    expect(size(3)).toBeGreaterThan(size(2));
    expect(size(6)).toBeGreaterThan(size(5));
  });
});

describe('a Roman town’s rooms are as they were', () => {
  it('has columns in a house of level 7 and a mosaic at level 5', () => {
    const column = vi.spyOn(Kit.prototype, 'column');
    room('house', 'rome', 7);
    expect(column).toHaveBeenCalled();
    const mosaic = vi.spyOn(Kit.prototype, 'mosaic');
    room('house', 'rome', 5);
    expect(mosaic).toHaveBeenCalled();
  });
});
