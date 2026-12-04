import { Kind } from '../sim/types';

export type Tool = Kind | 'clear' | 'demolish' | null;

export type Gesture =
  | { type: 'tap'; x: number; y: number; button: number; pointerType: string }
  | { type: 'dragStart'; x: number; y: number; button: number; pointerType: string }
  | { type: 'drag'; x: number; y: number; dx: number; dy: number; button: number; pointerType: string }
  | { type: 'dragEnd' }
  | { type: 'pinch'; scale: number; rotation: number; cx: number; cy: number; dx: number; dy: number };

export const TAP_SLOP = 8;
export const TAP_MS = 300;

interface Pointer {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startT: number;
  button: number;
  pointerType: string;
}

export interface Gestures {
  down(id: number, x: number, y: number, button: number, pointerType: string): void;
  move(id: number, x: number, y: number): void;
  up(id: number): void;
  cancel(id: number): void;
}

/** Turns raw pointer events into taps, drags and two-finger pinches. No DOM needed. */
export function createGestures(onGesture: (g: Gesture) => void, now: () => number = () => performance.now()): Gestures {
  const pointers = new Map<number, Pointer>();
  let dragging = false;
  let multi = false; // a second finger touched down during this gesture
  let pinch: { dist: number; angle: number; cx: number; cy: number } | null = null;

  function pinchState(): { dist: number; angle: number; cx: number; cy: number } {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, angle: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  function release(id: number, tap: boolean): void {
    const p = pointers.get(id);
    if (!p) return;
    pointers.delete(id);
    if (dragging) {
      dragging = false;
      onGesture({ type: 'dragEnd' });
    } else if (tap && !multi && now() - p.startT <= TAP_MS) {
      onGesture({ type: 'tap', x: p.x, y: p.y, button: p.button, pointerType: p.pointerType });
    }
    pinch = pointers.size >= 2 ? pinchState() : null;
    for (const rest of pointers.values()) {
      rest.startX = rest.x;
      rest.startY = rest.y;
    }
    if (pointers.size === 0) multi = false;
  }

  return {
    down(id, x, y, button, pointerType) {
      pointers.set(id, { x, y, startX: x, startY: y, startT: now(), button, pointerType });
      if (pointers.size >= 2) {
        multi = true;
        if (dragging) {
          dragging = false;
          onGesture({ type: 'dragEnd' });
        }
        pinch = pinchState();
      }
    },
    move(id, x, y) {
      const p = pointers.get(id);
      if (!p) return;
      const dx = x - p.x;
      const dy = y - p.y;
      p.x = x;
      p.y = y;
      if (pointers.size >= 2) {
        if (!pinch) return;
        const next = pinchState();
        let rotation = next.angle - pinch.angle;
        if (rotation > Math.PI) rotation -= 2 * Math.PI;
        if (rotation < -Math.PI) rotation += 2 * Math.PI;
        onGesture({ type: 'pinch', scale: next.dist / pinch.dist, rotation, cx: next.cx, cy: next.cy, dx: next.cx - pinch.cx, dy: next.cy - pinch.cy });
        pinch = next;
        return;
      }
      if (!dragging) {
        if (Math.hypot(x - p.startX, y - p.startY) <= TAP_SLOP) return;
        dragging = true;
        onGesture({ type: 'dragStart', x: p.startX, y: p.startY, button: p.button, pointerType: p.pointerType });
        onGesture({ type: 'drag', x, y, dx: x - p.startX, dy: y - p.startY, button: p.button, pointerType: p.pointerType });
        return;
      }
      onGesture({ type: 'drag', x, y, dx, dy, button: p.button, pointerType: p.pointerType });
    },
    up(id) {
      release(id, true);
    },
    cancel(id) {
      release(id, false);
    },
  };
}

/** L-shaped, 4-connected run of tiles: along x first, then along y. */
export function lineTiles(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number }[] {
  const out = [{ x: a.x, y: a.y }];
  let { x, y } = a;
  while (x !== b.x) {
    x += Math.sign(b.x - x);
    out.push({ x, y });
  }
  while (y !== b.y) {
    y += Math.sign(b.y - y);
    out.push({ x, y });
  }
  return out;
}

export function rectTiles(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) out.push({ x, y });
  return out;
}

/** Wire a canvas's pointer events into a gesture recogniser. */
export function attachPointer(
  canvas: HTMLElement,
  gestures: Gestures,
  onHover: (x: number, y: number) => void,
  onWheel: (delta: number, x: number, y: number) => void,
): void {
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    gestures.down(e.pointerId, e.clientX, e.clientY, e.button, e.pointerType);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && e.buttons === 0) onHover(e.clientX, e.clientY);
    else gestures.move(e.pointerId, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', (e) => gestures.up(e.pointerId));
  canvas.addEventListener('pointercancel', (e) => gestures.cancel(e.pointerId));
  canvas.addEventListener('lostpointercapture', (e) => gestures.cancel(e.pointerId));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      onWheel(e.deltaY, e.clientX, e.clientY);
    },
    { passive: false },
  );
}
