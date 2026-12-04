import * as THREE from 'three';
import { createView } from './render/scene';
import { createLevel1 } from './sim/level1';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const view = createView(canvas);
const state = createLevel1();
view.setTerrain(state);
const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
cam.position.set(20, 14, 48);
cam.lookAt(34, 0, 30);
function frame(t: number): void {
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
  view.resize();
  view.focusShadows(30, 30, 46);
  view.update(t / 1000);
  view.renderer.render(view.scene, cam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
