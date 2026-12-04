import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roadNear, roadNextTo } from '../sim/paths';
import { applyDetail, detailFor } from './textures';
import { Building, GameState, KINDS, Kind, MAP_SIZE, ROAD, hash } from '../sim/types';

export interface BuildingLayer {
  sync(s: GameState): void;
  setGhost(kind: Kind | 'clear' | 'demolish' | null, tiles: { x: number; y: number; ok: boolean }[]): void;
}

const BUILDING_MODELS = ['house0', 'house1', 'house2', 'house3', 'house4', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum', 'rubble'];

const loader = new GLTFLoader();
const material = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));

const cache = new Map<string, Promise<THREE.BufferGeometry>>();

/** Load a model (once) and flatten it into one geometry with baked vertex colours. */
export function loadModel(name: string): Promise<THREE.BufferGeometry> {
  if (!cache.has(name)) cache.set(name, fetchModel(name));
  return cache.get(name)!;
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
    mesh.geometry = await loadModel(name);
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
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const color = mat.color;
    const [layer, scale] = detailFor(mat.name);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const det = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      col.set([color.r, color.g, color.b], i * 3);
      det.set([layer, scale], i * 2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('detail', new THREE.BufferAttribute(det, 2));
    parts.push(g);
  });
  return mergeGeometries(parts);
}

export function modelMaterial(): THREE.Material {
  return material;
}

function cobbles(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#857b68';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++)
    for (let colI = 0; colI < 9; colI++) {
      const w = 256 / 8;
      const x = colI * w + (row % 2 ? w / 2 : 0) - w / 2;
      const y = row * w;
      const shade = 150 + Math.floor(hash(row, colI, 7) * 55);
      g.fillStyle = `rgb(${shade + 8},${shade},${shade - 22})`;
      for (const ox of [0]) {
        g.beginPath();
        if (g.roundRect) g.roundRect(x + ox + 2, y + 2, w - 4, w - 4, 7);
        else g.rect(x + ox + 2, y + 2, w - 4, w - 4);
        g.fill();
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Quarter turns so the model's front (+z) faces the nearest road. */
function facing(s: GameState, b: Building): number {
  const size = KINDS[b.kind].size;
  const road = b.kind === 'house' ? roadNear(s, b) : roadNextTo(s, b);
  if (road === null) return b.kind === 'house' ? Math.floor(hash(b.x, b.y, 3) * 4) : 0;
  const rx = (road % MAP_SIZE) + 0.5 - (b.x + size / 2);
  const ry = Math.floor(road / MAP_SIZE) + 0.5 - (b.y + size / 2);
  if (Math.abs(ry) >= Math.abs(rx)) return ry > 0 ? 0 : 2;
  return rx > 0 ? 1 : 3;
}

export async function createBuildingLayer(scene: THREE.Scene): Promise<BuildingLayer> {
  const geos = new Map<string, THREE.BufferGeometry>();
  await Promise.all(BUILDING_MODELS.map(async (n) => geos.set(n, await loadModel(n))));

  const group = new THREE.Group();
  scene.add(group);
  const meshes = new Map<string, THREE.InstancedMesh>();
  const roadGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const roadMat = new THREE.MeshStandardMaterial({ map: cobbles(), roughness: 1 });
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

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  let signature = '';

  function sync(s: GameState): void {
    let sig = `${s.nextId}:${s.buildings.length}:${s.rubble.length}:`;
    let levels = 0;
    for (const b of s.buildings) levels += b.level * (b.id % 97);
    let roads = 0;
    for (let i = 0; i < s.occ.length; i++) if (s.occ[i] === ROAD) roads += i;
    sig += `${levels}:${roads}`;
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
      push(b.kind === 'house' ? `house${b.level}` : b.kind, b.x + size / 2, b.y + size / 2, facing(s, b));
    }
    for (const i of s.rubble) push('rubble', (i % MAP_SIZE) + 0.5, Math.floor(i / MAP_SIZE) + 0.5, Math.floor(hash(i, 9) * 4));
    for (let i = 0; i < s.occ.length; i++)
      if (s.occ[i] === ROAD) push('road', (i % MAP_SIZE) + 0.5, Math.floor(i / MAP_SIZE) + 0.5, Math.floor(hash(i, 5) * 4), 0.012);

    for (const name of new Set([...meshes.keys(), ...lists.keys()])) {
      const list = lists.get(name) ?? [];
      const mesh = ensure(name, list.length);
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm));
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
    const single = tiles.length === 1 && kind && kind !== 'road' && kind !== 'clear' && kind !== 'demolish';
    ghostModel.visible = !!single;
    if (single) {
      ghostModel.geometry = geos.get(kind === 'house' ? 'house1' : kind)!;
      ghostModel.position.set(tiles[0].x + size / 2, 0.02, tiles[0].y + size / 2);
    }
  }

  return { sync, setGhost };
}
