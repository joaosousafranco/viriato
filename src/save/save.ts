import { growMap } from './grow';
import { freshGod } from '../sim/gods';
import { INCOME, SPENDING, newBooks } from '../sim/ledger';
import type { CivId } from '../sim/civs';
import { PARTNERS, partnerById } from '../sim/partners';
import { HILLFORTS } from '../sim/hillforts';
import { mendRaces } from '../sim/races';
import { LEVELS, levelById } from '../sim/levels';
import { PEACE_GAIN, cultureNow, prosperityNow } from '../sim/ratings';
import { SALARY } from '../sim/purse';
import { DEFAULT_TAX, DEFAULT_WAGES, Difficulty, FAVOUR_START, FIRST_RAID, GODS, Enslaved, GameState, GodState, KINDS, Kind, LevelId, MAP_SIZE, TAX_STEPS, TICKS_PER_MONTH, WAGE_STEPS, WORKS, isWorkKind } from '../sim/types';
import { ORDERS } from '../sim/troops';

/** The Valley's slot. It was the only one before there were levels, so old towns are found there. */
export const SAVE_KEY = 'viriato.save.v1';
/** The level whose town was saved last. */
export const LAST_KEY = 'viriato.last';
/** The levels won, which open the ones above them. */
export const WON_KEY = 'viriato.won';
/** When each level's town was last saved: level id to milliseconds. Kept beside the slots, so old saves stay as they are. */
export const SAVED_AT_KEY = 'viriato.savedAt';
export const DIFFICULTY_KEY = 'viriato.difficulty';
export const SAVINGS_KEY = 'viriato.savings';
const DIFFICULTIES: Difficulty[] = ['gentle', 'normal', 'hard'];
/** Each level keeps its own saved town. */
export const slotKey = (level: LevelId): string => (level === 'valley' ? SAVE_KEY : `${SAVE_KEY}.${level}`);
/** A town saved on the 60 by 60 map, kept as it was when the larger one is first written over it. */
export const backupKey = (level: LevelId): string => `${slotKey(level)}.before90`;

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export type LoadResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: 'none' | 'corrupt' | 'version' | 'unavailable' };

const BUILDING_KEYS = ['id', 'x', 'y', 'level', 'pop', 'food', 'water', 'shrine', 'fire', 'cooldown', 'progress', 'incoming', 'tax'];
const WALKER_KEYS = ['id', 'home', 'target', 'x', 'y', 'cargo', 'steps', 'prev'];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (v: unknown, length?: number): boolean =>
  Array.isArray(v) && (length === undefined || v.length === length) && v.every(isNum);
const record = (v: unknown, keys: string[]): boolean =>
  typeof v === 'object' && v !== null && keys.every((k) => isNum((v as Record<string, unknown>)[k]));

