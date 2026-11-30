import { describe, expect, it } from 'vitest';
import { createSimulationContext, simulateBuild } from '../engine/engine.ts';
import { getCatalog, getCatalogWithMisc, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { toOutcome } from './hooks/use-optimizer.helpers.ts';
import { NO_GAIN_GENERATIONS } from './optimizer.constants.ts';
import { isBaseDelayed, toBaseDeadlines, toScore } from './optimizer.score.ts';
import { createIsland, endSeeding, evolve, isSeeding, toBestBuild } from './optimizer.search.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { OptimizerMode } from './optimizer.types.ts';

const times = <T,>(count: number, value: T) => Array<T>(count).fill(value);
const OUTPOST = 'free-corsairs/building/free-corsair-mercenary-outpost';
const CITADEL = 'the-legion/building/citadel';
const BESTIARY = 'the-legion/building/bestiary';

// The mercenary building clicked at 2:30, after the Citadel: Optimize keeps it there, Rework may place it ahead.
const lateOutpost = toBuild(
  'the-legion',
  'free-corsairs',
  [
    ['the-legion/building/idal-conduit', 20],
    ['the-legion/building/barracks', 35],
    [CITADEL, 90],
    [OUTPOST, 150],
  ],
  [...times(6, 'the-legion/unit/legion-labourer'), ...times(4, 'the-legion/unit/thrall'), ...times(2, 'free-corsairs/unit/corsair-raider')],
);

// Three Bestiaries for three Mammoths and an Exalted in a loop on 3 Legion Labourers: the Flux cannot keep them busy.
const bestiaries = toBuild(
  'the-legion',
  null,
  [
    ['the-legion/building/idal-conduit', 20],
    [BESTIARY, 40],
    [BESTIARY, 45],
    [BESTIARY, 50],
    [CITADEL, 60],
  ],
  [...times(3, 'the-legion/unit/legion-labourer'), ...times(3, 'the-legion/unit/mammoth')],
);
const threeBestiaries: Build = { ...bestiaries, queued: [...bestiaries.queued, { uid: 'u7', entityId: 'the-legion/unit/exalted', repeat: true }] };

const GENERATIONS = 25;
// The seeds of 4 workers of the page.
const SEEDS = [1, 2, 3, 4];

// A worker of the page: Optimize stops after NO_GAIN_GENERATIONS without gain (GENERATIONS at most); Rework runs that
// same search first, then up to GENERATIONS more with every step free.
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

// The builds of the 4 workers, the best one kept as on the page.
const toCase = (build: Build) => {
  const context = createSimulationContext(build, getCatalogWithMisc('the-legion'), build.mercenaryId ? getCatalog(build.mercenaryId) : null);
  const original = simulateBuild(build, context);
  const deadlines = toBaseDeadlines(original, context.catalog);
  const scoreOf = (simulated: Build) =>
    toScore({ ...simulateBuild(simulated, context), isValid: true }, original.endTime, toWeights(context), deadlines);
  const outcomeOf = (mode: OptimizerMode) =>
    toOutcome(
      build,
      SEEDS.map((seed) => searchOnce(build, context, mode, seed)),
      context,
      mode,
    );
  const optimized = outcomeOf('optimize').build ?? build;
  const outcome = outcomeOf('rework');
  return { context, original, deadlines, scoreOf, optimized, reworked: outcome.build ?? build, outcome };
};

const startOf = (build: Build, context: SimulationContext, entityId: string) =>
  simulateBuild(build, context).orders.find((order) => order.entityId === entityId && order.occurrence === 0)?.startAt ?? Infinity;

describe('Rework on the real data (US-010, lot 6)', () => {
  const late = toCase(lateOutpost);
  const tooMany = toCase(threeBestiaries);

  it.each([
    { name: 'a late mercenary building', entry: late, build: lateOutpost },
    { name: 'three Bestiaries', entry: tooMany, build: threeBestiaries },
  ])('should score above the original and never below Optimize on $name, done by the original Done', ({ entry, build }) => {
    const result = simulateBuild(entry.reworked, entry.context);

    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(result.endTime).toBeLessThanOrEqual(entry.original.endTime);
    expect(isBaseDelayed(result, entry.deadlines)).toBe(false);
    expect(entry.scoreOf(entry.reworked)).toBeGreaterThan(entry.scoreOf(build));
    expect(entry.scoreOf(entry.reworked)).toBeGreaterThanOrEqual(entry.scoreOf(entry.optimized));
    expect(entry.outcome.kind).toBe('gain');
  });

  it('should start the mercenary building ahead of the Citadel, which Optimize never does', () => {
    const { context, reworked, optimized, outcome } = late;

    expect(startOf(reworked, context, OUTPOST)).toBeLessThan(startOf(reworked, context, CITADEL));
    expect(startOf(optimized, context, OUTPOST)).toBeGreaterThanOrEqual(startOf(optimized, context, CITADEL));
    // The fewest moves count the outpost or the Citadel, the one Rework moved further (a 2nd Barracks shifts the Citadel, lot 9).
    expect(outcome.reworked?.movedUids).toEqual(expect.arrayContaining([expect.stringMatching(/^b[34]$/)]));
  });

  it('should remove a Bestiary the Flux cannot keep busy, keeping the other two', () => {
    const { reworked, outcome } = tooMany;

    expect(reworked.timed.filter(({ entityId }) => entityId === BESTIARY)).toHaveLength(2);
    expect(outcome.reworked?.removedCount).toBe(1);
  });
});
