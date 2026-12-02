# Theorycraft

Place each building at the second you want, let the units follow, see the build simulated second by second on a timeline, and share it with a link.
Mazar's tool, built on top of Kieirra's ZeroSpace wiki: it reads the wiki data and never changes it.

## Open it

Click **Theorycraft** in the site menu, or open http://localhost:4321/build-order/: the editor opens on the build of the
address (`#b=3.…`), else on an empty build of the last faction and mercenary picked in the header (`localStorage`,
`theorycraft.lastSides.v1`; an opened link never changes them), at first The Legion (`DEFAULT_FACTION_ID`, the most
reliable faction for the timeline) and the first mercenary (Arandi), with the default hero of the pair. An
unreadable link shows its message and **Start a new build**.

The address is the only storage: the build lives entirely in its link (`#b=3.…`), rewritten 300 ms after each change
(no new browser history entry). Reload the page to get the same build back; **⤴ Share** copies the link. The browser keeps
only the last faction and mercenary picked. Another build link pasted in the address bar opens it.

## How a build is simulated

A pure engine (`engine/`) plays the build in ticks of 0.1 s:

- the match starts at 0:00 with the main base, 150 Hexite, 0 Flux, 0 / 15 supply and full Hexite workers;
- the main base (B1) of every faction sits on a rich Hexite spot (448 / min, 5,800 Hexite); every other base mines at
  the normal rate (336 / min, 4,300 Hexite);
- the hero picked at match start comes for free at 0:15; the Legion has 3 heroes: that one and 2 bought at the Altar;
- supply is capped at 200 for every faction;
- a mercenary building has 1 slot when it completes, then gains 1 every 90 s, up to 4 (`productionCharges` in the data);
- a mercenary building requires one supply building of the faction (Supply Platform, Sensor Platform or Turret Platform;
  Nourishing Pod; Idal Conduit; Power Core): `RequiredBuildingsTags` `Building.Supply` of the game files, which the data
  does not carry (`MERCENARY_BUILDING_REQUIRES`, `game-data/game-data.constants.ts`);
- a recruit requires one building of the faction that unlocks its tier (`RequiredBuildingsTags`
  `Research.Requirements.MercUnlock1/2/3` of the game files, which the data does not carry either): tier 1 Barracks
  (Protectorate), Broodwomb, Barracks or Bestiary (Legion), Gyroforge, Spectral Foundry or Xyther Assembler; tier 2
  Assembly Plant or Skydock, Incubator, Citadel, Molten Core; tier 3 War Foundry, Elderwomb, Terror Tower, World Forge.
  The Corsair Rover, Deadeye and Raider are tier 1, the Hovercraft tier 2, the Flamer tier 3 (`MERCENARY_UNIT_TIERS`,
  `MERCENARY_TIER_BUILDINGS`). The card reads `Build a Barracks or Bestiary first.`, a step forced in reads
  `Requires Barracks or Bestiary.`, and the recruit waits until one of them is ready;
- a Xol producer (Gyroforge, Spectral Foundry, Xyther Assembler) has 1 production charge when it completes, then gains 1
  every 35 s, up to 4 (see Xol below).

The build is two lists:

| List | Holds | The player sets | The engine computes |
|---|---|---|---|
| `timed` | Buildings, mercenary buildings, researches, transformations, talents and events (Misc) | A click time `at` (whole seconds); a transformation may name its building | The start: the first tick at or after `at` where the requirements are finished, a research slot is free and the resources and start priority allow; for a Misc step, when it applies (see Misc steps) |
| `queued` | Units, harvesters, Altar heroes, mercenary recruits, Xol merges and Replicate copies | Their order, optionally a building (pinned) and a time `at` (not before, whole seconds) | The building that makes each one (Auto when not pinned) and its start |

- Every building has one production slot (units, harvesters, Altar heroes, recruits: one at a time) and one research
  slot (researches and transformations: one at a time), used in parallel.
- `queued` is walked in order at every tick. A pinned unit enters its building once that building is finished, its
  production slot is free and no older unit pinned there still waits. An Auto unit enters the first building able to
  make it whose production slot is free, in lane order (the base, then the buildings by click time). Once in, it holds
  the slot until it is done, its wait for resources included. Three free Barracks and three Auto units: one each, in
  parallel.
- A unit with a time `at` never enters before it, pinned or Auto; until then it holds no one: the next units of its
  lane may enter before it. Setting or moving a time sorts `queued` by time, the units without one
  first, so the order of a lane follows the times.
- A unit set to **Loop until the end** is made again on the building that made it once its previous copy is done,
  until every step outside the loops (timed or queued) is done: the copy in production then finishes, a copy still
  waiting is cancelled. A copy enters after the units of the build waiting for that building, with the start priority
  of any unit: a loop that spends everything keeps a Citadel waiting. While a step outside the loops never ends, the
  loop goes on up to the horizon (30 minutes). Only a unit loops, never a harvester, an Altar hero, a recruit, a merge
  or a Replicate copy; a unit made in no time loops only when its buildings make it with a charge (Xol).
- A recruit enters when a slot of its own mercenary building is ready and, if set, its time `at` has come; it starts
  as soon as its cost is in the bank.
- A transformation goes to its building, else to the first building of its kind not transformed yet; once done, the
  building also makes the units of its new form.
- Start priority, read from `rules.startPriority` (`rules/rules.data.ts`) and never shown: bases, then mercenary recruits,
  then supply buildings, then units, then everything else. The Legion makes its harvesters before its bases. Orders
  ready in the same tick start in that order, then by click time, then by their place in their list. The first one
  (recruits aside) that lacks resources holds the start of every later one: units that spend everything keep a Citadel
  waiting, as in the game. A lack of supply, of a mercenary slot, of a production charge or of units to merge never
  holds the others.
- A requirement that is in the build but not finished yet is a wait (`waits Barracks`), never an error; a requirement
  absent from the build is an error. A unit no building of the build can make never stays in the build.

There are no quantities, no click rules and no queue of 5 any more: one step is one order.

The engine reports what it cannot place (missing producer, requirement, hero slot) as diagnostics on the steps, with
the name and the time of the step they refer to.

## Legion turrets

- A turret (Flame Turret, Bomb Bay…, Mazar 2026-11-21) is installed on a Terror Tank or a Dreadnought, which are
  buildings in the tool: a step with a click time, in the Research tab under its unit, on the lane of that unit. It
  starts once the unit is finished; 100 Flux and 20 s each. The turrets of a unit are installed in parallel (Mazar
  2026-11-21): each takes a place, never the research thread, so a second, third or fourth one starts without waiting
  for the one before; on the timeline they overlap, one row each.
