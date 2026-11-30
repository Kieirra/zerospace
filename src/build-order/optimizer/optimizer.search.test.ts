import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { MAX_SEARCH_MS, NO_GAIN_GENERATIONS, POPULATION_SIZE } from './optimizer.constants.ts';
import { createIsland, evolve, isSearchOver, toBestBuild } from './optimizer.search.ts';
import { OPENING, toTestProblem } from './optimizer.test-fixtures.ts';

const { context } = toTestProblem();
const search = (seed: number, generations: number) => {
  const island = createIsland({ build: OPENING, context }, seed);
  return { island, progress: evolve(island, generations) };
};
// Searched when the module loads: the search stays out of the 5 s of `it`.
const tenGenerations = search(1, 10);
const [sameSeed, sameSeedAgain] = [search(5, 8), search(5, 8)];

describe('Search of an island (US-010)', () => {
  it('should start from the original build and mutants of it', () => {
    const island = createIsland({ build: OPENING, context }, 1);

    expect(island.population).toHaveLength(POPULATION_SIZE);
    expect(island.population[0].genome).toEqual(island.problem.genome);
    expect(island.best.score).toBeGreaterThanOrEqual(island.population[0].score);
  });

  it('should never lose its best score, and count the generations without gain', () => {
    const { island, progress } = tenGenerations;
    const original = createIsland({ build: OPENING, context }, 1).best.score;

    expect(progress.generation).toBe(10);
    expect(progress.bestScore).toBeGreaterThanOrEqual(original);
    expect(progress.noGain).toBeLessThanOrEqual(10);
    expect(island.population).toHaveLength(POPULATION_SIZE);
  });

  it('should start the anchors of the original build in their original order', () => {
    const { island } = tenGenerations;
    const { steps } = simulateBuild(toBestBuild(island).build, context);
    const starts = island.problem.anchorUids.map((uid) => steps.find(({ stepUid }) => stepUid === uid)?.startAt ?? Infinity);

    expect(island.best.score).toBeGreaterThan(-Infinity);
    expect(starts).toEqual(starts.toSorted((a, b) => a - b));
  });

  it('should give the same build for the same seed', () => {
    expect(toBestBuild(sameSeed.island)).toEqual(toBestBuild(sameSeedAgain.island));
  });

  it('should stop after the generations without gain or the time budget', () => {
    expect(isSearchOver({ noGain: NO_GAIN_GENERATIONS - 1 }, MAX_SEARCH_MS - 1, MAX_SEARCH_MS)).toBe(false);
    expect(isSearchOver({ noGain: NO_GAIN_GENERATIONS }, 0, MAX_SEARCH_MS)).toBe(true);
    expect(isSearchOver({ noGain: 0 }, MAX_SEARCH_MS, MAX_SEARCH_MS)).toBe(true);
  });
});
