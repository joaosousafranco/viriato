import type { God, ItaliaLevelId, LevelId } from '../sim/types';
import type { LevelText } from './strings';

/** The words of the Italia campaign: its ten levels, its six towns and its gods. Written from history, in this game's own sentences. */

export const ITALIA_LEVELS: Record<ItaliaLevelId, LevelText> = {
  palatium: {
    name: 'The Palatine',
    line: 'Huts on the hills above the Tiber ford. The place to learn how a town works.',
    heading: 'Found a settlement on the Palatine',
    steps: [
      'Extend the road from the edge of the map.',
      'Place housing plots beside it. Settlers will arrive.',
      'Add wells so tents become huts.',
      'Farms, a granary and a market bring food, and stone houses.',
      'A shrine turns them into villas. A forum collects taxes.',
    ],
    wonTitle: 'The seven hills are settled',
    wonText: 'Your settlement has grown past 150 people and keeps them fed. The Senate takes notice.',
    history: 'Rome began as huts on the hills above the one place the Tiber could be forded, a day from the sea. Shepherds, then traders, gathered there.',
  },
  tusculum: {
    name: 'Tusculum',
    line: 'Peace: a Latin hill town above the plain, an old ally. Springs, but no river, and little to plough.',
    heading: 'Found a hill town at Tusculum',
    steps: [
      'Farmland is thin on the hills. Place farms on the good soil and add a granary and a market.',
      'Dig clay, shape it in a pottery and send the pots to Praeneste and Cumae.',
      'A school and a theatre raise culture. Finer houses raise prosperity.',
      'Raiders may come once three years have passed. Watchtowers keep the peace.',
    ],
    wonTitle: 'Tusculum is a friend of Rome',
    wonText: 'The hill town thrives on its pots and its good name. The Latins send their thanks.',
    history: 'Tusculum, in the Alban Hills, was a Latin town allied to Rome very early. Its people were among the first outside the City to be made Roman citizens.',
  },
  veii: {
    name: 'Veii',
    line: 'War: the long siege of the Etruscan city across the Tiber. A steep ravine, and bands from the north.',
    heading: 'Hold the line at Veii',
    steps: [
      'The ravine shuts the town in. Wall the gaps in the ridges and raise towers behind them.',
      'A prefecture and an engineer keep the town standing while it is under pressure.',
      'A smithy turns iron from Ariminum into arms.',
      'Hold out six years, and keep the people content while you do it.',
    ],
    wonTitle: 'Veii has fallen',
    wonText: 'After years of siege the Etruscan city has fallen. Your town stands, and the road to the north is open.',
    history: 'Veii, a rich Etruscan city a few miles up the Tiber, fought Rome for generations. Tradition says Camillus took it in 396 BC after a siege of ten years.',
  },
  capua: {
    name: 'Capua',
    line: 'Peace: Campania, the richest soil of Italy, with a river and the new road south. Little wood and no mines.',
    heading: 'Found a market town at Capua',
    steps: [
      'The soil is rich. Fields, olive groves and vineyards will feed the town and fill the warehouses.',
      'Timber must be bought from Praeneste. Open the route early.',
      'Oil and wine sell well at Cumae and Brundisium.',
      'You have fifteen years. Culture and prosperity take the longest to build.',
    ],
    wonTitle: 'Capua is a jewel',
    wonText: 'Capua is rich in wine and oil, and the road to the south is busy.',
    history: 'Capua grew rich on the plain of Campania. The Via Appia, the first great Roman road, was begun in 312 BC to link Rome to it.',
  },
  bovianum: {
    name: 'Bovianum',
    line: 'War: the Samnite mountains. Crags and narrow passes, and bands that come early and large.',
    heading: 'Hold the passes at Bovianum',
    steps: [
      'The crags leave only a few passes. Wall them and put towers over them.',
      'Mine and smith your own iron: arms are needed here sooner than anywhere.',
      'Keep a prefecture near the walls, and an engineer for the repairs.',
      'Hold out eight years.',
    ],
    wonTitle: 'The mountains are held',
    wonText: 'The Samnite bands could not break your walls, and the passes are yours.',
    history: 'The Samnites of the central Apennines fought Rome in three wars across fifty years. Bovianum was one of their chief towns, high in the hills.',
  },
  tarentum: {
    name: 'Tarentum',
    line: 'The Greek harbour of the south, which called King Pyrrhus to its aid. The sea lies to the south.',
    heading: 'Take and raise Tarentum',
    steps: [
      'The harbour is the town’s door. Build a dock and open sea routes to Brundisium and Massilia.',
      'Shrines and temples please the gods. Every god must be calmed.',
      'Greek learning is prized here: schools, libraries and theatres raise culture.',
      'Raiders come in from the north and the east.',
    ],
    wonTitle: 'Tarentum is Roman',
    wonText: 'The harbour town is at peace and Roman ships fill its quays.',
    history: 'Tarentum was the greatest Greek city of southern Italy. It called Pyrrhus of Epirus to fight Rome, and fell to the Romans in 272 BC.',
  },
  syracusae: {
    name: 'Syracusae',
    line: 'Peace: the grain and learning of Sicily, by the eastern sea. Rich farmland, and little wood.',
    heading: 'Raise a harbour town at Syracusae',
    steps: [
      'Plough the plain: this land can feed far more people than the town needs.',
      'Sell the surplus. Carthage and Massilia buy oil and wine by ship.',
      'Timber is short. Buy it, or the lumber stands will have to wait.',
      'You have eighteen years.',
    ],
    wonTitle: 'Sicily’s granary is yours',
    wonText: 'The fields of Syracusae feed the town and its neighbours.',
    history: 'Syracuse, the greatest city of Sicily, fell to Rome in 212 BC after a siege in which Archimedes’ engines held the walls for two years.',
  },
  canusium: {
    name: 'Canusium',
    line: 'War: the dry plain of Apulia, where the survivors of Cannae gathered in 216 BC. Hannibal’s bands ride in early and large.',
    heading: 'Defend Canusium',
    steps: [
      'A store of grain has been left for the people. Keep it for the siege.',
      'The plain is open: walls, gates and towers must be built before the first band arrives.',
      'Iron from Ariminum feeds the smithy. Arms are your best answer.',
      'Hold out ten years.',
    ],
    wonTitle: 'The plain is held',
    wonText: 'Hannibal’s bands have broken against your walls. Rome has a place to stand.',
    history: 'After Hannibal won at Cannae in 216 BC, some ten thousand Roman survivors gathered at Canusium, where a noblewoman, Busa, fed and clothed them.',
  },
  aquileia: {
    name: 'Aquileia',
    line: 'The Roman colony on the north-east frontier, between marsh and mountain. Fevers off the lagoon, and Gauls from over the Alps.',
    heading: 'Found the colony of Aquileia',
    steps: [
      'The marsh breeds fevers. Keep clinics and baths among the houses.',
      'Bands come from the north and the east, and larger as the years pass.',
      'Hold out twelve years while the colony grows large, clean and well walled.',
      'Trade by road with Ariminum, and by sea with Brundisium and Massilia.',
    ],
    wonTitle: 'Aquileia guards the north',
    wonText: 'The colony is large, healthy and well walled. The Gauls turn away.',
    history: 'Aquileia was founded in 181 BC on the north-eastern frontier, in a marshy lagoon coast. It guarded the passes against Gauls and grew into one of the great cities of Italy.',
  },
  roma: {
    name: 'Roma',
    line: 'The City itself, on the Tiber. A great theatre must rise, and every god must be at peace.',
    heading: 'Raise the City of Rome',
    steps: [
      'Roman roads, aqueducts and baths: the whole kit is open to you.',
      'Raise a great theatre in four stages. It is slow work.',
      'Keep every god calm, and the people fed, healthy and safe.',
      'Trade with every town of Italy and across the sea.',
    ],
    wonTitle: 'Rome is the capital of the world',
    wonText: 'The City is grown, its great theatre is built and its gods are at peace. The Senate has nothing more to ask of you.',
    history: 'Rome grew from seven hills to the largest city of the ancient world, with perhaps a million people under the emperors, all fed by grain from Egypt, Africa and Sicily.',
  },
};