- A Terror Tank takes 4 turrets, a Dreadnought 2, the same one several times if wanted; a turret is never removed nor
  replaced in the game, and its cost and time stay the same (Mazar 2026-12-02). Once every unit of the simulated build
  has its places taken, the cards of their turrets are disabled: « Turret limit reached: 1 Dreadnought × 2 turrets. ». A
  turret beyond the places (from a link, a paste, or pinned on a full unit) stays in the build and never starts, on the
  lane of its unit, where it can be removed; it takes no place, so the turrets after it still find theirs. The
  simulation tells which units are full: in Auto, once every unit of the build is out with its places taken, « Turret
  limit reached: 1 Dreadnought × 2 turrets, no place left for this one. »; pinned on a
  unit whose places are taken, by turrets pinned there or in Auto, first come first served: « Terror Tank #1 is full
  (4/4). » (Mazar 2026-12-02); without its unit in the build: « No Dreadnought to install it on. ». Removing the last
  Terror Tank or Dreadnought of the build removes its turrets in Auto too; a pinned one goes with its own unit.
  Duplicated or pasted with its unit, a pinned turret goes on the copy of the unit (Mazar 2026-12-02).
- Turret button (Mazar 2026-12-02): in place of the right label of the lane of each unit, a button tells the places taken,
  « + 3/4 ▼ ». A click opens the turrets of that unit; each click on one pins it there, clicked the second the unit is ready, so it
  starts at once alongside the others. The list stays open to add several, greyed out once the unit is full; Escape, a
  press outside or a scroll closes it.
