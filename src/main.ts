import { registerOffline } from './offline';
import { battleTap, createSelection, nearestFigure } from './input/battle';
import { createCommand } from './input/command';
import { createKeys } from './input/keys';
import { Gesture, Tool, attachPointer, createGestures, lineTiles, rectTiles } from './input/pointer';
import { ticksFor, alarmSpeed, newestRaider } from './loop';
import { CamMode, createRig, leaveStreet, nextCamera, openingView } from './render/cameras';
import { createInteriors } from './render/interiors';
import { createBuildingLayer, renderThumbnails } from './render/models';
import { createView } from './render/scene';
import { createActivityLayer } from './render/activity';
import { createBattleMarks, onScreen } from './render/battleMarks';
import { createChariotsView } from './render/chariotsView';
import { createShipsView } from './render/shipsView';
import { createGodsView } from './render/godsView';
import { createTroopsView } from './render/troopsView';
import { createWalkersView } from './render/walkersView';
import { clearSave, loadDifficulty, loadGame, loadSavings, loadWins, recordWin, saveDifficulty, saveGame, saveSavings, savedGames } from './save/save';
import { isBarrier } from './sim/walls';
import { PlaceError, buildingAt, byId, canPlace, clearLand, demolish, paint, place, quote } from './sim/build';
import { lossAt } from './sim/works';
import { civById } from './sim/civs';
import { canCommand, whyNot } from './sim/battle';
import { recall, setOrder } from './sim/troops';
import { berthOf } from './sim/sea';
import { LEVELS, createLevel, levelById, rankOf } from './sim/levels';
import { menuLock } from './sim/availability';
import { createSandbox } from './sim/sandbox';
import { step } from './sim/step';
import { Difficulty, GameState, KINDS, Kind, LevelId, MAP_SIZE, Raider, Soldier, T, TICKS_PER_MONTH, TILE_KINDS, idx, inMap } from './sim/types';
import { enterable, nearestOpen } from './ui/enter';
import type { Building } from './sim/types';
import { createHome } from './ui/home';
import { createHud } from './ui/hud';
import { createEngine } from './audio/engine';
import { cityMix } from './audio/mix';
import { loadSoundPrefs } from './audio/prefs';
import { whenGapShown } from './ui/raidwarn';
import { noticeText } from './ui/notice';
import { S, errorText, textOf } from './ui/strings';

