# The rest of the campaign and trade mechanics

The owner asked that levels, trade and the world map work as they do in Augustus, and then to
build what the first version left out. This follows how it plays; names, goods and numbers are
this game's own. Requests come from Viriato.

Build order, one commit each. Every number below is a first value, to be tuned by a long run.

## 1. Favour and requests
- `favour` 0..100, 50 in a new town. Falls 2 a year until the town has won; 5 more for a year
  that ends in debt.
- One request at a time: a good, food or money, 12 months to send it, then 6 months late.
  Sent on time +10, late +5. Deadline missed -5; grace missed -10 more and it is dropped.
- Sending takes it from warehouses, trading posts and docks (food from granaries, money from
  the treasury) and a convoy is seen leaving the town.
- Favour 20 or less: warning. 10 or less: Viriato's warriors come in 12 months unless favour
  is back above 10. Beating them restores 10.
- Favour goal: Estuary 40, Dry Plain 55, Mountain Hold 45. The Valley has requests, no goal.
- Old saves: favour 50, first request 6 months after loading.

## 2. Salary, savings and gifts
- Monthly pay from the treasury into personal savings: none, 2, 5, 10, 20 by rank. A new town
  pays your own rank; an old save pays none. Yearly: above rank -(steps + 1), below rank +1.
- Gifts from savings (cloak, horse, gold torque) raise favour, less each time within a year.
- Savings can be given to the town. A win carries them to the next town.

## 3. Price and demand changes
- Dated events per level change a good's price or what a town takes or sells a year. Told in
  a message and shown on the world map.

## 4. Stockpiling
- A switch per good: held in store, not sold, not taken by workshops or markets.

## 5. Time limit and survival
- Dry Plain: meet the goals within 15 years or lose. Mountain Hold: hold out 8 years, then
  the goals decide. Years left are on screen; warnings at 3 years and 1 year.

## 6. Sea trade
- `dock` on a bank that ships can reach by water from the map edge; bridges stop ships.
- Sea towns: Olisipo and Gades from the Valley, Gades and Brigantium from the Estuary.
- A ship carries 24 of a good (a caravan 16). The world map draws the sea way.
