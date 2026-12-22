import { StandardRefusal, setStandard } from '../sim/troops';
import { GameState } from '../sim/types';

export type CommandResult = { type: 'idle' } | { type: 'set'; fort: number; tile: number } | { type: 'refused'; why: StandardRefusal };

/** The "set standard" mode: choose a fort, then the next tap on the map plants its standard. */
export function createCommand(): {
  readonly fort: number | null;
  begin(fort: number): void;
  /** Leave the mode; true if it was on. */
  cancel(): boolean;
  tap(s: GameState, tile: number): CommandResult;
} {
  let fort: number | null = null;
  return {
    get fort() {
      return fort;
    },
    begin(id) {
      fort = id;
    },
    cancel() {
      const was = fort !== null;
      fort = null;
      return was;
    },
    tap(s, tile) {
      if (fort === null) return { type: 'idle' };
      const r = setStandard(s, fort, tile);
      if (!r.ok) return { type: 'refused', why: r.why };
      const done = { type: 'set' as const, fort, tile };
      fort = null;
      return done;
    },
  };
}
