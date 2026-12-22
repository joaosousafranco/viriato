import { byId } from '../sim/build';
import { population } from '../sim/economy';
import { levelOf } from '../sim/levels';
import { calendarMonth } from '../sim/seasons';
import { date } from '../sim/step';
import { GameState, LOSE_FUNDS, MAP_SIZE, PIPE, ROAD, T, WALL, hash } from '../sim/types';
import { S, textOf } from './strings';

/** Colours of the small map of a town on the front page. */
export const PLAN = {
  grass: '#98a862',
  parched: '#c2ab68',
  fertile: '#6a8d3a',
  water: '#548aa8',
  forest: '#465f31',
  rock: '#a39a89',
  road: '#f1e4c4',
  plot: '#dcc58f',
  house: '#b9502f',
  works: '#732a1f',
  green: '#4f7a2c',
  wall: '#554f45',
  aqueduct: '#dfe7ea',
  rubble: '#6c645a',
};

/** One colour for every tile: the land, and whatever stands on it. */
export function planColours(s: GameState): string[] {
  const dry = levelOf(s).land.dryness > 0.5;
  const ground: Record<number, string> = { [T.grass]: dry ? PLAN.parched : PLAN.grass, [T.fertile]: PLAN.fertile, [T.water]: PLAN.water, [T.forest]: PLAN.forest, [T.rock]: PLAN.rock };
  const colours = s.tiles.map((t) => ground[t]);
  for (let i = 0; i < s.occ.length; i++) {
    const o = s.occ[i];
    if (o === ROAD) colours[i] = PLAN.road;
    else if (o === WALL) colours[i] = PLAN.wall;
    else if (o === PIPE) colours[i] = PLAN.aqueduct;
    else if (o > 0) {
      const b = byId(s, o);
      if (!b) continue;
      if (b.kind === 'house') colours[i] = b.level ? PLAN.house : PLAN.plot;
      else colours[i] = b.kind === 'garden' || b.kind === 'plaza' ? PLAN.green : PLAN.works;
    }
  }
  for (const i of s.rubble) colours[i] = PLAN.rubble;
  return colours;
}

/** Pixels to a tile on the drawn plan. */
const SCALE = 4;

/** Draw the town as seen from above, the shades varied a little so it reads as country. */
export function drawPlan(canvas: HTMLCanvasElement, s: GameState): void {
  canvas.width = canvas.height = MAP_SIZE * SCALE;
  const g = canvas.getContext('2d');
  if (!g) return;
  planColours(s).forEach((colour, i) => {
    const x = (i % MAP_SIZE) * SCALE;
    const y = Math.floor(i / MAP_SIZE) * SCALE;
    g.fillStyle = colour;
    g.fillRect(x, y, SCALE, SCALE);
    const shade = hash(i, 3, 17) - 0.5;
    g.fillStyle = shade < 0 ? `rgb(0 0 0 / ${-shade * 0.14})` : `rgb(255 255 255 / ${shade * 0.14})`;
    g.fillRect(x, y, SCALE, SCALE);
  });
}

/** A saved town in a sentence. */
export function townLine(s: GameState): string {
  const d = date(s);
  const line = S.home.town(textOf(s.civ), population(s), Math.floor(s.funds), `${S.months[calendarMonth(s.civ, s.tick)]}, ${S.year.toLowerCase()} ${d.year + 1}`);
  if (s.status === 'lost') return `${line} ${s.funds < LOSE_FUNDS ? S.home.bankrupt : S.home.outOfTime}`;
  return s.wonOnce ? `${line} ${S.home.goalReached}` : line;
}
