export const MS_PER_TICK = 100;
export const MAX_FRAME_MS = 1000;
/**
 * Simulation time per real time for each speed setting. At the first setting people cover
 * about 0.175 tiles (under two metres) a second, an ordinary walk; the others fast-forward.
 */
export const SPEED_RATE = [0, 0.14, 0.42, 1.4] as const;
/** What the speed buttons say. */
export const SPEED_LABEL = ['', '1×', '3×', '10×'] as const;

/** How many simulation ticks to run for a frame, given elapsed real time and game speed. */
export function ticksFor(elapsedMs: number, speed: 0 | 1 | 2 | 3, carryMs: number): { ticks: number; carryMs: number } {
  if (speed === 0) return { ticks: 0, carryMs: 0 };
  const total = Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS) * SPEED_RATE[speed] + carryMs;
  const ticks = Math.min(Math.floor(total / MS_PER_TICK), 30);
  return { ticks, carryMs: Math.min(total - ticks * MS_PER_TICK, MS_PER_TICK - 1) };
}

export type Speed = 0 | 1 | 2 | 3;

/** The id of the raider who came last, or 0 with none on the map: it rises as a band arrives. */
export function newestRaider(s: { raiders: readonly { id: number }[] }): number {
  return s.raiders.reduce((n, r) => Math.max(n, r.id), 0);
}

/** The speed to play on at after a tick: a fast game drops to 1× the moment a band arrives. The player may raise it again. */
export function alarmSpeed(before: number, after: number, speed: Speed): Speed {
  return after > before && speed > 1 ? 1 : speed;
}
