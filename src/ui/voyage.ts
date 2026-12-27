import { BERTHS, SHIP_MONTHS, routeClosed, shipNeeds, wantsShip } from '../sim/fleet';
import { PartnerId, partnerById } from '../sim/partners';
import { Building, GameState, Good, TICKS_PER_MONTH } from '../sim/types';
import { levelOf } from '../sim/levels';
import { CREW, RAID_CLOSE_MONTHS, armsCarried, canSail, destinationsOf, nextLand, expected, sail, tradeCargo, voyageMonths, voyageRisk, wardCut } from '../sim/voyages';
import { nextSpring, sailing } from '../sim/seasons';
import { placeText, S, textOf } from './strings';

const T = S.voyage;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

type Aim = 'trade' | 'raid' | 'explore';
/** What the player has chosen on each shed's card. The card is redrawn as the game runs, so the choice is kept here. */
const choice = new Map<number, { aim: Aim; to?: PartnerId }>();

const monthsTo = (s: GameState, tick: number): number => Math.max(1, Math.ceil((tick - s.tick) / TICKS_PER_MONTH));

/** What the boat shed's card shows: the ships and the next one's progress, the ships at sea, and the form that sends one out. */
export function voyageCard(s: GameState, b: Building, refresh: () => void): HTMLElement[] {
  const t = textOf(s.civ);
  const out: HTMLElement[] = [];
  const ships = b.fleet?.ships ?? 0;
  const away = s.voyages.filter((v) => v.shed === b.id && v.phase !== 'landing');

  const head = el('div', 'row');
  head.append(el('span', '', T.ships), el('b', '', T.atBerth(ships, BERTHS)));
  const sea = el('div', 'row');
  sea.append(el('span', '', T.abroad), el('b', '', T.atSea(away.length)));
  out.push(head, sea);
  out.push(el('p', sailing(s.tick) ? 'note' : 'warn', sailing(s.tick) ? '' : T.hauled));
  if (sailing(s.tick)) out.pop();

  // the ship on the stocks
  if (wantsShip(s, b)) {
    const needs = shipNeeds(b);
    const short = needs.filter((x) => x.have < x.need);
    const percent = short.length ? 0 : Math.min(100, Math.round(((b.fleet?.worked ?? 0) / (SHIP_MONTHS * TICKS_PER_MONTH)) * 100));
    const time = el('div', 'row');
    time.append(el('span', '', T.progress), el('b', '', S.works.percent(percent)));
    const bar = el('div', 'meter');
    const fill = el('i');
    fill.style.width = S.works.percent(percent);
    bar.append(fill);
    out.push(el('h4', '', T.building), time, bar);
    for (const x of needs) {
      const r = el('div', x.have < x.need ? 'row danger' : 'row');
      r.append(el('span', '', t.goods[x.good]), el('b', '', S.works.ratio(Math.floor(x.have), x.need)));
      out.push(r);
    }
    if (short.length) out.push(el('p', 'warn', T.short(short.map((x) => ({ good: x.good as Good, n: Math.ceil(x.need - x.have) })), t.goods)));
    else out.push(el('p', 'note', T.allIn));
    if (!b.staffed) out.push(el('p', 'warn', T.noCrew));
  } else out.push(el('p', 'note', T.full));

  // the ships at sea
  for (const v of away) {
    const left = monthsTo(s, v.back);
    // a land still unfound is not named
    if (v.aim === 'explore') out.push(el('p', 'note', left <= 1 ? T.seekingSoon : T.seeking(left)));
    else out.push(el('p', 'note', left <= 1 ? T.homeSoon(placeText(v.partner).name, v.aim) : T.backIn(placeText(v.partner).name, v.aim, left)));
  }

  // the form
  const west = levelOf(s).west !== undefined;
  const known = destinationsOf(s);
  out.push(el('h4', '', T.send));
  if (!known.length && !west) {
    out.push(el('p', 'note', T.none));
    return out;
  }
  const kept = choice.get(b.id);
  // a choice to explore, made where there were lands to seek, means nothing where there are none
  const pick = kept && (west || kept.aim !== 'explore') ? kept : { aim: 'trade' as Aim };
  const seek = nextLand(s);
  // found lands are not raided, and an explorer goes only to the one land there is to seek
  const places: PartnerId[] = pick.aim === 'explore' ? (seek ? [seek] : []) : pick.aim === 'raid' ? known.filter((id) => !partnerById(id).unfound) : known;
  const to = pick.to && places.includes(pick.to) ? pick.to : places[0];
  const choose = (patch: { aim?: Aim; to?: PartnerId }): void => {
    choice.set(b.id, { aim: patch.aim ?? pick.aim, to: patch.to ?? to });
    refresh();
  };
  const aims = el('div', 'orders');
  for (const aim of west ? (['trade', 'raid', 'explore'] as const) : (['trade', 'raid'] as const)) {
    const bt = el('button', 'plain', T[aim]);
    bt.type = 'button';
    bt.setAttribute('aria-pressed', String(pick.aim === aim));
    bt.setAttribute('aria-label', `${T.aimLabel}: ${T[aim]}`);
    bt.addEventListener('click', () => choose({ aim }));
    aims.append(bt);
  }
  out.push(aims);
  if (to === undefined) {
    out.push(el('p', 'note', pick.aim === 'explore' ? T.nothingLeft : T.none));
    return out;
  }

  const list = el('div', 'dests');
  for (const id of places) {
    const name = pick.aim === 'explore' ? '' : placeText(id).name;
    const shut = pick.aim !== 'explore' && routeClosed(s, id);
    const noRoute = pick.aim === 'trade' && !s.routes.includes(id);
    const label = pick.aim === 'explore' ? T.unknown(voyageMonths(id), voyageRisk(s, pick.aim, id)) : shut ? T.closedTill(name, monthsTo(s, s.closed[id] ?? 0)) : noRoute ? T.notOpen(name) : T.place(name, voyageMonths(id), voyageRisk(s, pick.aim, id));
    const bt = el('button', 'dest plain', label);
    bt.type = 'button';
    bt.setAttribute('aria-pressed', String(id === to));
    bt.classList.toggle('on', id === to);
    bt.addEventListener('click', () => choose({ to: id }));
    list.append(bt);
  }
  out.push(list);

  // what the chosen voyage will cost and bring, before it sails
  const aim = pick.aim;
  const risk = voyageRisk(s, aim, to);
  const gone = voyageMonths(to);
  const back = s.tick + gone * TICKS_PER_MONTH;
  const spring = !sailing(back);
  out.push(el('p', 'note', T.crew(CREW[aim])));
  out.push(el('p', 'note', T.away(spring ? monthsTo(s, nextSpring(back)) : gone, spring)));
  out.push(el('p', risk >= 0.3 ? 'warn' : 'note', T.risk(risk)));
  const cut = wardCut(s, aim, to);
  if (cut > 0) out.push(el('p', 'note', T.ward(t.gods.names.nabia, Math.max(1, Math.round(cut * 100)))));
  out.push(el('p', 'note', T.arms(armsCarried(s))));
  const want = expected(s, aim, to);
  const names = (gs: Good[]): string => gs.map((g) => t.goods[g].toLowerCase()).join(', ');
  if (aim === 'explore') out.push(el('p', 'note', T.exploreNote));
  else if (aim === 'trade') {
    out.push(el('p', 'note', T.sells(t, Math.round(want.silver), names(Object.keys(tradeCargo(s, to)) as Good[]))));
    if (want.goods.length) out.push(el('p', 'note', T.buys(names(want.goods))));
  } else {
    out.push(el('p', 'note', T.spoils(t, Math.round(want.silver), names(want.goods))));
    out.push(el('p', 'warn', T.raidNote(RAID_CLOSE_MONTHS)));
    // the remedy is named whether or not the town has built it yet
    const k = t.tools;
    out.push(el('p', s.feud + 1 >= 3 ? 'warn' : 'note', `${T.feudAfter(s.feud + 1)} ${T.remedy(k.tower, k.wall, k.fort)}`));
  }
  if (s.feud > 0 && aim !== 'raid') out.push(el('p', s.feud >= 3 ? 'warn' : 'note', `${T.feud(s.feud)} ${T.remedy(t.tools.tower, t.tools.wall, t.tools.fort)}`));

  const why = canSail(s, b, aim, to);
  if (why) out.push(el('p', 'warn', T.wontSail[why]));
  const go = el('button', 'primary start-stage');
  go.type = 'button';
  go.setAttribute('aria-label', T.sail(aim));
  go.append(el('span', 'label', why === 'winter' ? T.seaClosed : T.sail(aim)));
  go.disabled = why !== null;
  go.addEventListener('click', () => {
    if (sail(s, b, aim, to)) refresh();
  });
  out.push(go);
  return out;
}
