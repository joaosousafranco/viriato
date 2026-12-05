import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CROP_KINDS, cropStage } from '../sim/crops';
import { roadNear, roadNextTo } from '../sim/paths';
import { LAYER, applyDetail, detailFor, setDetail } from './textures';
import { Building, GameState, KINDS, Kind, MAP_SIZE, ROAD, T, TILE_KINDS, WALL, hash } from '../sim/types';

export interface BuildingLayer {
  sync(s: GameState): void;
  setGhost(kind: Kind | 'clear' | 'demolish' | null, tiles: { x: number; y: number; ok: boolean }[]): void;
}

const BUILDING_MODELS = ['house0', 'house1', 'house2', 'house3', 'house4', 'house5', 'house6', 'house7', 'house8', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum', 'baths', 'clinic', 'school', 'theatre', 'garden', 'amphitheatre', 'library', 'barber', 'temple', 'fountain', 'statue', 'plaza', 'rubble', 'orchard', 'pigfarm', 'fishery', 'olivegrove', 'vineyard', 'claypit', 'lumberyard', 'mine', 'pottery', 'oilpress', 'winery', 'carpenter', 'smithy', 'warehouse', 'tradepost', 'reservoir', 'circus', 'curia', 'engineer', 'arch', 'tower', 'fort'];

/** The crop on a farm is its own model, one for each stage, drawn over the farm. */
const CROP_MODELS = CROP_KINDS.flatMap((k) => [0, 1, 2, 3].map((n) => `${k}_crop${n}`));

const loader = new GLTFLoader();
const material = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));

const cache = new Map<string, Promise<THREE.BufferGeometry>>();

/** Load a model (once) and flatten it into one geometry with baked vertex colours. */
export function loadModel(name: string): Promise<THREE.BufferGeometry> {
  if (!cache.has(name)) cache.set(name, fetchModel(name));
  return cache.get(name)!;
}

/** A farm with its crop ripe, as one piece: for menu pictures and the placement preview. */
async function loadWhole(name: string): Promise<THREE.BufferGeometry> {
  const base = await loadModel(name);
  if (!CROP_KINDS.includes(name as Kind)) return base;
  const crop = await loadModel(`${name}_crop3`).catch(() => null);
  return crop ? mergeGeometries([base, crop]) : base;
}

