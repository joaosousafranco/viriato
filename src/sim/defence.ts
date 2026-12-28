import { book } from './ledger';
import { byId } from './build';
import { CivId, civById, relation } from './civs';
import { WARBAND_BEATEN, shiftFavour } from './favour';
import { population, ruin, tell } from './economy';
import { breachHitIn } from './gods';
import { DEFAULT_RAID_FROM, DIFFICULTIES, Level, levelOf, coreOf } from './levels';
import { passable, seek } from './ground';
import { distanceTo, neighbours } from './paths';
import { PEACE_LOSS_BREACH, PEACE_LOSS_SACKED, breakPeace } from './ratings';
import { hasSlavery } from './slavery';
import { alliesOf } from './hillforts';
import { FEUD_SOONER, MIN_RAID_GAP } from './fleet';
import { GameState, MAP_SIZE, PASSIVE, Raider, RaiderArm, TICKS_PER_MONTH, hash, idx } from './types';
import { ASSAULT_PER_TILE, forget, isBarrier, pickBreach, strike } from './walls';

/** Raiders leave small settlements alone. */
export const RAID_MIN_POP = 120;
export const RAIDER_HP = 12;
export const RAIDER_SPEED = 0.1;
export const RIDER_SPEED = 0.16;
export { ARCHER_RANGE } from './troops';
/** Ticks to sack a building; and the ticks a band of three needs to break down one wall tile (see `WALL_HP` in walls.ts). */
export const SACK_TICKS = 60;
export const BREACH_TICKS = 150;
export const LOOT = 25;
export const TOWER_RANGE = 5;
export const FORT_RANGE = 7;
export const TOWER_HIT = 3;
export const FORT_HIT = 3;
export const VOLLEY_TICKS = 10;

/** Points each raider takes off a wall or gate in a tick: Bandua's wrath makes it more. */
export const breachHit = (s: GameState): number => breachHitIn(s);

export { passable };

const onEdge = (i: number): boolean => {
  const x = i % MAP_SIZE;
  const y = (i - x) / MAP_SIZE;
  return x === 0 || y === 0 || x === MAP_SIZE - 1 || y === MAP_SIZE - 1;
};

/** Something worth robbing: raiders do not bother with wells, gardens and monuments. */
const isBuilding = (s: GameState, i: number): boolean => {
  const b = s.occ[i] > 0 ? byId(s, s.occ[i]) : undefined;
  return !!b && !PASSIVE.includes(b.kind);
};

/**
 * The ground from which the last searches found nothing to go for, so that it is not searched again while all a search reads stays as it
 * was: the map, what stands on it, the gates and the tiles with no room for another attacker. Only a shortcut: it changes no outcome.
 * It matters when a band stands waiting at a full wall, each man of it searching the whole map at every tick.
 */
const barren = {
  s: null as GameState | null,
  occ: [] as number[],
  tiles: [] as number[],
  gates: '',
  full: '',
  /** By tile: the raider standing there waits for a place (1) or has nothing to come for (2); 0, not known. */
  at: new Uint8Array(MAP_SIZE * MAP_SIZE),
};
const WAIT = 1;
const NOTHING = 2;

