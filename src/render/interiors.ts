import { racing } from '../sim/races';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Building, GameState } from '../sim/types';
import { interiorOf } from '../ui/enter';
import { daylight, hourOf } from './daylight';
import { FigSpec, Kit } from './interior/kit';
import { buildRoom } from './interior/rooms';
import { loadModel } from './models';
import { applyDetail, detailClock } from './textures';

/**
 * The inside of a building: a separate little scene at human scale (metres), walked through
 * in first person while the town carries on outside.
 */
export interface Interiors {
  readonly active: boolean;
  /** Id of the building the player is inside, 0 when outside. */
  readonly buildingId: number;
  /** Fetch the people for a civilization's art folder; call once, before the first room. */
  load(art: string): void;
  enter(b: Building, s: GameState): void;
  leave(): void;
  look(dxPx: number, dyPx: number): void;
  move(forward: number, strafe: number, dt: number): void;
  /** Light the room for the hour, move its people and draw it. */
  render(renderer: THREE.WebGLRenderer, time: number, dt: number, tick: number): void;
  /** For looking around from the console while developing: put the eye somewhere. */
  debugView(x: number, z: number, yaw: number, pitch?: number): void;
}

const ROLES = ['settler', 'homeless', 'buyer', 'seller', 'prefect', 'priest', 'taxman', 'attendant', 'doctor', 'teacher', 'actor', 'gladiator', 'librarian', 'barber', 'engineer', 'soldier', 'porter', 'charioteer'];
/** The files the people indoors are read from, for one civilization's art folder. */
export const figureUrls = (art: string): string[] => ROLES.map((role) => `${art}/walker_${role}.glb`);
/** Figure models are 0.266 units tall; this makes them about 1.7 m. */
const FIG_SCALE = 6.4;
const EYE = 1.6;
const WALK = 2.3; // metres per second
const BODY = 0.28;
/** Ground covered by one full stride of an adult, in metres. */
const STRIDE = 1.5;
const MAX_STEP = 0.6;
const DEG = Math.PI / 180;
const FIG_CAP = 220;
const FLAME_CAP = 16;
const STEAM_CAP = 14;

interface Fig extends FigSpec {
  seed: number;
  px: number;
  pz: number;
  heading: number;
  phase: number;
  tx: number;
  tz: number;
  wait: number;
}

function figureMaterial(): THREE.MeshStandardMaterial {
  const m = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { sway: 0, grime: 0, bump: 0, walk: true, plain: true });
  const base = m.onBeforeCompile;
  // On top of the walking swing, an arm can be raised: `gest` is the angle, mostly for the right arm.
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('attribute float walk;', 'attribute float walk;\nattribute float gest;')
      .replace('swing = -sin(walk) * 0.5 * side; pivot = 0.19;', 'swing = -sin(walk) * 0.5 * side + gest * (side > 0.0 ? 1.0 : 0.35); pivot = 0.19;');
  };
  m.customProgramCacheKey = () => 'detail:figure-inside';
  return m;
}

function waterMaterial(deep: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uSky: { value: new THREE.Color() }, uLight: { value: 1 } },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      uniform float uLight;
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float t = uTime;
        vec2 k1 = vec2(2.1, 1.3), k2 = vec2(-1.7, 2.6), k3 = vec2(3.9, -3.1), k4 = vec2(-5.3, -4.1);
        vec2 g = k1 * 0.022 * cos(dot(k1, p) + t * 1.3) + k2 * 0.02 * cos(dot(k2, p) - t * 1.1)
               + k3 * 0.009 * cos(dot(k3, p) + t * 2.1) + k4 * 0.006 * cos(dot(k4, p) - t * 2.7);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vW);
        float f = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        float c = 0.5 + 0.5 * sin(dot(k3, p) * 1.7 + t * 1.9) * sin(dot(k2, p) * 2.1 - t * 1.3);
        vec3 col = uDeep * (0.6 + 0.7 * c * c * c) * uLight;
        col = mix(col, uSky, 0.06 + 0.5 * f);
        gl_FragColor = vec4(col, mix(0.72, 0.96, f));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const frac = (v: number): number => v - Math.floor(v);
function turnTo(from: number, to: number, k: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
}