/** Small pictures of the models for the build menu, as data URLs. */
export async function renderThumbnails(names: string[]): Promise<Record<string, string>> {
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
  for (const name of names) {
    const geo = await loadWhole(name).catch(() => null);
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

async function fetchModel(name: string): Promise<THREE.BufferGeometry> {
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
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
    const color = mat.color;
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

/** Quarter turns so the model's front (+z) faces the nearest road. */
export function facing(s: GameState, b: Building): number {
  const size = KINDS[b.kind].size;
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

export async function createBuildingLayer(scene: THREE.Scene, occupancy: THREE.Texture): Promise<BuildingLayer> {
  const geos = new Map<string, THREE.BufferGeometry>();
  // A model that fails to load must not take the whole town down with it: show rubble in its place.
  const rubble = await loadModel('rubble');
  await Promise.all(BUILDING_MODELS.map(async (n) => geos.set(n, await loadModel(n).catch(() => rubble))));
  // a crop that fails to load just leaves its field bare
  const none = new THREE.BufferGeometry();
  await Promise.all(CROP_MODELS.map(async (n) => geos.set(n, await loadModel(n).catch(() => none))));
  const whole = new Map<string, THREE.BufferGeometry>();
  await Promise.all(CROP_KINDS.map(async (k) => whole.set(k, await loadWhole(k).catch(() => geos.get(k)!))));

  const group = new THREE.Group();
  scene.add(group);
  const meshes = new Map<string, THREE.InstancedMesh>();
  const roadGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // Roads use the same worn flagstone pattern as courtyards, lit with relief.
  const roadMat = applyDetail(new THREE.MeshStandardMaterial({ color: '#a8a296', roughness: 0.95, transparent: true }), { bump: 0.2, grime: 0, sway: 0, world: true, edgeMask: occupancy, maskSize: MAP_SIZE });
  setDetail(roadGeo, LAYER.paving, 4.6);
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
  // aqueduct: a pier carrying half-arches and the covered channel; over a road, the channel alone on a flat arch
  const channel = [box(1, 0.1, 0.24, 0, 0.47, 0), box(1, 0.03, 0.3, 0, 0.535, 0)];
  piece('pipe', mergeGeometries([...channel, box(0.22, 0.42, 0.22, 0, 0.21, 0), box(0.5, 0.08, 0.2, 0, 0.39, 0), box(0.3, 0.03, 0.28, 0, 0.015, 0)]), stone, 1024);
  piece('pipeSpan', mergeGeometries([...channel, box(1, 0.07, 0.2, 0, 0.39, 0)]), stone, 256);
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
  // bridge: deck sides and parapets along the way, a pier down into the water
  piece('bridge', mergeGeometries([box(1, 0.1, 0.07, 0, 0.03, 0.47), box(1, 0.1, 0.07, 0, 0.03, -0.47), box(1, 0.06, 0.94, 0, -0.045, 0), box(0.24, 0.6, 0.7, 0, -0.36, 0)]), stone, 256);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  let signature = '';
  const tint = new THREE.Color();

  function sync(s: GameState): void {
    let sig = `${s.nextId}:${s.buildings.length}:${s.rubble.length}:`;
    let levels = 0;
    for (const b of s.buildings) levels += (b.level + (cropStage(b) ?? 0) * 11) * (b.id % 97);
    let roads = 0;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === ROAD) roads += i;
    let walls = 0;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === WALL) walls += i + 1;
    sig += `${levels}:${roads}:${s.blocks.join(',')}:${s.pipes.length}:${s.pipes.reduce((a, b) => a + b, 0)}:${s.gates.join(',')}:${walls}`;
    if (sig === signature) return;
    signature = sig;

    const lists = new Map<string, THREE.Matrix4[]>();
    const push = (name: string, x: number, z: number, turns: number, y = 0): void => {
      q.setFromAxisAngle(up, (turns * Math.PI) / 2);
      p.set(x, y, z);
      if (!lists.has(name)) lists.set(name, []);
      lists.get(name)!.push(new THREE.Matrix4().compose(p, q, one));
    };
    for (const b of s.buildings) {
      const size = KINDS[b.kind].size;
      const turns = facing(s, b);
      push(b.kind === 'house' ? `house${b.level}` : b.kind, b.x + size / 2, b.y + size / 2, turns);
      const stage = cropStage(b);
      if (stage !== null) push(`${b.kind}_crop${stage}`, b.x + size / 2, b.y + size / 2, turns);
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
    for (const i of s.pipes) {
      const ew = [1, -1].some((d) => pipes.has(beside(i, d)) || isTank(beside(i, d)));
      const ns = [MAP_SIZE, -MAP_SIZE].some((d) => pipes.has(i + d) || isTank(i + d));
      const name = s.occ[i] === ROAD ? 'pipeSpan' : 'pipe';
      if (ew || !ns) put(name, i, 0);
      if (ns) put(name, i, Math.PI / 2);
    }
    const walled = (i: number): boolean => i >= 0 && (s.occ[i] === WALL || s.gates.includes(i) || (s.occ[i] > 0 && s.buildings.some((b) => b.id === s.occ[i] && (b.kind === 'tower' || b.kind === 'fort'))));
    for (let i = 0; i < s.occ.length; i++) {
      if (s.occ[i] === WALL) {
        put('wallPost', i, 0);
        for (const [d, a] of sides) if (walled(beside(i, d))) put('wallArm', i, a);
      } else if (s.occ[i] === ROAD && s.tiles[i] === T.water) {
        const along = s.occ[beside(i, 1)] === ROAD || s.occ[beside(i, -1)] === ROAD;
        put('bridge', i, along ? 0 : Math.PI / 2);
      }
    }
    for (const i of s.gates) {
      // stand across the road: the opening faces along it
      const along = s.occ[beside(i, 1)] === ROAD || s.occ[beside(i, -1)] === ROAD;
      put('gate', i, along ? Math.PI / 2 : 0);
      put('gateDoors', i, along ? Math.PI / 2 : 0);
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
          mesh.setColorAt(i, tint.setRGB(v + warm, v, v - warm));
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

  function setGhost(kind: Kind | 'clear' | 'demolish' | null, tiles: { x: number; y: number; ok: boolean }[]): void {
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
    }
  }

  return { sync, setGhost };
}
