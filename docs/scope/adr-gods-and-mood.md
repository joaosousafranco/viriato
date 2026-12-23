# ADR: The gods do not feed the town mood

Status: decided, 2026-12-22. Answers implementation-plan.md §11 Q3.

## Context

D2 made town mood the sum of tax, wages, hunger and idleness, and left the gods out "for now". The
question was whether an angry god should also lower the mood, so that families stop coming or leave.

The gods already have their own consequences. A god whose mood stays low brings a curse that shows on
the map: the dark banner and the blight on fields, the fissure at the gate, sickness. The card names
the curse and the remedy, which is temples and festivals. A god in good humour may bless the town.

## Options

1. **Gods feed mood.** Add a part to `townMood`, say −10 while any god is wrathful.
   + Feels connected: an angry heaven makes an uneasy town.
   − The same cause is punished twice, once by its curse and again through settlers, and the player
     sees the result in two places.
   − The mood parts table stops pointing at a single lever. "Mood is low" could mean taxes or temples,
     which goes against principle 3 (name the fix).
   − The tax/mood and gods tests and balance runs become coupled.
2. **Gods stay out of mood (chosen).** Each system has one visible consequence and one remedy.
   + Clear cause and effect: mood answers to tax, wages, food and work. The gods answer through curses
     you can see in the town (principle 2).
   + Balance stays as tuned. No old save changes behaviour.
   − Less cross-talk between systems.

## Decision

Option 2. The gods do not feed the town mood. Their anger is felt through curses and their favour
through blessings, both seen on the map and named on the cards.

## Consequences

- `townMood` keeps its four parts. Nothing changes in code or saves.
- Should play show that neglecting the gods costs too little, raise the weight of the curses before
  touching mood. If mood ever takes a gods part, it must appear as its own named line in the advisor's
  parts, with temples and festivals named as the fix.
