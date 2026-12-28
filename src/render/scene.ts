import * as THREE from 'three';
import { daylight, hourOf } from './daylight';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { fbm, foliageMaterial, treeModel, tuftGeometry, tuftMaterial, waterMaterial, type ModelKind } from './nature';
import { BIOMES, biomeOf, marsh, meadow as meadowRgb, msaaSamples, newFrameWatch, pickWeighted, reedsGrow, treeCumulative, watchFrame, type Biome } from './biome';
import { LAYER, applyDetail, detailClock, setDetail } from './textures';
import { Land, Level, levelOf } from '../sim/levels';
import { GameState, MAP_SIZE, T, hash, idx, inMap, KINDS } from '../sim/types';

export interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  resize(): void;
  /** Rebuild terrain, trees and rocks. Call on load and after clearing land. */
  setTerrain(s: GameState): void;
  /** Developer switch (?sandbox&look=<level>): draw the land of another level. `null` goes back to the level's own. */
  setLook(level: Level | null): void;
  tileAt(clientX: number, clientY: number, cam: THREE.Camera): { x: number; y: number } | null;
  groundAt(clientX: number, clientY: number, cam: THREE.Camera): THREE.Vector3 | null;
  /** Keep the shadow area centred on what the camera looks at. */
  focusShadows(x: number, z: number, radius: number): void;
  /** `tick` may carry a fraction so the light moves smoothly between simulation ticks. */
  update(time: number, s: GameState, tick?: number): void;
  /** Extra working light after dark. */
  setLamp(on: boolean): void;
  /** One texel per tile: white where something is built. */
  occupancy: THREE.Texture;
  /** Draw the town: through ambient occlusion on a computer, straight to the screen on a phone. */
  render(camera: THREE.Camera): void;
  /** Fog start and end distance from the camera. */
  setFog(near: number, far: number): void;
}

const SUN_BASE = new THREE.Color('#ffe9c4');
const HAZE_BASE = new THREE.Color('#c3d0d6');
const hemiSky = new THREE.Color();
const hemiGround = new THREE.Color();
const mixTo = (a: number, b: number, t: number): number => a + (b - a) * t;
export const WATER_LEVEL = -0.07;
/** Tiles of landscape drawn beyond each map edge at full detail. */
const MARGIN = 10;
const RIVER_HALF = 2.3;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

function blur(a: Float32Array, n: number, r: number): void {
  const tmp = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += a[y * n + Math.min(Math.max(x + k, 0), n - 1)];
        tmp[y * n + x] = sum / (2 * r + 1);
      }
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += tmp[Math.min(Math.max(y + k, 0), n - 1) * n + x];
        a[y * n + x] = sum / (2 * r + 1);
      }
  }
}

/** Height of the distant landscape: flat valley floor near the map and the river, hills beyond. */
function farHeight(x: number, z: number, land: Land): number {
  const dx = Math.max(-MARGIN - x, 0, x - (MAP_SIZE + MARGIN));
  const dz = Math.max(-MARGIN - z, 0, z - (MAP_SIZE + MARGIN));
  const d = Math.hypot(dx, dz);
  const river = land.river?.(z);
  // the floor stays flat out to the water's edge, however wide the river grows
  const valley = river ? smooth(6, 42, Math.max(0, Math.abs(x - river.x) - (river.half - RIVER_HALF))) : 1;
  // the open sea lies flat and low beyond a coast
  const out = land.coast === 'west' ? -x : land.coast === 'east' ? x - MAP_SIZE : land.coast === 'north' ? -z : land.coast === 'south' ? z - MAP_SIZE : -1;
  if (out > 0) return -0.6 * smooth(0, 6, out);
  const rise = smooth(8, 120, d) * valley * land.hills;
  return rise * (3 + 26 * fbm(x * 0.013 + 7, z * 0.013 + 3, 21, 5) + 4 * fbm(x * 0.06, z * 0.06, 23, 3)) - (d > 0 ? 0.004 : 0);
}

