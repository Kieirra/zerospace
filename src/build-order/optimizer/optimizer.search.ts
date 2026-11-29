import { ELITE_COUNT, MUTATIONS_PER_CHILD, NO_GAIN_GENERATIONS, POPULATION_SIZE, TOURNAMENT_SIZE } from './optimizer.constants.ts';
import { evaluate, toFinishedBuild } from './optimizer.evaluate.ts';
import { toGenomeKey } from './optimizer.genome.ts';
import { crossover, mutate } from './optimizer.operators.ts';
import { toProblem } from './optimizer.problem.ts';
import { createRandom } from './optimizer.random.ts';
import { repair } from './optimizer.repair.ts';
import type { Build } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Random } from './optimizer.random.ts';
import type { Gene } from './optimizer.types.ts';

interface Scored {
  genome: Gene[];
  score: number;
}

// One population evolving on its own (US-010): pure and synchronous, the worker calls `evolve` by slices.
export interface Island {
  problem: Problem;
  random: Random;
  population: Scored[];
  // Score by genome key: a genome met again is not simulated again.
  cache: Map<string, number>;
  best: Scored;
  generation: number;
  // Generations since the best score last rose.
  noGain: number;
}

export interface IslandProgress {
  generation: number;
  noGain: number;
  bestScore: number;
}

// The original build and mutants of it: the search never ends below the original order.
export const createIsland = (input: { build: Build; context: SimulationContext }, seed: number): Island => {
  const problem = toProblem(input.build, input.context);
  const random = createRandom(seed);
  const cache = new Map<string, number>();
  const original = { genome: problem.genome, score: scoreGenome(problem.genome, problem, cache) };
  const island: Island = { problem, random, cache, population: [original], best: original, generation: 0, noGain: 0 };
  while (island.population.length < POPULATION_SIZE) {
    const mutant = repair(mutateTimes(problem.genome, island), problem);
    island.population.push({ genome: mutant, score: scoreGenome(mutant, problem, cache) });
  }
  island.best = toBest(island.population);
  return island;
};

// Elitism, tournament, crossover, mutations and repair, `generations` times.
export const evolve = (island: Island, generations: number): IslandProgress => {
  for (let count = 0; count < generations; count += 1) {
    const ranked = [...island.population].sort(byScore);
    const next = ranked.slice(0, ELITE_COUNT);
    while (next.length < POPULATION_SIZE) {
      const first = tournament(ranked, island.random);
      const second = tournament(ranked, island.random);
      const child = repair(mutateTimes(crossover(first, second, island.random), island), island.problem);
      next.push({ genome: child, score: scoreGenome(child, island.problem, island.cache) });
    }
    island.population = next;
    island.generation += 1;
    const best = toBest(next);
    if (best.score > island.best.score) {
      island.best = best;
      island.noGain = 0;
    } else {
      island.noGain += 1;
    }
  }
  return { generation: island.generation, noGain: island.noGain, bestScore: island.best.score };
};

// A worker stops after NO_GAIN_GENERATIONS generations without gain, or its time budget.
export const isSearchOver = ({ noGain }: Pick<IslandProgress, 'noGain'>, elapsedMs: number, maxSearchMs: number) =>
  noGain >= NO_GAIN_GENERATIONS || elapsedMs >= maxSearchMs;

// The build of the best genome after the finishing pass; the original build when no candidate is valid.
export const toBestBuild = (island: Island) => {
  const { build } = evaluate(island.best.genome, island.problem);
  return build ? toFinishedBuild(build, island.problem) : { build: island.problem.base, score: -Infinity };
};

const scoreGenome = (genome: Gene[], problem: Problem, cache: Map<string, number>) => {
  const key = toGenomeKey(genome);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const { score } = evaluate(genome, problem);
  cache.set(key, score);
  return score;
};

const mutateTimes = (genome: Gene[], { problem, random }: Island) => {
  const times = MUTATIONS_PER_CHILD.min + random.int(MUTATIONS_PER_CHILD.max - MUTATIONS_PER_CHILD.min + 1);
  let mutated = genome;
  for (let count = 0; count < times; count += 1) mutated = mutate(mutated, problem, random);
  return mutated;
};

const tournament = (ranked: Scored[], random: Random) => {
  let best = random.pick(ranked);
  for (let count = 1; count < TOURNAMENT_SIZE; count += 1) {
    const other = random.pick(ranked);
    if (byScore(other, best) < 0) best = other;
  }
  return best.genome;
};

const toBest = (population: Scored[]) => population.reduce((best, scored) => (byScore(scored, best) < 0 ? scored : best));

// Highest score first; -Infinity compared without NaN.
const byScore = (a: Scored, b: Scored) => (a.score === b.score ? 0 : a.score > b.score ? -1 : 1);
