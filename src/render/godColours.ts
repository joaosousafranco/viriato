import { God } from '../sim/types';

/** The colour each god's banner, flame and garlands are tinted in, as 0xRRGGBB. One banner model serves all four. */
export const GOD_COLOURS: Record<God, number> = {
  ataegina: 0x5fa64a,
  nabia: 0x3f86c4,
  bandua: 0xc2382b,
  endovelicus: 0x8e5fc0,
};

/** The same colour as CSS. */
export const godCss = (g: God): string => `#${GOD_COLOURS[g].toString(16).padStart(6, '0')}`;
