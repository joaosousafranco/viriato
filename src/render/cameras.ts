import * as THREE from 'three';
import { byId } from '../sim/build';
import { INWARD, coreOf, entryAt, levelById } from '../sim/levels';
import { CORE_SIZE, GameState, MAP_SIZE, ROAD, T, idx, inMap } from '../sim/types';

export type CamMode = 'classic' | 'free' | 'street';

const DEG = Math.PI / 180;
export const CLASSIC_PITCH = 35 * DEG;
export const MIN_PITCH = 6 * DEG;
export const MAX_PITCH = 86 * DEG;
export const MIN_DISTANCE = 2.2;
export const MAX_DISTANCE = MAP_SIZE * 1.5;
export const EYE_HEIGHT = 0.155;
export const WALK_SPEED = 0.4; // tiles per second
const BODY = 0.07;

export interface Rig {
  readonly mode: CamMode;
  readonly camera: THREE.Camera;
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  /** Look-at point (classic, free) or the walker's position (street). */
  readonly target: THREE.Vector3;
  setMode(m: CamMode, s: GameState): void;
  pan(dxPx: number, dyPx: number): void;
  zoom(factor: number): void;
  /** Bring a map position to the middle of the view (not in the street view, where the walker stays put). */
  centre(x: number, z: number): void;
  rotate(rad: number): void;
  tilt(rad: number): void;
  snap(): void;
  /** Back to the opening view, looking at `at` (the Valley's by default), for a town just opened. */
  reset(at?: { x: number; z: number }): void;
  look(dxPx: number, dyPx: number): void;
  move(forward: number, strafe: number, dt: number, s: GameState): void;
  update(dt: number): void;
  resize(w: number, h: number): void;
  /** World radius the view roughly covers, for shadow fitting. */
  radius(): number;
}

const CAM_ORDER: CamMode[] = ['free', 'classic', 'street'];

/** The view the camera button switches to. */
export function nextCamera(m: CamMode): CamMode {
  return CAM_ORDER[(CAM_ORDER.indexOf(m) + 1) % CAM_ORDER.length];
}

/** Where the street view's exit leads: on round the cycle, so no view is ever out of reach. */
export function leaveStreet(): CamMode {
  return nextCamera('street');
}

/** How far in from where the road reaches the level's own land a town is first looked at. */
const LOOK_IN = 14;

/** Where a town just opened is looked at: on its own land, which the road may only reach after a long way from the edge. */
export function openingView(s: GameState): { x: number; z: number } {
  const core = coreOf(levelById(s.level));
  const { x, y } = s.entry;
  const { side } = entryAt(levelById(s.level));
  const [dx, dy] = INWARD[side];
  // along the edge the road keeps its line, kept well clear of the core's corners; inwards it is measured from the core's side
  const along = (v: number, from: number): number => Math.min(Math.max(v - from, LOOK_IN), CORE_SIZE - LOOK_IN) + from;
  if (dx) return { x: core.x + (dx > 0 ? LOOK_IN : CORE_SIZE - LOOK_IN), z: along(y, core.y) };
  return { x: along(x, core.x), z: core.y + (dy > 0 ? LOOK_IN : CORE_SIZE - LOOK_IN) };
}

export function clampTarget(x: number, z: number): { x: number; z: number } {
  return { x: Math.min(Math.max(x, 0), MAP_SIZE), z: Math.min(Math.max(z, 0), MAP_SIZE) };
}

/** Can a street-view walker stand at this world position? */
export function streetCanStand(s: GameState, x: number, z: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(z);
  if (!inMap(tx, ty)) return false;
  const i = idx(tx, ty);
  const t = s.tiles[i];
  if (t !== T.grass && t !== T.fertile) return false;
  const o = s.occ[i];
  if (o === 0 || o === ROAD) return !s.rubble.includes(i);
  const b = byId(s, o);
  return !!b && b.kind === 'house' && b.level === 0;
}

function canStandBody(s: GameState, x: number, z: number): boolean {
  return (
    streetCanStand(s, x - BODY, z - BODY) &&
    streetCanStand(s, x + BODY, z - BODY) &&
    streetCanStand(s, x - BODY, z + BODY) &&
    streetCanStand(s, x + BODY, z + BODY)
  );
}

