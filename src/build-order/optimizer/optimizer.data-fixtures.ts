// Test fixtures only (US-010, lot 9): runs of the page on the real data, read from `data/wiki/`.
import { createSimulationContext } from '../engine/engine.ts';
import { getCatalogWithMisc, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { toOutcome } from './hooks/use-optimizer.helpers.ts';
import { NO_GAIN_GENERATIONS } from './optimizer.constants.ts';
import { createIsland, endSeeding, evolve, isSeeding, toBestBuild } from './optimizer.search.ts';
import type { Build } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { OptimizerMode } from './optimizer.types.ts';

// Lot 9: Legion timed steps, Legion Labourers, then one unit in a loop.
export const toLegionLoop = (timed: [string, number][], labourers: number, loopId: string): Build => {
  const built = toBuild('the-legion', null, timed, Array<string>(labourers).fill('the-legion/unit/legion-labourer'));
  return { ...built, queued: [...built.queued, { uid: `u${labourers + 1}`, entityId: loopId, repeat: true }] };
};

export const toLegionContext = (build: Build) => createSimulationContext(build, getCatalogWithMisc('the-legion'), null);

// The catalogs of the editor for the faction and the mercenary of the build, their Misc steps included.
export const toPageContext = (build: Build) =>
  createSimulationContext(build, getCatalogWithMisc(build.factionId), build.mercenaryId ? getCatalogWithMisc(build.mercenaryId) : null);

const GENERATIONS = 25;

// A worker of the page, as in `optimizer.rework.data.test.ts`: Optimize stops after NO_GAIN_GENERATIONS without gain
// (GENERATIONS at most); Rework runs that same search first, then up to GENERATIONS more with every step free.
const searchOnce = (build: Build, context: SimulationContext, mode: OptimizerMode, seed: number) => {
  const island = createIsland({ build, context, mode }, seed);
  while (island.generation < GENERATIONS && island.noGain < NO_GAIN_GENERATIONS && (mode === 'optimize' || isSeeding(island))) {
    evolve(island, 1);
  }
  if (mode === 'rework') {
    endSeeding(island);
    const end = island.generation + GENERATIONS;
    while (island.generation < end && island.noGain < NO_GAIN_GENERATIONS) evolve(island, 1);
  }
  return toBestBuild(island).build;
};

// The builds of 4 workers (seeds 1 to 4), the best one kept as on the page.
export const runOnPage = (build: Build, mode: OptimizerMode, context: SimulationContext = toPageContext(build)) =>
  toOutcome(
    build,
    [1, 2, 3, 4].map((seed) => searchOnce(build, context, mode, seed)),
    context,
    mode,
  );

// The original build without gain.
export const runOnLegion = (build: Build, mode: OptimizerMode) => runOnPage(build, mode, toLegionContext(build)).build ?? build;