type TilePos = { x: number; y: number };
const TOOL_KEYS: Exclude<Tool, null>[] = ['road', 'house', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum'];

const canvas = document.getElementById('game') as HTMLCanvasElement;
const view = createView(canvas);
const rig = createRig();
const interiors = createInteriors();
/** Street view: the open building the walker stands beside, if any. */
let door: Building | null = null;
let insideHintShown = false;

let state: GameState = createLevel('valley');
/** A town the player has chosen is on screen. Nothing is saved before that. */
let playing = false;
let tool: Tool = null;
let anchor: TilePos | null = null; // where a build drag started
let preview: TilePos[] = []; // tiles currently previewed
let pending = false; // a touch drag waiting for confirm
let warned = false; // the confirm bar already shows what pulling this down would lose
let saveBroken = false;
/** Development town opened with ?sandbox: never loaded from or written to the save. */
const sandbox = new URLSearchParams(location.search).has('sandbox');

const soundPrefs = loadSoundPrefs();
const sound = createEngine(soundPrefs);

const hud = createHud(document.getElementById('hud')!, {
  onTool: (t) => setTool(t),
  onSpeed: (sp) => {
    state.speed = sp;
    hud.update(state);
  },
  onCamera: () => setCamera(nextCamera(rig.mode)),
  onLamp: (on) => view.setLamp(on),
  soundPrefs,
  onMusic: (on) => sound.setMusic(on),
  onCity: (on) => sound.setCity(on),
  onVolume: (key, v) => sound.setVolume(key, v),
  onExitStreet: () => (interiors.active ? stepOutside() : setCamera(leaveStreet())),
  onEnter: (b) => stepInside(b),
  onDoor: () => {
    if (door) stepInside(door);
  },
  onConfirm: () => commit(),
  onCancel: () => {
    if (!endCommand()) clearPreview();
  },
  onStandard: (b) => beginCommand(b),
  // picking from the bar puts the build tool away, so the next tap on the map is the order
  onMan: (m) => {
    setTool(null);
    if (canCommand(state, m)) selection.toggle(m);
    else hud.answer(S.battle.why[whyNot(state, [m])]);
  },
  onAll: (t) => {
    setTool(null);
    selection.pickCohort(state, t);
    if (!selection.men.length) hud.answer(S.battle.why[whyNot(state, t.men)]);
  },
  onClear: () => selection.clear(),
  onOrder: (b, order) => {
    setOrder(state, b.id, order);
    hud.showInfo(state, b);
  },
  onRecall: (b) => {
    recall(state, b.id);
    hud.toast(S.troops.recalled);
    hud.showInfo(state, b);
  },
  onSave: () => hud.toast(save() ? S.notices.saved : S.notices.saveFailed),
  onLoad: () => {
    const r = loadGame(state.level);
    if (r.ok) {
      adopt(r.state);
      hud.toast(S.notices.loaded);
    } else hud.toast(r.reason === 'none' ? S.notices.noSave : r.reason === 'unavailable' ? S.notices.saveOff : S.notices.corrupt);
  },
  onRestart: () => found(state.level),
  onHome: () => openHome(),
  onContinue: () => {
    state.status = 'playing';
  },
  // a town already under way on the next level is carried on, never written over
  onNext: (level) => {
    save();
    const r = loadGame(level);
    if (r.ok) resume(level);
    else if (r.reason === 'none' || r.reason === 'unavailable') found(level);
    else openHome();
  },
});

const home = createHome(document.getElementById('home')!, {
  onResume: (level) => resume(level),
  onNew: (level, difficulty) => {
    saveDifficulty(difficulty);
    found(level, difficulty);
  },
});

/** The front page as things now stand: the saved towns, the levels won and the difficulty last chosen. */
function showHome(saved = savedGames()): void {
  home.show(saved, loadWins(), loadDifficulty(), loadSavings());
}

/** The town has reached its goal or gone under. */
function ended(status: 'won' | 'lost'): void {
  if (status === 'won' && !sandbox) {
    recordWin(state.level);
    saveSavings(state.savings);
  }
  hud.showEnd(status, Math.max(rankOf(loadWins(), state.civ), levelById(state.level).step));
}

// ---- the front page and back

/** The front page lies over the town last on screen. */
function openHome(): void {
  // the sandbox is never saved, so it leaves for the real game rather than show it from inside
  if (sandbox) return void (location.search = '');
  save();
  playing = false;
  if (interiors.active) stepOutside();
  if (rig.mode === 'street') setCamera(leaveStreet());
  setTool(null);
  hud.reset();
  showHome();
}

/** Open a town and play it. */
function play(town: GameState): void {
  home.hide();
  hud.reset();
  adopt(town);
  rig.reset(openingView(town));
  playing = true;
  save();
}

/** Models are loaded once, for one civilization's art: a town of another civilization is saved and the page loaded again onto it. */
const NEXT_KEY = 'viriato.next';
const otherArt = (town: GameState): boolean => civById(town.civ).art !== art;
function reloadInto(town: GameState, intro: boolean): void {
  // state and playing change only once both writes have succeeded: a failure leaves the town on screen as it was.
  // The small session note goes first, so that if it fails the old slot is never touched; if the save then fails, the note is withdrawn.
  try {
    sessionStorage.setItem(NEXT_KEY, JSON.stringify({ level: town.level, intro }));
  } catch {
    return hud.toast(S.notices.saveFailed);
  }
  if (!saveGame(town)) {
    try {
      sessionStorage.removeItem(NEXT_KEY);
    } catch {
      /* nothing left to undo */
    }
    return hud.toast(S.notices.saveFailed);
  }
  playing = true;
  state = town;
  location.reload();
}

function found(level: LevelId, difficulty: Difficulty = state.difficulty): void {
  const town = createLevel(level, difficulty);
  town.savings = loadSavings();
  if (otherArt(town)) {
    // The new town's save replaces the old one in the same slot, so a failed write leaves the old town. A win once made is kept either way.
    const old = loadGame(level);
    if (old.ok && old.state.wonOnce) recordWin(level);
    return reloadInto(town, true);
  }
  clearSave(level);
  play(town);
  hud.showIntro();
}

function resume(level: LevelId): void {
  const r = loadGame(level);
  if (!r.ok) return showHome();
  if (otherArt(r.state)) return reloadInto(r.state, false);
  play(r.state);
  if (state.status !== 'playing') ended(state.status);
}

function save(): boolean {
  if (sandbox || !playing) return true;
  const ok = saveGame(state);
  if (!ok && !saveBroken) hud.toast(S.notices.saveFailed);
  saveBroken = !ok;
  return ok;
}

function adopt(next: GameState): void {
  if (interiors.active) stepOutside();
  state = next;
  view.setTerrain(state);
  clearPreview();
  setTool(null);
  selection.clear();
  hud.showInfo(state, null);
  hud.update(state);
  if (rig.mode === 'street') setCamera(leaveStreet());
}

/** The soldiers picked to be given an order, while raiders are about. */
const selection = createSelection();

/**
 * A tap while raiders are on the map: on a soldier it picks him, and with men picked it sends them after a raider or to
 * a tile. False when it was not for the battle, so the cards answer it.
 */
function tapBattle(g: { x: number; y: number; pointerType: string }, tile: number | null): boolean {
  if (!state.raiders.length) return false;
  const hit = figureAt([...state.troops.flatMap((t) => t.men), ...state.raiders.filter((r) => r.hp > 0)], g.x, g.y, g.pointerType === 'mouse' ? 14 : 24);
  return order({ man: hit && 'state' in hit ? hit : undefined, raider: hit && 'id' in hit ? hit : undefined, tile });
}

/** The figure drawn within reach of a point of the screen, if any. */
function figureAt<F extends Soldier | Raider>(figures: readonly F[], x: number, y: number, reach: number): F | undefined {
  const drawn = figures.filter((f) => walkers.spot(f));
  const points = drawn.map((f) => {
    const at = walkers.spot(f)!;
    return onScreen(rig.camera, view.renderer.domElement, at.x, at.z);
  });
  return drawn[nearestFigure(points, x, y, reach)];
}

function order(at: Parameters<typeof battleTap>[2]): boolean {
  const r = battleTap(state, selection, at);
  if (r.type === 'pass') return false;
  if (r.type === 'refused') hud.answer(S.battle.why[r.why]);
  else hud.showInfo(state, null);
  return true;
}

/** How near the middle of the view a raider must be for the G key to take him, in pixels. */
const AIM_REACH = 32;

/** The mark is up: men are picked, and the view looks down on the map with nothing over it. */
const aiming = (): boolean => selection.men.length > 0 && state.raiders.length > 0 && rig.mode !== 'street' && !interiors.active && !hud.modalOpen();

/** The G key: send the picked men to the mark in the middle of the view, or against a raider there. */
function sendToMark(): void {
  if (!aiming()) return;
  const box = view.renderer.domElement.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const t = view.tileAt(x, y, rig.camera);
  order({ raider: figureAt(state.raiders.filter((r) => r.hp > 0), x, y, AIM_REACH), tile: t ? t.y * MAP_SIZE + t.x : null });
}

/** The "set standard" mode: the next tap on the map plants the chosen fort's standard. */
const command = createCommand();

function beginCommand(b: Building): void {
  setTool(null);
  selection.clear();
  command.begin(b.id);
  hud.showInfo(state, null);
  hud.setCommand(S.troops.pick);
}

function endCommand(): boolean {
  const was = command.cancel();
  if (was) hud.setCommand(null);
  return was;
}

function setTool(t: Tool): void {
  endCommand();
  const locked = t && t !== 'clear' && t !== 'demolish' ? menuLock(state, t) : null;
  if (locked) return hud.toast(S.errors[locked]);
  tool = t;
  if (t) selection.clear();
  clearPreview();
  hud.setTool(t);
  if (t) hud.showInfo(state, null);
}

function setCamera(m: CamMode): void {
  if (m === rig.mode) return;
  if (m === 'street') setTool(null);
  rig.setMode(m, state);
  if (rig.mode !== m) hud.toast(S.notices.noStreet);
  hud.setCamera(rig.mode);
}

// ---- stepping inside

function nameOf(b: Building): string {
  return (b.kind === 'house' ? textOf(state.civ).houseLevels[b.level] : textOf(state.civ).tools[b.kind]).toLowerCase();
}

function stepInside(b: Building): void {
  if (hud.modalOpen() || enterable(b) !== 'open') return;
  setTool(null);
  hud.showInfo(state, null);
  interiors.enter(b, state);
  door = null;
  hud.setDoor(null);
  hud.setInside(nameOf(b));
  if (!insideHintShown) hud.toast(window.matchMedia('(pointer: coarse)').matches ? S.inside.hintTouch : S.inside.hintMouse);
  insideHintShown = true;
}

/** Back to wherever the camera was. `why` explains it when it was not the player's idea. */
function stepOutside(why?: string): void {
  interiors.leave();
  hud.setInside(null);
  if (why) hud.toast(why);
}

// ---- building

function tileOk(t: TilePos): boolean {
  if (!tool || !inMap(t.x, t.y)) return false;
  const i = idx(t.x, t.y);
  if (tool === 'clear') return state.tiles[i] === T.forest || state.rubble.includes(i);
  if (tool === 'demolish') return state.occ[i] !== 0 || state.tiles[i] === T.forest || state.rubble.includes(i);
  return canPlace(state, tool, t.x, t.y) === null || canPlace(state, tool, t.x, t.y) === 'funds';
}

function costOf(tiles: TilePos[]): { count: number; cost: number; affordable: boolean } {
  const q = tool ? quote(state, tool, tiles) : { count: 0, cost: 0 };
  return { ...q, affordable: q.cost <= state.funds };
}

function showPreview(tiles: TilePos[]): void {
  preview = tiles;
  // a dock shows beforehand which way its quay will face
  const turns = (tool === 'dock' || tool === 'boatshed') && tiles.length === 1 ? (berthOf(state, tiles[0])?.turns ?? 0) : 0;
  layer?.setGhost(tool, tiles.map((t) => ({ ...t, ok: tileOk(t) })), turns);
}

function clearPreview(): void {
  preview = [];
  anchor = null;
  pending = false;
  warned = false;
  layer?.setGhost(null, []);
  hud.setPending(null);
}

/** Top-left tile for a building centred under the pointer. */
function originFor(t: TilePos): TilePos {
  if (!tool || tool === 'clear' || tool === 'demolish') return t;
  const off = Math.floor((KINDS[tool].size - 1) / 2);
  return { x: t.x - off, y: t.y - off };
}

function shape(a: TilePos, b: TilePos): TilePos[] {
  if (tool === 'road' || tool === 'aqueduct' || tool === 'bridge' || tool === 'wall') return lineTiles(a, b);
  if (tool === 'house' || tool === 'clear' || tool === 'demolish') return rectTiles(a, b);
  return [originFor(b)];
}

function explain(err: PlaceError | 'nothing'): void {
  hud.toast(errorText(err, textOf(state.civ)));
}

/** Hold a drag for the confirm bar. A great work in the way is said so right there, so the one press of the tick answers it. */
function holdForConfirm(): void {
  pending = true;
  warned = tool === 'demolish' && lossAt(state, preview) !== null;
  showPending();
}

/** The confirm bar for the drag being held: the tally, or what a great work's loss would cost. */
function showPending(): void {
  const loss = warned ? lossAt(state, preview) : null;
  hud.setPending(costOf(preview), loss ? (loss === 'part' ? S.works.lostWarning : S.works.lostWarningDone) : undefined);
}

function commit(): void {
  const tiles = preview;
  const t = tool;
  const price = costOf(tiles);
  // a great work cannot be taken back: say so in the confirm bar before it goes (a touch drag has said it already)
  if (t === 'demolish' && !warned && lossAt(state, tiles)) return holdForConfirm();
  clearPreview();
  if (!t || !tiles.length) return;
  // All or nothing: never build part of a drag because the money ran out.
  if (!price.affordable) return explain('funds');
  if (t === 'clear') {
    let n = 0;
    for (const p of tiles) if (clearLand(state, p.x, p.y)) n++;
    if (n) view.setTerrain(state);
    else explain('nothing');
  } else if (t === 'demolish') {
    let n = 0;
    for (const p of tiles) if (demolish(state, p.x, p.y)) n++;
    if (n) view.setTerrain(state);
    else explain('nothing');
  } else if (t === 'house' || TILE_KINDS.includes(t)) {
    const firstError = tiles.map((p) => canPlace(state, t, p.x, p.y)).find((e) => e !== null);
    if (!paint(state, t, tiles) && firstError) explain(firstError);
  } else {
    const err = canPlace(state, t, tiles[0].x, tiles[0].y);
    if (err) explain(err);
    else place(state, t, tiles[0].x, tiles[0].y);
  }
  hud.update(state);
}

// ---- input

let dragButton = 0;
let dragType = 'mouse';
let building = false; // the current drag is drawing with a tool

function onGesture(g: Gesture): void {
  if (hud.modalOpen()) return;
  if (interiors.active) {
    if (g.type === 'drag' || g.type === 'pinch') interiors.look(g.dx, g.dy);
    return;
  }
  const streetMode = rig.mode === 'street';
  switch (g.type) {
    case 'tap': {
      if (streetMode || g.button !== 0) {
        if (g.button === 2 && (tool || command.fort !== null)) setTool(null);
        if (g.button === 2) selection.clear();
        return;
      }
      const t = view.tileAt(g.x, g.y, rig.camera);
      // placing a standard: a tap off the map is a refusal too, never silence
      if (!t && command.fort !== null) return void hud.answer(S.troops.why.far);
      if (!t) return;
      if (command.fort !== null) {
        const fortId = command.fort;
        const r = command.tap(state, t.y * MAP_SIZE + t.x);
        if (r.type === 'refused') hud.answer(S.troops.why[r.why]);
        else if (r.type === 'set') {
          hud.setCommand(null);
          hud.toast(S.troops.placed);
          hud.showInfo(state, byId(state, fortId) ?? null);
        }
        return;
      }
      if (tool) {
        if (pending) clearPreview();
        preview = shape(t, t);
        commit();
        if (g.pointerType === 'mouse') showPreview(shape(t, t));
      } else if (tapBattle(g, t.y * MAP_SIZE + t.x)) return;
      else if (state.blocks.includes(t.y * MAP_SIZE + t.x)) hud.showBlock(state, t.y * MAP_SIZE + t.x);
      else if (state.rubble.includes(t.y * MAP_SIZE + t.x)) hud.showRuin(state, t.y * MAP_SIZE + t.x);
      else if (isBarrier(state, t.y * MAP_SIZE + t.x)) hud.showWall(state, t.y * MAP_SIZE + t.x);
      else hud.showInfo(state, buildingAt(state, t.x, t.y) ?? null);
      return;
    }
    case 'dragStart': {
      dragButton = g.button;
      dragType = g.pointerType;
      building = false;
      if (!streetMode && tool && g.button === 0) {
        const t = view.tileAt(g.x, g.y, rig.camera);
        if (t) {
          building = true;
          pending = false;
          hud.setPending(null);
          anchor = t;
        }
      }
      return;
    }
    case 'drag': {
      if (streetMode) return rig.look(g.dx, g.dy);
      if (building && anchor) {
        const t = view.tileAt(g.x, g.y, rig.camera);
        if (t) showPreview(shape(anchor, t));
        return;
      }
      if (dragButton === 2 || dragButton === 1) {
        rig.rotate(-g.dx * 0.006);
        rig.tilt(g.dy * 0.005);
      } else rig.pan(g.dx, g.dy);
      return;
    }
    case 'dragEnd': {
      if (building) {
        building = false;
        if (dragType === 'mouse') {
          commit();
        } else if (preview.length) {
          holdForConfirm();
        }
      } else if (dragButton === 2 || dragButton === 1) rig.snap();
      return;
    }
    case 'pinch': {
      if (streetMode) return rig.look(g.dx, g.dy);
      rig.zoom(1 / g.scale);
      rig.rotate(-g.rotation);
      // In the free camera two fingers moving up or down tilt the view, as in map apps.
      if (rig.mode === 'free') {
        rig.tilt(g.dy * 0.006);
        rig.pan(g.dx, 0);
      } else rig.pan(g.dx, g.dy);
      pinching = true;
      return;
    }
  }
}

let pinching = false;
let orbiting = false;
const gestures = createGestures(onGesture);
attachPointer(
  canvas,
  gestures,
  (x, y) => {
    if (!tool || pending || building || rig.mode === 'street' || hud.modalOpen()) return;
    const t = view.tileAt(x, y, rig.camera);
    if (t) showPreview(shape(t, t));
    else showPreview([]);
  },
  (delta) => {
    if (!hud.modalOpen() && !interiors.active) rig.zoom(delta > 0 ? 1.12 : 0.89);
  },
);
canvas.addEventListener('pointerup', () => {
  if (pinching) {
    pinching = false;
    rig.snap();
  }
});

const keys = createKeys((k) => {
  if (k === 'Escape') {
    if (hud.modalOpen()) hud.closeModal();
    else if (interiors.active) stepOutside();
    else if (rig.mode === 'street') setCamera(leaveStreet());
    else if (selection.men.length) selection.clear();
    else if (endCommand()) return;
    else if (pending || preview.length > 1) clearPreview();
    else setTool(null);
    return;
  }
  if (hud.modalOpen()) return;
  if ((k === 'Enter' || k === 'f') && door && !interiors.active) return stepInside(door);
  if (k === ' ') {
    state.speed = state.speed === 0 ? 1 : 0;
    hud.update(state);
  } else if (k === '+' || k === '=') {
    state.speed = Math.min(3, state.speed + 1) as 0 | 1 | 2 | 3;
    hud.update(state);
  } else if (k === '-') {
    state.speed = Math.max(0, state.speed - 1) as 0 | 1 | 2 | 3;
    hud.update(state);
  } else if (interiors.active) return;
  else if (k === 'c') setCamera(nextCamera(rig.mode));
  else if (rig.mode === 'street') return;
  else if (k === 'g') sendToMark();
  else if (k >= '1' && k <= '9') setTool(tool === TOOL_KEYS[+k - 1] ? null : TOOL_KEYS[+k - 1]);
  else if (k === '0') setTool(tool === 'demolish' ? null : 'demolish');
  else if (rig.mode === 'classic' && (k === 'q' || k === 'e')) {
    rig.rotate(k === 'q' ? 0.8 : -0.8);
    rig.snap();
  }
}, () => home.open);

function heldAxis(neg: string[], pos: string[]): number {
  return (pos.some((k) => keys.held(k)) ? 1 : 0) - (neg.some((k) => keys.held(k)) ? 1 : 0);
}

// ---- boot

function resize(): void {
  view.resize();
  rig.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
});
window.addEventListener('pagehide', () => save());

