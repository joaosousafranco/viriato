import * as THREE from 'three';
import { GODS, GameState, KINDS, MAP_SIZE, Raider, Soldier, WalkerRole } from '../sim/types';
import { procession } from './godsShow';
import { fieldWorkers } from './fieldwork';
import { crewShow } from './crewshow';
import { RAIDER_SPEED, RIDER_SPEED } from '../sim/defence';
import { marchShow } from './marchShow';
import { inReach } from '../sim/battle';
import { SHIELD_PACE, SOLDIER_SPEED, arrowTarget } from '../sim/troops';
import { paceOf } from '../sim/walkers';
import { isBarrier } from '../sim/walls';
import { facing, loadModel } from './models';
import { applyDetail } from './textures';

type Figure = WalkerRole | 'raider' | 'raider_bow' | 'raider_horse' | 'raider_andalus' | 'raider_bow_andalus' | 'raider_horse_andalus' | 'peasant' | 'leaver' | 'enslaved';
export const ROLES: Figure[] = ['peasant', 'raider', 'raider_bow', 'raider_horse', 'charioteer', 'engineer', 'soldier', 'porter', 'caravan', 'settler', 'homeless', 'leaver', 'enslaved', 'cart', 'buyer', 'seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber'];
const ANDALUS: Figure[] = ['raider_andalus', 'raider_bow_andalus', 'raider_horse_andalus'];

/** The figure a raider is drawn with: his arm's, in the dress of the land he comes from where it was loaded. */
function raiderFigure(r: Raider, loaded: (f: Figure) => boolean): Figure {
  const plain: Figure = r.arm ? `raider_${r.arm}` : 'raider';
  const own = `${plain}_andalus` as Figure;
  return r.civ === 'andalus' && loaded(own) ? own : plain;
}

const CAPACITY = 512;
/** Models are built 0.27 tall; a tile is about ten metres, so a person stands about 0.165. */
const SCALE = 0.62;
/** Ground covered by one full stride (two steps): matches the leg swing so feet do not slide. */
const STRIDE = 0.15;

