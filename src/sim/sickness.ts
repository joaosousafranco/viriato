import { population, tell } from './economy';
import { levelOf } from './levels';
import { distanceTo, roadNear } from './paths';
import { evict } from './walkers';
import { Building, GameState, MAP_SIZE, PRESSURE_MIN_POP, T, TICKS_PER_MONTH, WalkerRole, hash } from './types';

/** Houses of this level and above are grand enough to catch sickness: below it, people live too thinly. */
export const SICK_FROM_LEVEL = 3;
/** Risk a house with no doctor gains each tick before anything makes it faster or slower: two and a half years to 100. */
export const SICK_PER_TICK = 100 / (TICKS_PER_MONTH * 30);
/** The tiles round a house that count for its neighbours' crowding and for standing water. */
export const CROWD_RADIUS = 3;
/** The people within `CROWD_RADIUS` that make the crowding twice what it would be alone. */
export const CROWD_FULL = 100;
/** Standing water within `CROWD_RADIUS` makes the risk build this much faster. */
export const WET_FACTOR = 1.5;
/** A staffed clinic within this many tiles slows the risk. */
export const CLINIC_REACH = 8;
export const CLINIC_FACTOR = 0.5;
/** Every ten ticks, the chance a house at 100 risk falls sick. */
export const SICK_CHANCE = 0.005;
/** How long a house that fell sick cannot evolve. */
export const SICK_TICKS = TICKS_PER_MONTH * 6;
/** A house cannot fall sick until this long after its risk first reached the warning: time to answer, however fast the risk climbs. */
export const SICK_GUARANTEE = TICKS_PER_MONTH * 3;
/** The rules run once every this many ticks. */
const BEAT = 10;

/** Is this house sick now, and so unable to grow? */
export const sickNow = (s: GameState, b: Building): boolean => (b.sick?.until ?? 0) > s.tick;

/** The risk this house gains each tick when no doctor has been: more with a crowd about, standing water or a fevered land, less with a clinic near. */
export function houseRisk(s: GameState, b: Building): number {
  let near = 0;
  let clinic = false;
  for (const o of s.buildings) {
    if (o.kind === 'house' && distanceTo(o, b.x, b.y) <= CROWD_RADIUS) near += o.pop;
    else if (o.kind === 'clinic' && o.staffed && distanceTo(o, b.x, b.y) <= CLINIC_REACH) clinic = true;
  }
  let wet = false;
  for (let y = Math.max(0, b.y - CROWD_RADIUS); y <= Math.min(MAP_SIZE - 1, b.y + CROWD_RADIUS) && !wet; y++)
    for (let x = Math.max(0, b.x - CROWD_RADIUS); x <= Math.min(MAP_SIZE - 1, b.x + CROWD_RADIUS); x++)
      if (s.tiles[y * MAP_SIZE + x] === T.water) {
        wet = true;
        break;
      }
  return SICK_PER_TICK * (1 + Math.min(1, near / CROWD_FULL)) * (wet ? WET_FACTOR : 1) * (clinic ? CLINIC_FACTOR : 1) * (levelOf(s).fever ?? 1);
}

/** A doctor's visit clears the risk; a bath attendant's halves it. */
export function onVisit(b: Building, role: WalkerRole): void {
  if (!b.sick || b.sick.risk <= 0) return;
  if (role === 'doctor') b.sick.risk = 0;
  else if (role === 'attendant') b.sick.risk /= 2;
  if (b.sick.risk < SICK_WARN) delete b.sick.warnAt;
}

/** Is the town big enough, and past its grace, for sickness to bite? */
export const sicknessBites = (s: GameState): boolean => population(s) > PRESSURE_MIN_POP && s.tick >= s.grace && s.tick >= s.sickFrom;

/** Houses with risk at or over this share are the ones to warn about. */
export const SICK_WARN = 70;

/** Lived-in houses whose risk is at or past the warning mark, and those now sick. */
export function sickCounts(s: GameState): { atRisk: number; sick: number } {
  let atRisk = 0;
  let sick = 0;
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.level < SICK_FROM_LEVEL) continue;
    if (sickNow(s, b)) sick++;
    else if ((b.sick?.risk ?? 0) >= SICK_WARN) atRisk++;
  }
  return { atRisk, sick };
}

/** Houses of level 3 and up without a doctor's visit gain risk; at 100 one falls sick, slowly and at random so a whole street built together does not go together. */
export function stepSickness(s: GameState): void {
  if (s.tick % BEAT !== 0 || !sicknessBites(s)) return;
  for (const b of s.buildings) {
    if (b.kind !== 'house' || b.level < SICK_FROM_LEVEL || b.pop <= 0 || b.health > 0 || sickNow(s, b)) continue;
    const sick = (b.sick ??= { risk: 0, until: 0 });
    sick.risk = Math.min(100, sick.risk + houseRisk(s, b) * BEAT);
    // The warning's clock: written when risk first reaches the mark (an old save's houses get the first tick after the load), cleared when it falls below.
    if (sick.risk >= SICK_WARN) sick.warnAt ??= s.tick;
    else delete sick.warnAt;
    if (sick.risk < 100 || s.tick - (sick.warnAt ?? s.tick) < SICK_GUARANTEE || hash(s.tick, b.id, 31) >= SICK_CHANCE) continue;
    const going = Math.ceil(b.pop / 2);
    b.pop -= going;
    evict(s, b, going, roadNear(s, b));
    sick.risk = 0;
    delete sick.warnAt;
    sick.until = s.tick + SICK_TICKS;
    tell(s, 'fellSick');
  }
}
