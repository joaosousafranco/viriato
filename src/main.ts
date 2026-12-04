import * as THREE from 'three';
import { createBuildingLayer } from './render/models';
import { createView } from './render/scene';
import { createWalkersView } from './render/walkersView';
import { paint, place } from './sim/build';
import { createLevel1 } from './sim/level1';
import { step } from './sim/step';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const view = createView(canvas);
const state = createLevel1();
view.setTerrain(state);
// TEMP debug scenario
const line = [];
for (let x = 6; x <= 26; x++) line.push({ x, y: 30 });
paint(state, 'road', line);
for (let x = 7; x < 13; x++) place(state, 'house', x, 29);
place(state, 'well', 9, 27);
place(state, 'prefecture', 13, 29);
place(state, 'market', 14, 28);
place(state, 'shrine', 16, 28);
place(state, 'forum', 18, 28);
place(state, 'granary', 20, 27);
place(state, 'well', 8, 31);
state.rubble.push(31 * 60 + 10);
for (let x = 11; x < 16; x++) place(state, 'house', x, 31);
state.buildings.filter((b) => b.kind === 'house').forEach((b, i) => { b.level = i % 5; });
for (let x = 26; x < 34; x++) if (place(state, 'farm', x, 31)) break;

const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
cam.position.set(15, 7, 41);
cam.lookAt(15.5, 0, 30);
const layer = await createBuildingLayer(view.scene);
const walkers = await createWalkersView(view.scene);
function frame(t: number): void {
  step(state);
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
  view.resize();
  view.focusShadows(15, 30, 20);
  view.update(t / 1000);
  layer.sync(state);
  walkers.sync(state, 0, t / 1000);
  view.renderer.render(view.scene, cam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