/** The tiles with as many attackers as they take. */
function fullTiles(s: GameState): string {
  const count = new Map<number, number>();
  for (const r of s.raiders) if (r.hp > 0 && r.prey >= 0) count.set(r.prey, (count.get(r.prey) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= ASSAULT_PER_TILE).map(([i]) => i).sort((a, b) => a - b).join();
}

const same = (a: number[], b: number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** What is known of a search from `cur`, forgetting everything if anything it would read has changed. */
function recall(s: GameState, cur: number): number {
  if (!barren.s) return 0;
  if (barren.s !== s || barren.gates !== s.gates.join() || barren.full !== fullTiles(s) || !same(barren.occ, s.occ) || !same(barren.tiles, s.tiles)) {
    barren.s = null;
    return 0;
  }
  return barren.at[cur];
}

/** Keep what a search in vain looked at. `recall` has just run, so whatever is already kept still holds. */
function remember(s: GameState, reach: readonly number[], what: number): void {
  if (!barren.s) {
    Object.assign(barren, { s, gates: s.gates.join(), full: fullTiles(s), occ: s.occ.slice(), tiles: s.tiles.slice() });
    barren.at.fill(0);
  }
  for (const i of reach) barren.at[i] = what;
}

/** No building to reach and no wall with room: the man stands where he is and looks again. */
function wait(r: Raider): true {
  r.path = [];
  r.prey = -1;
  r.work = 0;
  return true;
}

/** Pick the nearest building the raider can walk up to; if walls keep him from all of them, the nearest wall or gate. */
function hunt(s: GameState, r: Raider, cur: number): boolean {
  const known = recall(s, cur);
  if (known) return known === WAIT && wait(r);
  let prey = -1;
  /** Every tile the search looked at: all the open ground joined to `cur`, when it finds nothing. */
  const reach: number[] = [];
  const path = seek(s, cur, (i) => {
    reach.push(i);
    for (const n of neighbours(i))
      if (isBuilding(s, n)) {
        prey = n;
        return true;
      }
    return false;
  });
  if (path) {
    r.path = path;
    r.prey = prey;
  } else {
    // walls keep him from every building: the band breaks in at one point
    const breach = pickBreach(s, cur);
    if (!breach || breach.tile < 0) {
      // the same answer for anyone on this ground; not kept from a closed tile, whose search starts in several places
      if (passable(s, cur)) remember(s, reach, breach ? WAIT : NOTHING);
      return !!breach && wait(r);
    }
    r.path = breach.stand;
    r.prey = breach.tile;
  }
  r.work = 0;
  return true;
}

function flee(s: GameState, r: Raider, cur: number): void {
  r.fleeing = true;
  r.prey = -1;
  r.path = seek(s, cur, onEdge) ?? [];
}

/** The civilizations that may raid this level: its own, and those named that can raid it. */
export function raidersOf(level: Level): CivId[] {
  const own = civById(level.civ);
  const named = (level.raiders ?? [level.civ]).filter((id) => id === own.id || relation(own, civById(id))?.raids);
  return named.length ? named : [own.id];
}

/** The arm of the k-th man of the coming band: an archer, a rider, or (nothing) a man on foot. */
function armOf(s: GameState, k: number): RaiderArm | undefined {
  const mixed = levelOf(s).mixed;
  if (!mixed || s.raids < mixed.from) return undefined;
  const h = hash(s.raids, 43, k);
  return h < mixed.bow ? 'bow' : h < mixed.bow + mixed.horse ? 'horse' : undefined;
}

/** The band the scouts see gathering: how many, and how many of them shoot or ride. */
export function nextBand(s: GameState): { n: number; bow: number; horse: number } {
  // a town that has raided others is raided back: a band bigger for each point of feud
  const whole = Math.max(1, Math.round(Math.min(10, 3 + s.raids) * DIFFICULTIES[s.difficulty].raiders)) + s.feud + (levelOf(s).bandBonus ?? 0);
  // each hillfort that is an ally holds one man back; Bandua's blessing then halves the next band, and only that one
  const come = Math.max(1, whole - alliesOf(s));
  const n = s.gods.bandua.ward ? Math.max(1, Math.round(come / 2)) : come;
  const arms = Array.from({ length: n }, (_, k) => armOf(s, k));
  return { n, bow: arms.filter((a) => a === 'bow').length, horse: arms.filter((a) => a === 'horse').length };
}

/** Bring a band of `n` raiders onto the map at an edge its level allows (north and south by default). Returns how many came. */
export function spawnRaid(s: GameState, n: number, sent = false): number {
  const sides = levelOf(s).raidFrom ?? DEFAULT_RAID_FROM;
  const side = sides[Math.min(sides.length - 1, Math.floor(hash(s.raids, 31) * sides.length))];
  // abreast of the level's own land, which need not lie at the start of the edge
  const core = coreOf(levelOf(s));
  const start = (side === 'north' || side === 'south' ? core.x : core.y) + 4 + Math.floor(hash(s.raids, 37) * 22);
  // the first open tile along that edge, looking on from a place the hash picks
  let at = -1;
  for (let k = 0; k < MAP_SIZE && at < 0; k++) {
    const c = (start + k) % MAP_SIZE;
    const x = side === 'west' ? 0 : side === 'east' ? MAP_SIZE - 1 : c;
    const y = side === 'north' ? 0 : side === 'south' ? MAP_SIZE - 1 : c;
    if (passable(s, idx(x, y))) at = idx(x, y);
  }
  if (at < 0) return 0;
  // Viriato's warbands are the town's own; a raid may come from another civilization, and says so
  const senders = raidersOf(levelOf(s));
  const from = sent ? s.civ : senders[Math.min(senders.length - 1, Math.floor(hash(s.raids, 41) * senders.length))];
  for (let k = 0; k < n; k++) {
    const arm = sent ? undefined : armOf(s, k);
    s.raiders.push({
      id: s.nextId++,
      x: at % MAP_SIZE,
      y: Math.floor(at / MAP_SIZE),
      path: [],
      hp: RAIDER_HP,
      prey: -1,
      work: -k * 12,
      fleeing: false,
      ...(sent ? { sent } : {}),
      ...(from !== s.civ ? { civ: from } : {}),
      ...(arm ? { arm } : {}),
    });
  }
  tell(s, sent ? 'warband' : 'raid');
  return n;
}

function volleys(s: GameState): void {
  if (s.tick % VOLLEY_TICKS !== 0 || !s.raiders.length) return;
  for (const b of s.buildings) {
    if ((b.kind !== 'tower' && b.kind !== 'fort') || !b.staffed) continue;
    // a fort whose cohort has all marched out keeps a small watch on its walls: a volley on every second beat only
    if (b.kind === 'fort') {
      const men = s.troops.find((t) => t.fort === b.id)?.men ?? [];
      if (men.length && men.every((m) => m.state !== 'home') && (s.tick / VOLLEY_TICKS) % 2 !== 0) continue;
    }
    const range = b.kind === 'tower' ? TOWER_RANGE : FORT_RANGE;
    let mark: Raider | null = null;
    let best = Infinity;
    for (const r of s.raiders) {
      const d = distanceTo(b, Math.round(r.x), Math.round(r.y));
      if (r.hp > 0 && d <= range && d < best) {
        best = d;
        mark = r;
      }
    }
    if (!mark) continue;
    let hit = b.kind === 'tower' ? TOWER_HIT : FORT_HIT;
    // a fort with weapons in store strikes twice as hard, and uses them up
    if (b.kind === 'fort' && (b.goods.arms ?? 0) >= 1) {
      b.goods.arms! -= 1;
      hit *= 2;
    }
    mark.hp -= hit;
  }
}

function sack(s: GameState, r: Raider, cur: number): void {
  const b = byId(s, s.occ[r.prey]);
  if (b) {
    ruin(s, b, 'raid');
    breakPeace(s, PEACE_LOSS_SACKED);
    const loot = Math.min(LOOT, Math.max(0, s.funds));
    s.funds -= loot;
    book(s, 'loot', loot);
    tell(s, 'sacked');
    flee(s, r, cur);
    return;
  }
}

/** A wall tile or a gate gives way: it is gone, the raiders who were at it look again. */
function fall(s: GameState, i: number): void {
  const g = s.gates.indexOf(i);
  if (g >= 0) s.gates.splice(g, 1);
  else {
    s.occ[i] = 0;
    s.rubble.push(i);
    s.ruins.push({ kind: 'wall', x: i % MAP_SIZE, y: Math.floor(i / MAP_SIZE), cause: 'raid', tick: s.tick });
  }
  forget(s, i);
  breakPeace(s, PEACE_LOSS_BREACH);
  tell(s, 'breach');
  for (const r of s.raiders) if (r.prey === i) {
    r.prey = -1;
    r.work = 0;
  }
}

export function stepDefence(s: GameState): void {
  if (s.tick >= s.nextRaid) {
    if (population(s) >= RAID_MIN_POP) {
      spawnRaid(s, nextBand(s).n);
      s.gods.bandua.ward = false;
      s.raids++;
      s.nextRaid = s.tick + Math.max(TICKS_PER_MONTH * MIN_RAID_GAP, levelOf(s).raidEvery - s.feud * TICKS_PER_MONTH * FEUD_SOONER);
    } else s.nextRaid = s.tick + TICKS_PER_MONTH;
  }
  if (!s.raiders.length) return;
  volleys(s);
  const keep: Raider[] = [];
  for (const r of s.raiders) {
    if (r.hp <= 0) {
      s.raidersSlain++;
      if (hasSlavery(s)) s.enslaved.fell++;
      // the whole of the band he sent beaten, none having got away: he thinks the better of you
      if (r.sent && s.warband > 0 && --s.warband === 0) shiftFavour(s, WARBAND_BEATEN);
      continue;
    }
    const cur = idx(Math.round(r.x), Math.round(r.y));
    if (r.work < 0) r.work++; // the band strings out as it sets off
    else if (r.path.length) {
      if (!passable(s, r.path[0])) {
        r.x = cur % MAP_SIZE;
        r.y = Math.floor(cur / MAP_SIZE);
        r.path = [];
        r.prey = -1;
      } else {
        const tx = r.path[0] % MAP_SIZE;
        const ty = Math.floor(r.path[0] / MAP_SIZE);
        const dx = tx - r.x;
        const dy = ty - r.y;
        const speed = r.arm === 'horse' ? RIDER_SPEED : RAIDER_SPEED;
        if (Math.abs(dx) + Math.abs(dy) <= speed) {
          r.x = tx;
          r.y = ty;
          r.path.shift();
        } else {
          r.x += Math.sign(dx) * Math.min(Math.abs(dx), speed);
          r.y += Math.sign(dy) * Math.min(Math.abs(dy), speed);
        }
      }
    } else if (r.fleeing) {
      // back over the hills
      if (hasSlavery(s)) s.enslaved.fled++;
      continue;
    }
    else if (r.prey >= 0 && isBuilding(s, r.prey)) {
      r.work++;
      if (r.work >= SACK_TICKS) sack(s, r, cur);
    } else if (r.prey >= 0 && isBarrier(s, r.prey)) {
      // every raider at a wall or gate takes strength off the tile itself, so a bigger band breaks it sooner
      if (strike(s, r.prey, breachHit(s))) fall(s, r.prey);
    } else if (!hunt(s, r, cur)) flee(s, r, cur);
    keep.push(r);
  }
  if (!keep.length && s.raiders.every((r) => r.hp <= 0)) {
    tell(s, 'repelled');
    s.archesEarned++; // a band driven off earns the right to raise an arch
  }
  s.raiders = keep;
}