const saved = sandbox ? null : savedGames();
/** A town of another civilization was chosen on the front page: the page was loaded again to bring its art. */
let arrival: { level: LevelId; intro: boolean } | null = null;
try {
  const raw = sandbox ? null : sessionStorage.getItem(NEXT_KEY);
  sessionStorage.removeItem(NEXT_KEY);
  if (raw) arrival = JSON.parse(raw) as { level: LevelId; intro: boolean };
} catch {
  arrival = null;
}
const arrived = arrival ? loadGame(arrival.level) : null;
if (sandbox) {
  state = createSandbox();
  // ?civ=norse shows the test town in the Norse art (its kinds are still Rome's: roles)
  if (new URLSearchParams(location.search).get('civ') === 'norse') state.civ = 'norse';
  // ?look=<level> draws the land of that level (ground, trees, sky) round the same test town
  const lookId = new URLSearchParams(location.search).get('look');
  const lookLevel = LEVELS.find((l) => l.id === lookId);
  if (lookLevel) view.setLook(lookLevel);
  playing = true;
} else if (arrival && arrived?.ok) {
  state = arrived.state;
  playing = true;
} else {
  // behind the front page stands the town played last, if there is one
  const last = saved?.find((g) => g.result.ok);
  if (last?.result.ok) state = last.result.state;
}
view.setTerrain(state);
// the camera starts on the Valley's land: turn it to the town's, also after the reload for another civilization
rig.reset(openingView(state));
resize();
hud.update(state);
hud.setCamera(rig.mode);
if (!sandbox && !(arrival && arrived?.ok)) showHome(saved);