export function createInteriors(): Interiors {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const scene = new THREE.Scene();
  const background = new THREE.Color('#000000');
  scene.background = background;
  const fog = new THREE.Fog('#000000', 500, 5000);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 1500);

  const sky = new Sky();
  sky.scale.setScalar(900);
  sky.frustumCulled = false;
  const su = sky.material.uniforms;
  su.turbidity.value = 4.5;
  su.rayleigh.value = 1.1;
  su.mieCoefficient.value = 0.004;
  su.mieDirectionalG.value = 0.82;
  (sky.material as THREE.ShaderMaterial).fog = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#ffffff', '#8a7a60', 1);
  const sun = new THREE.DirectionalLight('#ffe9c4', 1);
  scene.add(hemi, sun, sun.target);
  // Always three lamps in the scene, lit or not, so the shaders never need rebuilding.
  const lamps = [0, 1, 2].map(() => {
    const l = new THREE.PointLight('#ffb062', 0, 10, 1.6);
    scene.add(l);
    return l;
  });

  const mats = {
    solid: applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { sway: 0.5, grime: 0.7, bump: 0.16 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
    pane: new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, fog: false }),
    shaft: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  };
  const waterWarm = waterMaterial('#2f8f86');
  const waterCold = waterMaterial('#2c7fa6');

  // ---- people: one instanced mesh per role, shared by every room
  const figMat = figureMaterial();
  const figMeshes = new Map<string, THREE.InstancedMesh>();
  function loadFigures(art: string): void {
    for (const role of ROLES)
      loadModel(`walker_${role}`, art)
        .then((src) => {
          const geo = src.clone();
          const walk = new THREE.InstancedBufferAttribute(new Float32Array(FIG_CAP), 1);
          const gest = new THREE.InstancedBufferAttribute(new Float32Array(FIG_CAP), 1);
          walk.setUsage(THREE.DynamicDrawUsage);
          gest.setUsage(THREE.DynamicDrawUsage);
          geo.setAttribute('walk', walk);
          geo.setAttribute('gest', gest);
          const mesh = new THREE.InstancedMesh(geo, figMat, FIG_CAP);
          mesh.count = 0;
          mesh.frustumCulled = false;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          figMeshes.set(role, mesh);
          scene.add(mesh);
        })
        .catch(() => undefined); // a missing figure just leaves the room emptier
  }

  // ---- flames and steam
  const flameGeo = new THREE.SphereGeometry(1, 8, 6).scale(0.55, 1.25, 0.55).translate(0, 1, 0);
  const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: '#ffb44a', toneMapped: false, fog: false }), FLAME_CAP);
  flames.count = 0;
  flames.frustumCulled = false;
  scene.add(flames);
  const puff = puffTexture();
  const steam = Array.from({ length: STEAM_CAP }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.visible = false;
    sp.renderOrder = 9;
    scene.add(sp);
    return sp;
  });

  let room: THREE.Group | null = null;
  let kit: Kit | null = null;
  let figs: Fig[] = [];
  let buildingId = 0;
  const pos = new THREE.Vector3();
  let floorY = 0;
  let eyeY = EYE;
  let yaw = Math.PI;
  let pitch = 0;
  const dir = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const c1 = new THREE.Color();
  const c2 = new THREE.Color();
  const WARM = new THREE.Color('#ffbf80');
  const PALE = new THREE.Color('#f6efe0');
  const tintColor = new THREE.Color();

  function standable(x: number, z: number, from: number): number | null {
    if (!kit) return null;
    // people standing on the same level are in the way; you may always step away from one
    for (const f of figs) {
      if (f.lie || Math.abs(f.y - from) > 0.3) continue;
      const d = Math.hypot(f.px - x, f.pz - z);
      if (d < 0.45 && d < Math.hypot(f.px - pos.x, f.pz - pos.z)) return null;
    }
    let centre: number | null = null;
    for (const [ox, oz] of [[0, 0], [-BODY, -BODY], [BODY, -BODY], [-BODY, BODY], [BODY, BODY]] as const) {
      const f = kit.floorAt(x + ox, z + oz);
      if (f === null || Math.abs(f - from) > MAX_STEP) return null;
      if (centre === null) centre = f;
    }
    return centre;
  }

  function dispose(): void {
    if (!room) return;
    scene.remove(room);
    room.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    room = null;
    kit = null;
    figs = [];
    for (const mesh of figMeshes.values()) mesh.count = 0;
    flames.count = 0;
    for (const sp of steam) sp.visible = false;
  }

  function animate(f: Fig, t: number, dt: number): { x: number; y: number; z: number; yaw: number; lean: number; gest: number } {
    const g = f.gesture ?? 0;
    let y = f.y;
    let gest = 0;
    let lean = 0;
    if (f.act === 'roam' && f.area) {
      const sp = f.speed ?? 1.1;
      if (f.wait > 0) {
        f.wait -= dt;
        if (f.focus) f.heading = turnTo(f.heading, Math.atan2(f.focus[0] - f.px, f.focus[1] - f.pz), Math.min(1, dt * 3));
        gest = g * 1.9 * Math.pow(Math.max(0, Math.sin(t * 1.3 + f.seed * 40)), 2);
        f.phase *= Math.exp(-dt * 8);
        if (f.wait <= 0) {
          const a = f.area;
          f.tx = a.x0 + frac(Math.sin(t * 12.9 + f.seed * 78.2) * 43758.5) * (a.x1 - a.x0);
          f.tz = a.z0 + frac(Math.sin(t * 4.1 + f.seed * 39.3) * 24634.6) * (a.z1 - a.z0);
          // nobody walks up to stand on the visitor's toes
          if (Math.hypot(f.tx - pos.x, f.tz - pos.z) < 1.7) f.wait = 0.4;
        }
      } else {
        const dx = f.tx - f.px;
        const dz = f.tz - f.pz;
        const d = Math.hypot(dx, dz);
        const near = Math.hypot(f.px - pos.x, f.pz - pos.z);
        if (d < 0.08 || (near < 1 && Math.hypot(f.px + (dx / d) * 0.3 - pos.x, f.pz + (dz / d) * 0.3 - pos.z) < near)) f.wait = 1.5 + frac(f.seed * 91 + t) * 4;
        else {
          const stepLen = Math.min(d, sp * dt);
          f.px += (dx / d) * stepLen;
          f.pz += (dz / d) * stepLen;
          f.heading = turnTo(f.heading, Math.atan2(dx, dz), Math.min(1, dt * 7));
          f.phase += (stepLen / (STRIDE * (f.scale ?? 1))) * Math.PI * 2;
        }
      }
    } else if (f.act === 'duel' && f.focus) {
      // Two fighters circle a slowly drifting point, facing each other, and lunge in turn.
      const pair = f.pair ?? 0;
      const cx = f.focus[0] + Math.sin(t * 0.07 + pair * 50) * 3.2;
      const cz = f.focus[1] + Math.cos(t * 0.05 + pair * 31) * 2.4;
      const side = f.side ?? 0;
      const theta = t * 0.42 * (pair > 0.5 ? 1 : -1) + pair * 20 + side * Math.PI;
      const u = frac(t * 0.3 + pair * 7 + side * 0.5);
      const lunge = u < 0.16 ? Math.sin((u / 0.16) * Math.PI) : 0;
      const guard = u > 0.5 && u < 0.66 ? Math.sin(((u - 0.5) / 0.16) * Math.PI) : 0;
      const r = 1.55 - lunge * 0.95 + guard * 0.35;
      const nx = cx + Math.sin(theta) * r;
      const nz = cz + Math.cos(theta) * r;
      f.phase += (Math.hypot(nx - f.px, nz - f.pz) / STRIDE) * Math.PI * 2;
      f.px = nx;
      f.pz = nz;
      f.heading = theta + Math.PI;
      gest = 0.7 + lunge * 1.1 + guard * 0.5;
      lean = lunge * 0.22;
    } else {
      f.heading = f.yaw + Math.sin(t * 0.33 + f.seed * 60) * 0.28 * (f.act === 'cheer' ? 0.5 : 1);
      if (f.act === 'cheer') {
        const up = Math.pow(Math.max(0, Math.sin(t * 0.9 + f.seed * 90)), 8);
        gest = up * 2.5;
        y += up * 0.06;
      } else if (g) gest = g * 1.7 * Math.pow(Math.max(0, Math.sin(t * 0.7 + f.seed * 40)), 2);
      lean = Math.sin(t * 0.8 + f.seed * 30) * 0.02;
    }
    return { x: f.px, y, z: f.pz, yaw: f.heading, lean, gest };
  }

  function light(t: number, tick: number): void {
    if (!kit) return;
    const d = daylight(hourOf(tick));
    const day = (1 - d.night) * Math.min(1, 0.35 + d.intensity / 3.1);
    su.sunPosition.value.set(d.sun.x, d.sun.y, d.sun.z);
    sky.visible = kit.sky;
    const outdoor = kit.open >= 0.5;
    let level: number; // overall brightness, for water and steam
    if (outdoor) {
      hemi.color.setRGB(d.skyColor.r, d.skyColor.g, d.skyColor.b);
      hemi.groundColor.setRGB(d.groundColor.r, d.groundColor.g, d.groundColor.b);
      hemi.intensity = d.ambient;
      sun.color.setRGB(d.lightColor.r, d.lightColor.g, d.lightColor.b);
      sun.intensity = d.intensity;
      sun.position.set(d.light.x * 50, d.light.y * 50, d.light.z * 50);
      background.setRGB(d.haze.r, d.haze.g, d.haze.b);
      fog.color.copy(background);
      fog.near = 60;
      fog.far = 520;
      level = 0.25 + 0.75 * day;
    } else {
      hemi.color.copy(WARM).lerp(PALE, day);
      hemi.groundColor.set('#2a1c12').lerp(c1.set('#94836a'), day);
      hemi.intensity = 0.2 + 1.05 * day * kit.daylit;
      sun.color.setRGB(d.lightColor.r, d.lightColor.g, d.lightColor.b);
      sun.intensity = kit.daylit * (day * 1.5 + d.night * 0.1);
      sun.position.set(kit.sunFrom[0] * 50, kit.sunFrom[1] * 50, kit.sunFrom[2] * 50);
      background.set('#050403');
      fog.color.copy(background);
      fog.near = 800;
      fog.far = 6000;
      level = 0.3 + 0.7 * day * kit.daylit;
    }
    // what a window or an open door shows
    mats.pane.color.setRGB(d.skyColor.r, d.skyColor.g, d.skyColor.b).multiplyScalar(0.12 + 1.5 * day).lerp(c1.setRGB(d.haze.r, d.haze.g, d.haze.b), 0.35);
    mats.shaft.opacity = 0.2 * smooth(0.1, 0.6, d.sun.y);
    // lamps and fires: low by day, bright at night, never still
    const night = 1 - day;
    kit.lamps.forEach((l, i) => {
      const flick = 0.86 + 0.09 * Math.sin(t * 11 + i * 2.1) + 0.05 * Math.sin(t * 23.7 + i * 5.3);
      if (i < lamps.length) {
        lamps[i].position.set(l.x, l.y + l.flame * 1.5 + 0.05, l.z);
        lamps[i].intensity = l.power * (0.3 + 0.7 * night) * flick * 16;
        lamps[i].distance = l.range;
      }
      if (i < FLAME_CAP) {
        // in broad daylight a flame is a small pale thing
        const big = l.flame * (outdoor ? 0.5 + 0.5 * night : 0.8 + 0.2 * night);
        m4.compose(v.set(l.x + Math.sin(t * 9 + i) * big * 0.08, l.y, l.z), q.identity(), sc.set(big, big * (0.85 + 0.3 * flick), big));
        flames.setMatrixAt(i, m4);
      }
    });
    for (let i = kit.lamps.length; i < lamps.length; i++) lamps[i].intensity = 0;
    flames.count = Math.min(kit.lamps.length, FLAME_CAP);
    flames.instanceMatrix.needsUpdate = true;

    for (const w of [waterWarm, waterCold]) {
      w.uniforms.uTime.value = t;
      w.uniforms.uLight.value = level;
      w.uniforms.uSky.value.copy(outdoor ? c2.setRGB(d.skyColor.r, d.skyColor.g, d.skyColor.b) : c2.copy(hemi.color)).multiplyScalar(0.25 + 0.75 * level);
    }
    // steam: soft puffs that rise, swell and fade, then start again
    let n = 0;
    for (const st of kit.steam)
      for (let i = 0; i < st.count && n < STEAM_CAP; i++, n++) {
        const sp = steam[n];
        const h = frac(Math.sin(n * 12.9898) * 43758.5453);
        const h2 = frac(Math.sin(n * 78.233) * 12543.123);
        const life = frac(t * (0.045 + h * 0.03) + h2);
        sp.visible = true;
        sp.position.set(st.x0 + h * (st.x1 - st.x0) + Math.sin(t * 0.3 + n) * 0.4, st.y + life * st.rise, st.z0 + h2 * (st.z1 - st.z0) + Math.cos(t * 0.23 + n * 2) * 0.4);
        sp.scale.setScalar((1.6 + life * 3.2) * (st.size ?? 1));
        (sp.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.085 * (0.4 + 0.6 * level);
      }
    for (; n < STEAM_CAP; n++) steam[n].visible = false;
  }

  return {
    get active() {
      return room !== null;
    },
    get buildingId() {
      return buildingId;
    },
    load: loadFigures,
    enter(b, s) {
      dispose();
      const k = new Kit();
      const pop = s.buildings.reduce((n, x) => n + x.pop, 0);
      buildRoom(k, interiorOf(b.kind), { b, pop, coarse, civ: s.civ, cheer: racing(s) });
      kit = k;
      buildingId = b.id;
      room = k.build(mats);
      for (const w of k.waters) {
        const mesh = new THREE.Mesh(w.geo, w.warm > 0.5 ? waterWarm : waterCold);
        mesh.renderOrder = 4;
        mesh.frustumCulled = false;
        room.add(mesh);
      }
      scene.add(room);
      figs = k.figs.map((f, i) => {
        const seed = frac(Math.sin((i + 1) * 127.1 + b.id * 3.7) * 43758.5453);
        let x = f.x;
        let z = f.z;
        // wanderers do not start in the doorway, in the visitor's face
        if (f.act === 'roam' && f.area && Math.hypot(x - k.start.x, z - k.start.z) < 2.6) {
          const far = Math.abs(f.area.z0 - k.start.z) > Math.abs(f.area.z1 - k.start.z) ? f.area.z0 : f.area.z1;
          const near = far === f.area.z0 ? f.area.z1 : f.area.z0;
          x = f.area.x0 + frac(seed * 7.3) * (f.area.x1 - f.area.x0);
          z = far + (near - far) * seed * 0.45;
        }
        return { ...f, seed, px: x, pz: z, heading: f.yaw, phase: 0, tx: x, tz: z, wait: seed * 3 };
      });
      pos.set(k.start.x, 0, k.start.z);
      floorY = k.floorAt(pos.x, pos.z) ?? 0;
      eyeY = floorY + EYE;
      yaw = k.start.yaw;
      pitch = 0;
    },
    leave() {
      dispose();
      buildingId = 0;
    },
    look(dxPx, dyPx) {
      yaw -= dxPx * 0.005;
      pitch = Math.min(Math.max(pitch - dyPx * 0.004, -60 * DEG), 70 * DEG);
    },
    move(forward, strafe, dt) {
      const len = Math.hypot(forward, strafe);
      if (len < 0.001 || !kit) return;
      const k = (WALK * Math.min(dt, 0.1)) / Math.max(len, 1);
      const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * strafe) * k;
      const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * strafe) * k;
      const fx = standable(pos.x + dx, pos.z, floorY);
      if (fx !== null) {
        pos.x += dx;
        floorY = fx;
      }
      const fz = standable(pos.x, pos.z + dz, floorY);
      if (fz !== null) {
        pos.z += dz;
        floorY = fz;
      }
    },
    debugView(x, z, y, p = 0) {
      pos.set(x, 0, z);
      floorY = kit?.floorAt(x, z) ?? floorY;
      yaw = y;
      pitch = p;
    },
    render(renderer, time, dt, tick) {
      if (!room || !kit) return;
      detailClock.value = time;
      light(time, tick);
      kit.tick?.(time, dt);

      const counts = new Map<string, number>();
      for (const f of figs) {
        const mesh = figMeshes.get(f.role) ?? figMeshes.get('settler');
        if (!mesh) continue;
        const role = figMeshes.has(f.role) ? f.role : 'settler';
        const i = counts.get(role) ?? 0;
        if (i >= FIG_CAP) continue;
        const a = animate(f, time, dt);
        const k = FIG_SCALE * (f.scale ?? 1) * (0.96 + f.seed * 0.08);
        if (f.lie) e.set(-Math.PI / 2, f.yaw, 0, 'YXZ');
        else e.set(a.lean, a.yaw, Math.sin(time * 0.6 + f.seed * 20) * 0.015, 'YXZ');
        m4.compose(v.set(a.x, a.y, a.z), q.setFromEuler(e), sc.set(k, k, k));
        mesh.setMatrixAt(i, m4);
        mesh.setColorAt(i, tintColor.set(f.tint ?? '#ffffff'));
        (mesh.geometry.attributes.walk as THREE.InstancedBufferAttribute).setX(i, f.phase);
        (mesh.geometry.attributes.gest as THREE.InstancedBufferAttribute).setX(i, a.gest);
        counts.set(role, i + 1);
      }
      for (const [role, mesh] of figMeshes) {
        mesh.count = counts.get(role) ?? 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.geometry.attributes.walk.needsUpdate = true;
        mesh.geometry.attributes.gest.needsUpdate = true;
      }

      const size = renderer.getSize(new THREE.Vector2());
      camera.aspect = size.x / Math.max(size.y, 1);
      // A tall phone screen sees very little sideways: widen the view a little.
      camera.fov = camera.aspect < 1 ? 82 : 72;
      camera.updateProjectionMatrix();
      eyeY += (floorY + EYE - eyeY) * (1 - Math.exp(-dt * 10));
      camera.position.set(pos.x, eyeY, pos.z);
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(v.copy(camera.position).add(dir));
      renderer.toneMappingExposure = 1;
      renderer.render(scene, camera);
    },
  };
}