const whole = (v: unknown, max = Infinity): number => (isNum(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** What a save says of its enslaved people, made safe: defaults for anything missing. */
function mendEnslaved(v: unknown): Enslaved {
  const r = (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const kinds = Array.isArray(r.kinds) ? (r.kinds.filter((k, i, all) => typeof k === 'string' && k in KINDS && all.indexOf(k) === i) as Kind[]) : [];
  return {
    people: whole(r.people),
    unrest: whole(r.unrest, 100),
    kinds,
    warned: r.warned === true,
    high: whole(r.high),
    freedAt: whole(r.freedAt),
    relief: isNum(r.relief) ? Math.max(0, Math.min(1, r.relief)) : whole(r.freedAt) > 0 ? 1 : 0,
    fled: whole(r.fled),
    fell: whole(r.fell),
    cohortKills: whole(r.cohortKills),
  };
}

function valid(v: unknown): v is GameState {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  const n = MAP_SIZE * MAP_SIZE;
  return (
    isNum(s.tick) &&
    isNum(s.funds) &&
    isNum(s.nextId) &&
    isNum(s.taxCollected) &&
    [0, 1, 2, 3].includes(s.speed as number) &&
    ['playing', 'won', 'lost'].includes(s.status as string) &&
    typeof s.wonOnce === 'boolean' &&
    numbers(s.tiles, n) &&
    numbers(s.occ, n) &&
    numbers(s.rubble) &&
    record(s.entry, ['x', 'y']) &&
    Array.isArray(s.buildings) &&
    s.buildings.every((b) => record(b, BUILDING_KEYS) && typeof b.kind === 'string' && typeof b.staffed === 'boolean') &&
    Array.isArray(s.walkers) &&
    s.walkers.every((w) => record(w, WALKER_KEYS) && typeof w.role === 'string' && numbers(w.path))
  );
}

const isLedger = (v: unknown): v is GameState['ledger'] => {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  const lines = [...INCOME, ...SPENDING];
  const ok = (b: unknown): boolean => record(b, lines);
  return isNum(l.year) && ok(l.now) && ok(l.last);
};

function storage(): Store {
  return globalThis.localStorage;
}

/** Is this the text of a town on the 60 by 60 map? Its tiles are 3,600 single digits, so the list is as long as that. */
const onOldMap = (text: string): boolean => {
  const from = text.indexOf('"tiles":[');
  return from >= 0 && text.indexOf(']', from) - from - '"tiles":['.length === 60 * 60 * 2 - 1;
};

/** Before the larger map is first written over an old town, put the untouched original aside. Failing to does not stop the save. */
function keepOriginal(level: LevelId, to: Store): void {
  try {
    const old = to.getItem(slotKey(level));
    if (old !== null && onOldMap(old) && to.getItem(backupKey(level)) === null) to.setItem(backupKey(level), old);
  } catch {
    // no room for a second copy: the town is still saved
  }
}

/** The times in the record that can be believed. A damaged record says nothing. */
function savedTimes(from: Store): Partial<Record<LevelId, number>> {
  try {
    const data: unknown = JSON.parse(from.getItem(SAVED_AT_KEY) ?? '{}');
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([, at]) => typeof at === 'number' && Number.isFinite(at) && at > 0));
  } catch {
    return {};
  }
}

/** Note when a town was saved, or forget it. A full store costs the time, never the save. */
function noteTime(to: Store, level: LevelId, at: number | null): void {
  try {
    const times = savedTimes(to);
    if (at === null) delete times[level];
    else times[level] = at;
    to.setItem(SAVED_AT_KEY, JSON.stringify(times));
  } catch {
    // The town is saved; it is only listed without its date.
  }
}

/** Write the town to its level's slot. Returns false if storage is unavailable or full. */
export function saveGame(s: GameState, store?: Store, now = Date.now()): boolean {
  try {
    const to = store ?? storage();
    keepOriginal(s.level, to);
    to.setItem(slotKey(s.level), JSON.stringify(s));
    to.setItem(LAST_KEY, s.level);
    noteTime(to, s.level, now);
    return true;
  } catch {
    return false;
  }
}

export function loadGame(level: LevelId, store?: Store): LoadResult {
  let raw: string | null;
  try {
    raw = (store ?? storage()).getItem(slotKey(level));
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (raw === null) return { ok: false, reason: 'none' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const version = (data as { version?: unknown }).version;
    if (version !== undefined && version !== 1) return { ok: false, reason: 'version' };
    // a town from before the maps grew is moved onto the larger one before it is checked
    growMap(data as Record<string, unknown>, levelById(level));
  }
  if (!valid(data) || data.version !== 1) return { ok: false, reason: 'corrupt' };
  // The slot says which level this is; saves from before there were levels say nothing.
  data.level = level;
  // the level says which civilization this is; a save from before there were any is Roman
  data.civ = levelById(level).civ;
  // Saves from before buildings tracked their crew: count a staffed building as fully crewed.
  for (const b of data.buildings) if (!isNum(b.workers)) b.workers = b.staffed ? KINDS[b.kind]?.workers ?? 0 : 0;
  // A great work's record of its stage: mend what is damaged, so it can neither crash the sim nor come up finished.
  for (const b of data.buildings) {
    if (!isWorkKind(b.kind)) {
      delete b.build;
      continue;
    }
    if (b.build === undefined) continue; // a finished work
    const r = (typeof b.build === 'object' && b.build !== null && !Array.isArray(b.build) ? b.build : {}) as Record<string, unknown>;
    const got: Record<string, number> = {};
    if (typeof r.got === 'object' && r.got !== null && !Array.isArray(r.got))
      for (const [g, n] of Object.entries(r.got)) if (isNum(n) && n > 0) got[g] = n;
    b.build = {
      stage: isNum(r.stage) ? Math.max(0, Math.min(WORKS[b.kind].length - 1, Math.floor(r.stage))) : 0,
      got,
      worked: isNum(r.worked) ? Math.max(0, r.worked) : 0,
      started: r.started === true,
    };
  }
  if (!numbers(data.blocks)) data.blocks = [];
  if (!Array.isArray(data.ruins)) data.ruins = [];
  if (typeof data.passes !== 'object' || data.passes === null || Array.isArray(data.passes)) data.passes = {};
  // Saves from before the comforts existed.
  for (const b of data.buildings) for (const k of ['baths', 'health', 'school', 'fun', 'games', 'books', 'groom'] as const) if (!isNum(b[k])) b[k] = 0;
  // Saves from before workshops, trade, aqueducts, walls and raiders.
  for (const b of data.buildings) {
    for (const k of ['races', 'wear', 'burn'] as const) if (!isNum(b[k])) b[k] = 0;
    if (typeof b.goods !== 'object' || b.goods === null) b.goods = {};
  }
  for (const k of ['pipes', 'gates'] as const) if (!numbers(data[k])) data[k] = [];
  // Saves from before walls could be hurt: every tile whole. Entries that are not finite numbers of zero or more are dropped.
  const hurt: Record<number, number> = {};
  if (typeof data.wallDamage === 'object' && data.wallDamage !== null && !Array.isArray(data.wallDamage))
    for (const [k, v] of Object.entries(data.wallDamage as Record<string, unknown>)) if (isNum(v) && v >= 0 && Number.isInteger(Number(k))) hurt[Number(k)] = v;
  data.wallDamage = hurt;
  for (const w of data.walkers) if (!isNum(w.mend)) delete w.mend;
  if (!Array.isArray(data.raiders)) data.raiders = [];
  if (!Array.isArray(data.troops)) data.troops = [];
  // A cohort with no list of men, or an empty place among the raiders, is damage: the fort musters a new cohort.
  data.troops = data.troops.filter((t) => t && Array.isArray(t.men));
  data.raiders = data.raiders.filter(Boolean);
  // An order to a place off the map, or after a raider who is not there, is damage: the man has none.
  for (const t of data.troops)
    for (const m of t.men) {
      if (!m) continue;
      if (m.post !== undefined && !(Number.isInteger(m.post) && m.post >= 0 && m.post < MAP_SIZE * MAP_SIZE)) delete m.post;
      if (m.foe !== undefined && !data.raiders.some((r) => r.id === m.foe)) delete m.foe;
    }
  // Saves from before battle orders, archers and riders; one this game does not know is a line, on foot.
  for (const t of data.troops) if (t.order !== undefined && !ORDERS.includes(t.order)) delete t.order;
  for (const r of data.raiders) if (r.arm !== undefined && r.arm !== 'bow' && r.arm !== 'horse') delete r.arm;
  if (!Array.isArray(data.ships)) data.ships = [];
  // Saves from before longships: none away, no route shut, no feud.
  if (!Array.isArray(data.voyages)) data.voyages = [];
  if (typeof data.closed !== 'object' || data.closed === null || Array.isArray(data.closed)) data.closed = {};
  // Saves from before voyages west: nothing found yet, and only lands this game knows.
  data.found = Array.isArray(data.found) ? data.found.filter((id) => PARTNERS.some((p) => p.id === id && p.unfound)) : [];
  // Saves from before hillforts: none won, and no cohort away.
  if (typeof data.hillforts !== 'object' || data.hillforts === null || Array.isArray(data.hillforts)) data.hillforts = {};
  data.campaigns = Array.isArray(data.campaigns) ? data.campaigns.filter((c) => c && Object.hasOwn(HILLFORTS, c.to)) : [];
  // A man away on no march this save knows of would never come back: he is home.
  for (const t of data.troops) {
    let marching = data.campaigns.reduce((n, c) => (c.fort === t.fort ? n + whole(c.men) : n), 0);
    for (const m of t.men) if (m.state === 'away' && marching-- <= 0) m.state = 'home';
  }
  // Saves from before race days have held none.
  data.raceDays = mendRaces(data.raceDays);
  for (const k of ['feud', 'raidedAt'] as const) if (!isNum(data[k])) data[k] = 0;
  if (!Array.isArray(data.news)) data.news = [];
  if (typeof data.trade !== 'object' || data.trade === null) data.trade = {};
  for (const k of ['raids', 'raidersSlain', 'tradeIncome', 'tradeSpent'] as const) if (!isNum(data[k])) data[k] = 0;
  if (!isNum(data.nextRaid)) data.nextRaid = data.tick + FIRST_RAID;
  // Saves from before trade routes: a town that was trading keeps every route its level has.
  if (!Array.isArray(data.routes)) {
    const trading = data.buildings.some((b) => b.kind === 'tradepost');
    data.routes = trading ? levelById(level).partners.filter((id) => !partnerById(id).sea) : [];
  }
  for (const k of ['traded', 'tradeLimit'] as const) if (typeof data[k] !== 'object' || data[k] === null) data[k] = {};
  if (!Array.isArray(data.idled)) data.idled = [];
  if (!Array.isArray(data.stockpiled)) data.stockpiled = [];
  // Saves from before difficulty and ratings: judge the town on what it already is.
  if (!DIFFICULTIES.includes(data.difficulty)) data.difficulty = 'normal';
  if (!isNum(data.lastLoss)) data.lastLoss = 0;
  // Saves from before favour: middling, with half a year's grace before anything is asked.
  if (!isNum(data.favour)) data.favour = FAVOUR_START;
  if (!record(data.request, ['amount', 'due'])) data.request = null;
  if (!isNum(data.nextRequest)) data.nextRequest = data.tick + TICKS_PER_MONTH * 6;
  for (const k of ['requests', 'anger', 'warband', 'warbands'] as const) if (!isNum(data[k])) data[k] = 0;
  // A town saved before there were salaries goes on paying none.
  for (const k of ['salary', 'savings', 'gifts', 'lastGift'] as const) if (!isNum(data[k])) data[k] = 0;
  // A fine gift is sent once a year; a missing, future or broken tick means none has been.
  if (!isNum(data.lastFine) || data.lastFine < 0 || data.lastFine > data.tick) data.lastFine = -1;
  // A stored wage must be a rung of the table, whole.
  data.salary = Math.max(0, Math.min(SALARY.length - 1, Math.floor(data.salary)));
  // A town saved before tax and wage steps pays the old rates: Fair and Standard.
  data.tax = isNum(data.tax) ? Math.max(0, Math.min(TAX_STEPS.length - 1, Math.floor(data.tax))) : DEFAULT_TAX;
  data.wages = isNum(data.wages) ? Math.max(0, Math.min(WAGE_STEPS.length - 1, Math.floor(data.wages))) : DEFAULT_WAGES;
  // A town saved before the ledger starts its books in the year it was saved in.
  if (!isLedger(data.ledger)) data.ledger = newBooks(data.tick);
  // A town saved before the mood rules gets twelve months before anyone is driven out.
  if (!isNum(data.grace)) data.grace = data.tick + TICKS_PER_MONTH * 12;
  // A town saved before sickness gets twelve months before any house builds risk.
  if (!isNum(data.sickFrom)) data.sickFrom = data.tick + TICKS_PER_MONTH * 12;
  // A town saved before there were gods: every god at ease, each shrine and temple to the god its id names,
  // and a year of grace before any god is angry or any blessing falls.
  const hadGods = typeof data.gods === 'object' && data.gods !== null && !Array.isArray(data.gods);
  if (!hadGods) data.grace = Math.max(data.grace, data.tick + TICKS_PER_MONTH * 12);
  const gods: Record<string, Record<string, unknown>> = hadGods ? (data.gods as unknown as Record<string, Record<string, unknown>>) : {};
  for (const g of GODS) {
    const have = typeof gods[g] === 'object' && gods[g] !== null ? gods[g] : {};
    const fresh = freshGod();
    const god = {} as Record<string, unknown>;
    for (const k of Object.keys(fresh) as (keyof GodState)[]) god[k] = typeof fresh[k] === 'boolean' ? have[k] === true : isNum(have[k]) ? have[k] : fresh[k];
    if (!hadGods) god.since = data.tick; // neglect counts from the day an old town is loaded
    gods[g] = god;
  }
  // A Norse ward waiting from before wards ran out has no end: it gets a year from the day the town is loaded.
  if (gods.nabia.ward === true && !(isNum(gods.nabia.until) && gods.nabia.until > 0)) gods.nabia.until = data.tick + TICKS_PER_MONTH * 12;
  data.gods = gods as unknown as GameState['gods'];
  if (!GODS.includes(data.lastGod)) data.lastGod = GODS[0];
  for (const b of data.buildings)
    if ((b.kind === 'shrine' || b.kind === 'temple') && !(typeof b.temple === 'object' && b.temple !== null && GODS.includes(b.temple.god))) b.temple = { god: GODS[b.id % GODS.length] };
  // A town saved before there were enslaved people has none. A saved pool is mended: whole numbers, kinds the game knows.
  data.enslaved = mendEnslaved((data as { enslaved?: unknown }).enslaved);
  for (const b of data.buildings) if (!isNum(b.enslaved) || b.enslaved <= 0) delete b.enslaved;
  // A town saved before building steps keeps every building it could build: all of its level's steps count as open.
  const stepKinds = (levelById(level).steps ?? []).flatMap((st) => st.kinds);
  data.opened = Array.isArray(data.opened) ? data.opened.filter((k): k is Kind => typeof k === 'string' && k in KINDS) : stepKinds;
  // Arches: those already standing, and one for each raid band met so far.
  if (!isNum(data.archesEarned)) data.archesEarned = data.buildings.filter((b) => b.kind === 'arch').length + (isNum(data.raids) ? data.raids : 0);
  // A town saved before there were time limits is never given one.
  if (!isNum(data.deadline)) data.deadline = 0;
  if (!record(data.ratings, ['culture', 'prosperity', 'peace'])) {
    const quiet = data.buildings.some((b) => b.pop > 0) ? Math.floor(data.tick / TICKS_PER_MONTH) * PEACE_GAIN : 0;
    data.ratings = { culture: cultureNow(data), prosperity: prosperityNow(data), peace: Math.min(100, quiet) };
  }
  return { ok: true, state: data };
}

/** Every level won so far, including any whose saved town had reached its goal before this was recorded. */
export function loadWins(store?: Store): LevelId[] {
  let recorded: unknown;
  try {
    recorded = JSON.parse((store ?? storage()).getItem(WON_KEY) ?? '[]');
  } catch {
    recorded = [];
  }
  const known = LEVELS.map((l) => l.id);
  const won = new Set<LevelId>(Array.isArray(recorded) ? known.filter((id) => recorded.includes(id)) : []);
  for (const id of known) {
    const r = loadGame(id, store);
    if (r.ok && r.state.wonOnce) won.add(id);
  }
  return known.filter((id) => won.has(id));
}

export function recordWin(level: LevelId, store?: Store): void {
  const won = loadWins(store);
  try {
    (store ?? storage()).setItem(WON_KEY, JSON.stringify(won.includes(level) ? won : [...won, level]));
  } catch {
    // Without storage the campaign lasts only as long as the page.
  }
}

/** The governor's savings, carried from the last town won to the next one founded. */
export function loadSavings(store?: Store): number {
  try {
    const n = Number((store ?? storage()).getItem(SAVINGS_KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveSavings(n: number, store?: Store): void {
  try {
    (store ?? storage()).setItem(SAVINGS_KEY, String(Math.floor(n)));
  } catch {
    // Without storage the savings last only as long as the page.
  }
}

export function loadDifficulty(store?: Store): Difficulty {
  try {
    const d = (store ?? storage()).getItem(DIFFICULTY_KEY) as Difficulty;
    return DIFFICULTIES.includes(d) ? d : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveDifficulty(d: Difficulty, store?: Store): void {
  try {
    (store ?? storage()).setItem(DIFFICULTY_KEY, d);
  } catch {
    // The choice still holds for this visit.
  }
}

export function clearSave(level: LevelId, store?: Store): void {
  // a level once won stays won, though its town is given up
  const r = loadGame(level, store);
  if (r.ok && r.state.wonOnce) recordWin(level, store);
  try {
    const from = store ?? storage();
    from.removeItem(slotKey(level));
    noteTime(from, level, null);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

export interface SavedGame {
  level: LevelId;
  result: LoadResult;
  /** When it was last saved, in milliseconds; null for a town saved before times were kept. */
  at: number | null;
}

/**
 * Every level with something in its slot, the newest save first. Towns without a time come last: the one played last first,
 * then the longest played. Null if storage cannot be read.
 */
export function savedGames(store?: Store): SavedGame[] | null {
  let last: string | null;
  let times: Partial<Record<LevelId, number>>;
  try {
    const from = store ?? storage();
    last = from.getItem(LAST_KEY);
    times = savedTimes(from);
  } catch {
    return null;
  }
  const played = (g: SavedGame): number => (g.result.ok ? g.result.state.tick : -1);
  return LEVELS.map((l): SavedGame => ({ level: l.id, result: loadGame(l.id, store), at: times[l.id] ?? null }))
    .filter((g) => g.result.ok || g.result.reason !== 'none')
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || Number(b.level === last) - Number(a.level === last) || played(b) - played(a));
}

/** One town for each civilization, keeping the order given: the first that can be read, or the first of all if none can. */
export function latestByCiv(saved: SavedGame[]): SavedGame[] {
  const best = new Map<CivId, SavedGame>();
  for (const g of saved) {
    const civ = levelById(g.level).civ;
    const held = best.get(civ);
    if (!held || (!held.result.ok && g.result.ok)) best.set(civ, g);
  }
  return saved.filter((g) => best.get(levelById(g.level).civ) === g);
}
