import { toastQueue } from './toasts';
import { BattleHandlers, createBattleBar } from './battlebar';
import './hud.css';
import { Tool } from '../input/pointer';
import { SPEED_LABEL } from '../loop';
import { CamMode } from '../render/cameras';
import { CLEAR_COST, clearLand, rebuild, rebuildCost, ruinAt, setPass } from '../sim/build';
import { cropStage } from '../sim/crops';
import { roadNextTo } from '../sim/paths';
import { partnerById } from '../sim/partners';
import { berthOf } from '../sim/sea';
import { CATEGORIES, CategoryId, categoryOf } from './categories';
import { APPEAL_FROM_LEVEL, LEVEL_APPEAL, levelNeeds, houseCapacity, needs } from '../sim/houses';
import { goalLines, levelById, nextLevels } from '../sim/levels';
import { inMenu, menuKey, menuLock, opensAt } from '../sim/availability';
import { SICK_FROM_LEVEL, SICK_WARN, sickNow } from '../sim/sickness';
import { date } from '../sim/step';
import { calendarMonth } from '../sim/seasons';
import { voyageCard } from './voyage';
import { Building, GOODS, GameState, KINDS, Kind, LevelId, MAP_SIZE, LOSE_FUNDS, MAX_HOUSE_LEVEL, PASSIVE, PASS_GROUPS, PassGroup, Soldier, TICKS_PER_MONTH, isWorkKind } from '../sim/types';
import { CART_LOAD, GOODS_LOAD } from '../sim/walkers';
import { enterable } from './enter';
import { Advisor, createAdvisor, monthsToDeadline } from './advisor';
import './treasury';
import './labour';
import { workplaceLines } from './labour';
import './coverage';
import { dedication, godCard } from './gods';
import { workCard } from './works';
import { godOf } from '../sim/gods';
import { noteFor } from './council';
import { CIVS, civById, makesIn, usesIn, type CivId } from '../sim/civs';
import { ORDERS, type Order } from '../sim/troops';
import { hillfortsOf } from '../sim/hillforts';
import { holdsRaces } from '../sim/races';
import { raceCard } from './races';
import { S, needLabel, placeText, textOf, type CivText } from './strings';
import { WorldOptions, worldMap } from './worldmap';
import { wallCard } from './wallcard';
import { isBarrier } from '../sim/walls';
import type { SoundPrefs, VolumeKey } from '../audio/prefs';
import { soundSwitches } from './soundswitches';

export interface HudHandlers extends BattleHandlers {
  onTool(tool: Tool): void;
  onSpeed(speed: 0 | 1 | 2 | 3): void;
  onCamera(): void;
  onLamp(on: boolean): void;
  /** The Sound switches in the menu: the music, and the sounds of the town. */
  soundPrefs: SoundPrefs;
  onMusic(on: boolean): void;
  onCity(on: boolean): void;
  onVolume(key: VolumeKey, v: number): void;
  onExitStreet(): void;
  /** Step inside a building from its info card. */
  onEnter(b: Building): void;
  /** Step inside the building the street walker is standing beside. */
  onDoor(): void;
  onConfirm(): void;
  onCancel(): void;
  /** From a fort's card: choose where its standard stands, or call its cohort home. */
  onStandard(b: Building): void;
  onRecall(b: Building): void;
  /** From a fort's card: how its cohort stands. */
  onOrder(b: Building, order: Order): void;
  onSave(): void;
  onLoad(): void;
  /** Found the town again on the same level. */
  onRestart(): void;
  /** Go back to the front page. */
  onHome(): void;
  onContinue(): void;
  /** Move on to a level the win just opened. */
  onNext(level: LevelId): void;
}

export interface Hud {
  update(s: GameState): void;
  setTool(t: Tool): void;
  setCamera(m: CamMode): void;
  /** The player is inside a building (give its name) or back outside (null). */
  setInside(name: string | null): void;
  /** Street view: offer the door of the building beside the walker, or take the offer away (null). */
  setDoor(name: string | null): void;
  /** Waiting for the tap that plants a standard: show the prompt and a cancel chip (null to hide). */
  setCommand(text: string | null): void;
  /** The bar of soldiers to pick from, while raiders are on the map. */
  syncBattle(s: GameState, picked: readonly Soldier[], keys: boolean): void;
  /** The mark at the middle of the view, where the G key sends the picked men. */
  setAim(on: boolean): void;
  /** Hold a drag for the tick or the cross; `warning` replaces the tally with a sentence the player must answer. */
  setPending(p: { count: number; cost: number; affordable: boolean } | null, warning?: string): void;
  /** Show an error that stops the game, with a reload button. */
  fatal(msg: string): void;
  setThumbs(t: Record<string, string>): void;
  toast(msg: string): void;
  /** Why what the player just did was refused: shown at once, ahead of any news. */
  answer(msg: string): void;
  showInfo(s: GameState, b: Building | null): void;
  /** The card of the road blocker on a tile: who it lets through. */
  showBlock(s: GameState, tile: number): void;
  /** The card of the rubble on a tile: what it was, and the choice to rebuild or clear it. */
  showRuin(s: GameState, tile: number): void;
  /** The card of a wall or gate tile: its strength and condition, and who mends it. */
  showWall(s: GameState, tile: number): void;
  /** `rank` is the player's, after a win. */
  showEnd(status: 'won' | 'lost', rank?: number): void;
  showIntro(): void;
  modalOpen(): boolean;
  closeModal(): void;
  /** Put away every sheet and card, for a town just opened or left. */
  reset(): void;
  /** Virtual stick position in street view, each axis -1..1. */
  stick: { x: number; y: number };
  /** Held on-screen view buttons: x turns the view, y tilts it. Each -1, 0 or 1. */
  orbit: { x: number; y: number };
}