/** The six towns of the Italia map. */
export const ITALIA_PLACES: Record<'praeneste' | 'cumae' | 'brundisium' | 'ariminum' | 'massilia' | 'carthago', { name: string; line: string }> = {
  praeneste: { name: 'Praeneste', line: 'A hill town of Latium, known for its temple of Fortuna. Sells clay and timber.' },
  cumae: { name: 'Cumae', line: 'The oldest Greek colony in Italy, on the bay of Naples. Sells wine and oil.' },
  brundisium: { name: 'Brundisium', line: 'The harbour at the heel of Italy, where the road from Rome meets the sea. Its ships take wine and furniture.' },
  ariminum: { name: 'Ariminum', line: 'A frontier colony on the Adriatic, at the end of the Via Flaminia. Sells iron and arms.' },
  massilia: { name: 'Massilia', line: 'The Greek city on the Gallic coast, an old friend of Rome. Its ships take oil and timber.' },
  carthago: { name: 'Carthago', line: 'The great Punic city across the sea, Rome’s rival. Dear to reach, but it pays well for wine, oil and arms.' },
};

/** The Roman gods in the four slots: Ceres (harvest), Neptunus (rivers and sea), Mars (protection), Aesculapius (healing). */
export const ITALIA_GOD_WORDS = {
  names: { ataegina: 'Ceres', nabia: 'Neptunus', bandua: 'Mars', endovelicus: 'Aesculapius' } as Record<God, string>,
  domains: { ataegina: 'Harvest and grain', nabia: 'Rivers and the sea', bandua: 'War and protection', endovelicus: 'Healing' } as Record<God, string>,
  blessing: {
    ataegina: 'Every crop grows a stage.',
    nabia: "Every fishery's nets come up full.",
    bandua: 'The next band of raiders is halved.',
    endovelicus: 'Every house is made well again.',
  } as Record<God, string>,
  wrath: {
    ataegina: 'One farm loses its crop.',
    nabia: 'A ship is turned back, or a fishery stops for three months.',
    bandua: 'Raiders break a gate down faster for a year.',
    endovelicus: 'A house loses its healing.',
  } as Record<God, string>,
  taken: {
    ataegina: "a farm's crop was taken and the field lies blighted for three months.",
    nabia: 'a ship was turned back, or a fishery stopped for three months.',
    bandua: 'raiders will break gates and walls twice as fast for a year.',
    endovelicus: 'a house has lost its healing.',
  } as Record<God, string>,
};

