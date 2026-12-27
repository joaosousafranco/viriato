import { HILLFORTS, HillfortId } from '../sim/hillforts';
import { levelOf } from '../sim/levels';
import { priceOf } from '../sim/market';
import { PartnerId, partnerById } from '../sim/partners';
import { God, GameState, News } from '../sim/types';
import { S, captivesHome, norseNews, placeText, textOf } from './strings';

type GodNews = keyof typeof S.gods.news;

/** The sentence a piece of news is told in. */
export function noticeText(s: GameState, news: News): string {
  const opened = /^opened:(\d+)$/.exec(news);
  if (opened) return S.notices.opened((levelOf(s).steps?.[Number(opened[1])]?.kinds ?? []).map((k) => textOf(s.civ).tools[k]).join(', '));
  const god = /^(angry|smitten|blessed|festival):(.+)$/.exec(news);
  if (god) return S.gods.news[god[1] as GodNews](god[2] as God, textOf(s.civ).gods);
  const thralls = /^thralls:(\d+)$/.exec(news);
  if (thralls) return captivesHome(textOf(s.civ), Number(thralls[1]));
  const found = /^found:(.+)$/.exec(news);
  if (found) return S.notices.found(placeText(found[1] as PartnerId).name);
  const fought = /^hillfort:(won|lost):(.+)$/.exec(news);
  if (fought) return S.hillforts.news[fought[1] as 'won' | 'lost'](S.hillforts.names[fought[2] as HillfortId].name);
  const gift = /^giftLost:(.+)$/.exec(news);
  if (gift) {
    const id = gift[1] as HillfortId;
    return S.hillforts.news.giftLost(S.hillforts.names[id].name, textOf(s.civ).goods[HILLFORTS[id].gives].toLowerCase(), textOf(s.civ).tools.warehouse.toLowerCase());
  }
  if (news === 'raceWon' && s.raceDays.won) return S.races.wonNews(S.races.drivers[s.raceDays.won.name], S.races.colours[s.raceDays.won.colour].toLowerCase());
  const own = s.civ === 'norse' ? norseNews(news) : null;
  if (own) return typeof own === 'function' ? own(textOf(s.civ)) : own;
  if (!news.startsWith('market:')) {
    const line = S.notices[news as Exclude<News, `market:${number}` | `opened:${number}` | `thralls:${number}` | `found:${string}` | `hillfort:${string}` | `giftLost:${string}` | 'raceWon' | `${GodNews}:${God}`>];
    return typeof line === 'function' ? line(textOf(s.civ)) : line;
  }
  const e = levelOf(s).market[Number(news.slice('market:'.length))];
  if (!e) return '';
  const good = textOf(s.civ).goods[e.good].toLowerCase();
  if ('price' in e) return S.market.price(textOf(s.civ), good, e.price > 0, priceOf(s, e.good));
  const town = placeText(e.partner).name;
  return partnerById(e.partner).buys[e.good] ? S.market.buys(town, e.quota, good) : S.market.sells(town, e.quota, good);
}
