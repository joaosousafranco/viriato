import { levelOf } from '../sim/levels';
import { priceOf } from '../sim/market';
import { partnerById } from '../sim/partners';
import { God, GameState, News } from '../sim/types';
import { S, placeText, textOf } from './strings';

type GodNews = keyof typeof S.gods.news;

/** The sentence a piece of news is told in. */
export function noticeText(s: GameState, news: News): string {
  const god = /^(angry|smitten|blessed|festival):(.+)$/.exec(news);
  if (god) return S.gods.news[god[1] as GodNews](god[2] as God, textOf(s.civ).gods);
  if (!news.startsWith('market:')) {
    const line = S.notices[news as Exclude<News, `market:${number}` | `${GodNews}:${God}`>];
    return typeof line === 'function' ? line(textOf(s.civ)) : line;
  }
  const e = levelOf(s).market[Number(news.slice('market:'.length))];
  if (!e) return '';
  const good = textOf(s.civ).goods[e.good].toLowerCase();
  if ('price' in e) return S.market.price(textOf(s.civ), good, e.price > 0, priceOf(s, e.good));
  const town = placeText(e.partner).name;
  return partnerById(e.partner).buys[e.good] ? S.market.buys(town, e.quota, good) : S.market.sells(town, e.quota, good);
}
