import type { CivId } from '../sim/civs';

/** The recorded music of each civilization: file names in `public/audio/`, credited in `public/audio/CREDITS.md` and the Sound menu. Each file is already a seamless loop. */
export const MUSIC_TRACKS: Record<CivId, string> = {
  rome: 'exploration.mp3',
  andalus: 'exploration.mp3',
  italia: 'harvest.mp3',
  norse: 'harvest.mp3',
};

export const trackFor = (civ: CivId): string => MUSIC_TRACKS[civ];

/** Where the browser fetches a civilization's track: under the site's base path (the game lives at /viriato/ when published). */
export function trackUrl(civ: CivId, base: string): string {
  return `${base.endsWith('/') ? base : `${base}/`}audio/${trackFor(civ)}`;
}
