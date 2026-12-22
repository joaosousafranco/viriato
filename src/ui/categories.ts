import { Kind } from '../sim/types';

export type ToolName = Kind | 'clear' | 'demolish';
export type CategoryId = 'homes' | 'water' | 'food' | 'industry' | 'trade' | 'health' | 'culture' | 'faith' | 'order' | 'defence' | 'gardens' | 'land';

/** The build menu, grouped by what a building is for. */
export const CATEGORIES: { id: CategoryId; tools: ToolName[] }[] = [
  { id: 'homes', tools: ['road', 'bridge', 'roadblock', 'house'] },
  { id: 'water', tools: ['well', 'reservoir', 'aqueduct', 'fountain'] },
  { id: 'food', tools: ['farm', 'orchard', 'pigfarm', 'fishery', 'granary', 'market'] },
  { id: 'industry', tools: ['claypit', 'fishrack', 'pottery', 'olivegrove', 'oilpress', 'vineyard', 'winery', 'lumberyard', 'carpenter', 'mine', 'smithy'] },
  { id: 'trade', tools: ['warehouse', 'tradepost', 'dock', 'boatshed'] },
  { id: 'health', tools: ['baths', 'clinic', 'barber'] },
  { id: 'culture', tools: ['school', 'library', 'theatre', 'amphitheatre', 'circus', 'cryptoporticus', 'greattheatre', 'jarlshall'] },
  { id: 'faith', tools: ['shrine', 'temple'] },
  { id: 'order', tools: ['prefecture', 'engineer', 'forum', 'curia'] },
  { id: 'defence', tools: ['wall', 'gate', 'tower', 'fort'] },
  { id: 'gardens', tools: ['garden', 'plaza', 'statue', 'arch'] },
  { id: 'land', tools: ['clear', 'demolish'] },
];

export function categoryOf(t: ToolName): CategoryId {
  return CATEGORIES.find((c) => c.tools.includes(t))!.id;
}