const ICONS: Record<string, string> = {
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#d9a441" stroke="#8a6420" stroke-width="2"/><path d="M12 7v10M9 9.5h4.5a1.8 1.8 0 010 3.6H9.5" fill="none" stroke="#8a6420" stroke-width="1.8" stroke-linecap="round"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3.4" fill="currentColor"/><path d="M2 20c0-4 2.6-6.5 6-6.5s6 2.5 6 6.500z" fill="currentColor"/><circle cx="17" cy="9" r="2.6" fill="currentColor" opacity=".7"/><path d="M15 20c0-2.8-.6-4.6-1.7-5.8 3.8-1.4 8.2.4 8.2 5.800z" fill="currentColor" opacity=".7"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.5" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4.5" height="14" rx="1" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',
  lamp: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 00-3.6 10.800c.7.6 1.100 1.300 1.100 2.200h5c0-.9.400-1.600 1.100-2.200A6 6 0 0012 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.500 19h5M10.500 21.500h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.500-6-2.500-6 2.500z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 3.5V18M15 6v14.500" stroke="currentColor" stroke-width="2"/></svg>',
  scroll: '<svg viewBox="0 0 24 24"><path d="M6 4h11a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 9h7M9 13h7M9 17h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  road: '<svg viewBox="0 0 48 48"><path d="M6 40L20 8h8l14 32z" fill="#b9b09c" stroke="#7f786c" stroke-width="2" stroke-linejoin="round"/><path d="M24 12v6M24 23v6M24 34v5" stroke="#7f786c" stroke-width="2.5" stroke-linecap="round"/></svg>',
  roadblock: '<svg viewBox="0 0 48 48"><path d="M6 40L20 8h8l14 32z" fill="#b9b09c" stroke="#7f786c" stroke-width="2" stroke-linejoin="round"/><path d="M9 20v14M39 20v14" stroke="#6e4a2c" stroke-width="4" stroke-linecap="round"/><rect x="7" y="22" width="34" height="7" rx="1.5" fill="#a3322a" stroke="#6b1f19" stroke-width="1.5"/></svg>',
  clear: '<svg viewBox="0 0 48 48"><path d="M24 6l11 16h-6l8 12H11l8-12h-6z" fill="#5f8b36" stroke="#3f6b2b" stroke-width="2" stroke-linejoin="round"/><rect x="21" y="34" width="6" height="8" fill="#6e4a2c"/><path d="M8 40l32-30" stroke="#a3322a" stroke-width="4" stroke-linecap="round"/></svg>',
  demolish: '<svg viewBox="0 0 48 48"><path d="M10 38l18-18" stroke="#6e4a2c" stroke-width="5" stroke-linecap="round"/><path d="M24 10l14 14-6 6-14-14z" fill="#7f786c" stroke="#4d4840" stroke-width="2" stroke-linejoin="round"/></svg>',
  aqueduct: '<svg viewBox="0 0 48 48"><rect x="4" y="12" width="40" height="7" fill="#b9b09c" stroke="#7f786c" stroke-width="2"/><path d="M8 40V19M24 40V19M40 40V19" stroke="#7f786c" stroke-width="5"/><path d="M10.500 24a5.500 6 0 0111 0M26.500 24a5.500 6 0 0111 0" fill="none" stroke="#7f786c" stroke-width="2.500"/><path d="M6 14.500h36" stroke="#4f8fb8" stroke-width="2.500"/></svg>',
  bridge: '<svg viewBox="0 0 48 48"><path d="M2 36c5-3 9-3 14 0s9 3 14 0 9-3 16 0" fill="none" stroke="#4f8fb8" stroke-width="3" stroke-linecap="round"/><path d="M4 22h40v6H4z" fill="#b9b09c" stroke="#7f786c" stroke-width="2"/><path d="M12 28a12 12 0 0124 0" fill="none" stroke="#7f786c" stroke-width="3"/><path d="M4 22v-5M44 22v-5M4 17h40" stroke="#7f786c" stroke-width="2"/></svg>',
  wall: '<svg viewBox="0 0 48 48"><path d="M4 40V16h6v5h6v-5h6v5h6v-5h6v5h6v-5h4v24z" fill="#b9b09c" stroke="#7f786c" stroke-width="2" stroke-linejoin="round"/><path d="M4 29h40M16 21v8M32 21v8M24 29v11" stroke="#7f786c" stroke-width="1.500"/></svg>',
  gate: '<svg viewBox="0 0 48 48"><path d="M4 42V10h5v4h5v-4h5v6h10v-6h5v4h5v-4h5v32z" fill="#b9b09c" stroke="#7f786c" stroke-width="2" stroke-linejoin="round"/><path d="M17 42V28a7 7 0 0114 0v14z" fill="#6e4a2c" stroke="#4a2f1a" stroke-width="2"/><path d="M24 22v20" stroke="#4a2f1a" stroke-width="1.500"/></svg>',
  exit: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.500l4.5 4.500L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/** Where a dock stands with its ships, in a sentence. */
function dockLine(s: GameState, b: Building): HTMLElement {
  if (!berthOf(s, b)) return el('p', 'warn', S.world.dock.blocked);
  if (!s.routes.some((id) => partnerById(id).sea)) return el('p', 'note', S.world.dock.noRoute);
  const ship = s.ships.find((o) => o.dock === b.id && !o.returning);
  if (!ship) return el('p', 'note', S.world.dock.waiting);
  return el('p', 'fine', (ship.wait ? S.world.dock.atQuay : S.world.dock.coming)(placeText(ship.partner).name));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function icon(name: string, cls = 'icon'): HTMLSpanElement {
  const s = el('span', cls);
  s.innerHTML = ICONS[name];
  s.setAttribute('aria-hidden', 'true');
  return s;
}

function button(cls: string, label: string, onClick: () => void, iconName?: string, text?: string): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  if (iconName) b.append(icon(iconName));
  if (text) b.append(el('span', 'label', text));
  b.addEventListener('click', onClick);
  return b;
}

export function createHud(root: HTMLElement, h: HudHandlers): Hud {
  root.textContent = '';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  let tool: Tool = null;
  let latest: GameState | null = null;
  let infoId = 0;
  let wallTile = -1; // the wall or gate tile whose card is open, -1 for none
  let sheetKind: 'advisor' | 'menu' | 'intro' | 'end' | 'world' | null = null;
  let rank = 0;
  let worldOptions: Omit<WorldOptions, 'state' | 'onChange'> = {};
  let levelShown: string | null = null;
  let civShown: CivId | null = null;
  const civText = (): CivText => textOf(latest?.civ ?? CIVS[0].id);

  // ---- top bar
  const top = el('header', 'topbar');
  const brand = el('div', 'brand');
  const place = el('span');
  brand.append(el('strong', '', S.title), place);
  const stats = el('div', 'stats');
  const funds = el('div', 'stat funds');
  const fundsValue = el('b');
  funds.append(icon('coin'), fundsValue);
  const pop = el('div', 'stat pop');
  const popValue = el('b');
  const popBar = el('i', 'bar');
  const popFill = el('i');
  popBar.append(popFill);
  pop.append(icon('people'), popValue, popBar);
  const when = el('div', 'stat date');
  stats.append(funds, pop, when);

  const actions = el('div', 'actions');
  const speeds = el('div', 'speeds');
  const speedButtons = ([0, 1, 2, 3] as const).map((sp) => {
    const b = button('speed', sp === 0 ? S.pause : `${S.speed} ${SPEED_LABEL[sp]}`, () => h.onSpeed(sp), sp === 0 ? 'pause' : undefined, sp === 0 ? undefined : SPEED_LABEL[sp]);
    speeds.append(b);
    return b;
  });
  const speedCycle = button('speed cycle', S.speed, () => h.onSpeed((((latest?.speed ?? 1) + 1) % 4) as 0 | 1 | 2 | 3));
  const cameraBtn = button('action camera', S.camera.classic, () => h.onCamera(), 'camera', S.cameraShort.classic);
  const advisorBtn = button('action', S.advisor, () => openAdvisor('town'), 'scroll');
  const menuBtn = button('action', S.menu, () => openSheet('menu'), 'menu');
  // a phone's top bar has no room for it: there the world map is opened from the menu
  const worldBtn = button('action world-btn', S.world.title, () => openWorld({}), 'globe');
  const LAMP_KEY = 'viriato.lamp';
  let lampOn = false;
  try {
    lampOn = localStorage.getItem(LAMP_KEY) === '1';
  } catch {
    // no storage: the lamp just starts off
  }
  const lampBtn = button('action lamp', S.lamp, () => setLamp(!lampOn), 'lamp');
  lampBtn.title = S.lamp;
  function setLamp(on: boolean): void {
    lampOn = on;
    lampBtn.classList.toggle('on', on);
    lampBtn.setAttribute('aria-pressed', String(on));
    try {
      localStorage.setItem(LAMP_KEY, on ? '1' : '0');
    } catch {
      // not remembered, still works
    }
    h.onLamp(on);
  }
  queueMicrotask(() => setLamp(lampOn));
  actions.append(speeds, speedCycle, lampBtn, cameraBtn, worldBtn, advisorBtn, menuBtn);
  top.append(brand, stats, actions);

  // ---- build menu
  const build = el('nav', 'build');
  build.setAttribute('aria-label', S.build);
  const toolButtons = new Map<string, HTMLButtonElement>();
  const toolNames = new Map<string, HTMLElement>();
  const toolHelpers = new Map<string, HTMLElement>();
  const thumbs = new Map<string, HTMLImageElement>();
  const groups = new Map<CategoryId, HTMLElement>();
  const openGroup = (id: CategoryId): void => {
    for (const [g, node] of groups) {
      node.classList.toggle('open', g === id);
      node.querySelector('.cat')!.setAttribute('aria-expanded', String(g === id));
    }
  };
  for (const c of CATEGORIES) {
    const group = el('div', 'group');
    const cat = el('button', 'cat', S.categories[c.id]);
    cat.type = 'button';
    cat.addEventListener('click', () => {
      openGroup(c.id);
      if (tool && categoryOf(tool) !== c.id) h.onTool(null);
      group.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'smooth' });
    });
    group.append(cat);
    groups.set(c.id, group);
    build.append(group);
    for (const t of c.tools) {
      const b = el('button', 'tool');
      b.type = 'button';
      const pic = el('span', 'pic');
      if (ICONS[t]) pic.innerHTML = ICONS[t];
      else {
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        thumbs.set(t, img);
        pic.append(img);
      }
      const cost = t === 'clear' ? 2 : t === 'demolish' ? 0 : KINDS[t as Kind].cost;
      const meta = el('span', 'meta');
      const nameEl = el('span', 'name');
      // named for the town's civilization by the first `update`, so no civilization's words are shown first
      toolHelpers.set(t, b);
      toolNames.set(t, nameEl);
      meta.append(nameEl, el('span', 'cost', cost ? String(cost) : '—'));
      b.append(pic, meta);
      b.addEventListener('click', () => h.onTool(tool === t ? null : t));
      toolButtons.set(t, b);
      group.append(b);
    }
  }
  openGroup('homes');
  const hint = el('div', 'hint');
  // the god a shrine or temple is dedicated to is chosen as it is placed
  const dedicate = el('div', 'dedicate-bar');
  function showDedicate(): void {
    dedicate.textContent = '';
    const open = !!latest && (tool === 'shrine' || tool === 'temple');
    dedicate.classList.toggle('open', open);
    if (open) dedicate.append(dedication(latest!, showDedicate));
  }

  // ---- goals beyond the head count, for the levels that have them
  const goalsEl = button('goals', S.goals.heading, () => openAdvisor('town'));
  let goalsShown = '';
  // a note of what Viriato is waiting for, under the goals
  const noteEl = button('ask-note', S.council.request, () => openAdvisor('viriato'));
  const board = el('div', 'board');
  board.append(goalsEl, noteEl);
  let noteShown = '';
  function showNote(s: GameState): void {
    const note = noteFor(s);
    const key = note ? `${note.mood}:${note.text}` : '';
    if (key === noteShown) return;
    noteShown = key;
    noteEl.className = note ? `ask-note open ${note.mood}` : 'ask-note';
    noteEl.textContent = note?.text ?? '';
    noteEl.setAttribute('aria-label', note?.text ?? '');
  }
  function showGoals(s: GameState): void {
    const lines = goalLines(s).slice(1);
    const left = monthsToDeadline(s);
    const key = `${left}|${lines.map((g) => `${g.id}:${Math.floor(g.have)}/${g.need}`).join()}`;
    if (key === goalsShown) return;
    goalsShown = key;
    goalsEl.textContent = '';
    goalsEl.classList.toggle('open', lines.length > 0 || left > 0);
    const add = (cls: string, name: string, value: string, part: number): void => {
      const line = el('span', cls);
      const bar = el('i', 'bar');
      const fill = el('i');
      fill.style.width = `${Math.min(100, part * 100)}%`;
      bar.append(fill);
      line.append(el('span', '', name), el('b', '', value), bar);
      goalsEl.append(line);
    };
    for (const g of lines) add(g.have >= g.need ? 'goal done' : 'goal', S.goals.lineName(g), S.goals.of(g.have, g.need), g.have / g.need);
    if (left) add(left <= 36 ? 'goal late' : 'goal', S.goals.timeName, S.goals.time(left), (left * TICKS_PER_MONTH) / s.deadline);
    goalsEl.setAttribute('aria-label', [...goalsEl.children].map((c) => [...c.children].slice(0, 2).map((x) => x.textContent).join(': ')).join('. '));
  }

  // ---- confirm bar (touch drags)
  const confirm = el('div', 'confirm');
  const confirmText = el('span');
  const ok = button('ok', S.confirm, () => h.onConfirm(), 'check', S.confirm);
  const no = button('no', S.cancel, () => h.onCancel(), 'exit');
  confirm.append(confirmText, ok, no);

  const battle = createBattleBar(h);
  const aim = el('div', 'aim');
  aim.setAttribute('aria-hidden', 'true');

  // ---- info card, toast, sheet
  const info = el('aside', 'info');
  // a building's card is redrawn several times a second: hold it still while it is being pressed
  let pressing = false;
  info.addEventListener('pointerdown', () => (pressing = true));
  window.addEventListener('pointerup', () => (pressing = false));
  window.addEventListener('pointercancel', () => (pressing = false));
  const toastEl = el('div', 'toast');
  toastEl.setAttribute('role', 'status');
  const backdrop = el('div', 'backdrop');
  const sheet = el('section', 'sheet');
  sheet.setAttribute('role', 'dialog');
  backdrop.append(sheet);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && sheetKind !== 'end' ) closeSheet();
  });

  // ---- view buttons: turn and tilt the camera without a mouse
  const orbit = { x: 0, y: 0 };
  const orbitEl = el('div', 'orbit');
  const TURN = '<svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 0111.500-5.400M17 3v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHEVRON = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARROWS: [string, string, number, number][] = [
    ['left', S.view.left, 1, 0],
    ['right', S.view.right, -1, 0],
    ['up', S.view.up, 0, 1],
    ['down', S.view.down, 0, -1],
  ];
  for (const [cls, label, x, y] of ARROWS) {
    const b = el('button', `orb ${cls}`);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = y ? CHEVRON : TURN;
    const release = (): void => {
      if (orbit.x === x) orbit.x = 0;
      if (orbit.y === y) orbit.y = 0;
    };
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      if (x) orbit.x = x;
      if (y) orbit.y = y;
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    orbitEl.append(b);
  }

  // ---- street view controls
  const street = el('div', 'street');
  const exit = button('exit', S.exitStreet, () => h.onExitStreet(), 'exit', S.exitStreet);
  const stickEl = el('div', 'stick');
  const knob = el('i');
  stickEl.append(knob);
  const doorBtn = button('door', S.inside.enter, () => h.onDoor(), undefined, S.inside.enter);
  let doorName: string | null = null;
  street.append(exit, doorBtn);
  if (coarse) street.append(stickEl);
  const stick = { x: 0, y: 0 };
  let stickId = -1;
  const moveStick = (e: PointerEvent): void => {
    const r = stickEl.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    stick.x = x;
    stick.y = y;
    knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
  };
  const endStick = (): void => {
    stickId = -1;
    stick.x = stick.y = 0;
    knob.style.transform = '';
  };
  stickEl.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stickEl.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  stickEl.addEventListener('pointermove', (e) => e.pointerId === stickId && moveStick(e));
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  root.append(aim, top, build, hint, dedicate, confirm, battle.el, board, info, orbitEl, street, toastEl, backdrop);

  // ---- sheets
  function row(label: string, value: string): HTMLElement {
    const r = el('div', 'row');
    r.append(el('span', '', label), el('b', '', value));
    return r;
  }

  let advisor: Advisor | null = null;
  function openAdvisor(tab: string): void {
    advisor = createAdvisor(tab, () => latest && api.update(latest));
    openSheet('advisor');
  }

  function fillAdvisor(): void {
    if (latest && advisor) advisor.fill(latest, sheet.querySelector<HTMLElement>('.body')!);
  }

  function openWorld(o: typeof worldOptions): void {
    worldOptions = o;
    openSheet('world');
  }

  function openSheet(kind: 'advisor' | 'menu' | 'intro' | 'end' | 'world', end?: 'won' | 'lost'): void {
    sheetKind = kind;
    // a building card under a sheet would paint across it: the sheet has the screen
    infoId = 0;
    wallTile = -1;
    info.classList.remove('open');
    sheet.textContent = '';
    sheet.classList.toggle('wide-sheet', kind === 'world');
    const head = el('header');
    const body = el('div', 'body');
    const foot = el('footer');
    const closeBtn = button('primary', S.close, closeSheet, undefined, S.close);
    if (kind === 'world') {
      if (!latest) return;
      head.append(el('h2', '', worldOptions.choose ? S.world.choose : S.world.title));
      body.append(worldMap({ ...worldOptions, state: latest, onChange: () => latest && api.update(latest) }));
      foot.append(closeBtn);
      sheet.append(head, body, foot);
    } else if (kind === 'advisor') {
      head.append(el('h2', '', S.advisor), advisor!.tabs);
      sheet.append(head, body, foot);
      foot.append(closeBtn);
      fillAdvisor();
    } else if (kind === 'menu') {
      head.append(el('h2', '', S.menu));
      const act = (label: string, fn: () => void): HTMLButtonElement => button('wide', label, fn, undefined, label);
      const fresh = act(S.menuItems.restart, () => {
        if (fresh.dataset.armed) {
          closeSheet();
          h.onRestart();
        } else {
          fresh.dataset.armed = '1';
          fresh.querySelector('.label')!.textContent = S.menuItems.yes;
          fresh.classList.add('danger');
          note.textContent = S.menuItems.confirmRestart;
        }
      });
      const note = el('p', 'note');
      body.append(
        act(S.world.title, () => openWorld({})),
        act(S.menuItems.save, () => {
          closeSheet();
          h.onSave();
        }),
        act(S.menuItems.load, () => {
          closeSheet();
          h.onLoad();
        }),
        soundSwitches({ music: (v) => h.onMusic(v), city: (v) => h.onCity(v), volume: (k, v) => h.onVolume(k, v) }, h.soundPrefs),
        act(S.menuItems.help, () => openSheet('intro')),
        fresh,
        note,
        act(S.menuItems.home, () => {
          closeSheet();
          h.onHome();
        }),
      );
      foot.append(closeBtn);
      sheet.append(head, body, foot);
    } else if (kind === 'intro') {
      const level = civText().levels[latest?.level ?? 'valley'];
      head.append(el('h2', '', level.heading));
      const list = el('ol');
      for (const s of level.steps) list.append(el('li', '', s));
      if (level.history) body.append(el('p', 'history', level.history));
      const aims = levelById(latest?.level ?? 'valley');
      const goal = `${S.home.aim(aims.goal, aims.limit)} ${S.goals.always}`;
      body.append(list, el('p', 'goal', goal), el('p', 'note', coarse ? S.intro.controlsTouch : S.intro.controlsMouse));
      foot.append(button('primary', S.intro.start, closeSheet, undefined, S.intro.start));
      sheet.append(head, body, foot);
    } else {
      const won = end === 'won';
      const level = civText().levels[latest?.level ?? 'valley'];
      sheet.classList.toggle('lost', !won);
      // a town is lost to debt, or to the clock
      const late = !won && !!latest && latest.funds >= LOSE_FUNDS;
      head.append(el('h2', '', won ? level.wonTitle : late ? S.end.late : S.end.lost));
      body.append(el('p', '', won ? level.wonText : late ? S.end.lateText : typeof S.end.lostText === 'function' ? S.end.lostText(civText()) : S.end.lostText));
      if (won) {
        const next = latest ? nextLevels(latest.level) : [];
        body.append(el('p', 'goal', next.length ? S.end.promoted(civText().ranks[rank]) : `${S.end.promoted(civText().ranks[rank])} ${S.end.complete}`));
        if (next.length === 1) {
          const label = S.end.next(next[0].step);
          foot.append(
            button('primary', label, () => {
              closeSheet();
              h.onNext(next[0].id);
            }, undefined, label),
          );
        } else if (next.length) {
          const label = S.end.choose(next[0].step);
          foot.append(
            button('primary', label, () => {
              // the choice is made on the world map; the town stays won while the player looks
              h.onContinue();
              openWorld({
                choose: next.map((l) => l.id),
                onChoose: (id) => {
                  closeSheet();
                  h.onNext(id);
                },
              });
            }, undefined, label),
          );
        }
        foot.append(
          button(next.length ? 'wide' : 'primary', S.end.keepPlaying, () => {
            closeSheet();
            h.onContinue();
          }, undefined, S.end.keepPlaying),
        );
      }
      if (!won)
        foot.append(
          button('primary', S.end.again, () => {
            closeSheet();
            h.onRestart();
          }, undefined, S.end.again),
        );
      foot.append(
        button('wide', S.end.home, () => {
          closeSheet();
          h.onHome();
        }, undefined, S.end.home),
      );
      sheet.append(head, body, foot);
    }
    backdrop.classList.add('open');
  }

  function closeSheet(): void {
    sheetKind = null;
    sheet.classList.remove('lost');
    backdrop.classList.remove('open');
  }

  // ---- ruin card
  function fillRuin(s: GameState, tile: number): void {
    info.textContent = '';
    const ruin = ruinAt(s, tile);
    const head = el('header');
    const name = ruin ? (ruin.kind === 'house' ? textOf(s.civ).houseLevels[1] : textOf(s.civ).tools[ruin.kind]) : '';
    head.append(el('h3', '', ruin ? S.info.ruinsOf(name) : S.info.ruins), button('x', S.close, () => api.showInfo(s, null), 'exit'));
    info.append(head);
    const act = (label: string, cost: number, cls: string, run: () => void): HTMLButtonElement => {
      const bt = button(cls, label, () => {
        run();
        api.showInfo(s, null);
      }, undefined, `${label} · ${cost}`);
      bt.disabled = s.funds < cost;
      return bt;
    };
    const tiles: number[] = [];
    if (ruin) {
      const month = Math.floor(ruin.tick / TICKS_PER_MONTH);
      info.append(row(S.info.ruinCause[ruin.cause], `${S.months[calendarMonth(s.civ, ruin.tick)]}, ${S.year} ${Math.floor(month / 12) + 1}`));
      const size = KINDS[ruin.kind].size;
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) if (s.rubble.includes((ruin.y + dy) * MAP_SIZE + ruin.x + dx)) tiles.push((ruin.y + dy) * MAP_SIZE + ruin.x + dx);
    } else {
      info.append(el('p', 'note', S.info.ruinUnknown));
      tiles.push(tile);
    }
    const acts = el('div', 'switch-all');
    if (ruin) acts.append(act(S.info.rebuild, rebuildCost(s, ruin), 'primary', () => rebuild(s, ruin)));
    acts.append(act(S.info.clearRuin, tiles.length * CLEAR_COST, 'plain', () => tiles.forEach((i) => clearLand(s, i % MAP_SIZE, Math.floor(i / MAP_SIZE)))));
    info.append(acts);
  }

  // ---- wall and gate card
  function fillWall(s: GameState, tile: number): void {
    info.textContent = '';
    const c = wallCard(s, tile);
    const head = el('header');
    head.append(el('h3', '', c.title), button('x', S.close, () => api.showInfo(s, null), 'exit'));
    info.append(head);
    const strength = row(S.info.wallStrength, c.strength);
    if (c.red) strength.classList.add('danger');
    info.append(strength, row(S.info.wallStage, c.stage));
    if (c.attack) info.append(el('p', 'warn', c.attack));
    info.append(el('p', 'note', c.remedy));
  }

  // ---- road blocker card
  function fillBlock(s: GameState, tile: number): void {
    info.textContent = '';
    const head = el('header');
    head.append(el('h3', '', textOf(s.civ).tools.roadblock), button('x', S.close, () => api.showInfo(s, null), 'exit'));
    info.append(head, el('p', 'note', S.info.blockHelp));
    const allowed = s.passes[tile] ?? [];
    const groups = Object.keys(PASS_GROUPS) as PassGroup[];
    // on a click, not on the press, so that a finger scrolling the card does not flip a switch
    const press = (bt: HTMLButtonElement, act: () => void): void => {
      bt.type = 'button';
      bt.addEventListener('click', () => {
        const at = info.scrollTop;
        act();
        fillBlock(s, tile);
        info.scrollTop = at;
      });
    };
    const list = el('div', 'switches');
    for (const g of groups) {
      const on = allowed.includes(g);
      const bt = el('button', 'switch');
      bt.setAttribute('role', 'switch');
      bt.setAttribute('aria-checked', String(on));
      bt.append(el('span', 'what', S.info.passGroups[g]), el('span', 'state', on ? S.info.passes : S.info.stopped), el('i', 'track'));
      press(bt, () => setPass(s, tile, g, !on));
      list.append(bt);
    }
    info.append(list);
    const all = el('div', 'switch-all');
    for (const [label, on] of [[S.info.allPass, true], [S.info.nonePass, false]] as const) {
      const bt = el('button', 'plain');
      bt.textContent = label;
      press(bt, () => groups.forEach((g) => setPass(s, tile, g, on)));
      all.append(bt);
    }
    info.append(all);
  }

  // ---- info card
  function fillInfo(s: GameState, b: Building): void {
    info.textContent = '';
    const head = el('header');
    const title = b.kind === 'house' ? textOf(s.civ).houseLevels[b.level] : textOf(s.civ).tools[b.kind];
    head.append(el('h3', '', title), button('x', S.close, () => api.showInfo(s, null), 'exit'));
    info.append(head);
    if (b.kind === 'house') {
      info.append(row(S.info.residents, `${b.pop} / ${houseCapacity(b)}`));
      const n = needs(s, b);
      const chips = el('div', 'chips');
      const chip = (label: string, met: boolean): void => {
        chips.append(el('span', met ? 'chip ok' : 'chip', label));
      };
      // Show what the house has to keep now, plus what the next level asks for.
      const upTo = Math.min(MAX_HOUSE_LEVEL, Math.max(b.level, 1) + 1);
      for (let l = 1; l <= upTo; l++) for (const k of levelNeeds(s.civ, l)) chip(needLabel(s.civ, k), n[k]);
      // surroundings count from the level that first asks for them, and a house beside rough works can fall short even of nothing
      const looks = upTo >= APPEAL_FROM_LEVEL && b.level >= 1;
      const plain = looks && n.appeal < LEVEL_APPEAL[upTo];
      // a house already below what it needs to hold its own level is about to fall; the chip shows only when it asks for something or falls short
      const falling = b.level >= APPEAL_FROM_LEVEL && n.appeal < LEVEL_APPEAL[b.level];
      if (looks && (LEVEL_APPEAL[upTo] > 0 || plain)) chip(`${S.info.appeal} ${n.appeal} / ${LEVEL_APPEAL[upTo]}`, !plain);
      info.append(chips);
      // the warn line carries the advice for surroundings, so the wants list names only goods unless nothing else is left to name
      const wants = b.level < MAX_HOUSE_LEVEL ? levelNeeds(s.civ, upTo).map((k) => needLabel(s.civ, k).toLowerCase()) : [];
      if (b.level < MAX_HOUSE_LEVEL && plain && !wants.length) wants.push(S.info.finer);
      const next = wants.join(', ');
      info.append(el('p', 'note', b.level >= MAX_HOUSE_LEVEL ? S.info.top : b.level === 0 ? textOf(s.civ).help.house : `${S.info.wantsNext}: ${next}.`));
      if (falling) info.append(el('p', 'warn', S.info.fallsBack));
      else if (plain && b.level < MAX_HOUSE_LEVEL) info.append(el('p', 'warn', S.info.plain));
    } else {
      info.append(el('p', 'note', textOf(s.civ).help[b.kind]));
      const def = KINDS[b.kind];
      if (roadNextTo(s, b) === null && !PASSIVE.includes(b.kind)) info.append(el('p', 'warn', S.info.noRoad));
      else if (def.workers && s.idled.some((g) => g === makesIn(s.civ, b.kind))) info.append(el('p', 'warn', S.info.stoodDown));
      else if (def.workers && !(b.build && !b.build.started)) {
        const made = makesIn(s.civ, b.kind);
        if (b.stalled && made) info.append(el('p', 'warn', made === 'food' ? (b.noStore ? S.info.stalledNoGranary : S.info.stalledGranary) : b.noStore ? S.info.stalledNoWarehouse : S.info.stalledStores));
        const full = b.workers >= def.workers;
        info.append(el('p', full ? 'fine' : 'warn', full ? S.info.staffed : b.workers > 0 ? S.info.shortStaffed : S.info.unstaffed));
      }
      if (def.workers && !(b.build && !b.build.started)) info.append(row(S.info.crew, `${b.workers} / ${def.workers}`));
      info.append(...workplaceLines(s, b, () => fillInfo(s, b)));
      const made = makesIn(s.civ, b.kind);
      if (made) info.append(row(made === 'food' ? S.info.growth : `${S.info.ready}: ${textOf(s.civ).goods[made]}`, `${Math.round((b.food / (made === 'food' ? CART_LOAD : GOODS_LOAD)) * 100)}%`));
      const crop = cropStage(b, s.civ);
      if (crop !== null) info.append(row(S.info.crop, S.info.cropStage[crop]));
      const input = usesIn(s.civ, b.kind);
      if (input) info.append(row(`${S.info.material}: ${textOf(s.civ).goods[input]}`, String(Math.floor(b.goods[input] ?? 0))));
      if (b.kind === 'granary' || b.kind === 'market') info.append(row(S.info.stock, String(Math.round(b.food))));
      if (b.kind === 'warehouse' || b.kind === 'market' || b.kind === 'tradepost' || b.kind === 'dock') {
        const held = GOODS.filter((g) => (b.goods[g] ?? 0) >= 1);
        if (held.length) {
          const line = row(S.info.stored, held.map((g) => `${textOf(s.civ).goods[g]} ${Math.floor(b.goods[g]!)}`).join(', '));
          if (held.length > 2) line.classList.add('stacked');
          info.append(line);
        } else if (b.kind !== 'market') info.append(row(S.info.stored, S.info.empty));
      }
      if (b.kind === 'fort') {
        info.append(row(S.info.arms, String(Math.floor(b.goods.arms ?? 0))));
        const troop = s.troops.find((t) => t.fort === b.id);
        if (troop) {
          const n = (k: 'home' | 'out' | 'wounded' | 'away'): number => troop.men.filter((m) => m.state === k).length;
          info.append(row(S.troops.cohort, S.troops.count(n('home'), n('out'), n('wounded'), n('away'))));
          const campaign = s.campaigns.find((c) => c.fort === b.id);
          if (campaign) info.append(el('p', 'note', S.hillforts.marching(S.hillforts.names[campaign.to].name, Math.max(1, Math.ceil((campaign.back - s.tick) / TICKS_PER_MONTH)))));
          const orders = el('div', 'orders');
          orders.append(button('primary', S.troops.setStandard, () => h.onStandard(b), undefined, troop.standard === null ? S.troops.setStandard : S.troops.moveStandard));
          if (troop.standard !== null) orders.append(button('primary', S.troops.recall, () => h.onRecall(b), undefined, S.troops.recall));
          info.append(orders);
          const t = textOf(s.civ);
          const chosen = troop.order ?? 'line';
          const stances = el('div', 'orders stances');
          stances.setAttribute('role', 'group');
          stances.setAttribute('aria-label', S.troops.orderLabel);
          for (const o of ORDERS) {
            const choose = button('', t.orders[o], () => h.onOrder(b, o), undefined, t.orders[o]);
            choose.setAttribute('aria-pressed', String(o === chosen));
            stances.append(choose);
          }
          info.append(stances, el('p', 'note', S.troops.about[chosen]));
          if (hillfortsOf(s).length) info.append(button('primary enter', S.hillforts.title, () => openWorld({ hillforts: true }), undefined, S.hillforts.title));
        }
      }
      if (b.kind === 'circus' && holdsRaces(s)) info.append(...raceCard(s, () => fillInfo(s, b)));
      if (isWorkKind(b.kind)) info.append(...workCard(s, b, () => fillInfo(s, b)));
      if (b.kind === 'boatshed') info.append(...voyageCard(s, b, () => fillInfo(s, b)));
      if (b.kind === 'reservoir') info.append(el('p', b.water > 0 ? 'fine' : 'warn', b.water > 0 ? S.info.full : S.info.dry));
      if (b.kind === 'fountain' || (b.kind === 'baths' && civById(s.civ).pipedBaths)) info.append(el('p', b.water > 0 ? 'fine' : 'warn', b.water > 0 ? S.info.piped : S.info.noPipe));
      if (b.kind === 'tradepost') info.append(el('p', 'note', S.world.onCard(s.routes.filter((id) => !partnerById(id).sea).length)));
      if (b.kind === 'dock') info.append(dockLine(s, b));
      if (b.kind === 'tradepost' || b.kind === 'dock') info.append(button('primary enter', S.world.fromCard, () => openWorld({}), undefined, S.world.fromCard));
      if (b.kind === 'shrine' || b.kind === 'temple') info.append(...godCard(s, godOf(b), () => openAdvisor('gods')));
    }
    if (b.burn > 0) info.append(el('p', 'warn', S.info.burning(textOf(s.civ))));
    // a work still going up neither burns nor wears
    if (!PASSIVE.includes(b.kind) && !b.build && !(b.kind === 'house' && b.level === 0)) {
      const risk = (label: string, v: number): HTMLElement => {
        const r = row(label, `${Math.round(v)}%`);
        if (v >= 70) r.classList.add('danger');
        return r;
      };
      info.append(risk(S.info.fire, b.fire), el('p', 'note', S.availability.remedy.fire(textOf(s.civ))));
      info.append(risk(S.info.wear, b.wear), el('p', 'note', S.availability.remedy.wear(textOf(s.civ))));
      if (b.wear >= 70) info.append(el('p', 'warn', S.info.wearHigh(textOf(s.civ))));
      if (b.fire >= 70 && !(b.burn > 0)) info.append(el('p', 'warn', S.info.fireHigh(textOf(s.civ))));
      if (b.kind === 'house' && b.level >= SICK_FROM_LEVEL) {
        info.append(risk(S.info.sickness, b.sick?.risk ?? 0), el('p', 'note', S.availability.remedy.sickness(textOf(s.civ))));
        if (sickNow(s, b)) info.append(el('p', 'warn', S.info.sickNow(Math.max(1, Math.ceil((b.sick!.until - s.tick) / TICKS_PER_MONTH)))));
        else if ((b.sick?.risk ?? 0) >= SICK_WARN) info.append(el('p', 'warn', S.info.sickHigh(textOf(s.civ))));
      }
    }
    const way = enterable(b);
    if (way === 'open') {
      info.append(button('primary enter', S.inside.enter, () => h.onEnter(b), undefined, S.inside.enter));
    } else if (way === 'closed' && !(b.kind === 'house' && b.level === 0) && !(b.build && !b.build.started)) info.append(el('p', 'note closed', b.kind === 'house' ? S.inside.empty : S.inside.closed));
  }

  /** A locked button is dimmed and says in its cost slot when it opens; its title says why. */
  function showLock(s: GameState, kind: Kind, btn: HTMLButtonElement): void {
    const lock = menuLock(s, kind);
    btn.classList.toggle('locked', !!lock);
    btn.setAttribute('aria-disabled', lock ? 'true' : 'false');
    const note = btn.querySelector('.cost')!;
    const when = lock === 'later' ? opensAt(s, kind) : null;
    const A = S.availability.opensAt;
    // an arch is always earned by a victory, whatever else it waits for
    const earnedOnly = kind === 'arch' && lock !== null;
    note.textContent = earnedOnly ? A.earned
      : when ? (when.people !== undefined && when.built ? A.peopleBuilt(when.people, textOf(s.civ).tools[when.built])
        : when.people !== undefined ? A.people(when.people)
        : when.built ? A.built(textOf(s.civ).tools[when.built])
        : A.month(when.month ?? 0))
      : String(KINDS[kind].cost || '—');
    if (lock) btn.title = earnedOnly ? S.errors.earned : S.errors[lock];
    else btn.title = textOf(s.civ).help[kind] ?? '';
  }

  let toastTimer = 0;
  const toasts = toastQueue();
  // lines that arrive together wait their turn; each stays long enough to read
  function showToast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('open');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      const next = toasts.next();
      if (next === null) toastEl.classList.remove('open');
      else showToast(next);
    }, toasts.hold(msg));
  }
  const api: Hud = {
    stick,
    orbit,
    update(s) {
      latest = s;
      place.textContent = S.levelTitle(levelById(s.level).step, textOf(s.civ).levels[s.level].name);
      funds.title = textOf(s.civ).currency;
      funds.setAttribute('aria-label', `${textOf(s.civ).currency}: ${Math.floor(s.funds)}`);
      if (civShown !== s.civ) {
        civShown = s.civ;
        for (const [t, node] of toolNames) node.textContent = textOf(s.civ).tools[t as keyof CivText['tools']];
        for (const [t, node] of toolHelpers) node.title = textOf(s.civ).help[t as keyof CivText['help']];
      }
      const shown = menuKey(s);
      if (levelShown !== shown) {
        levelShown = shown;
        for (const c of CATEGORIES) {
          let any = false;
          for (const t of c.tools) {
            const here = t === 'clear' || t === 'demolish' || inMenu(s, t);
            const btn = toolButtons.get(t)!;
            btn.hidden = !here;
            any ||= here;
            if (t !== 'clear' && t !== 'demolish') showLock(s, t as Kind, btn);
          }
          groups.get(c.id)!.hidden = !any;
        }
      }
      fundsValue.textContent = String(Math.floor(s.funds));
      funds.classList.toggle('debt', s.funds < 0);
      const people = goalLines(s)[0];
      popValue.textContent = `${people.have} / ${people.need}`;
      popFill.style.width = `${Math.min(100, (people.have / people.need) * 100)}%`;
      pop.title = `${S.population}. ${S.goal}: ${people.need}`;
      showGoals(s);
      showNote(s);
      const d = date(s);
      when.textContent = `${S.months[calendarMonth(s.civ, s.tick)]} · ${S.year} ${d.year + 1}`;
      speedButtons.forEach((b, i) => b.classList.toggle('on', s.speed === i));
      speedCycle.textContent = s.speed === 0 ? 'Ⅱ' : SPEED_LABEL[s.speed];
      speedCycle.classList.toggle('on', s.speed === 0);
      for (const [t, b] of toolButtons) {
        const cost = t === 'clear' ? 2 : t === 'demolish' ? 0 : KINDS[t as Kind].cost;
        b.classList.toggle('poor', s.funds < cost);
      }
      if (sheetKind === 'advisor') fillAdvisor();
      if (wallTile >= 0 && !pressing) {
        if (isBarrier(s, wallTile)) {
          const at = info.scrollTop;
          fillWall(s, wallTile);
          info.scrollTop = at;
        } else api.showInfo(s, null);
      }
      if (infoId && !pressing) {
        const b = s.buildings.find((x) => x.id === infoId);
        if (b) fillInfo(s, b);
        else api.showInfo(s, null);
      }
    },
    setTool(t) {
      tool = t;
      for (const [name, b] of toolButtons) b.classList.toggle('on', name === t);
      hint.textContent = t ? civText().help[t] : '';
      hint.classList.toggle('open', !!t);
      showDedicate();
      if (t) openGroup(categoryOf(t));
      if (t) toolButtons.get(t)!.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    },
    setCamera(m) {
      root.classList.toggle('street-mode', m === 'street');
      root.classList.toggle('classic-mode', m === 'classic');
      cameraBtn.title = S.camera[m];
      cameraBtn.setAttribute('aria-label', S.camera[m]);
      cameraBtn.querySelector('.label')!.textContent = S.cameraShort[m];
      if (m !== 'street') endStick();
    },
    setInside(name) {
      root.classList.toggle('inside-mode', name !== null);
      const label = name === null ? S.exitStreet : S.inside.leave;
      exit.title = label;
      exit.setAttribute('aria-label', label);
      exit.querySelector('.label')!.textContent = label;
      endStick();
    },
    setDoor(name) {
      if (name === doorName) return;
      doorName = name;
      doorBtn.classList.toggle('open', name !== null);
      if (name === null) return;
      const label = `${S.inside.enterThe} ${name}`;
      doorBtn.title = label;
      doorBtn.setAttribute('aria-label', label);
      doorBtn.querySelector('.label')!.textContent = label;
    },
    setAim(on) {
      aim.classList.toggle('open', on);
    },
    syncBattle(s, picked, keys) {
      // the card, the tool's help and the confirm bar all stand where it would
      battle.sync(s, picked, [info, hint, confirm].some((e) => e.classList.contains('open')), keys);
    },
    setCommand(text) {
      hint.classList.toggle('hushed', text !== null);
      confirm.classList.toggle('open', text !== null);
      confirm.classList.toggle('command', text !== null);
      if (text !== null) {
        confirm.classList.remove('short');
        confirmText.textContent = text;
      }
    },
    setPending(p, warning) {
      confirm.classList.remove('command');
      confirm.classList.toggle('open', !!p);
      confirm.classList.toggle('warning', !!p && !!warning);
      // the bar stands where the tool's help would show through it
      hint.classList.toggle('hushed', !!p);
      // pulling down is not building: its own word, in a warning colour
      const demolishing = !!p && tool === 'demolish';
      confirm.classList.toggle('demolish', demolishing);
      const word = demolishing ? S.confirmDemolish : S.confirm;
      ok.setAttribute('aria-label', word);
      ok.title = word;
      ok.querySelector('.label')!.textContent = word;
      if (p) {
        confirmText.textContent = warning ?? (p.cost ? `${p.count} × · ${p.cost}` : `${p.count} ×`);
        ok.disabled = p.count === 0 || !p.affordable;
        confirm.classList.toggle('short', !p.affordable);
      }
    },
    setThumbs(t) {
      for (const [name, img] of thumbs) {
        const src = t[name === 'house' ? 'house3' : name];
        if (src) img.src = src;
      }
    },
    answer(msg) {
      showToast(toasts.jump(msg));
    },
    toast(msg) {
      const now = toasts.push(msg);
      if (now !== null) showToast(now);
    },
    showWall(s, tile) {
      infoId = 0;
      wallTile = tile;
      info.classList.add('open');
      fillWall(s, tile);
    },
    showRuin(s, tile) {
      infoId = 0;
      wallTile = -1;
      info.classList.add('open');
      fillRuin(s, tile);
    },
    showBlock(s, tile) {
      infoId = 0;
      wallTile = -1;
      info.classList.add('open');
      fillBlock(s, tile);
    },
    showInfo(s, b) {
      infoId = b ? b.id : 0;
      wallTile = -1;
      info.classList.toggle('open', !!b);
      if (b) fillInfo(s, b);
    },
    fatal(msg) {
      sheetKind = 'end';
      sheet.textContent = '';
      const body = el('div', 'body');
      body.append(el('p', '', msg));
      const foot = el('footer');
      foot.append(button('primary', S.notices.reload, () => location.reload(), undefined, S.notices.reload));
      sheet.append(body, foot);
      backdrop.classList.add('open');
    },
    showEnd(status, r = 0) {
      rank = r;
      openSheet('end', status);
    },
    showIntro() {
      openSheet('intro');
    },
    modalOpen: () => sheetKind !== null,
    closeModal() {
      if (sheetKind && sheetKind !== 'end') {
        const wasAdvisor = sheetKind === 'advisor';
        closeSheet();
        // the button that opened the advisor is where focus belongs again
        if (wasAdvisor) advisorBtn.focus({ preventScroll: true });
      }
    },
    reset() {
      closeSheet();
      infoId = 0;
      wallTile = -1;
      info.classList.remove('open');
      toasts.clear();
      window.clearTimeout(toastTimer);
      toastEl.classList.remove('open');
    },
  };
  return api;
}