export function createRig(): Rig {
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  const persp = new THREE.PerspectiveCamera(45, 1, 0.15, 600);
  const street = new THREE.PerspectiveCamera(70, 1, 0.03, 400);
  let mode: CamMode = 'free';
  let aspect = 1;
  let viewH = 800;
  const target = new THREE.Vector3(14, 0, 30);
  const walker = new THREE.Vector3(3.5, 0, 30.5);
  let yaw = 45 * DEG;
  let yawGoal: number | null = null;
  let pitch = 36 * DEG;
  let freePitch = pitch;
  let distance = 17;
  let distanceGoal = 17;
  let lookYaw = 0;
  let lookPitch = 0;
  const dir = new THREE.Vector3();

  function apply(): void {
    if (mode === 'street') {
      street.aspect = aspect;
      street.updateProjectionMatrix();
      street.position.set(walker.x, EYE_HEIGHT, walker.z);
      dir.set(Math.sin(lookYaw) * Math.cos(lookPitch), Math.sin(lookPitch), Math.cos(lookYaw) * Math.cos(lookPitch));
      street.lookAt(street.position.clone().add(dir));
      return;
    }
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    if (mode === 'classic') {
      const half = distance * 0.42;
      ortho.left = -half * aspect;
      ortho.right = half * aspect;
      ortho.top = half;
      ortho.bottom = -half;
      ortho.updateProjectionMatrix();
      ortho.position.copy(target).addScaledVector(dir, 200);
      ortho.lookAt(target);
    } else {
      persp.aspect = aspect;
      persp.updateProjectionMatrix();
      persp.position.copy(target).addScaledVector(dir, distance);
      persp.lookAt(target);
    }
  }

  /** World units covered by one screen pixel at the target. */
  function unitsPerPixel(): number {
    const h = mode === 'classic' ? distance * 0.84 : 2 * distance * Math.tan((persp.fov * DEG) / 2);
    return h / viewH;
  }

  const rig: Rig = {
    get mode() {
      return mode;
    },
    get camera() {
      return mode === 'classic' ? ortho : mode === 'free' ? persp : street;
    },
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    get distance() {
      return distance;
    },
    get target() {
      return mode === 'street' ? walker : target;
    },
    setMode(m, s) {
      if (m === mode) return;
      if (m === 'street') {
        // Start on the standable tile nearest to what the camera was looking at, roads first.
        let best = -1;
        let bestD = Infinity;
        for (let i = 0; i < s.occ.length; i++) {
          const x = (i % MAP_SIZE) + 0.5;
          const z = Math.floor(i / MAP_SIZE) + 0.5;
          if (!streetCanStand(s, x, z)) continue;
          const d = Math.hypot(x - target.x, z - target.z) + (s.occ[i] === ROAD ? 0 : 6);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        if (best < 0) return;
        walker.set((best % MAP_SIZE) + 0.5, 0, Math.floor(best / MAP_SIZE) + 0.5);
        lookYaw = yaw + Math.PI;
        lookPitch = 0;
      } else {
        if (mode === 'street') {
          target.set(walker.x, 0, walker.z);
          yaw = lookYaw + Math.PI;
        }
        if (m === 'classic') {
          pitch = CLASSIC_PITCH;
          yawGoal = null;
          mode = m;
          rig.snap();
        } else pitch = freePitch;
      }
      mode = m;
      apply();
    },
    pan(dxPx, dyPx) {
      if (mode === 'street') return;
      const u = unitsPerPixel();
      const right = dxPx * u;
      const forward = (dyPx * u) / Math.max(Math.sin(pitch), 0.3);
      const nx = target.x - Math.cos(yaw) * right - Math.sin(yaw) * forward;
      const nz = target.z + Math.sin(yaw) * right - Math.cos(yaw) * forward;
      const c = clampTarget(nx, nz);
      target.set(c.x, 0, c.z);
    },
    centre(x, z) {
      if (mode === 'street') return;
      const c = clampTarget(x, z);
      target.set(c.x, 0, c.z);
    },
    zoom(factor) {
      if (mode === 'street') return;
      distanceGoal = Math.min(Math.max(distanceGoal * factor, MIN_DISTANCE), MAX_DISTANCE);
    },
    rotate(rad) {
      if (mode === 'street') return;
      yawGoal = null;
      yaw += rad;
    },
    tilt(rad) {
      if (mode !== 'free') return;
      pitch = Math.min(Math.max(pitch + rad, MIN_PITCH), MAX_PITCH);
      freePitch = pitch;
    },
    snap() {
      if (mode !== 'classic') return;
      const q = Math.PI / 2;
      yawGoal = Math.round((yaw - q / 2) / q) * q + q / 2;
    },
    reset(at = { x: 14, z: 30 }) {
      target.set(at.x, 0, at.z);
      yaw = 45 * DEG;
      yawGoal = null;
      pitch = freePitch = 36 * DEG;
      if (mode === 'classic') pitch = CLASSIC_PITCH;
      distance = distanceGoal = 17;
      apply();
    },
    look(dxPx, dyPx) {
      if (mode !== 'street') return;
      lookYaw -= dxPx * 0.005;
      lookPitch = Math.min(Math.max(lookPitch - dyPx * 0.004, -50 * DEG), 60 * DEG);
    },
    move(forward, strafe, dt, s) {
      if (mode !== 'street') return;
      const len = Math.hypot(forward, strafe);
      if (len < 0.001) return;
      const k = (WALK_SPEED * Math.min(dt, 0.1)) / Math.max(len, 1);
      const dx = (Math.sin(lookYaw) * forward - Math.cos(lookYaw) * strafe) * k;
      const dz = (Math.cos(lookYaw) * forward + Math.sin(lookYaw) * strafe) * k;
      if (canStandBody(s, walker.x + dx, walker.z)) walker.x += dx;
      if (canStandBody(s, walker.x, walker.z + dz)) walker.z += dz;
    },
    update(dt) {
      const k = 1 - Math.exp(-dt * 14);
      distance += (distanceGoal - distance) * k;
      if (yawGoal !== null) {
        yaw += (yawGoal - yaw) * (1 - Math.exp(-dt * 12));
        if (Math.abs(yawGoal - yaw) < 1e-4) {
          yaw = yawGoal;
          yawGoal = null;
        }
      }
      apply();
    },
    resize(w, h) {
      aspect = w / Math.max(h, 1);
      viewH = Math.max(h, 1);
      apply();
    },
    radius() {
      if (mode === 'street') return 16;
      return distance * (mode === 'classic' ? 0.6 * Math.max(aspect, 1) : 0.75 * Math.max(aspect, 1)) + 4;
    },
  };
  apply();
  return rig;
}