export function createView(canvas: HTMLCanvasElement): View {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  const haze = new THREE.Color('#c3d0d6');
  scene.background = haze;
  scene.fog = new THREE.Fog(haze, 70, 190);

  const WATER_ZENITH = new THREE.Color('#3f74b5');
  const WATER_HORIZON = new THREE.Color('#c9dbe6');
  // the look of the land being drawn: set by `applyBiome` whenever the level (or the look switch) changes
  let biome: Biome = BIOMES.iberian;
  let isMarsh = false;
  let look: Level | null = null;
  const pal = {} as Record<keyof Biome['ground'], THREE.Color>;
  const tmpRgb = { r: 0, g: 0, b: 0 };
  const sunTint = new THREE.Color();
  const tuftTint = new THREE.Color();
  const hazeShift = new THREE.Color();
  /** Meadow colour (linear) at a world position in the current biome. */
  const meadow = (x: number, z: number, dryness: number, out: THREE.Color): THREE.Color => {
    meadowRgb(x, z, dryness, biome.ground, tmpRgb);
    return out.setRGB(tmpRgb.r, tmpRgb.g, tmpRgb.b);
  };
  const sunDir = new THREE.Vector3(-0.62, 0.66, 0.42).normalize();
  const sky = new Sky();
  sky.scale.setScalar(550);
  sky.frustumCulled = false;
  const su = sky.material.uniforms;
  su.turbidity.value = 4.5;
  su.rayleigh.value = 1.1;
  su.mieCoefficient.value = 0.004;
  su.mieDirectionalG.value = 0.82;
  su.sunPosition.value.copy(sunDir);
  scene.add(sky);

  let lamp = false;
  const hemi = new THREE.HemisphereLight('#cfe0ff', '#9b8a62', 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe9c4', 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 4096);
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  // Soft shading in corners and under eaves, on computers only: a coarse pointer never builds the composer, so phones pay nothing.
  const noAO = new URLSearchParams(location.search).has('noao');
  /** Things the AO pass must not see: sky, water, leaf cards and grass tufts. */
  const aoNear: THREE.Object3D[] = []; // rebuilt with the terrain
  const aoFar: THREE.Object3D[] = []; // rebuilt with the distant landscape
  const AO_SCALE = 2;
  /** the composer draws at most this much per CSS pixel, however sharp the screen */
  const AO_MAX_RATIO = 1.5;
  let aoSamples = 4;
  let frames = newFrameWatch();
  let lastFrame = 0;
  const aoRatio = (): number => Math.min(renderer.getPixelRatio(), AO_MAX_RATIO);
  const aoSamplesNow = (): 2 | 4 => msaaSamples(window.innerWidth * window.innerHeight * aoRatio() ** 2);
  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let ao: GTAOPass | null = null;
  function makeComposer(camera: THREE.Camera): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // multisampled targets keep the edges smooth: `antialias` on the renderer does not reach the composer's own buffers
    const pr = aoRatio();
    aoSamples = aoSamplesNow();
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: aoSamples }));
    renderPass = new RenderPass(scene, camera);
    ao = new GTAOPass(scene, camera, w, h);
    // the occlusion is soft, so it is computed at half size and blended up: a quarter of the pixels
    const aoSetSize = ao.setSize.bind(ao);
    ao.setSize = (pw: number, ph: number): void => aoSetSize(Math.ceil(pw / AO_SCALE), Math.ceil(ph / AO_SCALE));
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 8 });
    ao.blendIntensity = 0.6;
    // GTAO redraws the scene with a plain normal material, which ignores leaf cut-outs and sway and would draw cards as solid
    // quads; the sky and water are not solid ground either. Keep them out of its depth and normal pass.
    const aoRender = ao.render.bind(ao);
    ao.render = (...a: Parameters<GTAOPass['render']>): void => {
      const hidden = [sky, ...aoNear, ...aoFar].filter((o) => o.visible);
      for (const o of hidden) o.visible = false;
      aoRender(...a);
      for (const o of hidden) o.visible = true;
    };
    composer.addPass(renderPass);
    composer.addPass(ao);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
  }

  const terrain = new THREE.Group();
  scene.add(terrain);

  const occData = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const occTex = new THREE.DataTexture(occData, MAP_SIZE, MAP_SIZE, THREE.RedFormat);
  occTex.magFilter = THREE.LinearFilter;
  occTex.minFilter = THREE.LinearFilter;
  occTex.needsUpdate = true;
  // the same map, blurred: the soft patch of trodden earth round every building and beside every road
  const wearData = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const wearTex = new THREE.DataTexture(wearData, MAP_SIZE, MAP_SIZE, THREE.RedFormat);
  wearTex.magFilter = THREE.LinearFilter;
  wearTex.minFilter = THREE.LinearFilter;
  wearTex.needsUpdate = true;
  const wearColor = new THREE.Color('#a88a5c');
  const landMat = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { gain: 1.3, bump: 0.05, grime: 0, sway: 0, wear: { mask: wearTex, size: MAP_SIZE, color: wearColor } });
  const barkMat = applyDetail(new THREE.MeshStandardMaterial({ color: '#7a6450', roughness: 1 }), { grime: 0, sway: 0, bump: 0.5 });
  const leafMat = foliageMaterial();
  const rockMat = applyDetail(new THREE.MeshStandardMaterial({ color: '#a59c8b', roughness: 1 }), { grime: 0, bump: 0.5 });
  const waterMat = waterMaterial(sunDir);
  const tuftMat = tuftMaterial(occTex, MAP_SIZE);
  const tuftGeo = tuftGeometry();

  // Tree shapes: only the kinds the biome grows are built (two variants each), so a land costs no more draw calls than it needs.
  interface Tree {
    kind: ModelKind;
    model: ReturnType<typeof treeModel>;
    /** Running total of the biome's weights up to and including this one. */
    upTo: number;
  }
  let treeModels: Tree[] = [];
  let treeUpTo: number[] = [];
  let reedModel: Tree | null = null;
  const rockGeo = new THREE.IcosahedronGeometry(0.5, 2);
  {
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 0.78 + fbm(x * 2.2 + 3, y * 2.2 + z * 1.7, 61, 3) * 0.5;
      p.setXYZ(i, x * k, y * k * 0.8, z * k);
    }
    rockGeo.computeVertexNormals();
  }
  setDetail(rockGeo, LAYER.marble, 1.5);
  // few, large faces: a crag has edges where a field stone is round
  const cragGeo = new THREE.IcosahedronGeometry(0.5, 1);
  {
    const p = cragGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 0.5 + fbm(x * 4 + 11, y * 4 + z * 3.1, 67, 2) * 1.1;
      p.setXYZ(i, x * k, y * k, z * k);
    }
    cragGeo.computeVertexNormals();
  }
  setDetail(cragGeo, LAYER.marble, 1.5);
  const shared = new Set<THREE.BufferGeometry>([rockGeo, cragGeo, tuftGeo]);
  const TINT: Record<ModelKind, { hue: number; sat: number; light: number; spread: number }> = {
    stonepine: { hue: 0.22, sat: 0.38, light: 0.62, spread: 0.16 },
    broadleaf: { hue: 0.22, sat: 0.38, light: 0.62, spread: 0.16 },
    cypress: { hue: 0.22, sat: 0.4, light: 0.42, spread: 0.16 },
    holmoak: { hue: 0.25, sat: 0.3, light: 0.4, spread: 0.14 },
    olive: { hue: 0.2, sat: 0.2, light: 0.66, spread: 0.12 },
    spruce: { hue: 0.3, sat: 0.34, light: 0.36, spread: 0.12 },
    birch: { hue: 0.17, sat: 0.5, light: 0.64, spread: 0.16 },
    reeds: { hue: 0.17, sat: 0.4, light: 0.6, spread: 0.16 },
  };
  const BIRCH_BARK = new THREE.Color(1.9, 1.85, 1.75);
  /** A tree's leaf tint: a hue near the land's own green, by kind. `far` darkens the distant woods a little. */
  function leafTint(kind: ModelKind, u: number, v: number, far = false): THREE.Color {
    const t = TINT[kind];
    const lush = pal.lush.getHSL({ h: 0, s: 0, l: 0 });
    return new THREE.Color().setHSL(t.hue + (lush.h - 0.22) * 0.5 + u * 0.08, t.sat, (t.light + v * t.spread) * (far ? 0.9 : 1));
  }
  /** One of the biome's trees, by weight: `u` in 0..1 picks. */
  function pickTree(u: number): Tree {
    return treeModels[pickWeighted(treeUpTo, u)];
  }
  function applyBiome(b: Biome, wet: boolean): void {
    biome = b;
    isMarsh = wet;
    for (const k of Object.keys(b.ground) as (keyof Biome['ground'])[]) (pal[k] ??= new THREE.Color()).set(b.ground[k]);
    // trees
    for (const t of [...treeModels, ...(reedModel ? [reedModel] : [])]) {
      shared.delete(t.model.wood);
      shared.delete(t.model.leaves);
      t.model.wood.dispose();
      t.model.leaves.dispose();
    }
    treeModels = [];
    // each kind in two variants; the weight is split between them
    treeModels = treeCumulative(b.trees).map(({ kind, upTo }, i) => ({ kind, model: treeModel(kind, i % 2), upTo }));
    treeUpTo = treeModels.map((t) => t.upTo);
    reedModel = wet ? { kind: 'reeds', model: treeModel('reeds', 0), upTo: 0 } : null;
    for (const t of [...treeModels, ...(reedModel ? [reedModel] : [])]) {
      shared.add(t.model.wood);
      shared.add(t.model.leaves);
    }
    // light, sky, water and rock
    const su = sky.material.uniforms;
    su.turbidity.value = b.sky.turbidity;
    su.rayleigh.value = b.sky.rayleigh;
    rockMat.color.set(b.rock);
    tuftTint.set(b.tuft);
    wearColor.set(b.ground.worn);
    WATER_ZENITH.set(b.water.zenith);
    WATER_HORIZON.set(b.water.horizon);
    // the daylight table is written for the south: what the biome changes is worked out against it
    sunTint.set(b.sun.color);
    hazeShift.set(b.sky.haze);
  }

  // ---- distant landscape: drawn again only when the level changes
  const distant = new THREE.Group();
  scene.add(distant);
  let drawnLevel = '';
  function drawDistant(land: Land): void {
    aoFar.length = 0;
    for (const c of distant.children.slice()) {
      distant.remove(c);
      const mesh = c as THREE.Mesh;
      if (!shared.has(mesh.geometry)) mesh.geometry.dispose();
    }
    const CELL = 2.5;
    const N = 160;
    // centred on the middle of the map
    const x0 = MAP_SIZE / 2 - (N * CELL) / 2;
    const pos = new Float32Array((N + 1) * (N + 1) * 3);
    const col = new Float32Array((N + 1) * (N + 1) * 3);
    const c = new THREE.Color();
    const woods = pal.forest.clone().multiplyScalar(0.9);
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = x0 + i * CELL;
        const z = x0 + j * CELL;
        const o = (j * (N + 1) + i) * 3;
        const h = farHeight(x, z, land);
        pos[o] = x;
        pos[o + 1] = h;
        pos[o + 2] = z;
        meadow(x, z, land.dryness, c);
        c.lerp(woods, smooth(0.5, 0.62, fbm(x * 0.03, z * 0.03, 41, 3)) * smooth(0.5, 4, h) * 0.8 * (1 - 0.6 * land.dryness));
        c.lerp(pal.rock, smooth(15, 26, h) * 0.6);
        col[o] = c.r;
        col[o + 1] = c.g;
        col[o + 2] = c.b;
      }
    const index: number[] = [];
    const lo = (-MARGIN - x0) / CELL;
    const hi = (MAP_SIZE + MARGIN - x0) / CELL;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        if (i >= lo && i < hi && j >= lo && j < hi) continue;
        const a = j * (N + 1) + i;
        index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    setDetail(geo, LAYER.grass, 0.35);
    const far = new THREE.Mesh(geo, landMat);
    far.receiveShadow = true;
    distant.add(far);

    // woods on the slopes
    const lists: THREE.Matrix4[][] = treeModels.map(() => []);
    const tints: THREE.Color[][] = treeModels.map(() => []);
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const total = Math.round((coarse ? 500 : 1500) * (1 - 0.7 * land.dryness));
    for (let k = 0, placed = 0; k < 30000 && placed < total; k++) {
      const a = hash(k, 1, 301) * Math.PI * 2;
      const rad = 46 + hash(k, 2, 301) * 110;
      const x = MAP_SIZE / 2 + Math.cos(a) * rad;
      const z = MAP_SIZE / 2 + Math.sin(a) * rad;
      const h = farHeight(x, z, land);
      if (h < 0.3 || h > 20 || fbm(x * 0.03, z * 0.03, 41, 3) < 0.5) continue;
      const m = treeModels.indexOf(pickTree(hash(k, 3, 301)));
      const sc = 1.6 + hash(k, 4, 301) * 1.6;
      q.setFromAxisAngle(up, hash(k, 5, 301) * 6.283);
      lists[m].push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.05, z), q, new THREE.Vector3(sc, sc, sc)));
      tints[m].push(leafTint(treeModels[m].kind, hash(k, 6, 301), hash(k, 7, 301), true));
      placed++;
    }
    lists.forEach((list, m) => {
      if (!list.length) return;
      const lm = new THREE.InstancedMesh(treeModels[m].model.leaves, leafMat, list.length);
      const wm = new THREE.InstancedMesh(treeModels[m].model.wood, barkMat, list.length);
      list.forEach((mm, i) => {
        lm.setMatrixAt(i, mm);
        wm.setMatrixAt(i, mm);
        lm.setColorAt(i, tints[m][i]);
        if (treeModels[m].kind === 'birch') wm.setColorAt(i, BIRCH_BARK);
      });
      lm.frustumCulled = wm.frustumCulled = false;
      distant.add(lm, wm);
      aoFar.push(lm);
    });

    if (land.coast) {
      // the sea beyond the edge of the map, as one broad sheet of water
      const far = x0 + N * CELL;
      const [ax, bx, az, bz] = { west: [x0, 0, x0, far], east: [MAP_SIZE, far, x0, far], north: [x0, far, x0, 0], south: [x0, far, MAP_SIZE, far] }[land.coast];
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute([ax, 0.012, az, ax, 0.012, bz, bx, 0.012, az, bx, 0.012, bz], 3));
      sg.setAttribute('depth', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
      sg.setIndex([0, 1, 2, 2, 1, 3]);
      const sea = new THREE.Mesh(sg, waterMat);
      sea.frustumCulled = false;
      distant.add(sea);
      aoFar.push(sea);
    }
    const water = land.river;
    if (!water) return;
    // the river running on down the valley, beyond the detailed ground
    const rp: number[] = [];
    const rd: number[] = [];
    const ri: number[] = [];
    for (const [za, zb] of [[x0, -MARGIN], [MAP_SIZE + MARGIN, x0 + N * CELL]]) {
      const base = rp.length / 3;
      const steps = Math.ceil((zb - za) / 1.5);
      for (let k = 0; k <= steps; k++) {
        const z = za + ((zb - za) * k) / steps;
        const { x: cx, half } = water(z);
        rp.push(cx - half, 0.012, z, cx, 0.012, z, cx + half, 0.012, z);
        rd.push(0, 1, 0);
        if (k < steps) {
          const a = base + k * 3;
          ri.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
        }
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    rg.setAttribute('depth', new THREE.Float32BufferAttribute(rd, 1));
    rg.setIndex(ri);
    const ribbon = new THREE.Mesh(rg, waterMat);
    ribbon.frustumCulled = false;
    distant.add(ribbon);
    aoFar.push(ribbon);
  }

  function setTerrain(s: GameState): void {
    aoNear.length = 0;
    for (const c of terrain.children.slice()) {
      terrain.remove(c);
      const mesh = c as THREE.Mesh;
      if (!shared.has(mesh.geometry)) mesh.geometry.dispose();
    }
    const level = look ?? levelOf(s);
    const { land: country } = level;
    const wantBiome = biomeOf(level);
    const key = `${level.id}:${wantBiome.id}:${marsh(level)}`;
    if (key !== drawnLevel) {
      drawnLevel = key;
      applyBiome(wantBiome, marsh(level));
      drawDistant(country);
    }
    const F = coarse ? 2 : 4;
    const W = MAP_SIZE + MARGIN * 2;
    const C = W * F; // fine cells per side
    const V = C + 1;
    const tileOr = (x: number, y: number): number => {
      if (inMap(x, y)) return s.tiles[idx(x, y)];
      if ((country.coast === 'west' && x < 0) || (country.coast === 'east' && x >= MAP_SIZE) || (country.coast === 'north' && y < 0) || (country.coast === 'south' && y >= MAP_SIZE)) return T.water;
      const river = country.river?.(y + 0.5);
      return river && Math.abs(x + 0.5 - river.x) < river.half ? T.water : T.grass;
    };
    const masks = [T.water, T.fertile, T.forest, T.rock].map((kind) => {
      const a = new Float32Array(C * C);
      for (let cy = 0; cy < C; cy++)
        for (let cx = 0; cx < C; cx++) a[cy * C + cx] = tileOr(Math.floor(cx / F) - MARGIN, Math.floor(cy / F) - MARGIN) === kind ? 1 : 0;
      blur(a, C, Math.max(1, Math.round(F * 0.75)));
      return a;
    });
    const at = (m: Float32Array, vx: number, vy: number): number => {
      const x1 = Math.min(vx, C - 1);
      const y1 = Math.min(vy, C - 1);
      const x0 = Math.max(vx - 1, 0);
      const y0 = Math.max(vy - 1, 0);
      return (m[y0 * C + x0] + m[y0 * C + x1] + m[y1 * C + x0] + m[y1 * C + x1]) / 4;
    };
    const pos = new Float32Array(V * V * 3);
    const col = new Float32Array(V * V * 3);
    const det = new Float32Array(V * V * 2);
    const wet = new Float32Array(V * V);
    const c = new THREE.Color();
    for (let vy = 0; vy < V; vy++)
      for (let vx = 0; vx < V; vx++) {
        const x = vx / F - MARGIN;
        const z = vy / F - MARGIN;
        const w = at(masks[0], vx, vy);
        const i = vy * V + vx;
        wet[i] = w;
        meadow(x, z, country.dryness, c);
        c.lerp(pal.fertile, at(masks[1], vx, vy) * 0.85);
        c.lerp(pal.forest, at(masks[2], vx, vy) * 0.8);
        const rock = at(masks[3], vx, vy);
        c.lerp(pal.rock, smooth(0.25, 0.7, rock + (fbm(x * 0.9, z * 0.9, 77, 2) - 0.5) * 0.4));
        c.lerp(pal.sand, smooth(0.22, 0.5, w + (fbm(x * 1.3, z * 1.3, 78, 2) - 0.5) * 0.2));
        c.lerp(pal.mud, smooth(0.6, 0.95, w));
        c.multiplyScalar(0.95 + hash(vx, vy, 33) * 0.1);
        pos[i * 3] = x;
        pos[i * 3 + 1] = -0.42 * smooth(0.5, 0.95, w);
        pos[i * 3 + 2] = z;
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
        det[i * 2] = LAYER.grass;
        det[i * 2 + 1] = 0.55;
      }
    const index: number[] = [];
    const windex: number[] = [];
    for (let y = 0; y < C; y++)
      for (let x = 0; x < C; x++) {
        const a = y * V + x;
        index.push(a, a + V, a + 1, a + 1, a + V, a + V + 1);
        if (Math.max(wet[a], wet[a + 1], wet[a + V], wet[a + V + 1]) > 0.5) windex.push(a, a + V, a + 1, a + 1, a + V, a + V + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    geo.setAttribute('detail', new THREE.BufferAttribute(det, 2));
    geo.setAttribute('fnormal', geo.attributes.normal.clone());
    const land = new THREE.Mesh(geo, landMat);
    land.receiveShadow = true;
    terrain.add(land);

    const wpos = pos.slice();
    const depth = new Float32Array(V * V);
    for (let i = 0; i < V * V; i++) {
      wpos[i * 3 + 1] = WATER_LEVEL;
      depth[i] = smooth(0.6, 0.95, wet[i]);
    }
    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
    wgeo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    wgeo.setIndex(windex);
    const water = new THREE.Mesh(wgeo, waterMat);
    water.renderOrder = 2;
    terrain.add(water);
    aoNear.push(water);

    // Trees, rocks and grass.
    const treeLists: THREE.Matrix4[][] = treeModels.map(() => []);
    const treeTints: THREE.Color[][] = treeModels.map(() => []);
    const rocks: THREE.Matrix4[] = [];
    const crags: THREE.Matrix4[] = [];
    const cragTints: THREE.Color[] = [];
    const reeds: THREE.Matrix4[] = [];
    const reedTints: THREE.Color[] = [];
    const tufts: THREE.Matrix4[] = [];
    const tuftTints: THREE.Color[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const perTile = coarse ? 2 : 6;
    for (let y = -MARGIN; y < MAP_SIZE + MARGIN; y++)
      for (let x = -MARGIN; x < MAP_SIZE + MARGIN; x++) {
        const t = tileOr(x, y);
        if (t === T.forest) {
          const count = 1 + Math.floor(hash(x, y, 40) * 2.2);
          for (let k = 0; k < count; k++) {
            const px = x + 0.15 + hash(x, y, 41 + k) * 0.7;
            const pz = y + 0.15 + hash(x, y, 51 + k) * 0.7;
            const sc = 0.8 + hash(x, y, 61 + k) * 0.5;
            const m = treeModels.indexOf(pickTree(hash(x, y, 95 + k)));
            q.setFromAxisAngle(up, hash(x, y, 91 + k) * 6.28);
            treeLists[m].push(new THREE.Matrix4().compose(new THREE.Vector3(px, 0, pz), q, new THREE.Vector3(sc, sc * (0.9 + hash(x, y, 63 + k) * 0.25), sc)));
            treeTints[m].push(leafTint(treeModels[m].kind, hash(x, y, 71 + k), hash(x, y, 81 + k)));
          }
        } else if (t === T.rock) {
          // inside a mass of rock the crags stand high; its fringe keeps to ordinary stones
          if (country.crags && [tileOr(x - 1, y), tileOr(x + 1, y), tileOr(x, y - 1), tileOr(x, y + 1)].filter((n) => n === T.rock).length >= 3) {
            // mostly modest, now and then a tall one, and never quite on the grid
            const big = hash(x, y, 220) ** 2;
            const sc = 0.9 + big * 0.7;
            q.setFromEuler(new THREE.Euler((hash(x, y, 221) - 0.5) * 0.7, hash(x, y, 222) * 6.28, (hash(x, y, 223) - 0.5) * 0.7));
            const at = new THREE.Vector3(x + 0.35 + hash(x, y, 225) * 0.3, sc * 0.1, y + 0.35 + hash(x, y, 226) * 0.3);
            crags.push(new THREE.Matrix4().compose(at, q, new THREE.Vector3(sc, sc * (0.6 + big + hash(x, y, 224) * 0.5), sc)));
            cragTints.push(new THREE.Color().setHSL(0.09, 0.08, 0.5 + hash(x, y, 227) * 0.28));
          }
          const count = Math.floor(hash(x, y, 42) * 2.6);
          for (let k = 0; k < count; k++) {
            const sc = 0.18 + hash(x, y, 43 + k) * 0.4;
            q.setFromEuler(new THREE.Euler(hash(x, y, 44 + k) * 3, hash(x, y, 45 + k) * 6, hash(x, y, 46 + k) * 3));
            rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.25 + hash(x, y, 47 + k) * 0.5, sc * 0.12, y + 0.25 + hash(x, y, 48 + k) * 0.5), q, new THREE.Vector3(sc, sc * 0.7, sc)));
          }
        }
        if (reedsGrow(isMarsh, t, [tileOr(x - 1, y), tileOr(x + 1, y), tileOr(x, y - 1), tileOr(x, y + 1)], hash(x, y, 230), T)) {
          const sc = 0.8 + hash(x, y, 231) * 0.7;
          q.setFromAxisAngle(up, hash(x, y, 232) * 6.28);
          reeds.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.2 + hash(x, y, 233) * 0.6, 0, y + 0.2 + hash(x, y, 234) * 0.6), q, new THREE.Vector3(sc, sc * (0.8 + hash(x, y, 235) * 0.6), sc)));
          reedTints.push(leafTint('reeds', hash(x, y, 236), hash(x, y, 237)));
        }
        if (t === T.water || t === T.rock) continue;
        for (let k = 0; k < perTile; k++) {
          const px = x + hash(x, y, 140 + k);
          const pz = y + hash(x, y, 150 + k);
          // grass grows in drifts, not evenly
          if (fbm(px * 0.35, pz * 0.35, 88, 2) < 0.42 + hash(x, y, 160 + k) * 0.2) continue;
          const vx = Math.round((px + MARGIN) * F);
          const vy = Math.round((pz + MARGIN) * F);
          if (wet[vy * V + vx] > 0.3) continue;
          const sc = 0.5 + hash(x, y, 170 + k) * 0.8;
          q.setFromAxisAngle(up, hash(x, y, 180 + k) * 6.28);
          tufts.push(new THREE.Matrix4().compose(new THREE.Vector3(px, 0, pz), q, new THREE.Vector3(sc, sc * (0.5 + hash(x, y, 190 + k) * 0.6), sc)));
          const tc = meadow(px, pz, country.dryness, new THREE.Color());
          if (t === T.fertile) tc.lerp(pal.fertile, 0.8);
          if (t === T.forest) tc.lerp(pal.forest, 0.7);
          tc.lerp(tuftTint, 0.45);
          tuftTints.push(tc.multiplyScalar(1.2 + hash(x, y, 200 + k) * 0.2));
        }
      }
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[], shadow = true): void => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => {
        im.setMatrixAt(i, mm);
        if (colors) im.setColorAt(i, colors[i]);
      });
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.frustumCulled = false;
      terrain.add(im);
      if (mat === leafMat || mat === tuftMat) aoNear.push(im);
    };
    treeModels.forEach((tm, m) => {
      add(tm.model.wood, barkMat, treeLists[m], tm.kind === 'birch' ? treeLists[m].map(() => BIRCH_BARK) : undefined);
      add(tm.model.leaves, leafMat, treeLists[m], treeTints[m]);
    });
    if (reedModel) add(reedModel.model.leaves, leafMat, reeds, reedTints, false);
    add(rockGeo, rockMat, rocks);
    add(cragGeo, rockMat, crags, cragTints);
    add(tuftGeo, tuftMat, tufts, tuftTints, false);
  }

  let occSum = -1;
  function syncOccupancy(s: GameState): void {
    let sum = s.rubble.length;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] !== 0) sum += i + 1;
    if (sum === occSum) return;
    occSum = sum;
    for (let i = 0; i < s.occ.length; i++) occData[i] = s.occ[i] !== 0 ? 255 : 0;
    for (const i of s.rubble) occData[i] = 255;
    occTex.needsUpdate = true;
    const soft = new Float32Array(MAP_SIZE * MAP_SIZE);
    for (let i = 0; i < soft.length; i++) soft[i] = occData[i] / 255;
    blur(soft, MAP_SIZE, 2);
    for (let i = 0; i < soft.length; i++) wearData[i] = Math.min(255, Math.round(soft[i] * 255 * 1.6));
    wearTex.needsUpdate = true;
  }

  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  function groundAt(clientX: number, clientY: number, cam: THREE.Camera): THREE.Vector3 | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    return ray.ray.intersectPlane(ground, new THREE.Vector3());
  }

  // Night sky: stars that ride with the camera and fade in after dusk.
  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const a = hash(i, 1, 91) * Math.PI * 2;
    const h = 0.04 + hash(i, 2, 91) * 0.96; // none below the horizon
    const r = Math.sqrt(1 - h * h);
    starPos.set([Math.cos(a) * r * 300, h * 300, Math.sin(a) * r * 300], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -1;
  stars.onBeforeRender = (_r, _s, cam) => void stars.matrixWorld.setPosition(cam.position);
  scene.add(stars);

  // Lamps: a warm glow at the door of every lived-in house and working building once it is dark.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 64;
  const gc = glowCanvas.getContext('2d')!;
  const grad = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,214,150,1)');
  grad.addColorStop(0.25, 'rgba(255,170,80,0.55)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  gc.fillStyle = grad;
  gc.fillRect(0, 0, 64, 64);
  const MAX_LAMPS = 1200;
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_LAMPS * 3), 3));
  const lampMat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(glowCanvas), size: 1.15, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false });
  const lamps = new THREE.Points(lampGeo, lampMat);
  lamps.frustumCulled = false;
  lamps.renderOrder = 4;
  lamps.visible = false;
  scene.add(lamps);
  let lampKey = '';
  function syncLamps(s: GameState): void {
    const key = `${s.buildings.length}:${s.nextId}:${Math.floor(s.tick / 50)}`;
    if (key === lampKey) return;
    lampKey = key;
    const pos = lampGeo.attributes.position as THREE.BufferAttribute;
    let n = 0;
    for (const b of s.buildings) {
      if (n >= MAX_LAMPS) break;
      const lit = b.kind === 'house' ? b.pop > 0 : b.staffed;
      if (!lit) continue;
      const size = KINDS[b.kind].size;
      // a little off centre so neighbours' lamps do not line up like a runway
      pos.setXYZ(n++, b.x + size / 2 + (hash(b.id, 5, 93) - 0.5) * 0.5 * size, 0.2 + size * 0.06, b.y + size / 2 + (hash(b.id, 6, 93) - 0.5) * 0.5 * size);
    }
    lampGeo.setDrawRange(0, n);
    pos.needsUpdate = true;
  }

  return {
    renderer,
    scene,
    occupancy: occTex,
    render(camera) {
      if (coarse || noAO || frames.off) return renderer.render(scene, camera);
      const now = performance.now();
      if (lastFrame) frames = watchFrame(frames, now - lastFrame);
      lastFrame = now;
      if (frames.off) {
        // too slow on this screen: leave AO for the rest of the session and free its buffers
        composer?.dispose();
        composer = null;
        return renderer.render(scene, camera);
      }
      if (!composer) makeComposer(camera);
      renderPass!.camera = camera;
      ao!.camera = camera;
      composer!.render();
    },
    setTerrain,
    setLook(level) {
      look = level;
    },
    groundAt,
    resize() {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      if (composer && aoSamplesNow() !== aoSamples) {
        // the sample count is fixed when the buffers are made: crossing the pixel budget makes them again, on the next frame
        composer.dispose();
        composer = null;
        return;
      }
      composer?.setPixelRatio(aoRatio());
      composer?.setSize(window.innerWidth, window.innerHeight);
    },
    tileAt(clientX, clientY, cam) {
      const p = groundAt(clientX, clientY, cam);
      if (!p) return null;
      const x = Math.floor(p.x);
      const y = Math.floor(p.z);
      return inMap(x, y) ? { x, y } : null;
    },
    focusShadows(x, z, radius) {
      const r = Math.min(Math.max(radius, 10), 40);
      const cam = sun.shadow.camera;
      if (cam.right !== r) {
        cam.left = -r;
        cam.right = r;
        cam.top = r;
        cam.bottom = -r;
        cam.near = 1;
        cam.far = 220;
        cam.updateProjectionMatrix();
      }
      // Snap to whole tiles so shadows do not shimmer while panning.
      const fx = Math.round(x);
      const fz = Math.round(z);
      sun.target.position.set(fx, 0, fz);
      sun.position.set(fx, 0, fz).addScaledVector(sunDir, 110);
    },
    setFog(near, far) {
      const fog = scene.fog as THREE.Fog;
      fog.near = near * (biome.sky.fogNear / 70);
      fog.far = far * (biome.sky.fogFar / 190);
    },
    setLamp(on) {
      lamp = on;
    },
    update(time, s, tick = s.tick) {
      detailClock.value = time;
      waterMat.uniforms.uTime.value = time;
      // Time of day: move the sun (or moon), and recolour the light, sky and haze to match.
      const d = daylight(hourOf(tick), lamp);
      // the table is for the south; the biome bends it by day and leaves the night alone
      const day = 1 - d.night;
      const lowSun = 1 - smooth(0.1, 0.5, d.sun.y);
      const lift = d.sun.y > 0 ? biome.sun.elevation : 1;
      sunDir.set(d.light.x, Math.max(d.light.y * lift, 0.2), d.light.z).normalize();
      su.sunPosition.value.set(d.sun.x, d.sun.y * lift, d.sun.z).normalize();
      sun.color.setRGB(d.lightColor.r * mixTo(1, sunTint.r / SUN_BASE.r, day), d.lightColor.g * mixTo(1, sunTint.g / SUN_BASE.g, day), d.lightColor.b * mixTo(1, sunTint.b / SUN_BASE.b, day));
      sun.intensity = d.intensity * mixTo(1, biome.sun.intensity / 3.1, day);
      hemiSky.set(biome.hemi.sky);
      hemiGround.set(biome.hemi.ground);
      hemi.color.setRGB(d.skyColor.r, d.skyColor.g, d.skyColor.b).lerp(hemiSky, day * 0.5);
      hemi.groundColor.setRGB(d.groundColor.r, d.groundColor.g, d.groundColor.b).lerp(hemiGround, day * 0.5);
      hemi.intensity = d.ambient * mixTo(1, biome.hemi.intensity / 1.15, day);
      const k = day * (1 - 0.6 * lowSun);
      haze.setRGB(d.haze.r + (hazeShift.r - HAZE_BASE.r) * k, d.haze.g + (hazeShift.g - HAZE_BASE.g) * k, d.haze.b + (hazeShift.b - HAZE_BASE.b) * k);
      (scene.fog as THREE.Fog).color.copy(haze);
      renderer.toneMappingExposure = d.exposure + (biome.exposure - 0.92) * day;
      const wu = waterMat.uniforms;
      wu.uSun.value.copy(sunDir);
      const dim = 1 - 0.86 * d.night;
      wu.uZenith.value.copy(WATER_ZENITH).multiplyScalar(dim);
      wu.uHorizon.value.setRGB(d.haze.r, d.haze.g, d.haze.b).lerp(WATER_HORIZON, 1 - d.night);
      syncOccupancy(s);
      starMat.opacity = d.night * 0.95;
      stars.visible = d.night > 0.02;
      lamps.visible = d.night > 0.05;
      lampMat.opacity = d.night * 0.75;
      if (lamps.visible) syncLamps(s);
    },
  };
}
