import * as THREE from 'three';

/**
 * Procedural surface detail. Every model vertex carries a (layer, scale) pair; the shader
 * projects a tiling greyscale pattern from that layer onto the face and multiplies it into
 * the base colour. All patterns are drawn here, in code.
 */

const N = 256;

export const LAYER = {
  flat: 0,
  plaster: 1,
  roof: 2,
  stone: 3,
  timber: 4,
  thatch: 5,
  paving: 6,
  soil: 7,
  cloth: 8,
  wheat: 9,
  grass: 10,
  marble: 11,
  foliage: 12,
} as const;

/** Palette name (see art/common.py) -> [layer, repeats per tile]. */
const BY_MATERIAL: Record<string, [number, number]> = {
  plaster: [LAYER.plaster, 2.2],
  plaster_warm: [LAYER.plaster, 2.2],
  ochre: [LAYER.plaster, 2.2],
  white: [LAYER.cloth, 10],
  terracotta: [LAYER.roof, 4.6],
  terracotta_dark: [LAYER.roof, 4.6],
  stone: [LAYER.stone, 4.5],
  stone_dark: [LAYER.stone, 4.5],
  stone_light: [LAYER.stone, 3.5],
  marble: [LAYER.marble, 3],
  timber: [LAYER.timber, 6],
  timber_light: [LAYER.timber, 6],
  dark: [LAYER.timber, 9],
  char: [LAYER.timber, 6],
  thatch: [LAYER.thatch, 4.5],
  thatch_dark: [LAYER.thatch, 4.5],
  linen: [LAYER.cloth, 10],
  hide: [LAYER.cloth, 5],
  hide_dark: [LAYER.cloth, 5],
  red: [LAYER.plaster, 2.2],
  blue: [LAYER.cloth, 10],
  purple: [LAYER.cloth, 10],
  soil: [LAYER.soil, 2.5],
  soil_light: [LAYER.soil, 2.5],
  wheat: [LAYER.wheat, 7],
  green: [LAYER.foliage, 8],
  green_dark: [LAYER.foliage, 8],
  paving: [LAYER.paving, 2.5],
};

export function detailFor(materialName: string): [number, number] {
  return BY_MATERIAL[materialName.replace(/\.\d+$/, '')] ?? [LAYER.flat, 1];
}

/** Give every vertex of a geometry the same detail layer. */
export function setDetail(geo: THREE.BufferGeometry, layer: number, scale: number): void {
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    a[i * 2] = layer;
    a[i * 2 + 1] = scale;
  }
  geo.setAttribute('detail', new THREE.BufferAttribute(a, 2));
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
const grey = (v: number, a = 1): string => `rgba(${v},${v},${v},${a})`;

/** Run a drawing function nine times so anything crossing an edge wraps round. */
function wrapped(g: Ctx, draw: () => void): void {
  for (const ox of [-N, 0, N])
    for (const oy of [-N, 0, N]) {
      g.save();
      g.translate(ox, oy);
      draw();
      g.restore();
    }
}

function speckle(g: Ctx, r: () => number, count: number, lo: number, hi: number, alpha: number, size = 1.6): void {
  for (let i = 0; i < count; i++) {
    g.fillStyle = grey(Math.round(lo + r() * (hi - lo)), alpha);
    const s = 0.6 + r() * size;
    g.fillRect(r() * N, r() * N, s, s);
  }
}

function blotches(g: Ctx, r: () => number, count: number, radius: number, alpha: number): void {
  const list = Array.from({ length: count }, () => ({ x: r() * N, y: r() * N, rad: radius * (0.5 + r()), dark: r() < 0.55 }));
  wrapped(g, () => {
    for (const b of list) {
      const grad = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.rad);
      grad.addColorStop(0, b.dark ? grey(90, alpha) : grey(255, alpha));
      grad.addColorStop(1, b.dark ? grey(90, 0) : grey(255, 0));
      g.fillStyle = grad;
      g.fillRect(b.x - b.rad, b.y - b.rad, b.rad * 2, b.rad * 2);
    }
  });
}

/** Rows of blocks in running bond, with mortar and per-block shading. */
function blocks(g: Ctx, r: () => number, rows: number, cols: number, mortar: number, lo: number, round: number): void {
  g.fillStyle = grey(mortar);
  g.fillRect(0, 0, N, N);
  const h = N / rows;
  const w = N / cols;
  wrapped(g, () => {
    const rr = rng(77);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const x = col * w + (row % 2 ? w / 2 : 0);
        const y = row * h;
        const v = Math.round(lo + rr() * (250 - lo));
        g.fillStyle = grey(v);
        g.beginPath();
        if (g.roundRect) g.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, round);
        else g.rect(x + 1.5, y + 1.5, w - 3, h - 3);
        g.fill();
        g.fillStyle = grey(255, 0.22);
        g.fillRect(x + 3, y + 2.5, w - 6, 1.5);
        g.fillStyle = grey(60, 0.2);
        g.fillRect(x + 3, y + h - 4, w - 6, 1.5);
      }
  });
  speckle(g, r, 2600, 120, 255, 0.12);
}