- Colors (Mazar 2026-12-02), those of the blue turret icons of the data (deep #042E4D, mid #0863A7, ice #8ACEF8), never
  red, which reads as an error: the Terror Tank and Dreadnought bars keep the building shape in ice blue, like the Molten
  Cores in pale lava, legend « Unit built as a building »; the turrets are mid blue chips outlined in ice blue, legend
  « Turret »; the turret button is dark blue outlined in glowing ice blue with « + » and « ▼ », brighter on hover, filled
  when open, steel with « ✓ » once the unit is full.
- Auto: the first unit in lane order with a place left: the first Terror Tank takes its 4 turrets before the next one
  gets any (kept, Mazar 2026-12-02). Each unit installs its turrets on its own: the tool has no queue shared between
  units, the player picks the unit. Made in pins it on one unit; a card dropped on the lane of a unit pins it there, and
  is refused on a unit whose places are all taken (Mazar 2026-12-02).
- A turret added by a click on its card goes on the selected Terror Tank or Dreadnought when it has a place left, else
  Auto. Its click time is the second the first such unit with a place left is ready (not the latest click of the build):
  it starts at once, alongside the turrets already there.
- « Copy as BO » does not write the unit a turret is pinned on (kept, Mazar 2026-12-02); the link keeps it.

## Xol

The Xol make their tier 1 units with production charges, merge them into stronger units and copy units with
Replicate (US-009).

### Production charges

- A Gyroforge, a Spectral Foundry or a Xyther Assembler has 1 charge when it completes, then gains 1 every 35 s, up to
  4 (`PRODUCTION_CHARGES_OVERRIDES` in `game-data/game-data.constants.ts`). A charge makes a Roller, a Xyther or a
  Spectron at once: the build times of the assets are not used.
- A unit enters its building when a charge is ready and spends it when it starts; it waits for the Hexite there, held
  by the strict reservation as any unit (only a recruit is spared). Idle for long, a building stores 4 charges: 4
  units ASAP come out in the same tick when the Hexite is there.
- Each charge ready shows as a small blue notch hanging from the top of the producer's lane (Mazar 2026-11-21), never
  the orange line across the lane of a mercenary slot; the right label reads « charges 2/4 », the legend « Production
  charge available », the wait « waits a charge ».
- Overclocked Production (Misc): +1 charge at most and a recharge 25% faster (28 s), for the producers completed after
  the talent only (one still being built gets it).

### Merges

- The 8 merges come from the data (`mergedFrom`): Echo = 2 Roller, Gravitron = 3 Roller, Defiant = 2 Xyther, Aegis = 3
  Xyther, Synapse = 2 Spectron, Eradicator = 3 Spectron, Paradox = Defiant + Synapse + Echo, Cataclyst = Aegis +
  Eradicator + Gravitron.
- A merge is a queued step with no building. It starts at the first tick where its time `at` has come, its required
  building is finished (Molten Core, World Forge), its inputs are free in the army and its supplement is in the bank.
  Its start priority is the one of a unit.
- The engine keeps an army: every unit made (a pack of 2 Rollers is 2 units), copy or merge, never lost. A merge takes
  its inputs at its start, the oldest free ones first; two merges that want the same units start in start priority
  order, the other one waits (« waits Roller »).
- It pays its supplement: its data cost minus the data cost per unit of its inputs (Echo, Defiant, Synapse 50 Flux;
  Gravitron, Aegis, Eradicator 50 Hexite and 100 Flux; Paradox and Cataclyst nothing). Its supply is the one of its
  inputs: the supply used does not change.
- It lasts its build time divided by 1.5 (`rules.mergeTimeDivisor`: every merge is done in a power field), halved
  again by Improved Systems: 10.7, 16 or 33.3 s.
- It shows on the lane of the input ready the latest (on a tie, the higher lane), right after it. One that never starts
  shows on the higher lane of the producers of its tier 1 units, else on the starting base, with « Never starts: 2
  Roller missing. ».
- An input no building of the build can make keeps the merge in the build, in error: « Needs Roller: no Gyroforge in
  the build. ». A Paradox or a Cataclyst is owned once at a time in game: the 2nd one gets a warning, the tool never
  loses units.

### Replicate

- One step is one copy of one Xol unit (a unit, a merge or a copy): `producerUid` `replicate`, the entity id of its
  target. It needs a free unit of its target and the supply of one unit, costs no resource, and joins the army after its
  stun of 16 s (6 s with Efficient Replication). It shows on the lane of the free unit of its target ready the latest.
- Its top bar energy (`topbarEnergyCosts` of the data) is never checked: the reserve is unknown. The energy spent by the
  copies started is told above the timeline: « Top bar energy not checked: 54 spent by Replicate. ».

### Molten forms

- A molten form (Mazar 2026-11-21) is a queued step with no building, in the Research tab under the Molten Core. Only
  the tier 1 units can be molten: Molten Roller, Molten Xyther, Molten Spectron (the data also has the forms of the
  merges, left out). It costs no resource but Molten Core energy: 100 for a Xyther or a Spectron, 50 per Roller (a pack
  of 2 Rollers comes out at once). It takes 3 s and marks one unit of its target as molten. It starts once the Molten
  Core is finished and a finished unit of its target is free and not molten yet (the oldest one: only a unit
  already made can walk into the Molten Core, Mazar 2026-11-21). Without a time it is done as soon as possible, the
  default. A molten form shows on the lane of the Molten Core it was done in, like what any building makes (one lane
  per building, no « Molten » lane): on the row of the Molten Core, after it, each one a compact lava chip, the icon of
  its unit and its number; forms of the same second sit side by side, each pushed right past the one before it. One
  that never starts shows on its pinned Molten Core, else on the first one. Molten order: the forms that start are
  numbered 1, 2, 3… by start, every unit together; the number shows in a dark pill outlined in lava at the right of the
  form and of its unit (« 2·5 » on a pack of 2 Rollers both made molten; the unit is also outlined in lava). Hovering or
  selecting the form or its unit draws a solid lava line between them; nothing at rest. The line runs along the middle of
  the space between the chips of the Molten Core row and those of the row above (below), then goes into its form: it
  never crosses the other molten forms nor hugs any chips (Mazar 2026-12-02). The numbers stay (Mazar 2026-12-02):
  in reading mode nothing is hovered, they are the only visible link.
- Drag the chip of the form sideways to choose its time, by whole seconds: never before the earliest it can be done
  (its unit and its Molten Core ready); released within 3 s of it, the form goes back to « As soon as possible ». The
  line reads « Molten 2:41 · Molten Core #1 » or « As soon as possible · 2:24 · Molten Core #1 ». Escape cancels, Undo
  restores, a click selects the form. A chip that is part of a selection of several steps moves the whole selection, as
  a step does (Mazar 2026-12-02).
- Auto: the first finished Molten Core with the energy left (see Energy). The Molten button alone pins a form on one
  Molten Core (Mazar 2026-12-02: no Made in, no drop on another lane): it is then clicked once that one is
  finished, and spends its energy. The link keeps the pin; « Copy as BO » does not.
- The Molten Core bars are pale lava (Mazar 2026-12-02), as light as the other buildings; legend « Molten Core ».
- **Molten** button (Mazar 2026-12-02), at the end of the legend row, Xol only, greyed out without a Molten Core: at rest a
  lava outline on dark, like « Molten order »; pressed, filled with lava like a molten form, and the pointer turns lava; a click on a Roller, Xyther or Spectron of the build and a click on a Molten
  Core, in either order, add a molten form linked to that unit step and pinned on that Molten Core, then the mode ends
  (the form is selected). The form waits for a unit of that step, never another, and keeps it: until the form starts, an
  Auto form or a merge takes the units of that step only when no other one is free. A unit step already linked gets a
  second form while it has units left without one (a pack of 2 Rollers), else its form moves to the Molten Core
  clicked. Escape or the button again leaves the mode, so does removing the last Molten Core; a click on another mark
  does nothing. Removing the unit step removes its forms, also when the unit goes with its building; a copy of a form
  goes with the copy of its unit, else is linked to none, and on the copy of its Molten Core when copied with it. The link keeps it
  (`[ref, producer, at, 0, unitIndex]`); « Copy as BO » does not.
- The energy of each Molten Core follows the mercenary slots (Mazar 2026-11-21), with its own mark: a small lava
  triangle standing on the bottom of its lane when its construction ends, then each time its recharge passes a step of
  50, the cheapest form (Mazar 2026-12-02: one every 3 s would crowd the lane), never the orange line of a mercenary
  slot. The right label reads the energy at the end of the build, « energy 65/100 »; the tooltip « Molten Core energy 3:12 · 100/100 ».
  Legend: « Molten unit », « Molten order », « Molten Core energy available ».
- Its panel: « Molten · Molten Core » (« Molten Core #2 » when there are several), Unit (the unit it marked, a click selects its step). The panel of the unit:
  « Molten » (« Molten Xyther 1:40 »).
- A molten unit is never merged any more (Mazar 2026-11-21): a merge takes only units not molten; one that never gets
  its units says why: « Never starts: 1 Xyther missing (1 turned Molten). » (Mazar 2026-12-02). A Replicate copy
  can take it, for twice the top bar energy (patch of 2026-08-11, checked by Mazar): a unit not molten goes first, the
  cheaper; the panel of the copy tells the energy it spent. « Copy a Molten unit » in the panel of a copy of a Roller,
  Xyther or Spectron (Mazar 2026-12-02) makes it take a molten unit only, waiting for one (« Never starts: no
  Molten Xyther to replicate. » when none comes); the timeline reads « Replicate Molten Xyther », the link keeps it
  (`[ref, -2, at, 2]`), another target drops it. The copy of a molten unit comes out molten (Mazar 2026-11-21):
  outlined in lava, never merged. Molten or not is what the unit was when the copy started: a unit that turns
  molten during its copy gives a copy not molten, at the price paid.
- Energy (Mazar 2026-11-21): each Molten Core has its own reserve, read in the data for the Molten Core only (the
  energy of an Idal Conduit is another matter): `startingEnergy` when its construction ends (100), `energy` its maximum
  (100), `energyRegen` a second (1). The recharge comes 3 s at a time, every 3 s (`MOLTEN_CORE_ENERGY_PULSE_SECONDS`,
  observed in game by Mazar 2026-12-02, not in the data), up to its maximum. A full Molten Core does not recharge:
  the first gain comes 3 s after the form that took it below 100, then every 3 s while it is below; the energy gained
  when an enemy unit dies on it stays out of the tool. A molten form is done in the first finished Molten Core, in lane
  order, with the energy for it (its pinned one alone when pinned), which spends it; when none has enough, it waits:
  « waits Molten Core energy » in its panel, « never enough Molten Core energy » if it never starts. On the timeline a
  form shows no wait, for now (Mazar 2026-12-02): no click mark, no dotted line, no « +0:51 ». The tile and the panel
  of a molten form show its energy.

### World Forge and talents

- The World Forge researches 3 upgrades of its group (`EXCLUSIVE_GROUP_LIMITS`): a 4th one is refused, « At most 3 of
  this group: Damage, Vitals and Weapon Range are already in the build. ».
- Misc talents: Instant Power Core (a Power Core is ready at its start), Overclocked Production, Improved Systems,
  Efficient Replication.

## Misc steps

The tool does not simulate XP: the player places, at the time they choose, the talents that change the economy, the
Tower XP creeps (8 Elder Arkanid × 5 Hexite, no respawn) and, for the Protectorate, the Reinforcements. Their
numbers come from the wiki values of the talent (`game-data/game-data.misc.ts` says which, with their status and owner), or
from `game-data.misc.ts` itself for an event.

1. A Misc step is no order. It is kept in `timed` like a building, but the engine applies it from its own list: no
   queue, no reservation, no start priority, and the loops never wait for it.
2. At each tick, after the orders that end and before the starts, every Misc step whose time has come is applied, by
   time then place in `timed`. A Reinforcements whose whole group does not fit in the free supply waits and is tried
   again at the next tick.
3. A talent or an event applies at its time; a Reinforcements at the first tick at or after it where the supply allows.
4. One helper gives the cost of an order and one its duration, read when it starts: the multipliers of the applied
   talents that target it, multiplied together. An order already started keeps its cost and time.
5. Flux income: the harvesters × (1 + the Flux income percents / 100), one formula for the income and the start checks.
6. Free units: no cost, no supply check (Reinforcements aside), their supply counted, even over the cap: the next paid
   units then wait for supply. Free harvesters (Lore of Flux: one Flux node of them, the Harvesters per
   node of the faction) join the harvesters, never past the harvester cap, and the harvester steps keep room for them
   under that cap.
7. The skipped start checks never jump over the time of a Misc step.
8. The simulation ends when every order is done and no Misc step is still to come. A Reinforcements still held by the
   supply then never applies: « Never applies: not enough free supply for 12. ».

A talent is allowed once (« Already in the build. »), an event as often as wanted. Entrenched Hideouts raises the
Outposts allowed to 3. Unending Army makes one Thrall per faction unit made after it (no harvester, no hero, no
recruit); Hounds of War one Hound per recruit of the Valkaru War Vault.

In the link, a faction talent is `t.<slug>`, a mercenary talent `mt.<slug>`, an event `e.<slug>`: the link stays `3.`.
A Replicate copy is the queued tuple of its target with the producer `-2` (`[ref, -2]`); a merge has no producer.

## Editor

- Header: title and author (the browser tab, and so a bookmark, reads `{title} · Theorycraft`, `Theorycraft` without a
  title; the page served keeps `Theorycraft`); faction, mercenary (always one) and setup hero; Undo, Redo, **↺ Reset** (empties the build, Undo in its
  toast), **Copy as BO** and **⤴ Share** (copies the link).
- **Copy as BO** (off on an empty build) copies the build as a ```bo block to paste in a guide, the reverse of the guide
  import: a step clicked one second after the start of the item before it joins its group (`+`), or the trigger
  `(-> …)` of an earlier item; copies at the same time count (`2 Bestiary`); a unit in a loop is `(loop X)` on its
  building. A new group starts with `->` when the group before it is done, else `when X starts:`, `when X done:` or
  `when m:ss:`; a base opens a new phase. Wiki names only, `[kind]` when a name is shared; a name the guide parser
  cannot tell apart (Legion « Performance Enhancers ») is written as quoted text. No goal, no note, no setup hero, no
  talent nor event. A merge is written by its name (`Echo`), a copy `Replicate (on Synapse)`, copies of one target at
  the same time `2 Replicate (on Synapse)`; a guide reads `(on X)` back, after Replicate only.
- Timeline: one lane per building, in the order they begin, under the Hexite and Flux curves and the free supply
  (cap minus used, never below 0, hidden when the supply is not checked), with idle time, ready marks and the time
  cursor; orange lines where a mercenary slot can be spent. It fits the width up to 3 minutes; a longer build keeps
  3 minutes visible and scrolls sideways (scrollbar, Shift + wheel or trackpad), the lane names staying on the left.
  Its height stops at the bottom of the window, so the page does not scroll: the lanes scroll up and down inside it
  (wheel, scrollbar or trackpad), the axis staying on top. Hold the wheel button and move to pan both ways. Ctrl +
  wheel is the browser's zoom. The time cursor card shows only over the curves or the void of the
  lanes: it hides over any mark, its ✕ or a click handle, and while dragging. Hovering a step shows no tooltip.
  An empty build shows the timeline alone, no message; errors of no step are listed above the timeline. With a Misc
  step, a Misc lane comes right under the starting base: a diamond per talent or event at the time it applies, a
  point per free unit it made (neither moved nor deleted, a click on one selects its step).
- Colors: red only means an error. A step in error is filled red with « ✖ » before its name; researches and the
  buildings where they are done are indigo. A short or instant step keeps a chip wide enough for its icon, the start
  of its name and a click; when it runs over the next step of its lane, that step goes to the row below.
- Add panel, left of the timeline: Buildings, Units, Research, Merc and Misc, four cards a row; only the cards scroll,
  title, Find and tabs stay on top. ◂ at its top right folds it and the timeline takes the room; a narrow bar
  (▸ Add step) brings it back (for the page only). Two entities of a side with the same name show what they upgrade,
  else their kind: « Performance Enhancers (Thrall) », « Performance Enhancers (Steelsworn) ». Units: what the starting building makes first (harvesters, then the others), then
  the wiki order, then the Legion's Altar heroes, the Xol merges in a MERGE section (game menu order, their recipe
  « 2 Roller » in place of their supply). Research: by research building in the Buildings order, then by
  upgraded entity, tier and name; transformations after the research of the building they transform; no building last.
  Misc: the talents of the faction by level, then those of the mercenary, then the events; a Misc card shows its level
  and effects (« +2 Harvesters ») where the others show their cost. Xol: a TOP BAR section with the Replicate card, on
  the unit of the selected step (its energy shown); without a Xol unit step selected it is disabled. Costs one resource a line: Hexite, Flux, Supply.
- Selection: a click on a step selects it and opens its panel; Ctrl/Cmd or Shift + click adds or takes out a step
  (no panel); a press anywhere on the timeline but a step (curves, axis, void of the lanes, idle time) then a drag draws
  a rectangle that selects the steps it touches (added with Ctrl/Cmd/Shift). A click in the void or Escape clears the
  selection.
- Step panel (one step selected): its errors, **Click at** (`m:ss` or seconds, Enter or leaving the field records it,
  Escape restores it; optional for a unit, « As soon as possible » when empty), **Made in** for a unit, a
  transformation or a turret (Auto or one of the lanes able to make it), **Loop until the end** for a unit (« ∞ » before its name
  on the timeline; the copies of its loop can be neither moved nor deleted, a click on one selects the step), then its
  times read only: Click (only for a unit made as soon as possible: when it entered its building's queue; else the
  Click at field shows it), Start with why it waited (« Never starts » in red), Ready; **View on wiki** (new tab) and
  Remove. A Misc step: « Talent · Level 2 » or « Event », Click at, its effects, « Applied at 2:10 » (« Never
  applies » in red), View on wiki for a talent, Remove. A click on the setup hero opens its card, with the same link.
  A merge: « Merge · Molten Core », Click at, Inputs (the units it took, a click selects their step; else how many are
  free and which merges took the others), Cost, Start, Ready. A copy: « Replicate · Top bar », Click at, Target,
  Energy, Supply, Start, Ready. A unit a merge took: « Merged into » (« Echo 1:40 », « 1 of 2 · Gravitron 2:10 »).
  Neither has Made in nor Loop; dragged, they only move in time.
- Click handle: the click symbol of a step whose click waits (a building, research or transformation, or a unit with a
  time) turns the pointer into ↔; drag it sideways to move that step's time `at` alone, by whole seconds, between 0 and
  the end of the timeline, the dashed line on it (« Click 0:18 · starts ≈ 0:57 »). The step starts where the simulation
  puts it; the selection and the other steps stay. Escape cancels, a release in place changes nothing, Undo restores it.
- Drag a step sideways to move its time, with the whole selection when it is part of it: the click time of a building,
  research or transformation, the time `at` of a unit, becomes where its mark starts (its simulated start, else its
  click when it never starts) plus the whole seconds the pointer moved, wherever the step was grabbed; the dashed line,
  under the left edge of the dragged mark, shows the time the drop records. Units only,
  dropped over another lane able to make them all, are pinned on it and move in time as above, so the grabbed one lands
  under the pointer (a unit made as soon as possible gets a time); dropped straight up or down, they keep their time. A
  lane unable to make one of them refuses the drop. Drop a palette card on the timeline to add it at that time (a unit: on the lane under the
  pointer). A click on a card adds a building after the latest click of the build, a unit to the queue (on the selected
  building when it can make it, else Auto). Cards that cannot be added are disabled, with the reason in their tooltip.
- Right-click a step: Duplicate or Delete, on the whole selection when the step is part of it (else the step alone
  becomes the selection). Hovering a step shows a ✕ at its right end: it deletes that step alone, Undo in the toast.
- Keyboard, shown only in the right-click menu: Delete or Backspace removes the selection (a building takes its lane with
  it, Undo in the toast); Ctrl/Cmd + C copies it in memory; Ctrl/Cmd + V pastes it at the time under the pointer when it
  is over the lanes (else after the latest click), units on the hovered lane when it can make them; Ctrl/Cmd + D
  duplicates it in place; Ctrl/Cmd + Z, Ctrl + Y undo and redo; the letter of a card adds it.

### Add requirements

- The **Add requirements** box, at the top of Add step, left of ◂ (off by default, kept by the browser:
  `theorycraft.autoRequires.v1`): a card whose producer, requirements or research location are missing in the build
  adds them first, in their order, then itself, in one undo; the steps added are selected (US-010).
- Its tooltip is the one of Optimize (`control-tooltip/`, no native `title`), under the box, right edges aligned, at
  once on hover and keyboard focus, gone on leave, blur and Escape; the box's `aria-describedby` points to it while it
  shows (`OPTIMIZER_TEXTS.requiresTooltip`, two paragraphs).
- The buildings, researches and transformations go at the latest click of the build, the engine starts each one once
  its requirements are ready; the units go in Auto. Where one building of a list is enough (a requirement of a
  building, the tier of a recruit), the cheapest (Hexite + Flux) comes, the first on a tie, and none when the build has
  one already; a building made by a transformation comes with its transformation and counts its
  cost and the cost of the building it transforms (a Supply Platform, never a Sensor Platform). A research of unknown
  location comes alone.
- A merge comes with its inputs: the units of the build no merge takes first, then the steps that make the others,
  merges included, each with its own chain (a Paradox on an empty Xol build: World Forge and its chain, then 2 Xyther
  and a Defiant, 2 Spectron and a Synapse, a pack of Rollers and an Echo).
- When the steps to add cost Flux and the build has no harvester of the faction yet, a node of harvesters
  (`harvestersPerNode`, 3 Legion Labourers) comes too, before the first step that costs Flux, in the same undo: a
  Terror Tank on an empty Legion build then starts with its whole chain. This holds for a card with nothing else
  missing too.
- When the supply is checked and the setup hero, the build and the steps to add pass the cap, the cheapest supply
  building of the faction comes right before the step that passes it, as many as it needs, up to 200. The supply of
  the build counts every step once, a loop included.
- Every card of every faction and mercenary side is clicked so on an empty build in
  `catalog/catalog.requires.all.data.test.ts`: every step added starts, without error, and every recruit comes with a
  building of its tier.
- The card stays off for a unit no building is known to make (its reason is kept), and when the chain would pass 200
  steps (« Build is full »).

## Optimize

**Optimize**, at the top right of the timeline, replaces the build by one that gets its units out earlier, in one
undo (US-010). No setting, no preview.

- What keeps its order: every step of the build but its harvesters and supply buildings (bases, buildings, Altar
  heroes, researches, transformations, units, merges, mercenary buildings and recruits) starts in the order of the
  original build. Each may start earlier, never ahead of the one before it: the expand placed after the second hero
  stays after it. The talents and events (Misc), the Replicate copies, the Xol molten forms (Mazar 2026-12-02) and the
  steps of unknown duration keep their time: a molten form set by the player keeps it, one as soon as possible stays so.
- What moves: the harvesters and supply buildings of the build, anywhere. No step of the build ever leaves: each keeps
  its uid, its pin and its loop.
- What it may add, 12 steps at most (`MAX_ADDED_STEPS`) and never past 200: harvesters of the faction up to their cap,
  the cheapest supply building of the faction when the supply is checked, and units on a producer of the build (the
  unit it makes most, else one it can make), anywhere, never reordering the steps of the build. Never a base, another
  building, a recruit nor a hero.
- Supply buildings it added: once the search ends, the same rule as Rework (see Rework) takes out the ones the build
  never needs.
- A genetic search (after EvolutionChamber and SCFusion) runs in Web Workers, one core left to the page and 4 workers
  at most, each from its own seed: the hash of the link plus its index. The same build gives the same result.
- A candidate is the steps of the build in their order, the harvesters, supply buildings and added steps placed among
  them. One simulation (`simulateForScore`: the loop of `simulateBuild` without samples nor waits) chains it, each step
  clicked once the one before it has started; those click times, to the whole second, become the times of the build,
  which is simulated again to be scored. A step that starts there ahead of the one before it is clicked at the start of
  that one, 10 times at most (`MAX_ORDER_FIXES`). A time `at` of a unit that the score does not need is taken out at
  the end.
- Score: weight × (Done − ready time) over the orders ready by the Done of the original build, loop copies included. A
  unit weighs 20 + 10 × its tech depth + its Flux / 100 (9 at most), a base 15, a research or a transformation 5, a
  harvester 5; buildings and supply buildings 0, their delay is paid on the units. Tech depth: the buildings of its
  chain of requirements from the starting base, supply buildings aside (Thrall 1, Terror Tank 3); a recruit counts its
  mercenary building and the chain of its tier (Legion: Corsair Rover 2, Flamer 4). A unit made by the building of its
  name (Terror Tank, Strider) weighs as a unit.
- Refused: a step in error, a step that never starts, a Done later than the original one, a base ready later than in
  the original build (the n-th base against the n-th ready time of the original), and a step of the build that starts
  ahead of the one before it (two may start at once). A base may come earlier; a harvester may come later, its weight
  alone holds it.
- Xol molten forms keep their time and never start later than in the original build. A Molten Core may move like any
  building: earlier when a form gains by it, later when no form needs it before the Done (Mazar 2026-12-02).
- Legion turrets (Mazar 2026-12-02): Optimize and Rework click a turret at its start, never while its Terror Tank or
  Dreadnought is still built, since in the game it is ordered once the unit is out; again after the last passes, which
  may delay the unit. A turret pinned on a unit stays on it. A turret weighs as a research (`RESEARCH_WEIGHT`, the
  Researches priority): the search no longer delays one for free.
- Budget: every worker stops once the best score of all of them has not risen for 15 generations of the furthest one,
  or after 6 s; a worker also stops alone after 15 generations without gain of its own. Population 20, 2 kept as they
  are, tournament of 3, a crossover that takes the place of each harvester and supply building of the build from one
  parent or the other, 1 to 3 mutations a child (swap two of them, shift one 1 to 5 places, add a harvester, a unit or
  a supply building, remove an added step). The Legion opening of the tests stops after about 2 s with 4 workers.
- The builds of the workers are simulated again on the page by `simulateBuild`: the best one applies only when it
  scores higher than the original, and the Before / After card opens, Undo in it. Toast without Undo otherwise:
  `Done 6:42 · no gain`, `Optimize failed. Build unchanged.` when a worker fails.
- While it searches, the timeline is blurred under `Optimizing… n %` and **Stop** (or Escape): the best build found so
  far applies if it gains. The header, Add step and the shortcuts wait; the overlay stays 1.5 s at least. A build
  changed meanwhile (another address) cancels the search.
- Off on an empty build (`Empty build.`), with a step in error (`Steps in error.`), with only steps that never move
  (`No step to optimize.`) or without Web Workers (`Not supported by this browser.`).
- Tooltip (`control-tooltip/`, shared with Add requirements), at once on hover and keyboard focus, gone on leave, blur
  and Escape, never during a search: the name, a few short paragraphs on what it does that need no other tooltip
  (`OPTIMIZER_TEXTS.buttonTooltip`, one paragraph per entry), then the reason it is off in orange. Under the button,
  right edges aligned, narrower rather than closer than 8 px to the left of the screen; the button's
  `aria-describedby` points to it while it shows. No native `title`.
- Limits: the weights, the budget and the added steps are provisional (`optimizer/optimizer.constants.ts`).

## Rework

**Rework**, just left of Optimize, may change the build itself: one click, the result applies, Undo brings the build
back (US-010, lot 6).

- What moves: every step of the build, in any order (a mercenary building may come ahead of the Barracks), each after
  what it needs (producer, requirements, research location, merge inputs). The talents and events (Misc), the
  Replicate copies, the molten forms and the steps of unknown duration keep their time, as with Optimize.
- What it may add: the same steps as Optimize, 12 at most, and up to 3 copies of a producer building of the build
  within that count (lot 9, `MAX_ADDED_PRODUCERS`). A copy is a building of the build that makes a unit of the build
  (a Bestiary looping Exalted, a mercenary building with its recruits), never a base, a supply building, a building that
  is a unit nor a building the build does not hold yet. Each copy gets the units that type makes in the build, in their
  form: one loop when the build loops that unit, else as many units as a building of that type makes in the build. A
  copy of a building that makes a Flux unit spends the Flux that piles up; a lack of Flux stays the harvesters' job.
  One mutation adds a copy with its units, another removes a copy with its units; the repair places a copy after its
  requirements and its units after it, the supply as for any unit, and removes a copy left without a unit. With ★,
  the copies count in the 30 added steps. Optimize never adds one.
- Supply buildings it added (Optimize too, Kieirra 2026-11-30): once the search ends, an added supply building leaves when the build scores as well
  without it, the latest one first (the cap was never reached before the end without it), or when the last supply
  building of the build of its entity clicked after it can take its time instead. With Hexite to spare an added supply
  building costs the score nothing, so the search used to keep some by chance, the more with ★ (30 added steps).
- What it may remove: a copy of a producer building the build holds more than once (a third Bestiary the Flux cannot
  keep busy), never the last copy, never a base, never a building a step is pinned on, never a building a
  transformation of the build applies to (which copy it transforms is the engine's choice). Units, researches, heroes
  and bases never leave. With ★ targets, also any step no target needs (see Targets and priorities). A copy of a
  building it removes a step of leaves with its units: removing one and copying it brings nothing (lot 9).
- Click times (Kieirra 2026-11-30): queuing a unit costs nothing, so a unit in a loop never gets a time `at`, and a
  unit in a queue keeps one only for a real delay, when the simulation changes without it. Buildings and researches
  keep their click as soon as it is possible. Once cleaned, the simulation is exactly the one of the best build found
  (same start and end of every order, same score).
- Score, horizon, bases never later and budget: those of Optimize, without its order of the steps.
- Never below Optimize: each worker first runs the search of Optimize from the same seed, until it stalls for 15
  generations or half the time budget (`SEEDING_SHARE`); its best build is kept, and the search goes on from it and
  from the original build with every step free. The best of the two applies. The generations of that first search
  never stop the other workers.
- The builds of the workers are simulated again on the page: a step of the build may only be missing when it was
  removable and another copy of it stays. The added and moved steps are selected. Moved: the fewest steps of the
  build to move from its start order to the new one, the n-th copy of an entity against the n-th one.
- Applied: the Before / After card, as with Optimize. Toast without Undo otherwise: `Done 6:42 · no gain`,
  `Rework failed. Build unchanged.` when a worker fails.
- Same overlay under `Reworking… n %`, Stop, Escape, minimum duration and reasons to be off as Optimize; both buttons
  are off while either searches. Same tooltip as Optimize, its text understood alone
  (`OPTIMIZER_TEXTS.reworkTooltip`): `… harvesters, supply buildings and extra production buildings are added where they
  help …`.
- Measured (vitest, Node, 4 islands one generation each in turn, time of the longest one): Legion opening 3.1 s, score
  14316 → 20935 (Optimize 20771), 7 moved; expand 6.0 s, 63267 → 93402 (Optimize 91215), 12 moved; two heroes then an
  expand 4.6 s, 48002 → 82685 (Optimize 81147), 11 moved.
- Measured with the copies (lot 9, vitest, Node, 4 seeds, 25 generations a phase, longest search): one Bestiary looping
  Exalted until an expand at 7:00, Done 8:00 → 6:01, a 2nd Bestiary looping Exalted and one Idal Conduit it needs,
  Exalted at 3:00 / 5:00 from 3 / 8 to 7 / 15, 2.3 s; one Barracks looping Dark Disciples on 6 Legion Labourers, a 2nd
  Barracks looping them, 6 → 9 Dark Disciples, Flux at the end 930 → 317, 2.9 s; one Bestiary looping Mammoths on 2
  Legion Labourers, no Bestiary added, 2.4 s. The builds of `optimizer.rework.data.test.ts`: 2.0 s (a 2nd Barracks with
  its Thralls ahead of the outpost) and 1.3 s, as before.

## Before / After

A card compares the build before an Optimize or a Rework that changed it with the build applied (US-010, lot 7,
`optimizer/before-after/`). It opens by itself at the end of the run, under the buttons, right edges aligned.

- Header: the button run, then `12 moved · 1 removed · 2 added`, a count at 0 left out; a building Rework added counts
  in `added`.
- Rows, by priority: the ★ targets (lot 8); `Done`; the copies of each production building when their count changes
  (`Bestiary` `×1` `×2`, lot 9: more in green, fewer in orange); each base (`Garrison Tower`, then `Garrison Tower #2`); each hero; each Xol molten form
  (`Molten Xyther`, then `Molten Xyther #2`; frozen, a form only comes earlier, Mazar 2026-12-02); each Legion turret
  (`Gatling Gun`, then `Gatling Gun #2`, Mazar 2026-12-02); the first of each unit
  type (`1st Exalted`), deepest tech first; the units ready at 1/3 and 2/3 of the original Done, to the minute
  (`Exalted at 4:00 / 8:00`), for the unit with the most ready at the end of the original build and for the harvesters;
  the first of each tech building (one another entity requires), bases, supply buildings and harvesters aside.
- The n-th ready order of an entity faces the n-th one of the other build, never by uid: Rework moves and removes steps.
  Both builds are simulated on the page by `simulateBuild`.
- Only the rows that change (1 s or 1 unit), 8 at most: past 8, the rows that get worse are kept first, then the ones
  that get better, in their priority order. `-` when a side has no such order. ▲ better (earlier, more units) in green,
  ▼ worse in orange; counts summed, a tie read on the last marker.
- **Undo** in the card replaces the toast with Undo. ✕, Escape or a press outside closes it (a press on a mark of the
  timeline keeps it).
- The **i** left of Rework (`aria-label="Before / After"`) opens or closes it (`aria-expanded`, `aria-controls`);
  hovering the i shows it while the mouse stays on the i or the card. A thin circled i of 15 px, no button frame, no
  native `title`: muted, in the accent colour on hover, keyboard focus and while the card shows. Both go with any change of the build, Undo, and
  any new run; neither shows during a run.

## Targets and priorities

Steps prioritized with ★ (targets in the code) and the priorities of the score steer Optimize and Rework (US-010, lot
8).

- A prioritized step carries its rank (`targetRank` on a `TimedStep` or a `QueuedStep`): the ★ come out in the order
  of their ranks, a tie (a duplicated step) in the order of the build. A rank on the step rather than a list in the
  build: removing a step takes it out of the order by itself, undo and redo bring it back with it, and a uid given
  again later can never inherit a ★. A ★ only comes from the right-click menu of a mark (Kieirra 2026-11-30):
  **Prioritize ★** on the right-clicked step alone, after the ★ there are, or **Unprioritize ★** when it is prioritized
  already, in one undo, never on the rest of the selection. Add requirements, Optimize and Rework never mark a step,
  neither the step of the card nor the steps they add. A ★ on a unit in a loop aims at the first unit of the loop, its
  step: the score and the Before / After card read its first ready time, never a copy. A full yellow star (#facc15, `PRIORITY_STAR_COLOR`) with a thick black outline (SVG, `paint-order: stroke`,
  `priority-star/`) sits on the top left corner of the mark (never its copies), over it, so the mark keeps its size;
  the step panel shows it before the name, and the mark is read `Prioritized …`. The menus and the card keep the ★
  character, in yellow (`star-text/`). The tooltips of Optimize and Rework say `It follows the priorities set in the
  Rework menu. Steps you mark with ★ from their right click menu come out first.` Duplicate copies the mark, a paste does not.
- Link: a 9th element of the tuple lists the indexes of the ★ in `timed` then `queued`, in their order, left out
  without any. A link of 8 elements stays valid, and a list in the order of the build gives that order; an index that
  is no whole number is skipped, an index met again keeps its first rank. About 5 characters a ★.
- Fitness with ★ (`toFitness`, `compareFitness`): the ready time of the ★ n°1 first (earlier is better), then the n°2,
  and so on, then the usual score. Kept apart, never added into one number: exact whatever the count of ★. A ★ never
  ready refuses the run; a ★ with no order (a talent, an event) has no ready time. No weight between ★. The other
  refusals stay: Done after the original one, a base later than in the original build, an anchor out of order with
  Optimize.
- Rework with targets may also remove any step no target needs (`optimizer.targets.ts`): what a target needs is its
  producer (or the building it is pinned on), its requirements and groups of which one is enough (`requiresOneOf`),
  its research location, its merge inputs, and what each of those needs. A need only one entity of the build meets
  takes it at once; a need with several waits, since another target may bring one of them, the cheapest being taken
  when nothing else is left. An empty build, Add requirements on a Corsair Rover (a Barracks for its tier) then on an
  Exalted (a Bestiary, of the tier too): Rework removes the Barracks. Never removed: a target, a base, a talent, a Misc
  step, a Replicate copy, a harvester or a supply building (the Flux and supply the targets need, which the search adds
  and moves), a building a step is pinned on, a building a transformation applies to. Without target, only the
  duplicate producer buildings, as before.
- Economy: Rework with targets may add 30 steps (`MAX_TARGET_ADDED_STEPS`), the units staying under 12.
- Priorities: the ▾ glued right of Rework opens a card under it, right edges aligned: when the build has ★, the fixed
  `★ Prioritized steps` title and one row a ★ (`Exalted`, `Exalted #3` when several Exalted are prioritized: the 3rd
  Exalted of the build), in their order, moved like the categories (an undo entry of the build, and in its link); then
  `High-tech units`, `Heroes`, `Low-tech units`, `Bases`, `Researches`, `Harvesters`, moved
  by their handle ⠿ (pointer events) or Alt+↑ / Alt+↓ on a focused row, the new rank announced politely; **Reset**
  brings the default order, **Rework** runs and closes. Escape or a press outside closes it. A click on Rework runs
  with the order kept by the browser (`theorycraft.priorities.v1`, any odd value read as the default order). The
  priorities apply to Optimize and Rework both.
- Weights: the default order keeps the weights of Optimize exactly. Another order weighs each category 4 times the one
  ranked below (1, 4, 16, 64, 256, 1024); within a category, a unit keeps its tech depth and Flux as a factor from 1 to
  2. A unit is high-tech from tech depth 2: Legion Mammoth, Dark Disciple, Storm Bringer, Terror Tank; Protectorate
  Sentinel, Predator, Cyclops, Griffin; Grell Mandragora, Skrell, Keeper; Xol Echo, Defiant, Paradox. Thrall, Exalted,
  Commando, Stinger, Roller and the scouting drones are low-tech. Heroes are their own category.
- Before / After: one row a ★ in their order (`★ Exalted #3`, its step against itself: a ★ is never removed) first,
  before `Done`, counted in the 8 rows and never cut.
- Measured (vitest, Node, 4 seeds, 25 generations a phase): Rover then Exalted, ★ 1:26 and 1:59 → 1:26 and 1:23, the
  Barracks removed; the other order, ★ 1:59 and 1:26 → 1:15 and 1:38. 4 Exalted then Kraegar (setup hero Galavax),
  1:33, 2:01, 2:29, 2:57, 3:04 → 1:15, 1:43, 2:11, 2:49, 2:59; Kraegar first, 3:04 → 2:52, the Exalted at 1:23, 1:51,
  2:19 and 2:51. Longest search 1.2 to 2 s (2.8 s under the time budget of the page, 6 s at most).

## Data and values

- Game data: `data/wiki/` (read only), Steam build in `data/wiki/source.json`.
- Values the data does not give yet: `game-data/game-data.constants.ts` (each with its owner: Mazar or Kieirra).
- Rules of the engine: `rules/rules.data.ts`, each with its status (confirmed or provisional) and a note.

Open data points:

- **PO8**: the research locations of Grell are deduced from the data, to be confirmed by Kieirra; `veterancy` of the
  Protectorate and Grell Biomass Healing have none and are left out;
- **PO10**: some units have no producer in the data (Arkanid, Seedling, Valkaru Beast);
- **PO11** (Mazar 2026-11-21): the Molten forms. The data gives the energy of the Molten Core (`startingEnergy`,
  `energy`, `energyRegen`); not yet the energy a form costs: 50 per Roller, 100 per Xyther or Spectron
  (`MOLTEN_ENERGY_COSTS`), only Roller, Xyther and Spectron can be molten. Observed in game by Mazar (2026-12-02), not
  in the data: the recharge comes 3 at a time every 3 s, starting 3 s after the first form that takes a full Molten Core
  below its maximum (`MOLTEN_CORE_ENERGY_PULSE_SECONDS`); the energy is taken when the unit walks into the Molten Core,
  at the start of the form, and the form takes 3 s (`MOLTEN_DURATION_SECONDS`). From its start the unit is never merged;
  it is molten at the end, so a copy waits while its unit is in the Molten Core. The energy gained when an enemy dies on
  it stays out of the tool; a molten unit is never merged, a copy of it costs twice the energy.
- Xol: the max of 4 production charges and the merge always in a power field are provisional (Kieirra 2026-11-20); the
  top bar energy is not simulated. Unmerge, Anrubic merges and Replicate on mercenary units are left out.
- The upgrades no building can host are absent from the tool for now (Grell Biomass Healing, Protectorate Veterancy).
  The upgrades done on a unit are on it: the Legion turrets on the lane of their Terror Tank or Dreadnought. The Xol
  molten forms are on the lane of their Molten Core, linked to the unit they mark.
- A unit made only by the building of its name is that building (Dreadnought, Terror Tank, Strider): the unit is absent,
  the building keeps its own cost and time and takes the unit's supply when it starts.
- Legion turrets (Mazar 2026-11-21): cost and time from the `turrets` of the unit (100 Flux, 20 s each), slots from its
  `maxTurrets` (Terror Tank 4, Dreadnought 2).

## Code

- `src/build-order/`: the tool, one folder per component or concern (`engine`, `timeline`, `build-editor`, `link`,
  `optimizer`, …).
- `src/pages/build-order/`: the page and the catalog of each side (`/build-order/<side>.json`).
- Files stay under 250 lines.

Checks, all expected to pass:

```sh
pnpm check
pnpm typecheck
pnpm test
pnpm build
pnpm check:variables
```
