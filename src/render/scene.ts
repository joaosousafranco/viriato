import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYER, applyDetail, detailClock, setDetail } from './textures';
import { GameState, MAP_SIZE, T, hash, idx, inMap } from '../sim/types';

export interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  resize(): void;
  /** Rebuild terrain, trees and rocks. Call on load and after clearing land. */
  setTerrain(s: GameState): void;
  tileAt(clientX: number, clientY: number, cam: THREE.Camera): { x: number; y: number } | null;
  groundAt(clientX: number, clientY: number, cam: THREE.Camera): THREE.Vector3 | null;
  /** Keep the shadow area centred on what the camera looks at. */
  focusShadows(x: number, z: number, radius: number): void;
  update(time: number): void;
  /** Fog start and end distance from the camera. */
  setFog(near: number, far: number): void;
}

const COLORS: Record<number, THREE.Color> = {
  [T.grass]: new THREE.Color('#8fa851'),
  [T.fertile]: new THREE.Color('#6f9436'),
  [T.water]: new THREE.Color('#8a8560'),
  [T.forest]: new THREE.Color('#557a33'),
  [T.rock]: new THREE.Color('#9c9079'),
};
const DRY = new THREE.Color('#a8a455');
export const WATER_LEVEL = -0.1;

function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5f9bd1');
  grad.addColorStop(0.55, '#b9d7ea');
  grad.addColorStop(1, '#efe6cf');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createView(canvas: HTMLCanvasElement): View {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog('#dfe3d2', 70, 190);

  scene.add(new THREE.HemisphereLight('#d6e6ff', '#b3a273', 1.25));
  const sun = new THREE.DirectionalLight('#fff0d6', 2.6);
  const sunDir = new THREE.Vector3(-0.55, 1, 0.42).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const terrain = new THREE.Group();
  scene.add(terrain);

  // Ground beyond the map edge and a ring of distant hills.
  const skirtShape = new THREE.Shape().absarc(MAP_SIZE / 2, MAP_SIZE / 2, 260, 0, Math.PI * 2, false);
  skirtShape.holes.push(
    new THREE.Path().moveTo(0, 0).lineTo(0, MAP_SIZE).lineTo(MAP_SIZE, MAP_SIZE).lineTo(MAP_SIZE, 0).closePath(),
  );
  const skirt = new THREE.Mesh(
    new THREE.ShapeGeometry(skirtShape, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#7f9440', roughness: 1, side: THREE.DoubleSide }),
  );
  skirt.position.y = -0.001;
  skirt.receiveShadow = true;
  scene.add(skirt);
  const hillGeo = new THREE.SphereGeometry(0.5, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -0.5, 0).scale(1, 2, 1);
  const hills = new THREE.InstancedMesh(hillGeo, new THREE.MeshStandardMaterial({ color: '#6f8452', roughness: 1, flatShading: true }), 40);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + hash(i, 1) * 0.2;
    const r = 78 + hash(i, 2) * 45;
    const h = 7 + hash(i, 3) * 13;
    const w = 34 + hash(i, 4) * 30;
    m.compose(
      new THREE.Vector3(MAP_SIZE / 2 + Math.cos(a) * r, h / 2 - 0.5, MAP_SIZE / 2 + Math.sin(a) * r),
      new THREE.Quaternion(),
      new THREE.Vector3(w, h, w),
    );
    hills.setMatrixAt(i, m);
  }
  scene.add(hills);

  const waterMat = new THREE.MeshStandardMaterial({ color: '#3f86a6', roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.86 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE).rotateX(-Math.PI / 2), waterMat);
  water.position.set(MAP_SIZE / 2, WATER_LEVEL, MAP_SIZE / 2);
  water.receiveShadow = true;
  scene.add(water);

  const landMat = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { gain: 1.45, bump: 0.2, grime: 0, sway: 0 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 });
  const leafMat = applyDetail(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), { gain: 1.9, bump: 0.4, grime: 0, sway: 2.2 });
  const rockMat = applyDetail(new THREE.MeshStandardMaterial({ color: '#a39a8a', roughness: 1, flatShading: true }), { grime: 0 });
  const trunkGeo = new THREE.CylinderGeometry(0.035, 0.055, 1, 5).translate(0, 0.5, 0);
  // A canopy is a clump of several lumpy blobs rather than one faceted ball.
  const blobs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.IcosahedronGeometry(0.26 + hash(i, 201) * 0.12, 1);
    const a = (i / 5) * Math.PI * 2;
    const rad = i === 5 ? 0 : 0.24;
    b.translate(Math.cos(a) * rad, i === 5 ? 0.12 : (hash(i, 202) - 0.5) * 0.12, Math.sin(a) * rad);
    blobs.push(b);
  }
  const pineGeo = mergeGeometries(blobs).scale(1, 0.62, 1);
  {
    const p = pineGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (hash(Math.round(p.getX(i) * 40), Math.round(p.getY(i) * 40), Math.round(p.getZ(i) * 40)) - 0.5) * 0.22;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    pineGeo.computeVertexNormals();
  }
  const cypressGeo = new THREE.ConeGeometry(0.5, 1, 9, 3).translate(0, 0.5, 0);
  const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
  setDetail(pineGeo, LAYER.foliage, 4);
  setDetail(cypressGeo, LAYER.foliage, 4);
  setDetail(rockGeo, LAYER.marble, 1.5);

  function setTerrain(s: GameState): void {
    for (const c of terrain.children.slice()) {
      terrain.remove(c);
      const mesh = c as THREE.Mesh;
      if (mesh.geometry !== trunkGeo && mesh.geometry !== pineGeo && mesh.geometry !== cypressGeo && mesh.geometry !== rockGeo)
        mesh.geometry.dispose();
    }
    const V = MAP_SIZE + 1;
    const pos = new Float32Array(V * V * 3);
    const col = new Float32Array(V * V * 3);
    const c = new THREE.Color();
    const tileAtOr = (x: number, y: number): number => (inMap(x, y) ? s.tiles[idx(x, y)] : -1);
    for (let vy = 0; vy < V; vy++)
      for (let vx = 0; vx < V; vx++) {
        const around = [tileAtOr(vx - 1, vy - 1), tileAtOr(vx, vy - 1), tileAtOr(vx - 1, vy), tileAtOr(vx, vy)].filter((t) => t >= 0);
        c.setRGB(0, 0, 0);
        for (const t of around) c.add(COLORS[t]);
        c.multiplyScalar(1 / around.length);
        const dry = hash(vx >> 1, vy >> 1, 31) * 0.5 + hash(vx, vy, 32) * 0.2;
        if (around.every((t) => t === T.grass)) c.lerp(DRY, dry * 0.55);
        c.multiplyScalar(0.93 + hash(vx, vy, 33) * 0.14);
        const allWater = around.filter((t) => t === T.water).length >= Math.min(3, around.length);
        const o = (vy * V + vx) * 3;
        pos[o] = vx;
        pos[o + 1] = allWater ? -0.45 : 0;
        pos[o + 2] = vy;
        col[o] = c.r;
        col[o + 1] = c.g;
        col[o + 2] = c.b;
      }
    const index: number[] = [];
    for (let y = 0; y < MAP_SIZE; y++)
      for (let x = 0; x < MAP_SIZE; x++) {
        const a = y * V + x;
        index.push(a, a + V, a + 1, a + 1, a + V, a + V + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    setDetail(geo, LAYER.grass, 0.9);
    const land = new THREE.Mesh(geo, landMat);
    land.receiveShadow = true;
    terrain.add(land);

    // Trees and rocks.
    const trees: THREE.Matrix4[] = [];
    const pines: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const cypresses: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const rocks: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let y = 0; y < MAP_SIZE; y++)
      for (let x = 0; x < MAP_SIZE; x++) {
        const t = s.tiles[idx(x, y)];
        if (t === T.forest) {
          const count = 2 + Math.floor(hash(x, y, 40) * 2);
          for (let k = 0; k < count; k++) {
            const px = x + 0.18 + hash(x, y, 41 + k) * 0.64;
            const pz = y + 0.18 + hash(x, y, 51 + k) * 0.64;
            const h = 0.55 + hash(x, y, 61 + k) * 0.5;
            const shade = new THREE.Color().setHSL(0.26 + hash(x, y, 71 + k) * 0.07, 0.5, 0.13 + hash(x, y, 81 + k) * 0.08);
            q.setFromAxisAngle(up, hash(x, y, 91 + k) * 6.28);
            if (hash(x, y, 95 + k) < 0.3) {
              cypresses.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(px, 0, pz), q, new THREE.Vector3(0.3, h * 1.5, 0.3)), c: shade });
            } else {
              trees.push(new THREE.Matrix4().compose(new THREE.Vector3(px, 0, pz), q, new THREE.Vector3(1, h, 1)));
              const w = 0.6 + hash(x, y, 101 + k) * 0.35;
              pines.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(px, h + 0.08, pz), q, new THREE.Vector3(w, w, w)), c: shade });
            }
          }
        } else if (t === T.rock) {
          const count = 1 + Math.floor(hash(x, y, 42) * 2.5);
          for (let k = 0; k < count; k++) {
            const sc = 0.35 + hash(x, y, 43 + k) * 0.55;
            q.setFromEuler(new THREE.Euler(hash(x, y, 44 + k) * 3, hash(x, y, 45 + k) * 6, hash(x, y, 46 + k) * 3));
            rocks.push(
              new THREE.Matrix4().compose(
                new THREE.Vector3(x + 0.25 + hash(x, y, 47 + k) * 0.5, sc * 0.22, y + 0.25 + hash(x, y, 48 + k) * 0.5),
                q,
                new THREE.Vector3(sc, sc * 0.8, sc),
              ),
            );
          }
        }
      }
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]): void => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => {
        im.setMatrixAt(i, mm);
        if (colors) im.setColorAt(i, colors[i]);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      terrain.add(im);
    };
    add(trunkGeo, trunkMat, trees);
    add(pineGeo, leafMat, pines.map((p) => p.m), pines.map((p) => p.c));
    add(cypressGeo, leafMat, cypresses.map((p) => p.m), cypresses.map((p) => p.c));
    add(rockGeo, rockMat, rocks);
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

  return {
    renderer,
    scene,
    setTerrain,
    groundAt,
    resize() {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    },
    tileAt(clientX, clientY, cam) {
      const p = groundAt(clientX, clientY, cam);
      if (!p) return null;
      const x = Math.floor(p.x);
      const y = Math.floor(p.z);
      return inMap(x, y) ? { x, y } : null;
    },
    focusShadows(x, z, radius) {
      const r = Math.min(Math.max(radius, 10), 46);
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
      fog.near = near;
      fog.far = far;
    },
    update(time) {
      detailClock.value = time;
      water.position.y = WATER_LEVEL + Math.sin(time * 0.8) * 0.012;
      waterMat.opacity = 0.84 + Math.sin(time * 0.5) * 0.03;
    },
  };
}
