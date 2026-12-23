import * as THREE from 'three';
import { warningTile } from '../sim/exposure';
import { berthOf } from '../sim/sea';
import { sickNow } from '../sim/sickness';
import { underAttack } from '../sim/walls';
import { facing } from './models';
import { GameState, KINDS, MAP_SIZE, hash } from '../sim/types';

const FLAMES = 256;
const PUFFS = 256;
const DROPS = 128;
const FRAMES = 128;
const DUST = 96;
/** A cloth for every sick house: no house is smaller than a tile, so the map's tile count is a bound that cannot be passed. */
const CLOTHS = MAP_SIZE * MAP_SIZE;

/** A set of floating signs: a red disc with a picture, struck through. */
function signs(scene: THREE.Scene, capacity: number, picture: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#8f2f24';
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#fff6e2';
  g.stroke();
  g.fillStyle = '#fff6e2';
  picture(g);
  g.lineWidth = 6;
  g.strokeStyle = '#fff6e2';
  g.beginPath();
  g.moveTo(13, 51);
  g.lineTo(51, 13);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#8f2f24';
  g.stroke();
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map, size: 0.8, sizeAttenuation: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  points.frustumCulled = false;
  points.renderOrder = 4;
  scene.add(points);
  return {
    pos,
    show(n: number): void {
      geo.setDrawRange(0, n);
      pos.needsUpdate = true;
    },
  };
}