/** `andalusRaiders`: the level is raided from al-Andalus, so that civilization's raider figure is loaded; elsewhere it is not. */
export async function createWalkersView(scene: THREE.Scene, art = 'models', andalusRaiders = false): Promise<{
  sync(s: GameState, alpha: number): void;
  /** Where a soldier or a raider was last drawn, so that taps and rings land on the figure. */
  spot(of: Soldier | Raider): { x: number; z: number } | undefined;
}> {
  const meshes = new Map<Figure, THREE.InstancedMesh>();
  const phases = new Map<Figure, THREE.InstancedBufferAttribute>();
  const material = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { sway: 0, grime: 0, bump: 0, walk: true, plain: true });
  await Promise.all(
    (andalusRaiders ? [...ROLES, ...ANDALUS] : ROLES).map(async (role) => {
      // Each role owns its geometry so it can carry a per-walker stride phase.
      // the riders of al-Andalus are drawn from that civilization's own art, wherever the town is
      const geo = ANDALUS.includes(role) ? (await loadModel(`walker_${role.replace('_andalus', '')}`, 'models/andalus')).clone() : (await loadModel(`walker_${role}`, art)).clone();
      const phase = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
      phase.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('walk', phase);
      phases.set(role, phase);
      const mesh = new THREE.InstancedMesh(geo, material, CAPACITY);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      meshes.set(role, mesh);
      scene.add(mesh);
    }),
  );
  // arrows in the air: short dark streaks from an archer to the man he shoots at
  const arrows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.16), new THREE.MeshBasicMaterial({ color: '#2a2018' }), CAPACITY);
  arrows.count = 0;
  arrows.frustumCulled = false;
  scene.add(arrows);
  const one = new THREE.Vector3(1, 1, 1);
  const flight = new THREE.Vector3();
  const along = new THREE.Vector3(0, 0, 1);
  const heading = new Map<number, number>();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3(SCALE, SCALE, SCALE);
  const p = new THREE.Vector3();
  const bend = new THREE.Quaternion();
  const across = new THREE.Vector3(1, 0, 0);

  const spots = new Map<Soldier | Raider, { x: number; z: number }>();

  return {
    spot: (of) => spots.get(of),
    sync(s, alpha) {
      spots.clear();
      const counts = new Map<Figure, number>();
      const alive = new Set<number>();
      const people: { id: number; role: Figure; x: number; y: number; path: number[]; speed: number; free: boolean; work?: number; site?: number; foe?: { x: number; y: number }; stroll?: number; lean?: number; of?: Soldier | Raider }[] = [];
      // a convoy to Viriato is drawn as a cart
      for (const w of s.walkers) people.push({ id: w.id, role: w.role === 'envoy' ? 'cart' : w.role === 'bought' || w.role === 'fleeing' ? 'enslaved' : w.role === 'homeless' && w.leaving ? 'leaver' : w.role, x: w.x, y: w.y, path: w.work ? [] : w.path, speed: w.path.length ? paceOf(s, w, w.path[0] % MAP_SIZE, Math.floor(w.path[0] / MAP_SIZE)) : 0, free: false, work: w.work, site: w.site });
      // the priests of a festival, walking in file; ids below zero cannot clash with any walker's
      GODS.forEach((g, gi) => procession(s, g, s.speed ? alpha : 0).forEach((pr, k) => people.push({ id: -1 - gi * 8 - k, role: 'priest', x: pr.x - 0.5, y: pr.z - 0.5, path: [pr.ahead], speed: 0, free: false })));
      // a raider of al-Andalus in a town that did not load its figure (the level changed in place) is drawn as the plain raider
      for (const r of s.raiders) {
        // at a wall or gate he turns to it and strikes, as a soldier does at his foe
        const atWall = r.work >= 0 && !r.path.length && r.prey >= 0 && isBarrier(s, r.prey);
        people.push({
          of: r,
          id: r.id,
          role: raiderFigure(r, (f) => meshes.has(f)),
          x: r.x,
          y: r.y,
          path: r.work < 0 ? [] : r.path,
          speed: r.arm === 'horse' ? RIDER_SPEED : RAIDER_SPEED,
          free: true,
          ...(atWall ? { foe: { x: r.prey % MAP_SIZE, y: Math.floor(r.prey / MAP_SIZE) } } : {}),
        });
      }
      // the crew of a longship, walking between the shed and her quay
      for (const c of crewShow(s, s.speed ? alpha : 0)) people.push({ id: c.id, role: 'peasant', x: c.x, y: c.y, path: [], speed: 0, free: true, stroll: c.heading });
      // the cohorts in the field: those at home are inside their fort
      for (const tr of s.troops)
        tr.men.forEach((m, k) => {
          // those at home are inside their fort; those on a march are drawn in its column, or are far away
          if (m.state === 'home' || m.state === 'away') return;
          let foe: { x: number; y: number } | undefined;
          if (m.state === 'out') {
            // the one he was sent after, if he has him; else whoever is at hand
            const near = s.raiders.filter((r) => r.hp > 0 && inReach(m, r.x, r.y));
            foe = near.find((r) => r.id === m.foe) ?? near[0];
          }
          // spears are lowered and shields set, seen in how far the men lean into them
          const shields = tr.order === 'shields';
          people.push({ of: m, id: -100000 - tr.fort * 16 - k, role: 'soldier', x: m.x, y: m.y, path: m.path, speed: shields ? SOLDIER_SPEED * SHIELD_PACE : SOLDIER_SPEED, free: false, foe, lean: shields ? -0.14 : tr.order === 'spears' ? 0.3 : 0 });
        });
      for (const c of marchShow(s, s.speed ? alpha : 0)) people.push({ id: c.id, role: 'soldier', x: c.x, y: c.y, path: [], speed: 0, free: true, stroll: c.heading });
      for (const w of people) {
        const mesh = meshes.get(w.role);
        if (!mesh) continue;
        const i = counts.get(w.role) ?? 0;
        if (i >= CAPACITY) continue;
        alive.add(w.id);
        let x = w.x;
        let z = w.y;
        let moving = false;
        if (w.stroll !== undefined) {
          moving = true;
          heading.set(w.id, w.stroll);
        } else if (w.path.length) {
          const dx = (w.path[0] % MAP_SIZE) - w.x;
          const dz = Math.floor(w.path[0] / MAP_SIZE) - w.y;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) {
            moving = true;
            const stepLen = Math.min(d, w.speed * alpha * (s.speed ? 1 : 0));
            x += (dx / d) * stepLen;
            z += (dz / d) * stepLen;
            heading.set(w.id, Math.atan2(dx, dz));
          }
        }
        // Keep to the side of the road so two-way traffic does not overlap.
        let a = heading.get(w.id) ?? 0;
        // someone stopped at a job turns to it and bends to the work
        const site = w.work ? s.buildings.find((b) => b.id === w.site) : undefined;
        if (site) {
          const half = KINDS[site.kind].size / 2;
          a = Math.atan2(site.x + half - 0.5 - x, site.y + half - 0.5 - z);
          heading.set(w.id, a);
        }
        // a soldier in a clash turns on his foe and strikes
        if (w.foe) {
          a = Math.atan2(w.foe.x - x, w.foe.y - z);
          heading.set(w.id, a);
        }
        const side = site || w.foe ? 0 : w.free ? (w.id % 5) * 0.07 - 0.14 : 0.16;
        p.set(x + 0.5 + Math.cos(a) * side, 0.013, z + 0.5 - Math.sin(a) * side);
        if (w.of) spots.set(w.of, { x: p.x, z: p.z });
        // One full stride every STRIDE tiles, so the feet keep pace with the ground at any game speed.
        phases.get(w.role)!.setX(i, moving ? ((x + z) / STRIDE) * Math.PI * 2 + w.id : 0);
        q.setFromAxisAngle(up, a);
        if (site || w.foe) q.multiply(bend.setFromAxisAngle(across, 0.22 + Math.sin((s.tick + alpha) * 0.9 + w.id) * 0.2));
        else if (w.lean) q.multiply(bend.setFromAxisAngle(across, w.lean));
        m.compose(p, q, size);
        mesh.setMatrixAt(i, m);
        counts.set(w.role, i + 1);
      }
      // the hands out in the fields
      for (const h of fieldWorkers(s, s.tick + (s.speed ? alpha : 0), (b) => facing(s, b))) {
        const mesh = meshes.get(h.role);
        const n = counts.get(h.role) ?? 0;
        if (!mesh || n >= CAPACITY) continue;
        p.set(h.x, 0.02, h.z);
        q.setFromAxisAngle(up, h.angle).multiply(bend.setFromAxisAngle(across, h.lean));
        mesh.setMatrixAt(n, m.compose(p, q, size));
        phases.get(h.role)!.setX(n, h.stride);
        counts.set(h.role, n + 1);
      }
      for (const [role, mesh] of meshes) {
        mesh.count = counts.get(role) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        phases.get(role)!.needsUpdate = true;
      }
      // each archer in range looses one a volley: it flies for the first half of the beat
      const beat = ((s.tick + (s.speed ? alpha : 0)) % 10) / 5;
      let flying = 0;
      if (beat < 1)
        for (const r of s.raiders) {
          const at = flying < CAPACITY ? arrowTarget(s, r) : null;
          if (!at) continue;
          flight.set(at.man.x - r.x, 0, at.man.y - r.y);
          p.set(r.x + 0.5 + flight.x * beat, 0.13 + Math.sin(beat * Math.PI) * 0.25, r.y + 0.5 + flight.z * beat);
          q.setFromUnitVectors(along, flight.setY(Math.cos(beat * Math.PI) * 0.8).normalize());
          arrows.setMatrixAt(flying++, m.compose(p, q, one));
        }
      arrows.count = flying;
      arrows.instanceMatrix.needsUpdate = true;
      if (heading.size > alive.size + 64) for (const id of heading.keys()) if (!alive.has(id)) heading.delete(id);
    },
  };
}
