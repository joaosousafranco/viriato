import * as THREE from 'three';

/**
 * Procedural surface detail. Every model vertex carries a (layer, scale) pair; the shader
 * projects a tiling greyscale pattern from that layer onto the face and multiplies it into
 * the base colour. All patterns are drawn here, in code.
 */

/** Patterns are drawn in a 256-unit space and rasterised at RES pixels. */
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
  cloud: 13,
} as const;

/** Seconds of animation time, shared by every detail material. Advance it once per frame. */
export const detailClock = { value: 0 };

/** Palette name (see art/common.py) -> [layer, repeats per tile]. */
const BY_MATERIAL: Record<string, [number, number]> = {
  plaster: [LAYER.plaster, 1.3],
  plaster_warm: [LAYER.plaster, 1.3],
  ochre: [LAYER.plaster, 1.3],
  white: [LAYER.cloth, 10],
  terracotta: [LAYER.roof, 3.6],
  terracotta_dark: [LAYER.roof, 3.6],
  stone: [LAYER.stone, 3.2],
  stone_dark: [LAYER.stone, 3.2],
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
  red: [LAYER.plaster, 1.3],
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
  const name = materialName.replace(/\.\d+$/, '');
  if (name.startsWith('tunic_')) return [LAYER.cloth, 30];
  return BY_MATERIAL[name] ?? [LAYER.flat, 1];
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
  if (!geo.attributes.fnormal) geo.setAttribute('fnormal', geo.attributes.normal.clone());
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
type RGB = [number, number, number];
const rgba = (c: RGB, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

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

function fill(g: Ctx, c: RGB): void {
  g.fillStyle = rgba(c);
  g.fillRect(0, 0, N, N);
}

/** Fine grain: thousands of tiny specks between two colours. */
function grain(g: Ctx, r: () => number, count: number, a: RGB, b: RGB, alpha: number, size = 1.2): void {
  for (let i = 0; i < count; i++) {
    g.fillStyle = rgba(mix(a, b, r()), alpha * 0.4 * (0.4 + r() * 0.6));
    const s = 0.8 + r() * size;
    g.fillRect(r() * N, r() * N, s, s * (0.6 + r() * 0.8));
  }
}

/** Soft, wrapping colour clouds for stains and weathering. */
function clouds(g: Ctx, r: () => number, count: number, radius: number, colors: RGB[], alpha: number): void {
  const list = Array.from({ length: count }, () => ({
    x: r() * N,
    y: r() * N,
    rad: radius * (0.4 + r() * 1.1),
    c: colors[Math.floor(r() * colors.length)],
    a: alpha * (0.5 + r() * 0.7),
    sy: 0.6 + r() * 0.9,
  }));
  wrapped(g, () => {
    for (const b of list) {
      g.save();
      g.translate(b.x, b.y);
      g.scale(1, b.sy);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, b.rad);
      grad.addColorStop(0, rgba(b.c, b.a));
      grad.addColorStop(0.6, rgba(b.c, b.a * 0.45));
      grad.addColorStop(1, rgba(b.c, 0));
      g.fillStyle = grad;
      g.fillRect(-b.rad, -b.rad, b.rad * 2, b.rad * 2);
      g.restore();
    }
  });
}

/** A wandering hairline, for cracks and veins. */
function cracks(g: Ctx, r: () => number, count: number, c: RGB, alpha: number, len = 10, steps = 7): void {
  const list = Array.from({ length: count }, () => ({ x: r() * N, y: r() * N, a: r() * 6.28, seed: Math.floor(r() * 1e9), w: 0.3 + r() * 0.7 }));
  wrapped(g, () => {
    for (const k of list) {
      const rr = rng(k.seed);
      let x = k.x;
      let y = k.y;
      let a = k.a;
      g.strokeStyle = rgba(c, alpha);
      g.lineWidth = k.w;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < steps; i++) {
        a += (rr() - 0.5) * 1.3;
        x += Math.cos(a) * len * (0.5 + rr());
        y += Math.sin(a) * len * (0.5 + rr());
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

function roundRect(g: Ctx, x: number, y: number, w: number, h: number, rad: number): void {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, rad);
  else g.rect(x, y, w, h);
}

/**
 * Masonry: courses of unevenly sized blocks with bevelled edges, chips, pitting,
 * and individual colour, set in darker mortar.
 */
function masonry(
  g: Ctx,
  r: () => number,
  o: { rows: number; minW: number; maxW: number; mortar: RGB; stones: RGB[]; gap: number; round: number; moss: number },
): void {
  fill(g, o.mortar);
  grain(g, r, 5000, shade(o.mortar, 0.7), shade(o.mortar, 1.25), 0.5);
  const h = N / o.rows;
  type Block = { x: number; y: number; w: number; h: number; c: RGB; seed: number };
  const list: Block[] = [];
  for (let row = 0; row < o.rows; row++) {
    let x = -r() * o.maxW;
    const start = x;
    while (x < start + N) {
      let w = o.minW + r() * (o.maxW - o.minW);
      if (start + N - (x + w) < o.minW) w = start + N - x;
      const base = o.stones[Math.floor(r() * o.stones.length)];
      list.push({ x, y: row * h, w, h, c: shade(base, 0.86 + r() * 0.24), seed: Math.floor(r() * 1e9) });
      x += w;
    }
  }
  wrapped(g, () => {
    for (const b of list) {
      const rr = rng(b.seed);
      const gx = b.x + o.gap / 2;
      const gy = b.y + o.gap / 2;
      const gw = b.w - o.gap;
      const gh = b.h - o.gap;
      // drop shadow into the joint, then the face
      g.fillStyle = rgba([20, 16, 12], 0.45);
      roundRect(g, gx + 0.6, gy + 0.9, gw, gh, o.round);
      g.fill();
      const face = g.createLinearGradient(0, gy, 0, gy + gh);
      face.addColorStop(0, rgba(shade(b.c, 1.1)));
      face.addColorStop(0.5, rgba(b.c));
      face.addColorStop(1, rgba(shade(b.c, 0.84)));
      g.fillStyle = face;
      roundRect(g, gx, gy, gw, gh, o.round);
      g.fill();
      g.save();
      g.clip();
      // tonal patches, pits and a chipped corner
      for (let i = 0; i < 5; i++) {
        const px = gx + rr() * gw;
        const py = gy + rr() * gh;
        const pr = 3 + rr() * Math.min(gw, gh) * 0.6;
        const grad = g.createRadialGradient(px, py, 0, px, py, pr);
        const tone: RGB = rr() < 0.5 ? [40, 34, 28] : [255, 250, 240];
        grad.addColorStop(0, rgba(tone, 0.06));
        grad.addColorStop(1, rgba(tone, 0));
        g.fillStyle = grad;
        g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
      for (let i = 0; i < gw * gh * 0.008; i++) {
        g.fillStyle = rgba(rr() < 0.65 ? [30, 26, 22] : [255, 252, 245], 0.03 + rr() * 0.05);
        const s = 0.8 + rr() * 1.2;
        g.fillRect(gx + rr() * gw, gy + rr() * gh, s, s);
      }
      if (rr() < 0.1) {
        g.fillStyle = rgba(o.mortar, 0.9);
        g.beginPath();
        const cx = rr() < 0.5 ? gx : gx + gw;
        const cy = rr() < 0.5 ? gy : gy + gh;
        g.arc(cx, cy, 1.5 + rr() * 3, 0, 6.3);
        g.fill();
      }
      g.restore();
    }
  });
  if (o.moss > 0) clouds(g, r, Math.round(26 * o.moss), 9, [[96, 112, 62], [70, 84, 48]], 0.3);
}

const PAINTERS: Record<number, (g: Ctx, r: () => number) => void> = {
  [LAYER.flat]: (g, r) => {
    fill(g, [228, 226, 222]);
    grain(g, r, 2500, [200, 198, 192], [250, 250, 248], 0.25);
  },

  // Lime render: smooth, with faint trowel sweeps, a little staining and the odd hairline crack.
  [LAYER.plaster]: (g, r) => {
    fill(g, [232, 228, 220]);
    clouds(g, r, 40, 52, [[250, 247, 240], [214, 206, 192], [226, 214, 194]], 0.08);
    for (let i = 0; i < 16; i++) {
      const x = r() * N;
      const y = r() * N;
      const len = 40 + r() * 90;
      const grad = g.createLinearGradient(0, y, 0, y + len);
      const c: RGB = [128, 118, 100];
      grad.addColorStop(0, rgba(c, 0));
      grad.addColorStop(0.2, rgba(c, 0.05));
      grad.addColorStop(1, rgba(c, 0));
      g.fillStyle = grad;
      g.fillRect(x, y, 1.5 + r() * 4, len);
    }
    cracks(g, r, 3, [110, 100, 88], 0.16, 7, 9);
    grain(g, r, 1200, [200, 192, 178], [255, 255, 252], 0.06, 1.6);
  },

  // Clay roof tiles in overlapping courses; the raised ridges are real geometry, so only the
  // course lines, the tile-to-tile colour differences and the weathering are painted.
  [LAYER.roof]: (g, r) => {
    const rows = 4;
    const cols = 5;
    const h = N / rows;
    const w = N / cols;
    fill(g, [226, 206, 190]);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const k = 0.88 + r() * 0.2;
        g.fillStyle = rgba([236 * k, 212 * k, 194 * k]);
        g.fillRect(col * w, row * h, w, h);
      }
    for (let row = 0; row < rows; row++) {
      const y = row * h;
      const sh = g.createLinearGradient(0, y, 0, y + h * 0.3);
      sh.addColorStop(0, rgba([60, 36, 26], 0.5));
      sh.addColorStop(1, rgba([60, 36, 26], 0));
      g.fillStyle = sh;
      g.fillRect(0, y, N, h * 0.3);
      g.fillStyle = rgba([255, 240, 224], 0.3);
      g.fillRect(0, y + h - 2.5, N, 1.4);
    }
    clouds(g, r, 12, 30, [[200, 196, 150], [150, 140, 120]], 0.12);
    clouds(g, r, 12, 40, [[255, 240, 226], [110, 80, 64]], 0.1);
    grain(g, r, 5000, [150, 110, 90], [255, 244, 230], 0.12, 0.9);
  },

  [LAYER.stone]: (g, r) =>
    masonry(g, r, {
      rows: 6,
      minW: 44,
      maxW: 96,
      mortar: [112, 104, 92],
      stones: [[236, 230, 218], [220, 212, 196], [244, 236, 220], [206, 204, 200], [228, 214, 190]],
      gap: 2.6,
      round: 2.2,
      moss: 1,
    }),

  // Roman street paving: close-fitted polygonal slabs of grey stone, worn smooth, dark joints.
  [LAYER.paving]: (g, r) => {
    const res = g.canvas.width;
    const cells = 6;
    const pts: { x: number; y: number; tone: number; warm: number }[] = [];
    for (let cy = 0; cy < cells; cy++)
      for (let cx = 0; cx < cells; cx++)
        pts.push({ x: (cx + 0.15 + r() * 0.7) / cells, y: (cy + 0.15 + r() * 0.7) / cells, tone: 0.88 + r() * 0.2, warm: r() });
    const img = g.createImageData(res, res);
    for (let py = 0; py < res; py++)
      for (let px = 0; px < res; px++) {
        const u = px / res;
        const v = py / res;
        let d1 = 9;
        let d2 = 9;
        let best = 0;
        for (let i = 0; i < pts.length; i++) {
          let dx = Math.abs(u - pts[i].x);
          let dy = Math.abs(v - pts[i].y);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = i;
          } else if (d < d2) d2 = d;
        }
        const edge = Math.sqrt(d2) - Math.sqrt(d1); // 0 on a joint
        const p = pts[best];
        // joint, then a rounded shoulder up to the flat of the slab
        const k = edge < 0.005 ? 0.62 : 0.84 + 0.16 * Math.min((edge - 0.005) / 0.025, 1);
        const t = p.tone * k;
        const o = (py * res + px) * 4;
        img.data[o] = (214 + p.warm * 14) * t;
        img.data[o + 1] = 210 * t;
        img.data[o + 2] = (204 - p.warm * 10) * t;
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    clouds(g, r, 14, 46, [[150, 140, 122], [255, 252, 244]], 0.07);
    grain(g, r, 1500, [150, 146, 138], [250, 248, 242], 0.08, 1.4);
  },

  [LAYER.marble]: (g, r) => {
    fill(g, [242, 240, 234]);
    clouds(g, r, 40, 50, [[255, 255, 252], [214, 214, 216], [226, 218, 204]], 0.2);
    cracks(g, r, 16, [150, 150, 156], 0.35, 14, 12);
    cracks(g, r, 30, [176, 172, 168], 0.22, 7, 8);
    grain(g, r, 6000, [200, 198, 196], [255, 255, 255], 0.16, 0.8);
  },

  // Sawn planks: grain running along the board, knots, splits, weathered grey in places.
  [LAYER.timber]: (g, r) => {
    const planks = 4;
    const w = N / planks;
    for (let p = 0; p < planks; p++) {
      const base: RGB = shade([232, 214, 190], 0.82 + r() * 0.26);
      g.fillStyle = rgba(base);
      g.fillRect(p * w, 0, w, N);
      for (let i = 0; i < 150; i++) {
        const x = p * w + r() * w;
        g.strokeStyle = rgba(r() < 0.62 ? [84, 58, 36] : [255, 240, 214], 0.07 + r() * 0.2);
        g.lineWidth = 0.3 + r() * 1.1;
        g.beginPath();
        g.moveTo(x, 0);
        const wob = (r() - 0.5) * 5;
        g.bezierCurveTo(x + wob, N * 0.33, x - wob, N * 0.66, x, N);
        g.stroke();
      }
      for (let k = 0; k < 2; k++) {
        if (r() < 0.5) continue;
        const kx = p * w + w * (0.25 + r() * 0.5);
        const ky = r() * N;
        for (let ring = 5; ring > 0; ring--) {
          g.strokeStyle = rgba([70, 46, 28], 0.34);
          g.lineWidth = 0.6;
          g.beginPath();
          g.ellipse(kx, ky, ring * 1.3, ring * 2.8, 0, 0, 6.3);
          g.stroke();
        }
        g.fillStyle = rgba([54, 34, 20], 0.75);
        g.beginPath();
        g.ellipse(kx, ky, 1.6, 2.6, 0, 0, 6.3);
        g.fill();
      }
      // joint between boards: dark gap with a lit edge
      g.fillStyle = rgba([22, 14, 8], 0.85);
      g.fillRect(p * w, 0, 1.5, N);
      g.fillStyle = rgba([255, 240, 214], 0.3);
      g.fillRect(p * w + 1.5, 0, 0.9, N);
      for (let i = 0; i < 3; i++) {
        g.fillStyle = rgba([30, 20, 12], 0.5);
        g.fillRect(p * w + r() * w, r() * N, 0.6, 10 + r() * 30);
      }
    }
    clouds(g, r, 20, 36, [[150, 150, 146], [90, 70, 50]], 0.14);
    grain(g, r, 5000, [70, 50, 30], [255, 244, 224], 0.16, 0.8);
  },

  // Thatch: overlapping courses of straw, dark at the top of each course, frayed pale tips below.
  [LAYER.thatch]: (g, r) => {
    fill(g, [150, 128, 92]);
    const courses = 4;
    const ch = N / courses;
    const straws = Array.from({ length: 5200 }, () => ({
      x: r() * N,
      c: Math.floor(r() * courses),
      t: r(),
      l: 14 + r() * 34,
      s: (r() - 0.5) * 7,
      col: mix([255, 236, 190], [150, 122, 78], r()),
      a: 0.35 + r() * 0.5,
    }));
    wrapped(g, () => {
      for (const s of straws) {
        const y = s.c * ch + s.t * ch;
        g.strokeStyle = rgba(shade(s.col, 0.62 + s.t * 0.5), s.a);
        g.lineWidth = 0.55;
        g.beginPath();
        g.moveTo(s.x, y);
        g.lineTo(s.x + s.s, y + s.l);
        g.stroke();
      }
    });
    for (let c = 0; c < courses; c++) {
      const y = c * ch;
      const sh = g.createLinearGradient(0, y, 0, y + ch * 0.42);
      sh.addColorStop(0, rgba([26, 18, 8], 0.72));
      sh.addColorStop(1, rgba([26, 18, 8], 0));
      g.fillStyle = sh;
      g.fillRect(0, y, N, ch * 0.42);
      // ragged cut edge of the course above
      for (let x = 0; x < N; x += 1.6) {
        g.fillStyle = rgba([255, 236, 190], 0.4 * r());
        g.fillRect(x, y - 1 - r() * 5, 0.9, 2 + r() * 5);
      }
    }
    clouds(g, r, 14, 34, [[96, 100, 66], [80, 64, 44]], 0.18);
  },

  // Tilled earth: furrows, clods, small stones, bits of straw.
  [LAYER.soil]: (g, r) => {
    fill(g, [214, 200, 182]);
    clouds(g, r, 70, 26, [[160, 140, 116], [248, 236, 216], [184, 160, 130]], 0.24);
    for (let y = 0; y < N; y += 16) {
      const sh = g.createLinearGradient(0, y, 0, y + 16);
      sh.addColorStop(0, rgba([60, 42, 26], 0.3));
      sh.addColorStop(0.5, rgba([255, 244, 224], 0.14));
      sh.addColorStop(1, rgba([60, 42, 26], 0.3));
      g.fillStyle = sh;
      g.fillRect(0, y, N, 16);
    }
    const clods = Array.from({ length: 520 }, () => ({ x: r() * N, y: r() * N, s: 0.8 + r() * 2.8, light: r() < 0.4, a: r() * 3 }));
    wrapped(g, () => {
      for (const c of clods) {
        g.fillStyle = rgba([40, 28, 18], 0.4);
        g.beginPath();
        g.ellipse(c.x + 0.5, c.y + 0.7, c.s, c.s * 0.7, c.a, 0, 6.3);
        g.fill();
        g.fillStyle = rgba(c.light ? [250, 240, 222] : [176, 152, 124], 0.75);
        g.beginPath();
        g.ellipse(c.x, c.y, c.s, c.s * 0.7, c.a, 0, 6.3);
        g.fill();
      }
    });
    grain(g, r, 15000, [80, 58, 38], [255, 246, 228], 0.3, 1.1);
  },

  // Woven cloth or hide: warp and weft threads, creases, wear.
  [LAYER.cloth]: (g, r) => {
    fill(g, [232, 228, 220]);
    for (let i = 0; i < N; i += 2) {
      g.fillStyle = rgba([120, 110, 96], 0.1 + r() * 0.14);
      g.fillRect(i, 0, 0.9, N);
      g.fillStyle = rgba([255, 252, 244], 0.08 + r() * 0.12);
      g.fillRect(0, i, N, 0.9);
    }
    clouds(g, r, 26, 44, [[176, 164, 146], [255, 252, 246]], 0.18);
    for (let i = 0; i < 9; i++) {
      const x = r() * N;
      const grad = g.createLinearGradient(x - 9, 0, x + 9, 0);
      grad.addColorStop(0, rgba([60, 50, 40], 0));
      grad.addColorStop(0.45, rgba([60, 50, 40], 0.22));
      grad.addColorStop(0.6, rgba([255, 250, 240], 0.2));
      grad.addColorStop(1, rgba([255, 250, 240], 0));
      g.fillStyle = grad;
      g.fillRect(x - 9, 0, 18, N);
    }
    grain(g, r, 6000, [120, 110, 96], [255, 255, 250], 0.16, 0.8);
  },

  // Standing wheat seen from the side: stalks, bearded ears, shadow between plants.
  [LAYER.wheat]: (g, r) => {
    fill(g, [150, 126, 70]);
    const stalks = Array.from({ length: 3600 }, () => ({ x: r() * N, y: r() * N, l: 14 + r() * 26, lean: (r() - 0.5) * 6, c: mix([255, 232, 160], [176, 140, 70], r()), a: 0.45 + r() * 0.5 }));
    wrapped(g, () => {
      for (const s of stalks) {
        g.strokeStyle = rgba(s.c, s.a);
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x + s.lean, s.y - s.l);
        g.stroke();
        g.fillStyle = rgba(shade(s.c, 1.12), s.a);
        g.beginPath();
        g.ellipse(s.x + s.lean, s.y - s.l, 0.9, 3, s.lean * 0.05, 0, 6.3);
        g.fill();
      }
    });
    clouds(g, r, 20, 30, [[60, 46, 20], [255, 240, 190]], 0.16);
  },

  // Meadow turf: soft mottling and short blades, deliberately low in contrast.
  [LAYER.grass]: (g, r) => {
    fill(g, [206, 212, 192]);
    clouds(g, r, 60, 40, [[176, 192, 150], [226, 226, 190], [190, 204, 160], [216, 210, 176]], 0.16);
    const blades = Array.from({ length: 5200 }, () => ({ x: r() * N, y: r() * N, l: 2 + r() * 5, a: r() * 6.28, c: mix([170, 190, 140], [236, 236, 200], r()), al: 0.04 + r() * 0.07 }));
    wrapped(g, () => {
      for (const b of blades) {
        g.strokeStyle = rgba(b.c, b.al);
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(b.x, b.y);
        g.lineTo(b.x + Math.cos(b.a) * b.l, b.y + Math.sin(b.a) * b.l);
        g.stroke();
      }
    });
  },

  // Foliage: clumps of small leaves with deep gaps between them.
  [LAYER.foliage]: (g, r) => {
    fill(g, [96, 108, 84]);
    const leaves = Array.from({ length: 2600 }, () => ({ x: r() * N, y: r() * N, s: 1.6 + r() * 4, a: r() * 6.28, c: mix([120, 150, 96], [255, 255, 214], r() * r()), d: r() }));
    leaves.sort((a, b) => a.d - b.d);
    wrapped(g, () => {
      for (const l of leaves) {
        g.fillStyle = rgba([20, 30, 16], 0.35);
        g.beginPath();
        g.ellipse(l.x + 0.7, l.y + 0.9, l.s, l.s * 0.5, l.a, 0, 6.3);
        g.fill();
        g.fillStyle = rgba(shade(l.c, 0.7 + l.d * 0.4), 0.9);
        g.beginPath();
        g.ellipse(l.x, l.y, l.s, l.s * 0.5, l.a, 0, 6.3);
        g.fill();
      }
    });
  },
  // Drifting cloud shadows: big soft shapes only, never normalised.
  [LAYER.cloud]: (g, r) => {
    fill(g, [200, 200, 200]);
    clouds(g, r, 9, 70, [[0, 0, 0]], 0.9);
    clouds(g, r, 12, 50, [[255, 255, 255]], 0.8);
    clouds(g, r, 7, 40, [[0, 0, 0]], 0.6);
  },
};

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});

/**
 * Rescale a layer so its average brightness (in linear light) hits `target`.
 * Every layer then tints the base colour by about the same amount, whatever was painted.
 */
function normalise(px: Uint8ClampedArray, target: number): void {
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += TO_LINEAR[px[i]] * 0.3 + TO_LINEAR[px[i + 1]] * 0.5 + TO_LINEAR[px[i + 2]] * 0.2;
  const k = target / Math.max(sum / (px.length / 4), 1e-4);
  for (let i = 0; i < px.length; i += 4)
    for (let c = 0; c < 3; c++) {
      const lin = Math.min(TO_LINEAR[px[i + c]] * k, 1);
      px[i + c] = Math.round((lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055) * 255);
    }
}

let cached: THREE.DataArrayTexture | null = null;

export function detailTexture(): THREE.DataArrayTexture {
  if (cached) return cached;
  // Phones get half the resolution to save memory.
  const res = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 256 : 512;
  const layers = Object.keys(PAINTERS).length;
  const data = new Uint8Array(res * res * 4 * layers);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = res;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  for (let i = 0; i < layers; i++) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, res, res);
    g.setTransform(res / N, 0, 0, res / N, 0, 0);
    // Clip so wrapped drawing cannot bleed, then paint in 256-unit space.
    PAINTERS[i](g, rng(1000 + i * 17));
    const px = g.getImageData(0, 0, res, res).data;
    if (i !== LAYER.cloud) normalise(px, i === LAYER.foliage ? 0.5 : 0.78);
    data.set(px, i * res * res * 4);
  }
  const tex = new THREE.DataArrayTexture(data, res, res, layers);
  tex.format = THREE.RGBAFormat;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cached = tex;
  return tex;
}

