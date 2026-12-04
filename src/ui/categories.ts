import { Kind } from '../sim/types';

export type ToolName = Kind | 'clear' | 'demolish';
export type CategoryId = 'homes' | 'water' | 'food' | 'health' | 'culture' | 'faith' | 'order' | 'gardens' | 'land';

/** The build menu, grouped by what a building is for. */
export const CATEGORIES: { id: CategoryId; tools: ToolName[] }[] = [
  { id: 'homes', tools: ['road', 'house'] },
  { id: 'water', tools: ['well'] },
  { id: 'food', tools: ['farm', 'granary', 'market'] },
  { id: 'health', tools: ['baths', 'clinic'] },
  { id: 'culture', tools: ['school', 'theatre'] },
  { id: 'faith', tools: ['shrine'] },
  { id: 'order', tools: ['prefecture', 'forum'] },
  { id: 'gardens', tools: ['garden'] },
  { id: 'land', tools: ['clear', 'demolish'] },
];

export function categoryOf(t: ToolName): CategoryId {
  return CATEGORIES.find((c) => c.tools.includes(t))!.id;
}