const PAINTERS: Record<number, (g: Ctx, r: () => number) => void> = {
  [LAYER.flat]: (g) => {
    g.fillStyle = grey(232);
    g.fillRect(0, 0, N, N);
  },
  [LAYER.plaster]: (g, r) => {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, N, N);
    blotches(g, r, 46, 46, 0.11);
    // rain streaks and hairline cracks
    for (let i = 0; i < 26; i++) {
      const x = r() * N;
      const y = r() * N;
      const len = 30 + r() * 90;
      const grad = g.createLinearGradient(0, y, 0, y + len);
      grad.addColorStop(0, grey(110, 0.16));
      grad.addColorStop(1, grey(110, 0));
      g.fillStyle = grad;
      g.fillRect(x, y, 1.5 + r() * 3, len);
    }
    g.strokeStyle = grey(120, 0.22);
    g.lineWidth = 0.8;
    for (let i = 0; i < 7; i++) {
      let x = r() * N;
      let y = r() * N;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 22;
        y += 6 + r() * 14;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    speckle(g, r, 5000, 150, 255, 0.1);
  },
  [LAYER.roof]: (g, r) => {
    // Curved clay tiles: ridges run down the slope (v), rows overlap across it.
    const cols = 6;
    const rows = 4;
    const w = N / cols;
    const h = N / rows;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const x = col * w;
        const y = row * h;
        const tone = 0.74 + r() * 0.26;
        const grad = g.createLinearGradient(x, 0, x + w, 0);
        const c = (v: number): string => grey(Math.round(v * tone));
        grad.addColorStop(0, c(120));
        grad.addColorStop(0.2, c(215));
        grad.addColorStop(0.45, c(255));
        grad.addColorStop(0.75, c(190));
        grad.addColorStop(1, c(95));
        g.fillStyle = grad;
        g.fillRect(x, y, w + 0.5, h + 0.5);
        // shadow under the overlapping tile above, highlight on the lip
        const sh = g.createLinearGradient(0, y, 0, y + h * 0.3);
        sh.addColorStop(0, grey(30, 0.55));
        sh.addColorStop(1, grey(30, 0));
        g.fillStyle = sh;
        g.fillRect(x, y, w, h * 0.3);
        g.fillStyle = grey(255, 0.25);
        g.fillRect(x + w * 0.2, y + h - 3.5, w * 0.6, 2);
      }
    blotches(g, r, 18, 40, 0.12);
    speckle(g, r, 3000, 90, 255, 0.12);
  },
  [LAYER.stone]: (g, r) => blocks(g, r, 6, 3, 118, 178, 3),
  [LAYER.paving]: (g, r) => {
    blocks(g, r, 5, 4, 112, 168, 7);
    blotches(g, r, 14, 50, 0.1);
  },
  [LAYER.marble]: (g, r) => {
    g.fillStyle = grey(244);
    g.fillRect(0, 0, N, N);
    blotches(g, r, 20, 60, 0.07);
    const veins = Array.from({ length: 9 }, () => ({ x: r() * N, y: r() * N, a: r() * 6.28, seed: Math.floor(r() * 1e6) }));
    wrapped(g, () => {
      for (const v of veins) {
        const rr = rng(v.seed);
        let x = v.x;
        let y = v.y;
        g.strokeStyle = grey(150, 0.3);
        g.lineWidth = 0.6 + rr() * 1.2;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 12; k++) {
          x += Math.cos(v.a + (rr() - 0.5)) * 16;
          y += Math.sin(v.a + (rr() - 0.5)) * 16;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    });
  },
  [LAYER.timber]: (g, r) => {
    g.fillStyle = grey(222);
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = grey(r() < 0.6 ? 110 : 255, 0.05 + r() * 0.16);
      g.fillRect(r() * N, 0, 0.6 + r() * 2.2, N);
    }
    // plank joints and a few knots
    for (let i = 0; i < 4; i++) {
      g.fillStyle = grey(40, 0.6);
      g.fillRect(i * (N / 4), 0, 2, N);
      g.fillStyle = grey(255, 0.25);
      g.fillRect(i * (N / 4) + 2, 0, 1.5, N);
    }
    for (let i = 0; i < 5; i++) {
      const x = r() * N;
      const y = r() * N;
      g.strokeStyle = grey(70, 0.4);
      for (let k = 1; k < 4; k++) {
        g.beginPath();
        g.ellipse(x, y, k * 2, k * 4, 0, 0, 6.3);
        g.stroke();
      }
    }
  },
  [LAYER.thatch]: (g, r) => {
    g.fillStyle = grey(205);
    g.fillRect(0, 0, N, N);
    const straws = Array.from({ length: 2600 }, () => ({ x: r() * N, y: r() * N, l: 10 + r() * 26, s: (r() - 0.5) * 4, v: r() }));
    wrapped(g, () => {
      for (const s of straws) {
        g.strokeStyle = grey(s.v < 0.45 ? 105 : 255, 0.3);
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x + s.s, s.y + s.l);
        g.stroke();
      }
    });
    // layered courses
    for (let i = 0; i < 4; i++) {
      const y = i * (N / 4);
      const sh = g.createLinearGradient(0, y, 0, y + 16);
      sh.addColorStop(0, grey(40, 0.5));
      sh.addColorStop(1, grey(40, 0));
      g.fillStyle = sh;
      g.fillRect(0, y, N, 16);
    }
  },
  [LAYER.soil]: (g, r) => {
    g.fillStyle = grey(222);
    g.fillRect(0, 0, N, N);
    blotches(g, r, 60, 26, 0.16);
    speckle(g, r, 7000, 110, 255, 0.22, 2.6);
  },
  [LAYER.cloth]: (g, r) => {
    g.fillStyle = grey(236);
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < N; i += 4) {
      g.fillStyle = grey(130, 0.18);
      g.fillRect(i, 0, 1.2, N);
      g.fillRect(0, i, N, 1.2);
    }
    blotches(g, r, 16, 50, 0.08);
  },
  [LAYER.wheat]: (g, r) => {
    g.fillStyle = grey(200);
    g.fillRect(0, 0, N, N);
    const ears = Array.from({ length: 3200 }, () => ({ x: r() * N, y: r() * N, l: 8 + r() * 16, v: r() }));
    wrapped(g, () => {
      for (const e of ears) {
        g.strokeStyle = grey(e.v < 0.4 ? 110 : 255, 0.35);
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(e.x, e.y);
        g.lineTo(e.x + (e.v - 0.5) * 3, e.y - e.l);
        g.stroke();
      }
    });
  },
  [LAYER.grass]: (g, r) => {
    g.fillStyle = grey(226);
    g.fillRect(0, 0, N, N);
    blotches(g, r, 40, 40, 0.1);
    const blades = Array.from({ length: 3800 }, () => ({ x: r() * N, y: r() * N, l: 3 + r() * 6, a: r() * 6.28, v: r() }));
    wrapped(g, () => {
      for (const b of blades) {
        g.strokeStyle = grey(b.v < 0.5 ? 120 : 255, 0.2);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(b.x, b.y);
        g.lineTo(b.x + Math.cos(b.a) * b.l, b.y + Math.sin(b.a) * b.l);
        g.stroke();
      }
    });
  },
  [LAYER.foliage]: (g, r) => {
    g.fillStyle = grey(196);
    g.fillRect(0, 0, N, N);
    const leaves = Array.from({ length: 900 }, () => ({ x: r() * N, y: r() * N, s: 3 + r() * 7, v: r() }));
    wrapped(g, () => {
      for (const l of leaves) {
        g.fillStyle = grey(l.v < 0.5 ? 90 : 255, 0.3);
        g.beginPath();
        g.ellipse(l.x, l.y, l.s, l.s * 0.7, l.v * 6, 0, 6.3);
        g.fill();
      }
    });
  },
};

