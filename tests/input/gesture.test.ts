import { describe, expect, it } from 'vitest';
import { Gesture, createGestures, lineTiles, rectTiles } from '../../src/input/pointer';

function setup() {
  const out: Gesture[] = [];
  let now = 0;
  const g = createGestures((e) => out.push(e));
  return { out, g, tick: (ms: number) => (now += ms) };
}

describe('gestures', () => {
  it('reports a short, still press as a tap', () => {
    const { out, g, tick } = setup();
    g.down(1, 100, 100, 0, 'touch');
    g.move(1, 104, 103);
    tick(120);
    g.up(1);
    expect(out).toEqual([{ type: 'tap', x: 104, y: 103, button: 0, pointerType: 'touch' }]);
  });
  it('still taps after a slow, careful press', () => {
    const { out, g, tick } = setup();
    g.down(1, 100, 100, 0, 'touch');
    tick(900);
    g.up(1);
    expect(out.map((e) => e.type)).toEqual(['tap']);
  });
  it('reports movement past 8 px as a drag that ends on release', () => {
    const { out, g } = setup();
    g.down(1, 100, 100, 0, 'mouse');
    g.move(1, 120, 100);
    g.move(1, 125, 110);
    g.up(1);
    expect(out.map((e) => e.type)).toEqual(['dragStart', 'drag', 'drag', 'dragEnd']);
    expect(out[0]).toMatchObject({ x: 100, y: 100, button: 0, pointerType: 'mouse' });
    expect(out[1]).toMatchObject({ x: 120, y: 100, dx: 20, dy: 0 });
    expect(out[2]).toMatchObject({ dx: 5, dy: 10 });
  });
  it('turns a drag into a pinch when a second finger lands', () => {
    const { out, g } = setup();
    g.down(1, 100, 100, 0, 'touch');
    g.move(1, 100, 130);
    g.down(2, 200, 130, 0, 'touch');
    out.length = 0;
    g.move(2, 300, 130); // distance 100 -> 200
    expect(out[0]).toMatchObject({ type: 'pinch', cx: 200, cy: 130, dx: 50, dy: 0 });
    expect((out[0] as { scale: number }).scale).toBeCloseTo(2, 5);
    expect((out[0] as { rotation: number }).rotation).toBeCloseTo(0, 5);
    g.move(2, 100, 330); // straight below finger 1: quarter turn
    expect((out[1] as { rotation: number }).rotation).toBeCloseTo(Math.PI / 2, 5);
    expect((out[1] as { scale: number }).scale).toBeCloseTo(1, 5);
  });
  it('ends the drag before pinching and never taps afterwards', () => {
    const { out, g } = setup();
    g.down(1, 100, 100, 0, 'touch');
    g.move(1, 100, 130);
    g.down(2, 200, 130, 0, 'touch');
    expect(out.map((e) => e.type)).toEqual(['dragStart', 'drag', 'dragEnd']);
    g.up(2);
    g.up(1);
    expect(out.filter((e) => e.type === 'tap')).toEqual([]);
  });
  it('leaves no stuck pointers after a cancel', () => {
    const { out, g } = setup();
    g.down(1, 10, 10, 0, 'touch');
    g.down(2, 50, 10, 0, 'touch');
    g.cancel(1);
    g.cancel(2);
    out.length = 0;
    g.down(3, 30, 30, 0, 'touch');
    g.up(3);
    expect(out.map((e) => e.type)).toEqual(['tap']);
  });
});

describe('tile shapes', () => {
  it('draws an L-shaped, 4-connected line', () => {
    const line = lineTiles({ x: 0, y: 0 }, { x: 3, y: 2 });
    expect(line.length).toBe(6);
    expect(line[0]).toEqual({ x: 0, y: 0 });
    expect(line[5]).toEqual({ x: 3, y: 2 });
    for (let i = 1; i < line.length; i++)
      expect(Math.abs(line[i].x - line[i - 1].x) + Math.abs(line[i].y - line[i - 1].y)).toBe(1);
    expect(lineTiles({ x: 4, y: 4 }, { x: 4, y: 4 })).toEqual([{ x: 4, y: 4 }]);
  });
  it('fills a rectangle regardless of corner order', () => {
    const a = rectTiles({ x: 1, y: 1 }, { x: 3, y: 2 });
    const b = rectTiles({ x: 3, y: 2 }, { x: 1, y: 1 });
    expect(a.length).toBe(6);
    expect(b).toEqual(a);
  });
});
