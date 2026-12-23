import { Trigger, levelOf, offers } from './levels';
import { GameState, Kind, MAX_FORTS, TICKS_PER_MONTH, isWorkKind } from './types';

/** Why a town may not build a kind now. */
export type Lock = 'level' | 'later' | 'once' | 'oneCuria' | 'limit' | 'needs' | 'earned';

const count = (s: GameState, kind: Kind): number => s.buildings.filter((b) => b.kind === kind).length;

/** The kinds a level's steps hold back until they open. */
function held(s: GameState): Set<Kind> {
  return new Set((levelOf(s).steps ?? []).flatMap((st) => st.kinds));
}

/** Layers 1 to 3: is the kind on offer in this town now, whatever stands in it? */
export function onOffer(s: GameState, kind: Kind): Lock | null {
  if (!offers(s.level, kind)) return 'level';
  if (held(s).has(kind) && !s.opened.includes(kind)) return 'later';
  return null;
}

/** Layer 4: what the town already has rules a kind out. Only the levels that list their buildings (Rome's) have these limits; a great work is one per town everywhere. */
export function placeLimit(s: GameState, kind: Kind): Lock | null {
  if (isWorkKind(kind) && count(s, kind) > 0) return 'once';
  if (!levelOf(s).builds) return null;
  if (kind === 'curia' && count(s, 'curia') > 0) return 'oneCuria';
  if (kind === 'fort' && count(s, 'fort') >= MAX_FORTS) return 'limit';
  if (kind === 'curia' && count(s, 'forum') === 0) return 'needs';
  if (kind === 'arch' && count(s, 'arch') >= s.archesEarned) return 'earned';
  return null;
}

/** Why this kind cannot be built now (money and site aside), or null. */
export function lockOf(s: GameState, kind: Kind): Lock | null {
  return onOffer(s, kind) ?? placeLimit(s, kind);
}

/** Does the build menu list this kind? Only what the level never offers is left out: what is merely locked (a later step, an arch not yet earned) is listed with its reason. */
export function inMenu(s: GameState, kind: Kind): boolean {
  return offers(s.level, kind);
}

/** Are all of these on offer now? A tip that names buildings is shown only when they are. */
export const offeredAll = (s: GameState, kinds: readonly Kind[]): boolean => kinds.every((k) => onOffer(s, k) === null);

/** Is the menu button for this kind locked now? */
export function menuLock(s: GameState, kind: Kind): Lock | null {
  const lock = onOffer(s, kind);
  if (lock) return lock;
  return kind === 'arch' && placeLimit(s, kind) === 'earned' ? 'earned' : null;
}

/** What the menu shows can change only with these four numbers, so the key is cheap: no walk over the kinds. */
export function menuKey(s: GameState): string {
  return `${s.level}|${s.opened.length}|${s.archesEarned}|${s.buildings.length}`;
}

/** The trigger of the step that holds a kind back, for the words under a locked button. Null for a kind no step holds. */
export function opensAt(s: GameState, kind: Kind): Trigger | null {
  return (levelOf(s).steps ?? []).find((st) => st.kinds.includes(kind))?.when ?? null;
}

/** Open every step: the sandbox and the test towns. */
export function openAllSteps(s: GameState): void {
  for (const step of levelOf(s).steps ?? []) for (const k of step.kinds) if (!s.opened.includes(k)) s.opened.push(k);
}

/** Open each step whose trigger now holds. What has opened stays open. */
export function stepUnlocks(s: GameState): void {
  const steps = levelOf(s).steps;
  if (!steps) return;
  const people = s.buildings.reduce((n, b) => n + b.pop, 0);
  steps.forEach((step, i) => {
    const fresh = step.kinds.filter((k) => !s.opened.includes(k));
    if (!fresh.length) return;
    const w = step.when;
    if (w.people !== undefined && people < w.people) return;
    if (w.month !== undefined && s.tick < w.month * TICKS_PER_MONTH) return;
    if (w.built !== undefined && count(s, w.built) === 0) return;
    s.opened.push(...fresh);
    if (s.news.length < 12) s.news.push(`opened:${i}`);
  });
}
