import { describe, expect, it } from 'vitest';
import { isMiscCategory } from '../build-order.helpers.ts';
import { createSimulationContext, simulateBuild } from '../engine/engine.ts';
import { getCatalogWithMisc, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { isBaseDelayed, toBaseDeadlines, toScore } from './optimizer.score.ts';
import { createIsland, evolve, toBestBuild } from './optimizer.search.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';

const times = <T,>(count: number, value: T) => Array<T>(count).fill(value);

// The Legion opening of `engine.factions.test.ts`, with a talent that must keep its time.
const opening = toBuild(
  'the-legion',
  null,
  [
    ['the-legion/building/idal-conduit', 20],
    ['the-legion/building/barracks', 35],
    ['the-legion/building/bestiary', 40],
    ['the-legion/building/citadel', 90],
    ['the-legion/upgrade/battle-frenzy', 140],
    ['the-legion/talent/improved-conduits', 30],
  ],
  [...times(6, 'the-legion/unit/legion-labourer'), ...times(4, 'the-legion/unit/thrall'), ...times(2, 'the-legion/unit/exalted')],
);
const context = createSimulationContext(opening, getCatalogWithMisc('the-legion'), null);

// An expand at 2:30 that the search delayed to 5:55 before the base rule (Kieirra 2026-11-29).
const expand = toBuild(
  'the-legion',
  null,
  [
    ['the-legion/building/idal-conduit', 20],
    ['the-legion/building/barracks', 35],
    ['the-legion/building/bestiary', 40],
    ['the-legion/building/citadel', 90],
    ['the-legion/building/garrison-tower', 150],
    ['the-legion/upgrade/battle-frenzy', 140],
    ['the-legion/building/idal-conduit', 110],
  ],
  [...times(6, 'the-legion/unit/legion-labourer'), ...times(8, 'the-legion/unit/thrall'), ...times(4, 'the-legion/unit/exalted')],
);

// Two heroes at the Altar, the setup one aside, then an expand at 5:00, after the second hero starts.
const heroesThenExpand: Build = {
  ...toBuild(
    'the-legion',
    null,
    [
      ['the-legion/building/idal-conduit', 20],
      ['the-legion/building/barracks', 35],
      ['the-legion/building/bestiary', 40],
      ['the-legion/building/citadel', 90],
      ['the-legion/building/altar', 140],
      ['the-legion/building/idal-conduit', 150],
      ['the-legion/building/idal-conduit', 160],
      ['the-legion/building/garrison-tower', 300],
    ],
    [
      ...times(6, 'the-legion/unit/legion-labourer'),
      'the-legion/hero/inquisitress',
      'the-legion/hero/galavax',
      ...times(4, 'the-legion/unit/thrall'),
    ],
  ),
  heroId: 'the-legion/hero/kraegar',
};
const heroesContext = createSimulationContext(heroesThenExpand, getCatalogWithMisc('the-legion'), null);

const isAnyBaseLater = (original: Build, optimized: Build, buildContext: SimulationContext = context) =>
  isBaseDelayed(simulateBuild(optimized, buildContext), toBaseDeadlines(simulateBuild(original, buildContext), buildContext.catalog));

const optimizeOnce = (build: Build, seed: number, generations: number, buildContext: SimulationContext = context) => {
  const island = createIsland({ build, context: buildContext }, seed);
  evolve(island, generations);
  return toBestBuild(island).build;
};

describe('Optimize on the real data (US-010)', () => {
  const original = simulateBuild(opening, context);
  const horizon = original.endTime;
  const weights = toWeights(context);
  // Searched when the module loads, like the other data tests: the search stays out of the 5 s of `it`.
  const optimized = optimizeOnce(opening, 1, 30);
  const again = optimizeOnce(opening, 1, 30);
  const expanded = optimizeOnce(expand, 1, 30);
  const result = simulateBuild(optimized, context);

  it('should give a build that scores at least as well, done by the original Done, without error', () => {
    const scoreOf = (simulated: typeof result) =>
      toScore({ ...simulated, isValid: true }, horizon, weights, toBaseDeadlines(original, context.catalog));

    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(result.endTime).toBeLessThanOrEqual(horizon);
    expect(scoreOf(result)).toBeGreaterThanOrEqual(scoreOf(original));
  });

  it('should keep every original step, its pin and its loop, and the talent at its time', () => {
    const steps = [...optimized.timed, ...optimized.queued];

    expect([...opening.timed, ...opening.queued].every(({ uid, entityId }) => steps.some((step) => step.uid === uid && step.entityId === entityId))).toBe(true);
    expect(optimized.timed.find(({ entityId }) => entityId === 'the-legion/talent/improved-conduits')?.at).toBe(30);
  });

  it('should give the same build twice with the same seed', () => {
    expect(again).toEqual(optimized);
  });

  it('should never have a base of the original build ready later', () => {
    expect(isAnyBaseLater(opening, optimized)).toBe(false);
    expect(toBaseDeadlines(simulateBuild(expand, context), context.catalog).get('the-legion/building/garrison-tower')).toHaveLength(1);
    expect(isAnyBaseLater(expand, expanded)).toBe(false);
  });
});

describe('Order of an optimized build on the real data (US-010, Kieirra 2026-11-29, réponse A)', () => {
  const isFree = (entityId: string, { catalog }: SimulationContext) => {
    const entity = catalog.get(entityId);
    return entity?.category === 'harvester' || (entity?.supplyProvided ?? 0) > 0;
  };
  const isMisc = (entityId: string, { catalog }: SimulationContext) => {
    const entity = catalog.get(entityId);
    return entity !== undefined && isMiscCategory(entity);
  };
  // The original steps but the harvesters, the supply buildings and the Misc ones, by their start in `build`; a tie keeps
  // the original order.
  const toOrder = (original: Build, build: Build, buildContext: SimulationContext) => {
    const startIn = (simulated: Build) =>
      new Map(simulateBuild(simulated, buildContext).steps.map(({ stepUid, startAt }) => [stepUid, startAt ?? Infinity]));
    const [startAfter, startBefore] = [startIn(build), startIn(original)];
    const startOf = (starts: Map<string, number>, uid: string) => starts.get(uid) ?? Infinity;
    return [...original.timed, ...original.queued]
      .filter(({ entityId }) => !isFree(entityId, buildContext) && !isMisc(entityId, buildContext))
      .map(({ uid }) => uid)
      .sort((a, b) => startOf(startAfter, a) - startOf(startAfter, b) || startOf(startBefore, a) - startOf(startBefore, b));
  };

  const cases = [
    { name: 'the Legion opening', build: opening, buildContext: context },
    { name: 'an expand', build: expand, buildContext: context },
    { name: 'two heroes then an expand', build: heroesThenExpand, buildContext: heroesContext },
  ].map((entry) => ({ ...entry, optimized: optimizeOnce(entry.build, 1, 30, entry.buildContext) }));

  it.each(cases)(
    'should keep the order of $name but its harvesters and supply buildings, all kept, scoring at least as well',
    ({ build, buildContext, optimized }) => {
      const original = simulateBuild(build, buildContext);
      const deadlines = toBaseDeadlines(original, buildContext.catalog);
      const scoreOf = (simulated: Build) =>
        toScore({ ...simulateBuild(simulated, buildContext), isValid: true }, original.endTime, toWeights(buildContext), deadlines);
      const uids = new Set([...optimized.timed, ...optimized.queued].map(({ uid }) => uid));
      const freeSteps = [...build.timed, ...build.queued].filter(({ entityId }) => isFree(entityId, buildContext));

      expect(toOrder(build, optimized, buildContext)).toEqual(toOrder(build, build, buildContext));
      expect(freeSteps.length).toBeGreaterThan(0);
      expect(freeSteps.every(({ uid }) => uids.has(uid))).toBe(true);
      expect(scoreOf(optimized)).toBeGreaterThanOrEqual(scoreOf(build));
      expect(isAnyBaseLater(build, optimized, buildContext)).toBe(false);
    },
  );

  it('should keep the expand after the second hero', () => {
    const optimized = simulateBuild(cases[2].optimized, heroesContext);
    const startOf = (uid: string) => optimized.steps.find(({ stepUid }) => stepUid === uid)?.startAt ?? Infinity;

    expect(startOf('b8')).toBeGreaterThanOrEqual(startOf('u8'));
  });
});
