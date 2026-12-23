/** The shed's model: plain while the ships lie out on the water in the sailing season, and in winter the hulls drawn up in its berths, one or two. */
export const berthModel = (sailing: boolean, ships: number): string => (sailing || ships < 1 ? 'boatshed' : `boatshed_berth${Math.min(2, Math.floor(ships))}`);
