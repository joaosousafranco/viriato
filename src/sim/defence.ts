import { book } from './ledger';
import { byId } from './build';
import { CivId, civById, relation } from './civs';
import { WARBAND_BEATEN, shiftFavour } from './favour';
import { population, ruin, tell } from './economy';
import { breachTicksIn } from './gods';
import { DEFAULT_RAID_FROM, DIFFICULTIES, Level, levelOf } from './levels';
import { distanceTo, neighbours } from './paths';
import { PEACE_LOSS_BREACH, PEACE_LOSS_SACKED, breakPeace } from './ratings';
import { GameState, MAP_SIZE, PASSIVE, PIPE, ROAD, Raider, T, TICKS_PER_MONTH, WALL, hash, idx } from './types';

/** Raiders leave small settlements alone. */
export const RAID_MIN_POP = 120;
export const RAIDER_HP = 12;
export const RAIDER_SPEED = 0.1;
/** Ticks to sack a building, and to break down a stretch of wall or a gate. */
export const SACK_TICKS = 60;
export const BREACH_TICKS = 150;
export const LOOT = 25;
export const TOWER_RANGE = 5;
export const FORT_RANGE = 7;
export const TOWER_HIT = 3;
export const FORT_HIT = 3;
export const VOLLEY_TICKS = 10;

/** Ticks to break down a wall or gate now: Bandua's wrath makes it quicker. */
export const breachTicks = (s: GameState): number => breachTicksIn(s, BREACH_TICKS);

const N = MAP_SIZE * MAP_SIZE;
const prev = new Int32Array(N);
const queue = new Int32Array(N);

/** Can a raider walk here? Open ground and roads, not water, rock, walls, gates or buildings. */
export function passable(s: GameState, i: number): boolean {
  const o = s.occ[i];
  if (o === ROAD) return !s.gates.includes(i);
  if (o !== 0 && o !== PIPE) return false;
  return s.tiles[i] !== T.water && s.tiles[i] !== T.rock;
}

const onEdge = (i: number): boolean => {
  const x = i % MAP_SIZE;
  const y = (i - x) / MAP_SIZE;
  return x === 0 || y === 0 || x === MAP_SIZE - 1 || y === MAP_SIZE - 1;
};

/** Breadth-first over open ground from `from` until `found` accepts a tile; the way there, without `from`. */
function seek(s: GameState, from: number, found: (i: number) => boolean): number[] | null {
  prev.fill(-1);
  let head = 0;
  let tail = 0;
  queue[tail++] = from;
  prev[from] = from;
  while (head < tail) {
    const cur = queue[head++];
    if (found(cur)) {
      const path: number[] = [];
      for (let c = cur; c !== from; c = prev[c]) path.push(c);
      return path.reverse();
    }
    for (const n of neighbours(cur)) {
      if (prev[n] !== -1 || !passable(s, n)) continue;
      prev[n] = cur;
      queue[tail++] = n;
    }
  }
  return null;
}

/** Something worth robbing: raiders do not bother with wells, gardens and monuments. */
const isBuilding = (s: GameState, i: number): boolean => {
  const b = s.occ[i] > 0 ? byId(s, s.occ[i]) : undefined;
  return !!b && !PASSIVE.includes(b.kind);
};
const isBarrier = (s: GameState, i: number): boolean => s.occ[i] === WALL || s.gates.includes(i);

/** Pick the nearest building the raider can walk up to; if walls keep him from all of them, the nearest wall or gate. */
function hunt(s: GameState, r: Raider, cur: number): boolean {
  let barrier = -1;
  let barrierAt = -1;
  let prey = -1;
  const path = seek(s, cur, (i) => {
    for (const n of neighbours(i)) {
      if (isBuilding(s, n)) {
        prey = n;
        return true;
      }
      if (barrier < 0 && isBarrier(s, n)) {
        barrier = n;
        barrierAt = i;
      }
    }
    return false;
  });
  if (path) {
    r.path = path;
    r.prey = prey;
  } else if (barrier >= 0) {
    r.path = seek(s, cur, (i) => i === barrierAt) ?? [];
    r.prey = barrier;
  } else return false;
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

/** Bring a band of `n` raiders onto the map at an edge its level allows (north and south by default). Returns how many came. */
export function spawnRaid(s: GameState, n: number, sent = false): number {
  const sides = levelOf(s).raidFrom ?? DEFAULT_RAID_FROM;
  const side = sides[Math.min(sides.length - 1, Math.floor(hash(s.raids, 31) * sides.length))];
  const start = 4 + Math.floor(hash(s.raids, 37) * 22);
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
  for (let k = 0; k < n; k++)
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
    });
  tell(s, sent ? 'warband' : 'raid');
  return n;
}

function volleys(s: GameState): void {
  if (s.tick % VOLLEY_TICKS !== 0 || !s.raiders.length) return;
  for (const b of s.buildings) {
    if ((b.kind !== 'tower' && b.kind !== 'fort') || !b.staffed) continue;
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
  // a wall or gate: knock it down and look again
  const g = s.gates.indexOf(r.prey);
  if (g >= 0) s.gates.splice(g, 1);
  else {
    s.occ[r.prey] = 0;
    s.rubble.push(r.prey);
    s.ruins.push({ kind: 'wall', x: r.prey % MAP_SIZE, y: Math.floor(r.prey / MAP_SIZE), cause: 'raid', tick: s.tick });
  }
  breakPeace(s, PEACE_LOSS_BREACH);
  tell(s, 'breach');
  r.prey = -1;
  r.work = 0;
}

export function stepDefence(s: GameState): void {
  if (s.tick >= s.nextRaid) {
    if (population(s) >= RAID_MIN_POP) {
      const band = Math.max(1, Math.round(Math.min(10, 3 + s.raids) * DIFFICULTIES[s.difficulty].raiders));
      // Bandua's blessing: the next band, and only that one, comes at half strength
      spawnRaid(s, s.gods.bandua.ward ? Math.max(1, Math.round(band / 2)) : band);
      s.gods.bandua.ward = false;
      s.raids++;
      s.nextRaid = s.tick + levelOf(s).raidEvery;
    } else s.nextRaid = s.tick + TICKS_PER_MONTH;
  }
  if (!s.raiders.length) return;
  volleys(s);
  const keep: Raider[] = [];
  for (const r of s.raiders) {
    if (r.hp <= 0) {
      s.raidersSlain++;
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
        if (Math.abs(dx) + Math.abs(dy) <= RAIDER_SPEED) {
          r.x = tx;
          r.y = ty;
          r.path.shift();
        } else {
          r.x += Math.sign(dx) * Math.min(Math.abs(dx), RAIDER_SPEED);
          r.y += Math.sign(dy) * Math.min(Math.abs(dy), RAIDER_SPEED);
        }
      }
    } else if (r.fleeing) continue; // back over the hills
    else if (r.prey >= 0 && (isBuilding(s, r.prey) || isBarrier(s, r.prey))) {
      r.work++;
      if (r.work >= (isBuilding(s, r.prey) ? SACK_TICKS : breachTicks(s))) sack(s, r, cur);
    } else if (!hunt(s, r, cur)) flee(s, r, cur);
    keep.push(r);
  }
  if (!keep.length && s.raiders.every((r) => r.hp <= 0)) tell(s, 'repelled');
  s.raiders = keep;
}