/** Fires, their smoke, the water thrown on them, and the scaffolding of buildings under repair. */
export function createActivityLayer(scene: THREE.Scene): { sync(s: GameState, alpha: number, seconds: number): void } {
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, max: number, shadow = false): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  const flameGeo = new THREE.SphereGeometry(1, 7, 5).scale(0.55, 1.3, 0.55).translate(0, 1, 0);
  const flames = make(flameGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }), FLAMES);
  const smoke = make(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshLambertMaterial({ color: '#6b6661', transparent: true, opacity: 0.3, depthWrite: false }), PUFFS);
  // dust and splinters thrown up where raiders strike a wall or gate; the colour is set for each puff (stone dust grey, a palisade's splinters brown)
  const dust = make(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), DUST);
  const grey = new THREE.Color('#b9b2a4');
  const brown = new THREE.Color('#8a6a45');
  const water = make(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: '#9fd2f2', toneMapped: false }), DROPS);
  // scaffolding: poles and two plank walks, 0.8 long, drawn along +x with the wall behind it (-z)
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-0.38, 0, 0.38]) for (const z of [-0.07, 0.07]) parts.push(box(0.022, 0.56, 0.022, x, 0.28, z));
  for (const y of [0.2, 0.4]) parts.push(box(0.82, 0.016, 0.17, 0, y, 0), box(0.8, 0.016, 0.016, 0, y + 0.1, 0.07));
  const merged = new THREE.BufferGeometry();
  {
    const pos: number[] = [];
    const nor: number[] = [];
    for (const g of parts) {
      const ng = g.toNonIndexed();
      pos.push(...(ng.attributes.position.array as Float32Array));
      nor.push(...(ng.attributes.normal.array as Float32Array));
    }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  const frames = make(merged, new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.9 }), FRAMES, true);

  // a sickly yellow cloth hung over the door of every sick house: pale cream was lost against the walls and paving
  const cloth = make(new THREE.PlaneGeometry(0.15, 0.2).translate(0, -0.1, 0), new THREE.MeshLambertMaterial({ color: '#dccf62', side: THREE.DoubleSide }), CLOTHS);
  // a sign floating over every building that stands idle: for want of workers, or a dock no ship can reach
  const IDLE = 256;
  const noWorkers = signs(scene, IDLE, (g) => {
    g.beginPath();
    g.arc(32, 21, 7, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(20, 47);
    g.quadraticCurveTo(20, 31, 32, 31);
    g.quadraticCurveTo(44, 31, 44, 47);
    g.closePath();
    g.fill();
  });
  const noShips = signs(scene, 8, (g) => {
    // an anchor
    g.lineWidth = 5;
    g.beginPath();
    g.arc(32, 17, 5, 0, Math.PI * 2);
    g.moveTo(32, 22);
    g.lineTo(32, 49);
    g.moveTo(22, 29);
    g.lineTo(42, 29);
    g.moveTo(17, 38);
    g.quadraticCurveTo(20, 50, 32, 50);
    g.quadraticCurveTo(44, 50, 47, 38);
    g.stroke();
  });
  // a red pennant on a tall pole where raiders could walk up to the town: the open end of the ring
  const mark = make(new THREE.BoxGeometry(0.05, 2.2, 0.05).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: '#4b3a28' }), 1);
  const pennant = make(new THREE.PlaneGeometry(0.9, 0.5).translate(0.45, 0, 0), new THREE.MeshBasicMaterial({ color: '#c8382a', side: THREE.DoubleSide, toneMapped: false }), 1);
  let gapTick = -1;
  let gapSecond = -1;
  let gapState: GameState | null = null;
  let gapAt: number | null = null;

  // a full crate: a producer holding a full load that no store will take
  const noRoom = signs(scene, IDLE, (g) => {
    g.lineWidth = 5;
    g.strokeRect(18, 22, 28, 26);
    g.beginPath();
    g.moveTo(18, 31);
    g.lineTo(46, 31);
    g.moveTo(18, 40);
    g.lineTo(46, 40);
    g.stroke();
  });
  const cut = new Set<number>();
  let looked = -1;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();
  const hot = new THREE.Color('#ffd76a');
  const red = new THREE.Color('#ff6a1f');

  return {
    sync(s, alpha, seconds) {
      let nf = 0;
      let np = 0;
      let nd = 0;
      let ns = 0;
      for (const b of s.buildings) {
        if (!(b.burn > 0)) continue;
        const size = KINDS[b.kind].size;
        const cx = b.x + size / 2;
        const cz = b.y + size / 2;
        const tongues = Math.min(22, 6 + size * size * 2);
        for (let k = 0; k < tongues && nf < FLAMES; k++) {
          const fx = cx + (hash(b.id, k, 51) - 0.5) * size * 0.7;
          const fz = cz + (hash(b.id, k, 52) - 0.5) * size * 0.7;
          const flick = 0.75 + 0.25 * Math.sin(seconds * (9 + hash(b.id, k, 53) * 6) + k * 2.1);
          const big = (0.05 + hash(b.id, k, 54) * 0.07) * Math.sqrt(size) * flick;
          flames.setMatrixAt(nf, m.compose(p.set(fx, 0.1 + hash(b.id, k, 55) * (0.3 + size * 0.2), fz), none, sc.set(big, big * (1 + flick * 0.4), big)));
          flames.setColorAt(nf, tint.copy(red).lerp(hot, hash(b.id, k, 56) * 0.5 + flick * 0.5));
          nf++;
        }
        const puffs = 10 + size * 3;
        for (let k = 0; k < puffs && np < PUFFS; k++) {
          const age = (seconds * 0.22 + k / puffs + hash(b.id, 57)) % 1;
          const r = (0.07 + age * 0.22) * Math.sqrt(size) * (age > 0.8 ? (1 - age) * 5 : 1);
          smoke.setMatrixAt(
            np++,
            m.compose(p.set(cx + (hash(b.id, k, 58) - 0.5) * size * 0.5 + age * 0.9, 0.5 + age * (2.2 + size * 0.5), cz + (hash(b.id, k, 59) - 0.5) * size * 0.5 + age * 0.3), none, sc.set(r, r, r)),
          );
        }
      }
      // a tile under attack throws up dust, or splinters in a Norse town; one puff in a few frames, rising and fading
      let nu = 0;
      for (const key of Object.keys(s.wallDamage)) {
        const i = Number(key);
        if (!underAttack(s, i)) continue;
        for (let k = 0; k < 8 && nu < DUST; k++) {
          const age = (seconds * 1.4 + k / 8 + hash(i, 61)) % 1;
          const r = 0.05 + age * 0.09;
          dust.setMatrixAt(nu, m.compose(p.set((i % MAP_SIZE) + 0.5 + (hash(i, k, 62) - 0.5) * 0.8, 0.2 + age * 0.55, Math.floor(i / MAP_SIZE) + 0.5 + (hash(i, k, 63) - 0.5) * 0.8), none, sc.set(r, r, r)));
          dust.setColorAt(nu++, s.civ === 'norse' ? brown : grey);
        }
      }
      // an engineer mending a wall or gate has scaffolding put up against the side of it he stands on
      for (const w of s.walkers) {
        if (!w.work || w.mend === undefined || ns >= FRAMES) continue;
        const tx = (w.mend % MAP_SIZE) + 0.5;
        const tz = Math.floor(w.mend / MAP_SIZE) + 0.5;
        const dx = w.x + 0.5 - tx;
        const dz = w.y + 0.5 - tz;
        const sideways = Math.abs(dx) > Math.abs(dz);
        p.set(sideways ? tx + Math.sign(dx) * 0.58 : tx, 0.012, sideways ? tz : tz + Math.sign(dz) * 0.58);
        q.setFromAxisAngle(up, sideways ? Math.PI / 2 : 0);
        frames.setMatrixAt(ns++, m.compose(p, q, sc.set(1.1, 0.9, 1)));
      }
      for (const w of s.walkers) {
        if (!w.work || !w.site) continue;
        const b = s.buildings.find((x) => x.id === w.site);
        if (!b) continue;
        const size = KINDS[b.kind].size;
        const wx = w.x + 0.5;
        const wz = w.y + 0.5;
        if (w.role === 'prefect') {
          // bucketfuls arcing from the prefect onto the fire
          const tx = b.x + size / 2;
          const tz = b.y + size / 2;
          const d = Math.hypot(tx - wx, tz - wz) || 1;
          const reach = Math.min(1, (0.5 + size * 0.25) / d + 0.35);
          for (let k = 0; k < 10 && nd < DROPS; k++) {
            const u = (seconds * 1.3 + k * 0.035 + (k > 4 ? 0.5 : 0)) % 1;
            p.set(wx + (tx - wx) * reach * u, 0.13 + u * 0.2 + 0.45 * 4 * u * (1 - u), wz + (tz - wz) * reach * u);
            const r = 0.022 * (1 - u * 0.4);
            water.setMatrixAt(nd++, m.compose(p, none, sc.set(r, r, r)));
          }
        } else if (w.role === 'engineer' && ns < FRAMES) {
          // against the wall nearest the engineer
          const ex = Math.max(b.x, Math.min(b.x + size, wx));
          const ez = Math.max(b.y, Math.min(b.y + size, wz));
          const sideways = ex === b.x || ex === b.x + size;
          const out = 0.1;
          p.set(sideways ? ex + (ex === b.x ? -out : out) : Math.max(b.x + 0.4, Math.min(b.x + size - 0.4, ex)), 0.012, sideways ? Math.max(b.y + 0.4, Math.min(b.y + size - 0.4, ez)) : ez + (ez === b.y ? -out : out));
          q.setFromAxisAngle(up, sideways ? Math.PI / 2 : 0);
          frames.setMatrixAt(ns++, m.compose(p, q, sc.set(1, 1, 1)));
        }
      }
      // a great work with a stage under way stands in scaffolding all round, the higher the stage the more of it
      for (const b of s.buildings) {
        if (!b.build?.started) continue;
        const size = KINDS[b.kind].size;
        const out = 0.1;
        const per = Math.max(2, Math.floor(size / 0.8));
        for (let side = 0; side < 4 && ns < FRAMES; side++)
          for (let k = 0; k < per && ns < FRAMES; k++) {
            const along = ((k + 0.5) / per) * size;
            const sideways = side >= 2;
            const far = side % 2 === 1;
            const edge = far ? size + out : -out;
            p.set(b.x + (sideways ? edge : along), 0.012, b.y + (sideways ? along : edge));
            q.setFromAxisAngle(up, sideways ? Math.PI / 2 : 0);
            frames.setMatrixAt(ns++, m.compose(p, q, sc.set(size / (per * 0.8), 1 + b.build.stage * 0.35, 1)));
          }
      }
      // finding the way to the sea takes a moment, so only look once a second
      if (Math.floor(seconds) !== looked) {
        looked = Math.floor(seconds);
        cut.clear();
        for (const d of s.buildings) if (d.kind === 'dock' && !berthOf(s, d)) cut.add(d.id);
      }
      // the ring's open end: asked once a tick or second, not once a frame
      // (and once a second besides, so a wall laid while the game is paused is seen at once)
      if (s !== gapState || s.tick !== gapTick || Math.floor(seconds) !== gapSecond) {
        gapState = s;
        gapTick = s.tick;
        gapSecond = Math.floor(seconds);
        gapAt = warningTile(s);
      }
      if (gapAt === null) mark.count = pennant.count = 0;
      else {
        const gx = (gapAt % MAP_SIZE) + 0.5;
        const gz = Math.floor(gapAt / MAP_SIZE) + 0.5;
        mark.setMatrixAt(0, m.compose(p.set(gx, 0, gz), none, sc.set(1, 1, 1)));
        q.setFromAxisAngle(up, Math.sin(seconds * 1.7) * 0.25);
        pennant.setMatrixAt(0, m.compose(p.set(gx, 1.9, gz), q, sc.set(1, 1, 1)));
        mark.count = pennant.count = 1;
        mark.instanceMatrix.needsUpdate = pennant.instanceMatrix.needsUpdate = true;
      }
      let ni = 0;
      let na = 0;
      let nr = 0;
      for (const b of s.buildings) {
        const def = KINDS[b.kind];
        const y = 0.55 + def.size * 0.3 + Math.sin(seconds * 2 + b.id) * 0.03;
        if (cut.has(b.id) && na < 8) noShips.pos.setXYZ(na++, b.x + def.size / 2, y, b.y + def.size / 2);
        else if (def.workers && !b.staffed && !(b.build && !b.build.started) && ni < IDLE) noWorkers.pos.setXYZ(ni++, b.x + def.size / 2, y, b.y + def.size / 2);
        else if (b.stalled && b.staffed && nr < IDLE) noRoom.pos.setXYZ(nr++, b.x + def.size / 2, y, b.y + def.size / 2);
      }
      let nc = 0;
      for (const b of s.buildings) {
        if (b.kind !== 'house' || nc >= CLOTHS || !sickNow(s, b)) continue;
        // on the door side, hanging from a lintel and stirring a little
        const turns = facing(s, b);
        q.setFromAxisAngle(up, (turns * Math.PI) / 2);
        const flap = Math.sin(seconds * 2.4 + b.id) * 0.18;
        const side = new THREE.Quaternion().setFromAxisAngle(up, flap);
        q.multiply(side);
        const grand = b.level > 3;
        // the grander houses fill their tile to the wall (0.47 from the middle): the cloth hangs just outside it, a little larger to be seen
        const reach = grand ? 0.5 : 0.17;
        const ox = [0, reach, 0, -reach][turns];
        const oz = [reach, 0, -reach, 0][turns];
        cloth.setMatrixAt(nc++, m.compose(p.set(b.x + 0.5 + ox, 0.26, b.y + 0.5 + oz), q, sc.set(grand ? 1.5 : 1, grand ? 1.5 : 1, 1)));
      }
      cloth.count = nc;
      cloth.instanceMatrix.needsUpdate = true;
      noWorkers.show(ni);
      noShips.show(na);
      noRoom.show(nr);
      void alpha;
      flames.count = nf;
      smoke.count = np;
      water.count = nd;
      dust.count = nu;
      dust.instanceMatrix.needsUpdate = true;
      if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
      frames.count = ns;
      for (const mesh of [flames, smoke, water, frames]) mesh.instanceMatrix.needsUpdate = true;
      if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
    },
  };
}
