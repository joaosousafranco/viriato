import { CIVS, type CivId } from '../sim/civs';
import { roadStyleOf } from './biome';
import { berthModel } from './berths';
import { norsePieces, pieceFor } from './norsePieces';
import { sailing } from '../sim/seasons';
import { ROME_ART, fallbackFolders, modelUrl } from './modelUrl';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CROP_KINDS, cropStage } from '../sim/crops';
import { berthOf, quaysides } from '../sim/sea';
import { sickNow } from '../sim/sickness';
import { waterworks } from '../sim/water';
import { wallStage } from '../sim/walls';
import { roadNear, roadNextTo } from '../sim/paths';
import { LAYER, applyDetail, detailFor, setDetail } from './textures';
import { Building, GameState, KINDS, Kind, MAP_SIZE, ROAD, T, TILE_KINDS, WALL, hash, idx } from '../sim/types';

export interface BuildingLayer {
  sync(s: GameState, seconds?: number): void;
  setGhost(kind: Kind | 'clear' | 'demolish' | null, tiles: { x: number; y: number; ok: boolean }[], turns?: number): void;
}

/** A great work is drawn by how many of its four stages are built: `<kind>_stage1` for none, `_stage4` for three, the plain kind when finished. */
const WORK_MODELS = (['cryptoporticus', 'greattheatre', 'jarlshall'] as const).flatMap((k) => [k, ...[1, 2, 3, 4].map((n) => `${k}_stage${n}`)]);

/** The Norse buildings of the sea: the boat shed and a hull on its stocks beside it, and the fish rack loaded and bare. */
const NORSE_MODELS = ['boatshed', 'boatshed_berth1', 'boatshed_berth2', 'boatshed_stocks', 'fishrack', 'fishrack_bare'];

/** What stands in for a Norse model that is not there, so a missing file never leaves a hole in the town. */
const STAND_IN: Record<string, string> = { boatshed: 'dock', fishrack: 'fishery', fishrack_bare: 'fishery' };

const BUILDING_MODELS = ['house0', 'house1', 'house2', 'house3', 'house4', 'house5', 'house6', 'house7', 'house8', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum', 'baths', 'clinic', 'school', 'theatre', 'garden', 'amphitheatre', 'library', 'barber', 'temple', 'fountain', 'statue', 'plaza', 'rubble', 'orchard', 'pigfarm', 'fishery', 'olivegrove', 'vineyard', 'claypit', 'lumberyard', 'mine', 'pottery', 'oilpress', 'winery', 'carpenter', 'smithy', 'warehouse', 'tradepost', 'dock', 'reservoir', 'circus', 'curia', 'engineer', 'arch', 'tower', 'fort', ...NORSE_MODELS, ...WORK_MODELS];

/** The kind a model belongs to: `house3` is a house, `farm_crop2` a farm, `greattheatre_stage1` a great theatre. */
export const kindOfModel = (name: string): string => name.replace(/_(crop|stage)\d$/, '').replace(/_(stocks|bare|berth\d)$/, '').replace(/^house\d$/, 'house');

/** The models a civilization has use for: only those of the kinds it can build, so no model is asked for that it will never have. */
export const modelsFor = (art: string, names: readonly string[]): string[] => {
  const civ = CIVS.find((c) => c.art === art);
  return names.filter((n) => n === 'rubble' || !civ || (civ.kinds as readonly string[]).includes(kindOfModel(n)));
};

/** The crop on a farm is its own model, one for each stage, drawn over the farm. */
const CROP_MODELS = CROP_KINDS.flatMap((k) => [0, 1, 2, 3].map((n) => `${k}_crop${n}`));

const loader = new GLTFLoader();
const material = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));

const cache = new Map<string, Promise<THREE.BufferGeometry>>();

/** Load a model (once) and flatten it into one geometry with baked vertex colours. */
export function loadModel(name: string, art = 'models'): Promise<THREE.BufferGeometry> {
  const key = `${art}/${name}`;
  if (!cache.has(key)) cache.set(key, fetchModel(name, art));
  return cache.get(key)!;
}

/** A farm with its crop ripe, as one piece: for menu pictures and the placement preview. */
async function loadWhole(name: string, art: string): Promise<THREE.BufferGeometry> {
  const base = await loadModel(name, art);
  if (!CROP_KINDS.includes(name as Kind)) return base;
  const crop = await loadModel(`${name}_crop3`, art).catch(() => null);
  return crop ? mergeGeometries([base, crop]) : base;
}