let cached: THREE.DataArrayTexture | null = null;

export function detailTexture(): THREE.DataArrayTexture {
  if (cached) return cached;
  const layers = Object.keys(PAINTERS).length;
  const data = new Uint8Array(N * N * 4 * layers);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  for (let i = 0; i < layers; i++) {
    g.clearRect(0, 0, N, N);
    PAINTERS[i](g, rng(1000 + i * 17));
    data.set(g.getImageData(0, 0, N, N).data, i * N * N * 4);
  }
  const tex = new THREE.DataArrayTexture(data, N, N, layers);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cached = tex;
  return tex;
}

/** Patch a standard material so it multiplies in the detail layer named by each vertex. */
export function applyDetail<M extends THREE.MeshStandardMaterial>(material: M, strength = 1.18): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detailTexture() };
    shader.uniforms.detailGain = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 detail;\nvarying vec3 vDetail;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 dn = normalize(normal);
          float flatness = length(dn.xz);
          vec2 duv = flatness < 0.35
            ? position.xz
            : vec2(dot(position, vec3(-dn.z, 0.0, dn.x) / flatness), position.y / flatness);
          vDetail = vec3(duv * detail.y, detail.x);
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray detailMap;\nuniform float detailGain;\nvarying vec3 vDetail;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= texture(detailMap, vDetail).rgb * detailGain;');
  };
  material.customProgramCacheKey = () => 'detail';
  material.needsUpdate = true;
  return material;
}
