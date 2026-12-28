import { T } from '../types';
import { Core, River, coast, meadow, noise, paintMap, patch, ridge, smooth } from './kit';

/**
 * The ten lands of the Italia campaign are one parametric map: a river, a coast, ridges with passes, ponds, and
 * how much of the rest is fertile, rock or forest. Each level is a `Spec`; the numbers set its character.
 */
interface Spec {
  seed: number;
  river?: River;
  /** Sea along one edge, `depth` tiles deep at each place along it. */
  sea?: { side: 'north' | 'south' | 'east' | 'west'; depth: (along: number) => number };
  ponds?: readonly (readonly [number, number, number])[];
  /** Ridges of rock with gaps, each: which axis it is measured on, its crest, its passes. */
  ridges?: readonly { across: 'x' | 'y'; line: (along: number) => number; passes: readonly (readonly [number, number])[] }[];
  /** Noise level above which ground is fertile away from water (lower: more). */
  fertile: number;
  /** Noise level above which ground is rock, and forest (lower: more). */
  rock: number;
  forest: number;
  /** Fertile soil this close to the river's edge, in tiles. */
  bank?: number;
  /** Open meadow in from the west edge, up to this column. */
  meadow?: number;
}

/** The Tiber, bending through the hills. */
export const tiberRiver: River = (y) => ({ x: 40 + 5 * Math.sin(y / 8) + 2 * Math.sin(y / 3.3 + 0.7), half: 2.4 });
/** A narrow, steep ravine. */
export const veiiRiver: River = (y) => ({ x: 36 + 4 * Math.sin(y / 6.5 + 1), half: 1.4 });
/** The Volturnus winding across the Campanian plain. */
export const capuaRiver: River = (y) => ({ x: 46 + 3 * Math.sin(y / 9 + 2), half: 1.8 });
/** The Aufidus, slow across the Apulian plain. */
export const aufidusRiver: River = (y) => ({ x: 48 + 2.5 * Math.sin(y / 7), half: 1.6 });

const sloping = (base: number, amp: number, wave: number, phase = 0) => (along: number): number => base + amp * Math.sin(along / wave + phase);

function italiaMap(spec: Spec, core: Core): number[] {
  const { seed } = spec;
  const sea = spec.sea ? coast(spec.sea.side, spec.sea.depth) : null;
  const tiles = paintMap(core, (x, y) => {
    if (sea?.(x, y)) return T.water;
    let shore = Infinity;
    if (spec.river) {
      const r = spec.river(y);
      shore = Math.abs(x - r.x) - r.half;
      if (shore < 0) return T.water;
    }
    if (spec.ponds?.some(([cx, cy, r], i) => patch(x, y, cx, cy, r, seed + i))) return T.water;
    for (const rd of spec.ridges ?? []) {
      const v = ridge(x, y, rd.across, rd.line, rd.passes, 2.4, seed + 7);
      if (v === 'rock') return T.rock;
      if (v === 'pass') return T.grass;
    }
    // good soil on either side of the first meadow, so that the first farms are close to the first streets
    if (patch(x, y, 22, 18, 5.5, seed + 20) || patch(x, y, 22, 43, 5.5, seed + 21)) return T.fertile;
    if (shore < (spec.bank ?? 0) && noise(x, y, 4, seed + 1) > 0.3) return T.fertile;
    if (noise(x, y, 6, seed + 2) * 0.7 + noise(x, y, 2.5, seed + 3) * 0.3 > spec.fertile) return T.fertile;
    if (noise(x, y, 5, seed + 4) * 0.6 + noise(x, y, 2.5, seed + 5) * 0.4 > spec.rock) return T.rock;
    if (noise(x, y, 6, seed + 6) * 0.7 + noise(x, y, 3, seed + 8) * 0.3 > spec.forest) return T.forest;
    return T.grass;
  });
  return meadow(tiles, core, spec.meadow ?? 24, 23, 37);
}

/** Rung 1, the Palatine: the Tiber, gentle hills, wooded ground and a little good soil. */
export const palatiumTiles = (core: Core): number[] => italiaMap({ seed: 301, river: tiberRiver, fertile: 0.64, rock: 0.78, forest: 0.62, bank: 6 }, core);
/** Rung 2, peace: a Latin hill town, no river, springs. */
export const tusculumTiles = (core: Core): number[] => italiaMap({ seed: 311, ponds: [[32, 12, 2.6], [47, 46, 2.8]], fertile: 0.6, rock: 0.7, forest: 0.64 }, core);
/** Rung 2, war: the Etruscan ravine, rock to the north and south, raiders from the north. */
export const veiiTiles = (core: Core): number[] =>
  italiaMap({ seed: 321, river: veiiRiver, ridges: [{ across: 'y', line: sloping(11, 1.5, 5), passes: [[8, 11], [30, 33]] }, { across: 'y', line: sloping(49, 1.5, 6, 2), passes: [[16, 19], [38, 41]] }], fertile: 0.7, rock: 0.68, forest: 0.62, bank: 3 }, core);
/** Rung 3, peace: Campania, flat and rich. */
export const capuaTiles = (core: Core): number[] => italiaMap({ seed: 331, river: capuaRiver, fertile: 0.38, rock: 0.76, forest: 0.7, bank: 8 }, core);
/** Rung 3, war: the Samnite mountains, crags and passes. */
export const bovianumTiles = (core: Core): number[] =>
  italiaMap({ seed: 341, ponds: [[30, 40, 2.4]], ridges: [{ across: 'y', line: sloping(13, 1.6, 5.3), passes: [[9, 12], [27, 30]] }, { across: 'y', line: sloping(47, 1.6, 6.1, 2), passes: [[15, 18], [33, 35]] }], fertile: 0.74, rock: 0.72, forest: 0.6 }, core);
/** Rung 4, the Greek harbour: the sea to the south. */
export const tarentumTiles = (core: Core): number[] =>
  italiaMap({ seed: 351, sea: { side: 'south', depth: (x) => Math.round(11 + 2.2 * Math.sin(x / 7) + 5 * smooth(10, 25, x) * (1 - smooth(35, 50, x))) }, fertile: 0.55, rock: 0.76, forest: 0.68 }, core);
/** Rung 5, peace: Sicily's grain, the sea to the east. */
export const syracusaeTiles = (core: Core): number[] => italiaMap({ seed: 361, sea: { side: 'east', depth: (y) => Math.round(9 + 3 * Math.sin(y / 8)) }, fertile: 0.42, rock: 0.78, forest: 0.7 }, core);
/** Rung 5, war: the dry plain of Apulia. */
export const canusiumTiles = (core: Core): number[] => italiaMap({ seed: 371, river: aufidusRiver, fertile: 0.58, rock: 0.72, forest: 0.74, bank: 3 }, core);
/** Rung 6, the marsh coast of the north-east. */
export const aquileiaTiles = (core: Core): number[] =>
  italiaMap({ seed: 381, sea: { side: 'south', depth: (x) => Math.round(8 + 2 * Math.sin(x / 6) + 6 * smooth(5, 20, x) * (1 - smooth(32, 45, x))) }, ponds: [[14, 38, 2.6], [44, 40, 2.4], [52, 32, 1.8]], fertile: 0.5, rock: 0.78, forest: 0.66 }, core);
/** Rung 7, the City: the Tiber across a wide plain between the hills. */
export const romaTiles = (core: Core): number[] => italiaMap({ seed: 391, river: tiberRiver, fertile: 0.6, rock: 0.76, forest: 0.7, bank: 5 }, core);
