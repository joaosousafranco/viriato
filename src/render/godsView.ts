import * as THREE from 'three';
import { GameState, KINDS, MAP_SIZE } from '../sim/types';
import { GOD_COLOURS } from './godColours';
import { banners, blighted, cursedTiles, garlands, atRiskHomes } from './godsShow';
import { facing, loadModel, modelMaterial } from './models';

const CAPACITY = 128;
/** Marks that can stand one to a tile (cursed gates and walls, sick houses): the tile count of the map, so none is dropped. */
const PER_TILE = MAP_SIZE * MAP_SIZE;
/** The banner is drawn this large for a shrine and for a temple. */
const SCALE = { shrine: 0.95, temple: 1.35 };
/** Where the flame stands in the banner's own frame: the bowl at the side of the plinth (see `art/gods.py`). */
const BOWL = { x: 0.11, y: 0.15 };
const DARK = new THREE.Color('#4a4540');

/**
 * The signs of the gods on the map: a banner and a flame on every shrine and temple (dark when its god is angry),
 * garlands while a festival is fresh, and a blight over a field an angry god has stopped. The priests of a
 * festival's procession are walkers, drawn with the others in `walkersView.ts`.
 */
export async function createGodsView(scene: THREE.Scene, art = 'models'): Promise<{ sync(s: GameState, seconds: number): void }> {
  const [pole, cloth, wreath, dead, crack, pennant] = await Promise.all(['banner', 'banner_cloth', 'garland', 'blight', 'curse', 'sickmark'].map((n) => loadModel(n, art).catch(() => null)));
  const mat = modelMaterial();
  const make = (geo: THREE.BufferGeometry | null, material: THREE.Material, max: number, shadow = false): THREE.InstancedMesh | null => {
    if (!geo) return null;
    const mesh = new THREE.InstancedMesh(geo, material, max);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  const poles = make(pole, mat, CAPACITY, true);
  const cloths = make(cloth, mat, CAPACITY, true);
  const garlandMesh = make(wreath, mat, CAPACITY);
  const blightMesh = make(dead, mat, 64);
  const curseMesh = make(crack, mat, PER_TILE, true);
  const sickMesh = make(pennant, mat, PER_TILE, true);
  const flames = make(new THREE.SphereGeometry(1, 7, 5).scale(0.55, 1.3, 0.55).translate(0, 1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }), CAPACITY);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();
  const hot = new THREE.Color('#ffd76a');
  const red = new THREE.Color('#ff7a2a');

  return {
    sync(s, seconds) {
      let n = 0;
      for (const { b, god, lit } of banners(s)) {
        if (n >= CAPACITY) break;
        const k = SCALE[b.kind as 'shrine' | 'temple'];
        // beside the front of the building, just outside its footprint, where it is seen from the street
        const size = KINDS[b.kind].size;
        const [x, z] = [
          [b.x - 0.12, b.y + size - 0.15],
          [b.x + size - 0.15, b.y - 0.12],
          [b.x + size + 0.12, b.y + 0.15],
          [b.x + 0.15, b.y + size + 0.12],
        ][facing(s, b) % 4];
        sc.set(k, k, k);
        m.compose(p.set(x, 0, z), none, sc);
        poles?.setMatrixAt(n, m);
        cloths?.setMatrixAt(n, m);
        cloths?.setColorAt(n, lit ? tint.setHex(GOD_COLOURS[god]) : DARK);
        if (flames) {
          if (lit) {
            const flick = 0.75 + 0.25 * Math.sin(seconds * (10 + (b.id % 5)) + b.id);
            const r = 0.032 * k * flick;
            flames.setMatrixAt(n, m.compose(p.set(x + BOWL.x * k, BOWL.y * k, z), none, sc.set(r, r * (1 + flick * 0.5), r)));
            flames.setColorAt(n, tint.copy(red).lerp(hot, flick * 0.6));
          } else flames.setMatrixAt(n, m.compose(p.set(x, -5, z), none, sc.set(0.001, 0.001, 0.001)));
        }
        n++;
      }
      for (const mesh of [poles, cloths, flames]) {
        if (!mesh) continue;
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      if (garlandMesh) {
        const spots = garlands(s).slice(0, CAPACITY);
        spots.forEach((g, i) => {
          q.setFromAxisAngle(up, g.along === 'x' ? 0 : Math.PI / 2);
          garlandMesh.setMatrixAt(i, m.compose(p.set(g.x, 0, g.z), q, sc.set(g.length / 0.9, 1, 1)));
        });
        garlandMesh.count = spots.length;
        garlandMesh.instanceMatrix.needsUpdate = true;
      }
      if (blightMesh) {
        const farms = blighted(s).slice(0, 64);
        farms.forEach((b, i) => {
          const size = KINDS[b.kind].size;
          const k = size / 3;
          blightMesh.setMatrixAt(i, m.compose(p.set(b.x + size / 2, 0, b.y + size / 2), none, sc.set(k, 1, k)));
        });
        blightMesh.count = farms.length;
        blightMesh.instanceMatrix.needsUpdate = true;
      }
      if (curseMesh) {
        const tiles = cursedTiles(s).slice(0, PER_TILE);
        tiles.forEach((i, k) => curseMesh.setMatrixAt(k, m.compose(p.set((i % MAP_SIZE) + 0.5, 0, Math.floor(i / MAP_SIZE) + 0.5), none, sc.set(1, 1, 1))));
        curseMesh.count = tiles.length;
        curseMesh.instanceMatrix.needsUpdate = true;
      }
      if (sickMesh) {
        const homes = atRiskHomes(s).slice(0, PER_TILE);
        homes.forEach((b, k) => {
          const size = KINDS[b.kind].size;
          sickMesh.setMatrixAt(k, m.compose(p.set(b.x + size - 0.15, 0, b.y + 0.15), none, sc.set(1, 1, 1)));
        });
        sickMesh.count = homes.length;
        sickMesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
