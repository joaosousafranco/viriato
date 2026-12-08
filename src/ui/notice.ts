import { levelOf } from '../sim/levels';
import { priceOf } from '../sim/market';
import { partnerById } from '../sim/partners';
import { GameState, News } from '../sim/types';
import { S } from './strings';

/** The sentence a piece of news is told in. */
export function noticeText(s: GameState, news: News): string {
  if (!news.startsWith('market:')) return S.notices[news as Exclude<News, `market:${number}`>];
  const e = levelOf(s).market[Number(news.slice('market:'.length))];
  if (!e) return '';
  const good = S.goods[e.good].toLowerCase();
  if ('price' in e) return S.market.price(good, e.price > 0, priceOf(s, e.good));
  const town = S.world.places[e.partner].name;
  return partnerById(e.partner).buys[e.good] ? S.market.buys(town, e.quota, good) : S.market.sells(town, e.quota, good);
}