/**
 * Patch a standard material so each face shows its detail layer:
 * - the pattern tints the base colour,
 * - its brightness is treated as height and bends the lighting (bump),
 * - a slow, world-sized variation breaks up repetition between neighbours,
 * - walls pick up grime and damp near the ground.
 */
export function applyDetail<M extends THREE.MeshStandardMaterial>(material: M, opts: { gain?: number; bump?: number; grime?: number; sway?: number; walk?: boolean; world?: boolean; edgeMask?: THREE.Texture; maskSize?: number; plain?: boolean; wear?: { mask: THREE.Texture; size: number; color: THREE.Color } } = {}): M {
  const gain = opts.gain ?? 1.36;
  const bump = opts.bump ?? 0.14;
  const sway = opts.sway ?? 1;
  // Walking figures: bare limbs (the flat layer) swing from hip and shoulder, driven by a
  // per-instance `walk` phase that advances with distance travelled.
  const walk = opts.walk
    ? `
          if (detail.x < 0.5) {
            float side = position.x < 0.0 ? 1.0 : -1.0;
            float swing = 0.0;
            float pivot = 0.0;
            if (position.y < 0.095) {
              swing = sin(walk) * 0.75 * side;
              pivot = 0.095;
              // the knee folds while the leg swings forward, so the foot clears the ground
              if (position.y < 0.047) {
                float knee = -1.0 * max(0.0, cos(walk) * side);
                float ky = transformed.y - 0.047;
                float kz = transformed.z;
                transformed.z = kz * cos(knee) - ky * sin(knee);
                transformed.y = 0.047 + kz * sin(knee) + ky * cos(knee);
              }
            }
            else if (position.y < 0.2 && abs(position.x) > 0.018) { swing = -sin(walk) * 0.5 * side; pivot = 0.19; }
            if (pivot > 0.0) {
              float dy = transformed.y - pivot;
              float dz = transformed.z;
              transformed.z = dz * cos(swing) - dy * sin(swing);
              transformed.y = pivot + dz * sin(swing) + dy * cos(swing);
            }
          }
          // the body rises a little twice per stride
          transformed.y += abs(cos(walk)) * 0.004;
          transformed.x += sin(walk) * 0.003;`
    : '';
  const grime = opts.grime ?? 1;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: detailTexture() };
    shader.uniforms.detailGain = { value: gain };
    shader.uniforms.detailBump = { value: bump };
    shader.uniforms.detailGrime = { value: grime };
    shader.uniforms.detailSway = { value: sway };
    shader.uniforms.detailTime = detailClock;
    if (opts.wear) {
      shader.uniforms.wearMask = { value: opts.wear.mask };
      shader.uniforms.wearSize = { value: opts.wear.size };
      shader.uniforms.wearColor = { value: opts.wear.color };
    }
    if (opts.edgeMask) {
      shader.uniforms.edgeMask = { value: opts.edgeMask };
      shader.uniforms.edgeMaskSize = { value: opts.maskSize ?? 1 };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 detail;\nattribute vec3 fnormal;\n' + (opts.walk ? 'attribute float walk;\n' : '') + 'uniform float detailTime;\nuniform float detailSway;\nvarying vec3 vDetail;\nvarying vec4 vDetailWorld;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec3 dn = normalize(fnormal);
          float steep = length(dn.xz);
          vec2 duv = steep < 0.35
            ? position.xz
            : vec2(dot(position, vec3(-dn.z, 0.0, dn.x) / steep), position.y / steep);
          vDetail = vec3(duv * detail.y, detail.x);
          vec4 dw = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            dw = instanceMatrix * dw;
          #endif
          dw = modelMatrix * dw;
          // xyz: world position; w: how wall-like the face is (0 floor, 1 wall)
          vDetailWorld = vec4(dw.xyz, smoothstep(0.35, 0.9, steep));
          ${opts.world ? '// one continuous pattern across neighbouring tiles\n          vDetail.xy = dw.xz * detail.y;' : ''}
          // wind: leaves, crops and cloth lean and flutter, more so higher up
          float lay = detail.x;
          float amp = lay > 11.5 && lay < 12.5 ? 0.022 : lay > 8.5 && lay < 9.5 ? 0.016 : lay > 7.5 && lay < 8.5 ? 0.004 : 0.0;
          amp *= detailSway * (0.45 + 0.55 * smoothstep(-0.2, 0.3, position.y));
          float gust = 0.6 + 0.4 * sin(detailTime * 0.31 + dw.x * 0.11 + dw.z * 0.07);
          float ph = detailTime * 1.9 + dw.x * 1.3 + dw.z * 0.9 + position.y * 2.0;
          transformed.x += (sin(ph) + 0.4 * sin(ph * 2.7)) * amp * gust;
          transformed.z += cos(ph * 0.8) * amp * 0.6 * gust;${walk}
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray detailMap;
        uniform float detailGain;
        uniform float detailBump;
        uniform float detailGrime;
        uniform float detailTime;
        ${opts.wear ? 'uniform sampler2D wearMask;\n        uniform float wearSize;\n        uniform vec3 wearColor;' : ''}
        ${opts.edgeMask ? 'uniform sampler2D edgeMask;\n        uniform float edgeMaskSize;' : ''}
        varying vec3 vDetail;
        varying vec4 vDetailWorld;
        float detailHeight(vec2 uv) {
          return dot(texture(detailMap, vec3(uv, vDetail.z)).rgb, vec3(0.3, 0.5, 0.2));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 d = texture(detailMap, vDetail).rgb;
          // slow variation from the plaster layer, sampled in world space
          vec2 wuv = vDetailWorld.xz * 0.11 + vDetailWorld.y * 0.07;
          float slow = texture(detailMap, vec3(wuv, 1.0)).g;
          float slow2 = texture(detailMap, vec3(wuv * 0.37 + 0.31, 1.0)).g;
          d *= mix(0.9, 1.1, slow) * mix(0.95, 1.06, slow2);
          ${opts.plain ? '// plain surfaces keep their own colour: no pattern is projected onto them' : 'diffuseColor.rgb *= d * detailGain;'}
          // grime, damp and splash-back on walls close to the ground
          float low = (1.0 - smoothstep(0.0, 0.2, vDetailWorld.y + (slow - 0.5) * 0.16)) * vDetailWorld.w * detailGrime;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.6, 0.5), low * 0.22);
          // cloud shadows drifting across the valley
          float cloud = texture(detailMap, vec3(vDetailWorld.xz * 0.018 + detailTime * vec2(0.011, 0.005), 13.0)).g;
          diffuseColor.rgb *= mix(0.84, 1.03, smoothstep(0.12, 0.5, cloud));
          ${
            opts.wear
              ? `// trodden earth round what is built, fading into the meadow; a little shade where it meets the ground
          {
            vec2 wuv2 = vDetailWorld.xz / wearSize;
            float inside = step(0.0, wuv2.x) * step(wuv2.x, 1.0) * step(0.0, wuv2.y) * step(wuv2.y, 1.0);
            float w = texture2D(wearMask, wuv2).r * inside;
            float n = texture(detailMap, vec3(vDetailWorld.xz * 0.6, 13.0)).g + 0.5 * texture(detailMap, vec3(vDetailWorld.xz * 2.3 + 0.2, 13.0)).g;
            float apron = smoothstep(0.08, 0.6, w + (n - 0.75) * 0.28) * 0.6;
            diffuseColor.rgb = mix(diffuseColor.rgb, wearColor * (0.85 + 0.3 * n), apron);
            diffuseColor.rgb *= 1.0 - 0.15 * smoothstep(0.3, 0.55, w) * (1.0 - smoothstep(0.55, 0.85, w));
          }`
              : ''
          }
          ${
            opts.edgeMask
              ? `// where the surface meets open ground it breaks up: earth shows between the last stones
          {
            float m = texture2D(edgeMask, vDetailWorld.xz / edgeMaskSize).r;
            float n = texture(detailMap, vec3(vDetailWorld.xz * 0.55, 13.0)).g + 0.35 * texture(detailMap, vec3(vDetailWorld.xz * 1.9 + 0.3, 13.0)).g;
            float e = m + (n - 0.62) * 0.34;
            diffuseColor.rgb = mix(vec3(0.33, 0.27, 0.18), diffuseColor.rgb, smoothstep(0.52, 0.74, e));
            diffuseColor.a *= smoothstep(0.42, 0.56, e);
          }`
              : ''
          }
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec2 dx = dFdx(vDetail.xy);
          vec2 dy = dFdy(vDetail.xy);
          float h0 = detailHeight(vDetail.xy);
          vec2 dh = vec2(detailHeight(vDetail.xy + dx) - h0, detailHeight(vDetail.xy + dy) - h0) * detailBump * 0.9;
          // close up, one texel covers many pixels and relief would turn into blocky speckle: fade it out
          dh *= smoothstep(0.5, 1.6, max(length(dx), length(dy)) * float(textureSize(detailMap, 0).x));
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
          normal = normalize(abs(det) * normal - grad);
        }`,
      );
  };
  material.customProgramCacheKey = () => `detail:${gain}:${bump}:${grime}:${opts.walk ? 1 : 0}:${opts.world ? 1 : 0}:${opts.edgeMask ? 1 : 0}:${opts.plain ? 1 : 0}:${opts.wear ? 1 : 0}`;
  material.needsUpdate = true;
  return material;
}