const activity = createActivityLayer(view.scene);
const chariots = createChariotsView(view.scene);
whenGapShown((tile) => {
  if (rig.mode === 'street') setCamera(leaveStreet());
  rig.centre((tile % MAP_SIZE) + 0.5, Math.floor(tile / MAP_SIZE) + 0.5);
  hud.closeModal();
});
let layer: Awaited<ReturnType<typeof createBuildingLayer>> | null = null;
let walkers: Awaited<ReturnType<typeof createWalkersView>>;
let ships: Awaited<ReturnType<typeof createShipsView>>;
let godsOnMap: Awaited<ReturnType<typeof createGodsView>>;
let troopsOnMap: Awaited<ReturnType<typeof createTroopsView>>;
// Models load once, for the town's civilization; a different civilization needs a reload.
const art = civById(state.civ).art;
interiors.load(art);
try {
  [layer, walkers, ships, godsOnMap, troopsOnMap] = await Promise.all([createBuildingLayer(view.scene, view.occupancy, art, state.civ), createWalkersView(view.scene, art, !!levelById(state.level).raiders?.includes('andalus')), createShipsView(view.scene, art), createGodsView(view.scene, art), createTroopsView(view.scene, art)]);
} catch (err) {
  console.error(err);
  home.hide();
  hud.fatal(S.notices.loadFailed);
  throw err;
}
renderThumbnails(['house3', 'well', 'farm', 'granary', 'market', 'prefecture', 'shrine', 'forum', 'baths', 'clinic', 'school', 'theatre', 'garden', 'amphitheatre', 'library', 'barber', 'temple', 'fountain', 'statue', 'plaza', 'orchard', 'pigfarm', 'fishery', 'fishrack', 'olivegrove', 'vineyard', 'claypit', 'lumberyard', 'mine', 'pottery', 'oilpress', 'winery', 'carpenter', 'smithy', 'warehouse', 'tradepost', 'dock', 'boatshed', 'reservoir', 'circus', 'curia', 'engineer', 'arch', 'tower', 'fort', 'cryptoporticus', 'greattheatre', 'jarlshall'], art).then((t) => hud.setThumbs(t));

