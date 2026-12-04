import { MS_PER_TICK, SPEED_RATE } from '../loop';

/** A full day lasts ten real minutes at 1×. */
export const DAY_TICKS = (600 * 1000 * SPEED_RATE[1]) / MS_PER_TICK;
/** A new town starts in the morning. */
export const START_HOUR = 8;

export interface Vec {
  x: number;
  y: number;
  z: number;
}
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Daylight {
  /** Where the sun really is, below the horizon at night: drives the sky. */
  sun: Vec;
  /** Direction towards whichever of sun and moon is lighting the town, never too low. */
  light: Vec;
  lightColor: Rgb;
  intensity: number;
  /** Sky and bounce light. */
  skyColor: Rgb;
  groundColor: Rgb;
  ambient: number;
  /** Haze at the horizon, also the fog colour. */
  haze: Rgb;
  exposure: number;
  /** 0 by day, 1 in full night. */
  night: number;
}

/** Hour of the day, 0..24, for a simulation tick (fractions welcome). */
export function hourOf(tick: number): number {
  return (((START_HOUR + (tick / DAY_TICKS) * 24) % 24) + 24) % 24;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
function smooth(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => ({ r: mix(a.r, b.r, t), g: mix(a.g, b.g, t), b: mix(a.b, b.b, t) });
function unit(x: number, y: number, z: number): Vec {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}

const SUN_HIGH: Rgb = { r: 1, g: 0.914, b: 0.77 };
const SUN_LOW: Rgb = { r: 1, g: 0.58, b: 0.3 };
const MOON: Rgb = { r: 0.6, g: 0.72, b: 1 };
const LAMP_MOON: Rgb = { r: 0.86, g: 0.9, b: 1 };
const SKY_LAMP: Rgb = { r: 0.72, g: 0.78, b: 0.95 };
const SKY_DAY: Rgb = { r: 0.81, g: 0.88, b: 1 };
const SKY_NIGHT: Rgb = { r: 0.3, g: 0.42, b: 0.8 };
const GROUND_DAY: Rgb = { r: 0.61, g: 0.54, b: 0.38 };
const GROUND_NIGHT: Rgb = { r: 0.09, g: 0.11, b: 0.17 };
const HAZE_DAY: Rgb = { r: 0.765, g: 0.816, b: 0.84 };
const HAZE_LOW: Rgb = { r: 0.88, g: 0.66, b: 0.5 };
const HAZE_NIGHT: Rgb = { r: 0.035, g: 0.055, b: 0.11 };
/** Shadows get no longer than this: the lighting direction never drops below it. */
const MIN_LIGHT_HEIGHT = 0.28;

/** Everything the scene needs to light itself at a given hour. The lamp adds working light after dark. */
export function daylight(hour: number, lamp = false): Daylight {
  // East at six, overhead at noon, west at eighteen, leaning a little to the south.
  const a = ((hour - 6) / 12) * Math.PI;
  const sun = unit(-Math.cos(a) * 0.9, Math.sin(a), 0.42);
  const night = smooth(0.08, -0.12, sun.y);
  const low = 1 - smooth(0.1, 0.5, sun.y);
  const bySun = sun.y > 0.04;
  // The moon keeps the opposite side of the sky.
  const src = bySun ? sun : unit(Math.cos(a) * 0.9, -Math.sin(a), 0.42);
  const light = unit(src.x, Math.max(src.y, MIN_LIGHT_HEIGHT), src.z);
  return {
    sun,
    light,
    lightColor: bySun ? mixRgb(SUN_HIGH, SUN_LOW, low) : lamp ? LAMP_MOON : MOON,
    intensity: bySun ? 3.1 * smooth(0.02, 0.32, sun.y) : (lamp ? 1.1 : 0.65) * night,
    skyColor: mixRgb(SKY_DAY, lamp ? SKY_LAMP : SKY_NIGHT, night),
    groundColor: mixRgb(GROUND_DAY, GROUND_NIGHT, night),
    ambient: mix(1.15, lamp ? 1.5 : 0.7, night),
    haze: mixRgb(mixRgb(HAZE_DAY, HAZE_LOW, low * 0.8), HAZE_NIGHT, night),
    exposure: mix(0.92, 1.05, night),
    night,
  };
}
