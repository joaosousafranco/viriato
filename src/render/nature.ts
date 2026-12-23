import * as THREE from 'three';
import { LAYER, detailClock, setDetail } from './textures';
import { hash } from '../sim/types';

/** Vegetation and water: everything here is drawn or generated in code. */

function rng(seed: number): () => number {
  let i = 0;
  return () => hash(seed, i++, 77);
}

/** Smooth value noise, 0..1. */
export function vnoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(x, y, seed + o * 13) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return sum / norm;
}

// ---- textures

/** Left half: a spray of broad leaves. Right half: tufts of pine needles. Transparent between. */
function leafAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const r = rng(501);
  // broad leaves
  const leaves = Array.from({ length: 300 }, () => {
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * 104;
    return { x: 128 + Math.cos(a) * d, y: 128 + Math.sin(a) * d * 0.92, s: 7 + r() * 8, rot: r() * 6.283, t: r() };
  });
  leaves.sort((p, q) => p.t - q.t);
  for (const l of leaves) {
    const k = 0.45 + l.t * 0.55;
    g.save();
    g.translate(l.x, l.y);
    g.rotate(l.rot);
    g.fillStyle = `rgba(20,34,14,0.55)`;
    g.beginPath();
    g.ellipse(1.5, 2, l.s, l.s * 0.42, 0, 0, 6.3);
    g.fill();
    const grad = g.createLinearGradient(-l.s, 0, l.s, 0);
    grad.addColorStop(0, `rgb(${96 * k},${132 * k},${62 * k})`);
    grad.addColorStop(1, `rgb(${150 * k},${178 * k},${92 * k})`);
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(0, 0, l.s, l.s * 0.42, 0, 0, 6.3);
    g.fill();
    g.strokeStyle = `rgba(210,225,150,${0.25 * k})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-l.s, 0);
    g.lineTo(l.s, 0);
    g.stroke();
    g.restore();
  }
  // pine needles
  const tufts = Array.from({ length: 64 }, () => {
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * 96;
    return { x: 384 + Math.cos(a) * d, y: 128 + Math.sin(a) * d * 0.9, t: r() };
  });
  tufts.sort((p, q) => p.t - q.t);
  for (const t of tufts) {
    const k = 0.5 + t.t * 0.5;
    for (let i = 0; i < 44; i++) {
      const a = r() * 6.283;
      const len = 14 + r() * 16;
      const shade = k * (0.75 + r() * 0.4);
      g.strokeStyle = `rgba(${78 * shade},${122 * shade},${60 * shade},0.95)`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(t.x, t.y);
      g.lineTo(t.x + Math.cos(a) * len, t.y + Math.sin(a) * len);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A clump of pale grass blades growing up from the bottom edge. */
function tuftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  const r = rng(733);
  for (let i = 0; i < 46; i++) {
    const x = 14 + r() * 100;
    const h = 22 + r() * 40;
    const lean = (r() - 0.5) * 30;
    const v = 205 + r() * 50;
    g.strokeStyle = `rgb(${v},${v},${v * 0.86})`;
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, 66);
    g.quadraticCurveTo(x + lean * 0.2, 64 - h * 0.6, x + lean, 64 - h);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial falloff, for contact shadows. */
export function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.6)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---- materials

const UNFLIPPED_NORMALS = THREE.ShaderChunk.normal_fragment_begin.replace(/float faceDirection = [^;]+;/, 'float faceDirection = 1.0;');

/** Leaf cards: cut-out texture, lit as one soft volume, swaying in the wind. */
export function foliageMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: leafAtlas(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 1 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = detailClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wp = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          float ph = windTime * 1.6 + wp.x * 0.9 + wp.z * 0.7;
          float gust = 0.6 + 0.4 * sin(windTime * 0.3 + wp.x * 0.1);
          float amp = 0.012 * gust * smoothstep(0.1, 1.0, position.y);
          transformed.x += (sin(ph) + 0.5 * sin(ph * 2.3 + position.y * 9.0)) * amp;
          transformed.z += cos(ph * 0.8 + position.x * 7.0) * amp * 0.7;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', UNFLIPPED_NORMALS);
  };
  return mat;
}

/** Grass tufts: hidden wherever the occupancy map says something has been built. */
export function tuftMaterial(occupancy: THREE.Texture, mapSize: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map: tuftTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = detailClock;
    shader.uniforms.occMap = { value: occupancy };
    shader.uniforms.occSize = { value: mapSize };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;\nuniform sampler2D occMap;\nuniform float occSize;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 ip = instanceMatrix[3].xyz;
          vec2 ouv = ip.xz / occSize;
          float inside = step(0.0, ouv.x) * step(ouv.x, 1.0) * step(0.0, ouv.y) * step(ouv.y, 1.0);
          float occ = texture2D(occMap, ouv).r * inside;
          transformed *= 1.0 - step(0.5, occ);
          float ph = windTime * 2.1 + ip.x * 1.7 + ip.z * 1.3;
          float gust = 0.55 + 0.45 * sin(windTime * 0.3 + ip.x * 0.1);
          transformed.x += (sin(ph) + 0.4 * sin(ph * 2.7)) * 0.35 * position.y * gust;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', UNFLIPPED_NORMALS);
  };
  return mat;
}

/** Two crossed cards with upward normals so the tuft is lit exactly like the ground. */
export function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.3;
    const dx = Math.cos(a) * 0.13;
    const dz = Math.sin(a) * 0.13;
    // each card leans outwards so the blades still show from above
    const lx = -Math.sin(a) * 0.07;
    const lz = Math.cos(a) * 0.07;
    const b = pos.length / 3;
    pos.push(-dx, 0, -dz, dx, 0, dz, dx + lx, 0.085, dz + lz, -dx + lx, 0.085, -dz + lz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}

// ---- trees

/** A tapering tube through the given points. */
function limb(points: THREE.Vector3[], r0: number, r1: number, sides = 6): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  points.forEach((p, i) => {
    t.copy(points[Math.min(i + 1, points.length - 1)]).sub(points[Math.max(i - 1, 0)]).normalize();
    u.set(1, 0, 0).cross(t).normalize();
    if (u.lengthSq() < 0.5) u.set(0, 0, 1);
    v.copy(t).cross(u).normalize();
    const rad = r0 + (r1 - r0) * (i / (points.length - 1));
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      pos.push(p.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * rad, p.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * rad, p.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * rad);
    }
  });
  for (let i = 0; i < points.length - 1; i++)
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s;
      const b = i * sides + ((s + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(list[0].attributes)) {
    const size = list[0].attributes[name].itemSize;
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of list) {
      arr.set(g.attributes[name].array as Float32Array, o);
      o += g.attributes[name].count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

interface Canopy {
  centre: THREE.Vector3;
  radii: THREE.Vector3;
  cards: number;
  size: number;
  /** 0 = cards lie flat, 1 = any direction, 2 = cards stand upright facing outwards. */
  style: 0 | 1 | 2;
  /** Which half of the leaf atlas. */
  pine: boolean;
}

function canopy(c: Canopy, r: () => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const n = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p = new THREE.Vector3();
  const soft = new THREE.Vector3();
  const u0 = c.pine ? 0.5 : 0;
  for (let i = 0; i < c.cards; i++) {
    // a point in the canopy volume, biased towards the surface
    const th = r() * Math.PI * 2;
    const ph = Math.acos(1 - 2 * r());
    const rad = 0.45 + 0.55 * Math.sqrt(r());
    const dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
    p.copy(dir).multiplyScalar(rad).multiply(c.radii).add(c.centre);
    if (c.style === 0) n.set((r() - 0.5) * 0.9, 1, (r() - 0.5) * 0.9).normalize();
    else if (c.style === 2) n.set(dir.x + (r() - 0.5) * 0.6, (r() - 0.5) * 0.3, dir.z + (r() - 0.5) * 0.6).normalize();
    else n.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    a.set(n.y, -n.x, 0);
    if (a.lengthSq() < 0.01) a.set(1, 0, 0);
    a.normalize();
    b.copy(n).cross(a).normalize();
    const spin = r() * 6.283;
    const ax = a.clone().multiplyScalar(Math.cos(spin)).addScaledVector(b, Math.sin(spin));
    const bx = n.clone().cross(ax);
    const s = c.size * (0.75 + r() * 0.5) * 0.5;
    const h = c.style === 2 ? s * 1.5 : s;
    soft.copy(dir).multiplyScalar(1).add(new THREE.Vector3(0, 0.45, 0)).normalize();
    const height = (p.y - (c.centre.y - c.radii.y)) / (2 * c.radii.y);
    const ao = (0.5 + 0.5 * Math.min(Math.max(height, 0), 1)) * (0.62 + 0.38 * rad);
    const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [cu, cv] of corners) {
      pos.push(p.x + ax.x * cu * s + bx.x * cv * h, p.y + ax.y * cu * s + bx.y * cv * h, p.z + ax.z * cu * s + bx.z * cv * h);
      nor.push(soft.x, soft.y, soft.z);
      uv.push(u0 + (cu * 0.5 + 0.5) * 0.5, cv * 0.5 + 0.5);
      col.push(ao, ao, ao);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface TreeModel {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export type ModelKind = 'stonepine' | 'broadleaf' | 'cypress' | 'holmoak' | 'olive' | 'spruce' | 'birch' | 'reeds';

/** Stone pine (umbrella), broadleaf (evergreen oak), cypress, holm oak, olive, spruce, birch, and a clump of reeds. */
export function treeModel(kind: ModelKind, seed: number): TreeModel {
  const kinds: ModelKind[] = ['stonepine', 'broadleaf', 'cypress', 'holmoak', 'olive', 'spruce', 'birch', 'reeds'];
  const r = rng(900 + seed * 31 + kinds.indexOf(kind) * 7);
  const j = (k: number): number => (r() - 0.5) * k;
  const wood: THREE.BufferGeometry[] = [];
  let leaves: THREE.BufferGeometry;
  if (kind === 'stonepine') {
    const top = V(j(0.1), 0.92, j(0.1));
    wood.push(limb([V(0, 0, 0), V(j(0.08), 0.32, j(0.08)), V(j(0.1), 0.64, j(0.1)), top], 0.05, 0.03));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + j(0.6);
      const rad = 0.2 + r() * 0.16;
      wood.push(limb([V(top.x, 0.78 + j(0.1), top.z), V(top.x + Math.cos(a) * rad * 0.5, 0.96, top.z + Math.sin(a) * rad * 0.5), V(top.x + Math.cos(a) * rad, 1.1, top.z + Math.sin(a) * rad)], 0.022, 0.01, 5));
    }
    leaves = canopy({ centre: V(top.x, 1.16, top.z), radii: V(0.5, 0.14, 0.5), cards: 46, size: 0.36, style: 0, pine: true }, r);
    leaves = merge([leaves, canopy({ centre: V(top.x, 1.15, top.z), radii: V(0.46, 0.12, 0.46), cards: 16, size: 0.3, style: 1, pine: true }, r)]);
  } else if (kind === 'broadleaf') {
    const fork = V(j(0.08), 0.34, j(0.08));
    wood.push(limb([V(0, 0, 0), V(j(0.06), 0.16, j(0.06)), fork], 0.06, 0.04));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + j(0.8);
      wood.push(limb([fork, V(fork.x + Math.cos(a) * 0.12, 0.5, fork.z + Math.sin(a) * 0.12), V(fork.x + Math.cos(a) * 0.22, 0.68, fork.z + Math.sin(a) * 0.22)], 0.028, 0.01, 5));
    }
    leaves = canopy({ centre: V(fork.x, 0.68, fork.z), radii: V(0.4, 0.3, 0.4), cards: 54, size: 0.32, style: 1, pine: false }, r);
  } else if (kind === 'cypress') {
    wood.push(limb([V(0, 0, 0), V(0, 0.3, 0)], 0.035, 0.03, 5));
    leaves = canopy({ centre: V(0, 0.78, 0), radii: V(0.12, 0.64, 0.12), cards: 46, size: 0.2, style: 2, pine: false }, r);
  } else if (kind === 'holmoak') {
    // short, thick trunk under a low, dense, dark dome
    const fork = V(j(0.06), 0.22, j(0.06));
    wood.push(limb([V(0, 0, 0), V(j(0.04), 0.1, j(0.04)), fork], 0.075, 0.055));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + j(0.8);
      wood.push(limb([fork, V(fork.x + Math.cos(a) * 0.1, 0.36, fork.z + Math.sin(a) * 0.1), V(fork.x + Math.cos(a) * 0.24, 0.48, fork.z + Math.sin(a) * 0.24)], 0.035, 0.012, 5));
    }
    leaves = canopy({ centre: V(fork.x, 0.5, fork.z), radii: V(0.46, 0.26, 0.46), cards: 64, size: 0.3, style: 1, pine: false }, r);
  } else if (kind === 'olive') {
    // a twisted, split trunk and a thin, airy crown
    const lean = j(0.1);
    wood.push(limb([V(0, 0, 0), V(lean, 0.1, j(0.08)), V(lean * 1.5, 0.2, j(0.1))], 0.07, 0.05));
    const tops: THREE.Vector3[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + j(0.8);
      const t = V(lean * 1.5 + Math.cos(a) * 0.26, 0.58 + j(0.1), Math.sin(a) * 0.26);
      tops.push(t);
      wood.push(limb([V(lean * 1.5, 0.2, 0), V(lean * 1.5 + Math.cos(a) * 0.08 + j(0.05), 0.36, Math.sin(a) * 0.08 + j(0.05)), t], 0.035, 0.014, 5));
    }
    leaves = canopy({ centre: V(lean * 1.5, 0.6, 0), radii: V(0.38, 0.2, 0.38), cards: 40, size: 0.26, style: 2, pine: false }, r);
  } else if (kind === 'spruce') {
    // a straight trunk and stacked cone tiers, wide below and narrow above
    wood.push(limb([V(0, 0, 0), V(0, 0.4, 0), V(j(0.03), 0.9, j(0.03))], 0.04, 0.012, 5));
    const tiers = 4 + (seed % 2);
    const parts: THREE.BufferGeometry[] = [];
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      parts.push(canopy({ centre: V(0, 0.28 + f * 0.78, 0), radii: V(0.3 * (1 - f * 0.78), 0.1, 0.3 * (1 - f * 0.78)), cards: 14, size: 0.24 * (1 - f * 0.35), style: 0, pine: true }, r));
    }
    leaves = merge(parts);
  } else if (kind === 'birch') {
    // a thin pale trunk and a small, loose crown
    wood.push(limb([V(0, 0, 0), V(j(0.06), 0.35, j(0.06)), V(j(0.1), 0.7, j(0.1))], 0.026, 0.014, 5));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + j(0.8);
      wood.push(limb([V(0, 0.5, 0), V(Math.cos(a) * 0.1, 0.68, Math.sin(a) * 0.1), V(Math.cos(a) * 0.17, 0.82, Math.sin(a) * 0.17)], 0.012, 0.006, 4));
    }
    leaves = canopy({ centre: V(0, 0.82, 0), radii: V(0.26, 0.3, 0.26), cards: 38, size: 0.26, style: 1, pine: false }, r);
  } else {
    // reeds: thin upright cards in a clump, no wood
    leaves = canopy({ centre: V(0, 0.2, 0), radii: V(0.14, 0.2, 0.14), cards: 22, size: 0.1, style: 2, pine: true }, r);
  }
  const w = wood.length ? merge(wood) : emptyGeometry();
  if (wood.length) setDetail(w, LAYER.timber, 5);
  return { wood: w, leaves };
}

function emptyGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  return g;
}

// ---- water

/**
 * Water surface. Needs a `depth` vertex attribute: 0 at the waterline, 1 in open water.
 * Ripples bend the sky reflection; shallows show the bed; the edge carries a thin line of foam.
 */
export function waterMaterial(sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uSun: { value: sunDir.clone() },
        uZenith: { value: new THREE.Color('#3f74b5') },
        uHorizon: { value: new THREE.Color('#c9dbe6') },
        uDeep: { value: new THREE.Color('#123d48') },
        uShallow: { value: new THREE.Color('#5c8f7c') },
      },
    ]),
    vertexShader: `
      attribute float depth;
      varying vec3 vWorld;
      varying float vDepth;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vDepth = depth;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSun;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      varying vec3 vWorld;
      varying float vDepth;
      #include <common>
      #include <fog_pars_fragment>
      float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
      }
      float waves(vec2 p) {
        float t = uTime;
        return noise(p * 2.3 + vec2(t * 0.22, t * 0.31)) * 0.5
             + noise(p * 5.1 + vec2(-t * 0.35, t * 0.2)) * 0.3
             + noise(p * 11.0 + vec2(t * 0.5, -t * 0.42)) * 0.2;
      }
      void main() {
        vec2 p = vWorld.xz;
        float e = 0.06;
        float h = waves(p);
        vec3 n = normalize(vec3((h - waves(p + vec2(e, 0.0))) * 0.9, 1.0, (h - waves(p + vec2(0.0, e))) * 0.9));
        vec3 view = isOrthographic ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : normalize(cameraPosition - vWorld);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 4.0);
        vec3 refl = reflect(-view, n);
        vec3 sky = mix(uHorizon, uZenith, pow(clamp(refl.y, 0.0, 1.0), 0.6));
        float glint = pow(max(dot(refl, uSun), 0.0), 220.0) * 2.5 + pow(max(dot(refl, uSun), 0.0), 24.0) * 0.12;
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.75, vDepth));
        vec3 col = mix(body, sky, fres) + vec3(1.0, 0.93, 0.8) * glint;
        float foamEdge = 1.0 - smoothstep(0.0, 0.16, vDepth);
        float foam = foamEdge * smoothstep(0.35, 0.75, noise(p * 9.0 + uTime * 0.25) * 0.6 + foamEdge * 0.6 + 0.12 * sin(uTime * 1.3 + p.x * 3.0 + p.y * 2.0));
        col = mix(col, vec3(0.93, 0.95, 0.93), foam * 0.75);
        float alpha = clamp(mix(0.28, 0.94, smoothstep(0.0, 0.55, vDepth)) + fres * 0.5 + foam * 0.5, 0.0, 1.0);
        alpha *= smoothstep(0.0, 0.03, vDepth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