if (arrival?.intro && arrived?.ok) hud.showIntro();

const marks = createBattleMarks(view.scene);

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let last = performance.now();
let carry = 0;
let hudClock = 0;
let buildingCount = state.buildings.length;

function frame(now: number): void {
  try {
    tick(now);
  } catch (err) {
    console.error(err);
    save();
    home.hide();
    hud.fatal(S.notices.crashed);
    return;
  }
  requestAnimationFrame(frame);
}

function tick(now: number): void {
  const elapsed = now - last;
  last = now;
  const dt = Math.min(elapsed, 100) / 1000;

  const before = state.status;
  const frozen = home.open || hud.modalOpen();
  const run = ticksFor(frozen ? 0 : elapsed, state.speed, carry);
  carry = run.carryMs;
  for (let i = 0; i < run.ticks; i++) {
    const came = newestRaider(state);
    step(state);
    const speed = alarmSpeed(came, newestRaider(state), state.speed);
    const alarm = speed !== state.speed;
    state.speed = speed;
    for (const n of state.news.splice(0)) hud.toast(noticeText(state, n));
    if (state.tick % TICKS_PER_MONTH === 0) save();
    // the rest of this frame's ticks were meant for the faster speed
    if (alarm) {
      carry = 0;
      hud.update(state);
      break;
    }
  }
  if (state.status !== before && state.status !== 'playing') {
    ended(state.status);
    save();
  }
  if (state.buildings.length !== buildingCount) {
    buildingCount = state.buildings.length;
    if (pending) showPending();
  }

  if (home.open) {
    if (!still) rig.rotate(dt * 0.03);
  } else if (!hud.modalOpen()) {
    const ax = heldAxis(['a', 'ArrowLeft'], ['d', 'ArrowRight']);
    const ay = heldAxis(['s', 'ArrowDown'], ['w', 'ArrowUp']);
    if (interiors.active) {
      interiors.move(ay - hud.stick.y, -ax - hud.stick.x, dt);
      const turn = heldAxis(['e'], ['q']);
      if (turn) interiors.look(-turn * dt * 320, 0);
    } else if (rig.mode === 'street') {
      rig.move(ay - hud.stick.y, -ax - hud.stick.x, dt, state);
      const turn = heldAxis(['e'], ['q']);
      if (turn) rig.look(-turn * dt * 320, 0);
    } else {
      if (ax || ay) rig.pan(-ax * dt * 900, ay * dt * 900);
      if (rig.mode === 'free') {
        const turn = heldAxis(['e'], ['q']) + hud.orbit.x;
        if (turn) rig.rotate(turn * dt * 1.6);
        const lift = heldAxis(['f'], ['r']) + hud.orbit.y;
        if (lift) rig.tilt(lift * dt * 1.1);
      } else if (hud.orbit.x) {
        rig.rotate(hud.orbit.x * dt * 1.6);
        orbiting = true;
      } else if (orbiting) {
        orbiting = false;
        rig.snap();
      }
    }
  }

  if (interiors.active) {
    // The doors close behind the last worker, and a building can burn or be pulled down.
    const within = state.buildings.find((b) => b.id === interiors.buildingId);
    if (!within || enterable(within) !== 'open') stepOutside(within ? S.inside.shut : S.inside.gone);
  }
  if (interiors.active) interiors.render(view.renderer, now / 1000, dt, state.tick + carry / 100);
  else {
    rig.update(dt);
    view.focusShadows(rig.target.x, rig.target.z, rig.radius());
    if (rig.mode === 'classic') view.setFog(900, 1000);
    else if (rig.mode === 'street') view.setFog(18, 110);
    else view.setFog(rig.distance + 50, rig.distance + 190);
    view.update(now / 1000, state, state.tick + carry / 100);
    layer?.sync(state, now / 1000);
    walkers.sync(state, carry / 100);
    ships.sync(state, carry / 100);
    activity.sync(state, carry / 100, now / 1000);
    chariots.sync(state, carry / 100);
    godsOnMap.sync(state, now / 1000);
    troopsOnMap.sync(state, now / 1000);
    selection.prune(state);
    marks.sync(state, selection.men, walkers.spot);
    hud.syncBattle(state, selection.men, keys.inUse());
    hud.setAim(keys.inUse() && aiming());
    view.render(rig.camera);
  }

  hudClock += elapsed;
  if (hudClock > 250) {
    hudClock = 0;
    hud.update(state);
    sound.setCiv(state.civ);
    sound.update(cityMix(state, { x: rig.target.x, z: rig.target.z, radius: rig.radius() }, state.speed === 0 || home.open));
    door = rig.mode === 'street' && !interiors.active ? nearestOpen(state, rig.target.x, rig.target.z) : null;
    hud.setDoor(door ? nameOf(door) : null);
  }
}
requestAnimationFrame(frame);

// Handy for debugging from the console.
(window as unknown as { viriato: unknown }).viriato = {
  get state() {
    return state;
  },
  rig,
  interiors,
  enter: (b: Building) => stepInside(b),
  setTool: (t: Kind | null) => setTool(t),
};

registerOffline();