/** Small pictures of the models for the build menu, as data URLs. */
export async function renderThumbnails(names: string[], art = 'models'): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(128, 128, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a55', 1.6));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.4);
  sun.position.set(-2, 4, 3);
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const mesh = new THREE.Mesh<THREE.BufferGeometry>(new THREE.BufferGeometry(), material);
  scene.add(mesh);
  for (const name of modelsFor(art, names)) {
    const geo = await loadWhole(name, art).catch(() => null);
    if (!geo) continue;
    mesh.geometry = geo;
    mesh.geometry.computeBoundingSphere();
    const bs = mesh.geometry.boundingSphere!;
    const r = bs.radius * 0.92;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.updateProjectionMatrix();
    cam.position.set(bs.center.x + 6, bs.center.y + 5.5, bs.center.z + 8);
    cam.lookAt(bs.center);
    renderer.render(scene, cam);
    out[name] = canvas.toDataURL('image/png');
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}

/** The colour a civilization's placeholder art is tinted by: Rome's models drawn for another civilization wear it. */
const tintOf = (art: string): THREE.Color => new THREE.Color(CIVS.find((c) => c.art === art)?.tint ?? 0xffffff);
const warned = new Set<string>();

/** Load a model from the civilization's own folder; failing that, Rome's, tinted. Rome's own models are never tinted. */
async function loadGltf(name: string, art: string): Promise<{ gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>>; tint: THREE.Color | null }> {
  let failure: unknown;
  for (const folder of fallbackFolders(art)) {
    try {
      const gltf = await loader.loadAsync(modelUrl(import.meta.env.BASE_URL, folder, name));
      const borrowed = folder === ROME_ART && art !== ROME_ART;
      if (borrowed && import.meta.env.DEV && !warned.has(`${art}/${name}`)) {
        warned.add(`${art}/${name}`);
        console.warn(`no ${art}/${name}.glb yet: using Rome's, tinted`);
      }
      return { gltf, tint: borrowed ? tintOf(art) : null };
    } catch (err) {
      failure = err;
    }
  }
  throw failure;
}

async function fetchModel(name: string, art: string): Promise<THREE.BufferGeometry> {
  const { gltf, tint } = await loadGltf(name, art);
  const parts: THREE.BufferGeometry[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    // Baked ambient occlusion arrives as a vertex colour; fold it into the material colour below.
    const ao = g.attributes.color as THREE.BufferAttribute | undefined;
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const color = tint ? mat.color.clone().multiply(tint) : mat.color;
    const [layer, scale] = detailFor(mat.name);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const det = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const k = ao ? ao.getX(i) : 1;
      col.set([color.r * k, color.g * k, color.b * k], i * 3);
      det.set([layer, scale], i * 2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('detail', new THREE.BufferAttribute(det, 2));
    // Keep the true face normals for texture projection, then round the shading over bevels.
    g.setAttribute('fnormal', g.attributes.normal.clone());
    // People are organic: smooth right across. Buildings keep their corners.
    parts.push(toCreasedNormals(g, name.startsWith('walker_') ? 1.45 : 0.95));
  });
  return mergeGeometries(parts);
}

export function modelMaterial(): THREE.Material {
  return material;
}

/** A fish rack is full when it has people at it and stockfish on its racks. */
const racked = (b: Building): boolean => b.staffed && (b.goods.stockfish ?? 0) > 0;

/** A boat shed's crew have begun the hull: all its goods are in and the work has started. */
const hullOnStocks = (b: Building): boolean => (b.fleet?.worked ?? 0) > 0;

/** The model a boat shed is drawn as: with its hulls in their berths in winter. */
const shedName = (s: GameState, b: Building): string => berthModel(sailing(s.tick), b.fleet?.ships ?? 0);

const quays = new WeakMap<Building, number>();

/** Quarter turns so the model's front (+z) faces the nearest road. */
export function facing(s: GameState, b: Building): number {
  const size = KINDS[b.kind].size;
  if (b.kind === 'dock' || b.kind === 'boatshed') {
    // the quay is at the back: turn it to where the ships lie, and keep it there if a bridge cuts them off
    let turns = quays.get(b);
    if (turns === undefined) quays.set(b, (turns = berthOf(s, b)?.turns ?? quaysides(s, b.x, b.y, size)[0]?.turns ?? 0));
    return turns;
  }
  if (b.kind === 'fishery') {
    // the jetty is at the back: turn the back to the water
    const sides: [number, number, number][] = [[0, -1, 0], [-1, 0, 1], [0, 1, 2], [1, 0, 3]];
    for (const [dx, dy, turns] of sides)
      for (let k = 0; k < size; k++) {
        const x = dx ? (dx > 0 ? b.x + size : b.x - 1) : b.x + k;
        const y = dy ? (dy > 0 ? b.y + size : b.y - 1) : b.y + k;
        if (x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE && s.tiles[y * MAP_SIZE + x] === T.water) return turns;
      }
  }
  const road = b.kind === 'house' ? roadNear(s, b) : roadNextTo(s, b);
  if (road === null) return b.kind === 'house' ? Math.floor(hash(b.x, b.y, 3) * 4) : 0;
  const rx = (road % MAP_SIZE) + 0.5 - (b.x + size / 2);
  const ry = Math.floor(road / MAP_SIZE) + 0.5 - (b.y + size / 2);
  if (Math.abs(ry) >= Math.abs(rx)) return ry > 0 ? 0 : 2;
  return rx > 0 ? 1 : 3;
}

export async function createBuildingLayer(scene: THREE.Scene, occupancy: THREE.Texture, art = 'models', civ: CivId = 'rome'): Promise<BuildingLayer> {
  const geos = new Map<string, THREE.BufferGeometry>();
  // A model that fails to load must not take the whole town down with it: show rubble in its place.
  const rubble = await loadModel('rubble', art);
  await Promise.all(modelsFor(art, BUILDING_MODELS).map(async (n) => geos.set(n, await loadModel(n, art).catch(() => (n in STAND_IN || n === 'boatshed_stocks' || n.startsWith('boatshed_berth') ? null : rubble)) as THREE.BufferGeometry)));
  // a Norse model that is not there stands as the Roman building it was drawn as before; the stocks are only a hull beside the shed
  for (const [n, as] of Object.entries(STAND_IN)) if (!geos.get(n)) geos.set(n, geos.get(as) ?? rubble);
  if (!geos.get('boatshed_stocks')) geos.set('boatshed_stocks', new THREE.BufferGeometry());
  // a berth model that is not there is the plain shed
  for (const n of ['boatshed_berth1', 'boatshed_berth2']) if (!geos.get(n)) geos.set(n, geos.get('boatshed') ?? rubble);
  // a crop that fails to load just leaves its field bare
  const none = new THREE.BufferGeometry();
  await Promise.all(modelsFor(art, CROP_MODELS).map(async (n) => geos.set(n, await loadModel(n, art).catch(() => none))));
  // a kind this civilization cannot build has no model; the test town can still place one, so it stands as rubble
  for (const n of BUILDING_MODELS) if (!geos.has(n)) geos.set(n, rubble);
  for (const n of CROP_MODELS) if (!geos.has(n)) geos.set(n, none);
  const whole = new Map<string, THREE.BufferGeometry>();
  await Promise.all(CROP_KINDS.filter((k) => modelsFor(art, [k]).length > 0).map(async (k) => whole.set(k, await loadWhole(k, art).catch(() => geos.get(k)!))));

  const group = new THREE.Group();
  scene.add(group);
  const meshes = new Map<string, THREE.InstancedMesh>();
  const roadGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // Roads use the same worn flagstone pattern as courtyards, lit with relief.
  // Paved for Rome and Italia; beaten earth for the Norse. The layer is rebuilt per level, so the civilization is read once.
  const earth = roadStyleOf(civ) === 'earth';
  const roadMat = applyDetail(new THREE.MeshStandardMaterial({ color: earth ? '#85725a' : '#a8a296', roughness: earth ? 1 : 0.95, transparent: true }), { bump: earth ? 0.05 : 0.2, grime: 0, sway: 0, world: true, edgeMask: occupancy, maskSize: MAP_SIZE });
  setDetail(roadGeo, earth ? LAYER.soil : LAYER.paving, earth ? 3.2 : 4.6);
  geos.set('road', roadGeo);

  function ensure(name: string, count: number): THREE.InstancedMesh {
    let mesh = meshes.get(name);
    if (!mesh || mesh.instanceMatrix.count < count) {
      if (mesh) {
        group.remove(mesh);
        mesh.dispose();
      }
      mesh = new THREE.InstancedMesh(geos.get(name)!, name === 'road' ? roadMat : material, Math.max(16, count * 2));
      mesh.castShadow = name !== 'road';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      meshes.set(name, mesh);
      group.add(mesh);
    }
    return mesh;
  }

  // Road blockers: two posts and a painted bar across the road, turned to span it.
  const post = new THREE.BoxGeometry(0.05, 0.14, 0.05);
  const blockGeo = mergeGeometries([
    post.clone().translate(-0.36, 0.07, 0),
    post.clone().translate(0.36, 0.07, 0),
    new THREE.BoxGeometry(0.8, 0.045, 0.03).translate(0, 0.105, 0),
  ]);
  const blockMesh = new THREE.InstancedMesh(blockGeo, new THREE.MeshStandardMaterial({ color: '#8f2f24', roughness: 0.8 }), 64);
  blockMesh.count = 0;
  blockMesh.castShadow = true;
  blockMesh.frustumCulled = false;
  group.add(blockMesh);

  // Things built tile by tile. Each piece is drawn pointing along +x and turned to suit its neighbours.
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const stone = new THREE.MeshStandardMaterial({ color: '#b3a892', roughness: 0.95 });
  const darkStone = new THREE.MeshStandardMaterial({ color: '#8f8676', roughness: 0.95 });
  const timber = new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 0.9 });
  const pieces = new Map<string, THREE.InstancedMesh>();
  const piece = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, max: number): void => {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    pieces.set(name, mesh);
    group.add(mesh);
  };
  // aqueduct: on every tile a round arch between two half piers, carrying an open stone channel
  const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(n.attributes)) if (key !== 'position' && key !== 'normal') n.deleteAttribute(key);
    return n;
  };
  const SPRING = 0.1;
  const RADIUS = 0.34;
  const DECK = 0.5;
  const face = new THREE.Shape();
  face.moveTo(-0.5, 0);
  face.lineTo(-RADIUS, 0);
  face.lineTo(-RADIUS, SPRING);
  face.absarc(0, SPRING, RADIUS, Math.PI, 0, true);
  face.lineTo(RADIUS, 0);
  face.lineTo(0.5, 0);
  face.lineTo(0.5, DECK);
  face.lineTo(-0.5, DECK);
  face.closePath();
  const archGeo = mergeGeometries(
    [
      new THREE.ExtrudeGeometry(face, { depth: 0.2, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.1),
      // plinths and impost blocks on the piers, a cornice under the channel
      ...[-1, 1].flatMap((sd) => [box(0.17, 0.035, 0.26, sd * 0.415, 0.0175, 0), box(0.165, 0.025, 0.24, sd * 0.4175, SPRING, 0)]),
      box(1, 0.025, 0.25, 0, DECK - 0.0125, 0),
      // the channel: a floor and two low walls, open to the sky
      box(1, 0.02, 0.2, 0, DECK + 0.01, 0),
      box(1, 0.075, 0.035, 0, DECK + 0.0575, 0.0875),
      box(1, 0.075, 0.035, 0, DECK + 0.0575, -0.0875),
    ].map(flat),
  );
  setDetail(archGeo, LAYER.stone, 3.2);
  const masonry = applyDetail(new THREE.MeshStandardMaterial({ color: '#c9bca2', roughness: 0.95 }), { sway: 0, grime: 0 });
  piece('pipe', archGeo, masonry, 2048);
  // the water in the channel: drawn along +x, running that way
  const flowTime = { value: 0 };
  const flowMat = new THREE.MeshStandardMaterial({ color: '#3d86ad', roughness: 0.18, metalness: 0.1 });
  flowMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlow = flowTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlow;\nvarying vec2 vFlow;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // bright streaks sliding down the channel, the same on every tile so they join up
        float along = vFlow.x * 6.2832;
        float streak = sin(along * 2.0 - uFlow * 7.0 + sin(vFlow.y * 9.0 + along) * 1.6);
        float glint = sin(along * 5.0 - uFlow * 11.0 + vFlow.y * 14.0);
        diffuseColor.rgb += vec3(0.3, 0.36, 0.36) * smoothstep(0.55, 1.0, streak) + vec3(0.12) * smoothstep(0.8, 1.0, glint);`,
      );
  };
  // where a channel meets a reservoir: a solid stub from the edge of the plot into the tank wall.
  // Drawn on the reservoir's own edge tile, pointing +x into the tank.
  const JOIN = 0.64;
  const jx = -0.5 + JOIN / 2;
  const joinGeo = mergeGeometries(
    [
      box(JOIN, DECK, 0.2, jx, DECK / 2, 0),
      box(JOIN, 0.035, 0.26, jx, 0.0175, 0),
      box(JOIN, 0.025, 0.25, jx, DECK - 0.0125, 0),
      box(JOIN, 0.02, 0.2, jx, DECK + 0.01, 0),
      box(JOIN, 0.075, 0.035, jx, DECK + 0.0575, 0.0875),
      box(JOIN, 0.075, 0.035, jx, DECK + 0.0575, -0.0875),
      // a dressed stone surround where it enters the wall
      box(0.05, 0.2, 0.3, -0.5 + JOIN - 0.045, DECK + 0.06, 0),
    ].map(flat),
  );
  setDetail(joinGeo, LAYER.stone, 3.2);
  piece('pipeJoin', joinGeo, masonry, 256);
  const joinWater = (reverse: boolean): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(JOIN, 0.145).rotateX(-Math.PI / 2).translate(jx, DECK + 0.07, 0);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    // keep the streaks in step with the full tiles either side
    for (let k = 0; k < uv.count; k++) uv.setX(k, reverse ? 1 - uv.getX(k) * JOIN : uv.getX(k) * JOIN);
    return g;
  };
  piece('joinWaterIn', joinWater(false), flowMat, 256);
  piece('joinWaterOut', joinWater(true), flowMat, 256);
  // the water standing in a full reservoir: slow rings spreading from where the channel pours in
  const tankMat = new THREE.MeshStandardMaterial({ color: '#2f7396', roughness: 0.12, metalness: 0.15 });
  tankMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlow = flowTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlow;\nvarying vec2 vFlow;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 c = vFlow - 0.5;
        float rings = sin(length(c) * 46.0 - uFlow * 3.2);
        float chop = sin(c.x * 31.0 + uFlow * 1.7) * sin(c.y * 27.0 - uFlow * 1.3);
        float edge = smoothstep(0.38, 0.5, max(abs(c.x), abs(c.y)));
        diffuseColor.rgb += vec3(0.22, 0.28, 0.28) * smoothstep(0.7, 1.0, rings) * (1.0 - length(c)) + vec3(0.1, 0.13, 0.13) * smoothstep(0.5, 1.0, chop);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.7, edge);`,
      );
  };
  piece('tankWater', new THREE.PlaneGeometry(1.54, 1.54).rotateX(-Math.PI / 2).translate(0, 0.632, 0), tankMat, 64);
  for (const n of ['joinWaterIn', 'joinWaterOut', 'tankWater']) pieces.get(n)!.castShadow = false;
  piece('pipeWater', new THREE.PlaneGeometry(1, 0.145).rotateX(-Math.PI / 2).translate(0, DECK + 0.07, 0), flowMat, 2048);
  pieces.get('pipeWater')!.castShadow = false;
  // town wall: a square pier with merlons on every wall tile, and a curtain reaching to each neighbour
  const merlons = [-0.15, 0.15].flatMap((a) => [-0.15, 0.15].map((b) => box(0.12, 0.09, 0.12, a, 0.665, b)));
  piece('wallPost', mergeGeometries([box(0.46, 0.62, 0.46, 0, 0.31, 0), ...merlons]), stone, 1024);
  piece('wallArm', mergeGeometries([box(0.5, 0.52, 0.3, 0.25, 0.26, 0), box(0.5, 0.08, 0.06, 0.25, 0.56, 0.12), box(0.5, 0.08, 0.06, 0.25, 0.56, -0.12)]), darkStone, 4096);
  // gate: two towers either side of the road, an arch over it and doors folded back
  piece(
    'gate',
    mergeGeometries([
      box(0.3, 0.86, 0.5, -0.36, 0.43, 0),
      box(0.3, 0.86, 0.5, 0.36, 0.43, 0),
      box(0.5, 0.3, 0.42, 0, 0.66, 0),
      ...[-0.44, -0.28, 0.28, 0.44].flatMap((a) => [-0.17, 0.17].map((b) => box(0.1, 0.09, 0.12, a, 0.905, b))),
    ]),
    stone,
    64,
  );
  piece('gateDoors', mergeGeometries([box(0.03, 0.46, 0.2, -0.19, 0.24, 0.3), box(0.03, 0.46, 0.2, 0.19, 0.24, 0.3)]), timber, 64);
  // damage: the stone posts crack (stage 1) and crumble (stage 2), the curtain is notched or gone, a gate loses a crenel and a door, then a tower
  const merlonAt = (a: number, b: number): THREE.BufferGeometry => box(0.12, 0.09, 0.12, a, 0.665, b);
  piece('wallPost1', mergeGeometries([box(0.2, 0.62, 0.46, -0.13, 0.31, 0), box(0.2, 0.5, 0.46, 0.13, 0.25, 0), box(0.06, 0.34, 0.46, 0, 0.17, 0), merlonAt(-0.15, -0.15), merlonAt(-0.15, 0.15)]), darkStone, 1024);
  piece(
    'wallPost2',
    mergeGeometries([box(0.46, 0.34, 0.46, 0, 0.17, 0).rotateZ(0.14), box(0.14, 0.07, 0.12, 0.2, 0.035, 0.18), box(0.1, 0.06, 0.1, -0.2, 0.03, 0.2), box(0.12, 0.05, 0.14, 0.16, 0.025, -0.22), box(0.08, 0.05, 0.08, -0.22, 0.025, -0.16)]),
    darkStone,
    1024,
  );
  piece('wallArm1', mergeGeometries([box(0.18, 0.52, 0.3, 0.09, 0.26, 0), box(0.1, 0.26, 0.3, 0.25, 0.13, 0), box(0.16, 0.5, 0.3, 0.42, 0.25, 0), box(0.18, 0.08, 0.06, 0.09, 0.56, 0.12), box(0.16, 0.08, 0.06, 0.42, 0.56, -0.12)]), darkStone, 4096);
  // broken: the curtain is a low run of rubble, and a gate's doors lie as a barrier of planks, so a tile the raiders have not yet brought down still reads as shut
  piece('wallArm2', mergeGeometries([box(0.2, 0.14, 0.3, 0.1, 0.07, 0), box(0.12, 0.08, 0.28, 0.27, 0.04, 0.02), box(0.16, 0.11, 0.3, 0.42, 0.055, -0.02), box(0.1, 0.05, 0.1, 0.2, 0.025, 0.2)]), darkStone, 4096);
  piece('gateDoors2', mergeGeometries([box(0.46, 0.05, 0.1, 0, 0.12, 0.28).rotateZ(0.12), box(0.4, 0.05, 0.1, 0, 0.04, 0.2).rotateZ(-0.05), box(0.1, 0.05, 0.38, 0.1, 0.03, 0.3)]), timber, 64);
  const gateMerlons = [-0.44, -0.28, 0.28, 0.44].flatMap((a) => [-0.17, 0.17].map((b) => ({ a, b })));
  piece(
    'gate1',
    mergeGeometries([
      box(0.3, 0.86, 0.5, -0.36, 0.43, 0),
      box(0.3, 0.86, 0.5, 0.36, 0.43, 0),
      box(0.5, 0.3, 0.42, 0, 0.66, 0),
      ...gateMerlons.filter((m) => !(m.a === 0.28 && m.b === 0.17) && !(m.a === -0.44)).map((m) => box(0.1, 0.09, 0.12, m.a, 0.905, m.b)),
    ]),
    darkStone,
    64,
  );
  piece('gateDoors1', mergeGeometries([box(0.03, 0.46, 0.2, -0.19, 0.24, 0.3).rotateY(0.5), box(0.03, 0.4, 0.2, 0.19, 0.2, 0.3).rotateZ(0.3)]), timber, 64);
  piece('gate2', mergeGeometries([box(0.3, 0.38, 0.5, -0.36, 0.19, 0), box(0.3, 0.7, 0.5, 0.36, 0.35, 0).rotateZ(-0.06), box(0.14, 0.07, 0.12, -0.1, 0.035, 0.2), box(0.1, 0.06, 0.1, 0.1, 0.03, -0.2)]), darkStone, 64);
  // bridge: deck sides and parapets along the way, a pier down into the water
  piece('bridge', mergeGeometries([box(1, 0.1, 0.07, 0, 0.03, 0.47), box(1, 0.1, 0.07, 0, 0.03, -0.47), box(1, 0.06, 0.94, 0, -0.045, 0), box(0.24, 0.6, 0.7, 0, -0.36, 0)]), stone, 256);

  // a Norse town raises the same works in timber: a palisade of stakes, a gatehouse tower, a plank bridge. They join as the stone ones do.
  const norse = art.endsWith('/norse');
  if (norse) {
    const n = norsePieces();
    const stakes = new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.95 });
    const deck = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.95 });
    const turf = new THREE.MeshStandardMaterial({ color: '#5a6a38', roughness: 1 });
    piece('wallPostN', n.wallPostN, stakes, 1024);
    piece('wallArmN', n.wallArmN, stakes, 4096);
    piece('gateN', n.gateN, timber, 64);
    piece('gateRoofN', n.gateRoofN, turf, 64);
    piece('bridgeN', n.bridgeN, deck, 256);
    piece('wallPostN1', n.wallPostN1, stakes, 1024);
    piece('wallPostN2', n.wallPostN2, stakes, 1024);
    piece('wallArmN1', n.wallArmN1, stakes, 4096);
    piece('wallArmN2', n.wallArmN2, stakes, 4096);
    piece('gateN1', n.gateN1, timber, 64);
    piece('gateN2', n.gateN2, timber, 64);
    piece('gateRoofN2', n.gateRoofN2, turf, 64);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  let signature = '';
  const tint = new THREE.Color();

  function sync(s: GameState, seconds = 0): void {
    flowTime.value = seconds % 1000;
    let sig = `${s.nextId}:${s.buildings.length}:${s.rubble.length}:`;
    let levels = 0;
    for (const b of s.buildings) levels += (b.level + (b.build ? 1 + b.build.stage : 0) * 7 + (cropStage(b, s.civ) ?? 0) * 11 + (b.staffed ? 0 : 5) + (b.stalled ? 17 : 0) + (sickNow(s, b) ? 3 : 0) + (b.kind === 'fishrack' && racked(b) ? 1009 : 0) + (b.kind === 'boatshed' && hullOnStocks(b) ? 2003 : 0) + (b.kind === 'boatshed' ? (shedName(s, b) === 'boatshed' ? 0 : 4001 * (b.fleet?.ships ?? 0)) : 0)) * (b.id % 97);
    let roads = 0;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === ROAD) roads += i;
    let walls = 0;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) walls += i + 1;
    let tanks = 0;
    for (const b of s.buildings) if (b.kind === 'reservoir' && b.water > 0) tanks += b.id;
    sig += `${tanks}:${levels}:${roads}:${s.blocks.join(',')}:${s.pipes.length}:${s.pipes.reduce((a, b) => a + b, 0)}:${s.gates.join(',')}:${walls}:${Object.keys(s.wallDamage).reduce((a, k) => a + (Number(k) + 1) * wallStage(s, Number(k)), 0)}`;
    if (sig === signature) return;
    signature = sig;

    const lists = new Map<string, THREE.Matrix4[]>();
    // buildings standing idle for want of workers, or stalled for want of room in the stores, are drawn dull and dark
    const idle = new Set<THREE.Matrix4>();
    // houses that have fallen sick are drawn pale and sickly
    const sickly = new Set<THREE.Matrix4>();
    const push = (name: string, x: number, z: number, turns: number, y = 0, dull = false, sick = false): void => {
      q.setFromAxisAngle(up, (turns * Math.PI) / 2);
      p.set(x, y, z);
      // a model that is not there stands as rubble
      if (!geos.has(name)) name = 'rubble';
      if (!lists.has(name)) lists.set(name, []);
      const mm = new THREE.Matrix4().compose(p, q, one);
      if (dull) idle.add(mm);
      if (sick) sickly.add(mm);
      lists.get(name)!.push(mm);
    };
    for (const b of s.buildings) {
      const size = KINDS[b.kind].size;
      const turns = facing(s, b);
      const dull = (KINDS[b.kind].workers > 0 && !b.staffed && !(b.build && !b.build.started)) || (b.stalled === true && b.staffed);
      push(b.kind === 'house' ? `house${b.level}` : b.build ? `${b.kind}_stage${b.build.stage + 1}` : b.kind === 'boatshed' ? shedName(s, b) : b.kind === 'fishrack' && !racked(b) ? 'fishrack_bare' : b.kind, b.x + size / 2, b.y + size / 2, turns, 0, dull, b.kind === 'house' && sickNow(s, b));
      // a hull taking shape on the stocks beside the shed
      if (b.kind === 'boatshed' && !b.build && hullOnStocks(b)) push('boatshed_stocks', b.x + size / 2, b.y + size / 2, turns, 0, dull);
      const stage = cropStage(b, s.civ);
      if (stage !== null) push(`${b.kind}_crop${stage}`, b.x + size / 2, b.y + size / 2, turns, 0, dull);
    }
    for (const i of s.rubble) push('rubble', (i % MAP_SIZE) + 0.5, Math.floor(i / MAP_SIZE) + 0.5, Math.floor(hash(i, 9) * 4));
    for (let i = 0; i < s.occ.length; i++)
      if (s.occ[i] === ROAD) push('road', (i % MAP_SIZE) + 0.5, Math.floor(i / MAP_SIZE) + 0.5, Math.floor(hash(i, 5) * 4), 0.012);

    s.blocks.slice(0, 64).forEach((i, n) => {
      const x = i % MAP_SIZE;
      const y = Math.floor(i / MAP_SIZE);
      // span the road: face along it if the neighbours east and west are road
      const along = s.occ[i - 1] === ROAD || s.occ[i + 1] === ROAD;
      q.setFromAxisAngle(up, along ? Math.PI / 2 : 0);
      blockMesh.setMatrixAt(n, m4.compose(p.set(x + 0.5, 0.012, y + 0.5), q, one));
    });
    blockMesh.count = Math.min(64, s.blocks.length);
    blockMesh.instanceMatrix.needsUpdate = true;

    const counts = new Map<string, number>();
    const put = (name: string, i: number, angle: number): void => {
      const mesh = pieces.get(name)!;
      const n = counts.get(name) ?? 0;
      if (n >= mesh.instanceMatrix.count) return;
      q.setFromAxisAngle(up, angle);
      mesh.setMatrixAt(n, m4.compose(p.set((i % MAP_SIZE) + 0.5, 0.012, Math.floor(i / MAP_SIZE) + 0.5), q, one));
      counts.set(name, n + 1);
    };
    // east, south, west, north: the turn that points a piece's +x that way
    const sides: [number, number][] = [[1, 0], [MAP_SIZE, -Math.PI / 2], [-1, Math.PI], [-MAP_SIZE, Math.PI / 2]];
    const beside = (i: number, d: number): number => (Math.abs(d) === 1 && Math.floor((i + d) / MAP_SIZE) !== Math.floor(i / MAP_SIZE) ? -1 : i + d);
    const pipes = new Set(s.pipes);
    const isTank = (i: number): boolean => i >= 0 && s.occ[i] > 0 && s.buildings.some((b) => b.id === s.occ[i] && b.kind === 'reservoir');
    const { flow } = waterworks(s);
    const upstream = (i: number, n: number): boolean => n >= 0 && flow.has(n) && flow.get(n)! < flow.get(i)!;
    const joins = (n: number): boolean => n >= 0 && (pipes.has(n) || isTank(n));
    for (const i of s.pipes) {
      const [e, w, so, no] = [beside(i, 1), beside(i, -1), i + MAP_SIZE, i - MAP_SIZE];
      const ew = joins(e) || joins(w);
      const ns = joins(so) || joins(no);
      const wet = flow.has(i);
      if (ew || !ns) {
        put('pipe', i, 0);
        // a piece points east; turn it to run with the water
        if (wet) put('pipeWater', i, upstream(i, e) || (!upstream(i, w) && flow.has(w) && !flow.has(e)) ? Math.PI : 0);
      }
      if (ns) {
        put('pipe', i, Math.PI / 2);
        // turned a quarter, a piece points north
        if (wet) put('pipeWater', i, upstream(i, no) || (!upstream(i, so) && flow.has(so) && !flow.has(no)) ? -Math.PI / 2 : Math.PI / 2);
      }
      // carry the channel on into any reservoir it touches
      for (const [d, angle] of sides) {
        const n = beside(i, d);
        if (!isTank(n)) continue;
        put('pipeJoin', n, angle);
        // out of the tank if the tank is upstream of this channel, into it otherwise
        if (wet) put(upstream(i, n) ? 'joinWaterOut' : 'joinWaterIn', n, angle);
      }
    }
    for (const b of s.buildings) if (b.kind === 'reservoir' && b.water > 0) put('tankWater', idx(b.x + 1, b.y + 1), 0);
    const walled = (i: number): boolean => i >= 0 && (s.occ[i] === WALL || s.gates.includes(i) || (s.occ[i] > 0 && s.buildings.some((b) => b.id === s.occ[i] && (b.kind === 'tower' || b.kind === 'fort'))));
    for (let i = 0; i < s.occ.length; i++) {
      if (s.occ[i] === WALL) {
        const stage = wallStage(s, i);
        put(pieceFor(norse, 'wallPost', stage), i, 0);
        // a broken tile is rubble and stumps, still across the way: the sim holds it shut until it falls
        for (const [d, a] of sides) if (walled(beside(i, d))) put(pieceFor(norse, 'wallArm', stage), i, a);
      } else if (s.occ[i] === ROAD && s.tiles[i] === T.water) {
        const along = s.occ[beside(i, 1)] === ROAD || s.occ[beside(i, -1)] === ROAD;
        put(pieceFor(norse, 'bridge'), i, along ? 0 : Math.PI / 2);
      }
    }
    for (const i of s.gates) {
      // stand across the road: the opening faces along it
      const along = s.occ[beside(i, 1)] === ROAD || s.occ[beside(i, -1)] === ROAD;
      const stage = wallStage(s, i);
      put(pieceFor(norse, 'gate', stage), i, along ? Math.PI / 2 : 0);
      if (norse) put(stage === 2 ? 'gateRoofN2' : 'gateRoofN', i, along ? Math.PI / 2 : 0);
      put(pieceFor(false, 'gateDoors', stage), i, along ? Math.PI / 2 : 0);
    }
    for (const [name, mesh] of pieces) {
      mesh.count = counts.get(name) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (const name of new Set([...meshes.keys(), ...lists.keys()])) {
      const list = lists.get(name) ?? [];
      const mesh = ensure(name, list.length);
      list.forEach((mm, i) => {
        mesh.setMatrixAt(i, mm);
        // no two buildings weather quite alike
        if (name !== 'road') {
          const e = mm.elements;
          const v = 0.93 + hash(Math.round(e[12] * 2), Math.round(e[14] * 2), 71) * 0.12;
          const warm = (hash(Math.round(e[12] * 2), Math.round(e[14] * 2), 72) - 0.5) * 0.06;
          if (sickly.has(mm)) mesh.setColorAt(i, tint.setRGB(v * 0.62, v * 0.74, v * 0.56));
          else if (idle.has(mm)) mesh.setColorAt(i, tint.setRGB(v * 0.5, v * 0.5, v * 0.54));
          else mesh.setColorAt(i, tint.setRGB(v + warm, v, v - warm));
        }
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Placement preview: tinted tiles plus a translucent model.
  const tileGeo = new THREE.BoxGeometry(0.96, 0.06, 0.96).translate(0, 0.04, 0);
  const ghostTiles = new THREE.InstancedMesh(
    tileGeo,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }),
    1024,
  );
  ghostTiles.count = 0;
  ghostTiles.frustumCulled = false;
  ghostTiles.renderOrder = 5;
  scene.add(ghostTiles);
  const ghostMat = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
  const ghostModel = new THREE.Mesh<THREE.BufferGeometry>(geos.get('well')!, ghostMat);
  ghostModel.visible = false;
  ghostModel.renderOrder = 6;
  scene.add(ghostModel);
  const okColor = new THREE.Color('#7fdc6a');
  const badColor = new THREE.Color('#e2553f');

  function setGhost(kind: Kind | 'clear' | 'demolish' | null, tiles: { x: number; y: number; ok: boolean }[], turns = 0): void {
    const size = kind && kind !== 'clear' && kind !== 'demolish' ? KINDS[kind].size : 1;
    let n = 0;
    for (const t of tiles) {
      for (let dy = 0; dy < size; dy++)
        for (let dx = 0; dx < size; dx++) {
          if (n >= 1024) break;
          m4.makeTranslation(t.x + dx + 0.5, 0, t.y + dy + 0.5);
          ghostTiles.setMatrixAt(n, m4);
          ghostTiles.setColorAt(n, t.ok && kind !== 'demolish' ? okColor : badColor);
          n++;
        }
    }
    ghostTiles.count = n;
    ghostTiles.instanceMatrix.needsUpdate = true;
    if (ghostTiles.instanceColor) ghostTiles.instanceColor.needsUpdate = true;
    const single = tiles.length === 1 && kind && kind !== 'clear' && kind !== 'demolish' && !TILE_KINDS.includes(kind);
    ghostModel.visible = !!single;
    if (single) {
      ghostModel.geometry = whole.get(kind) ?? geos.get(kind === 'house' ? 'house1' : kind)!;
      ghostModel.position.set(tiles[0].x + size / 2, 0.02, tiles[0].y + size / 2);
      ghostModel.rotation.y = turns * (Math.PI / 2);
    }
  }

  return { sync, setGhost };
}