/** A sentence or two of real history for each Lusitania level, shown on its card and in its briefing. */
export const LUSITANIA_HISTORY: Partial<Record<LevelId, string>> = {
  valley: 'The Lusitani were herders and hill-fort farmers of the western Iberian hills. Their war leader Viriato held off Rome for eight years, until he was murdered in 139 BC.',
  estuary: 'Salacia, on the Sado, was a fishing port. Its fish-salting vats supplied garum to the whole empire, and its people were given Latin rights.',
  plain: 'Pax Julia, today’s Beja, was a colony of Julius Caesar or Augustus on the dry plains of the Alentejo, planted among fields of wheat and olives.',
  mountain: 'Mons Herminius, today’s Serra da Estrela, was where Viriato’s raiders took refuge. The Romans marched into these hills again and again.',
  mirobriga: 'Mirobriga, in the south-west, had a racetrack for horse races, one of the few known in Lusitania. Its people watched chariots in a hippodrome of their own.',
  balsa: 'Balsa, by the Ria Formosa, had tanks for salting fish. The catch was sent by ship to Rome and the provinces.',
  vipasca: 'Vipasca, in Aljustrel, kept its mining laws on two bronze tablets. They set out who could dig, what the tax was and how the miners were to be housed.',
  aeminium: 'Aeminium, today’s Coimbra, stood above the Mondego. Under it stands a vast cryptoporticus, a covered walk, that carried the forum on top of the hill.',
  bracara: 'Bracara Augusta, now Braga, was the capital of the north. Four great Roman roads met there, and the Gallaeci to the north kept it a frontier.',
  emerita: 'Emerita Augusta was founded in 25 BC for veterans of Augustus’s wars. It had a great theatre, an amphitheatre, a circus and a bridge over the Anas that still stands.',
};
