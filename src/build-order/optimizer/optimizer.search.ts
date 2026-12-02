import {
  ELITE_COUNT,
  MUTATIONS_PER_CHILD,
  NO_GAIN_GENERATIONS,
  POPULATION_SIZE,
  SEEDING_SHARE,
  TOURNAMENT_SIZE,
} from './optimizer.constants.ts';
import {
  evaluate,
  scoreBuild,
  toFinishedBuild,
  withCleanClickTimes,
  withoutLoopTimes,
  withoutUselessSupply,
  withTurretsAfterUnits,
} from './optimizer.evaluate.ts';
import { toGenomeKey } from './optimizer.genome.ts';
import { crossover, mutate } from './optimizer.operators.ts';
import { toProblem } from './optimizer.problem.ts';
import { createRandom } from './optimizer.random.ts';
import { repair } from './optimizer.repair.ts';
import { REFUSED, compareFitness } from './optimizer.score.ts';
import type { Build } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Fitness } from './optimizer.score.ts';
import type { Random } from './optimizer.random.ts';
import type { PriorityId } from './optimizer.priorities.ts';
import type { Gene, OptimizerMode } from './optimizer.types.ts';

// The score and the ready times of the ★ (lot 8), compared by `compareFitness`.
interface Scored extends Fitness {
  genome: Gene[];
}

// One population evolving on its own (US-010): pure and synchronous, the worker calls `evolve` by slices.
export interface Island {
  problem: Problem;
  random: Random;
  population: Scored[];
  // Fitness by genome key: a genome met again is not simulated again.
  cache: Map<string, Fitness>;
  best: Scored;
  generation: number;
  // Generations since the best score last rose.
  noGain: number;
  // Rework (US-010, lot 6): the island first searches as Optimize, then goes on from its best genome with this problem.
  rework?: Problem;
  // The best build of that first search and its fitness: Rework never gives less.
  seeded?: { build: Build } & Fitness;
}

export interface IslandProgress {
  generation: number;
  noGain: number;
  bestScore: number;
  // The ready times of the ★ of the best one (lot 8): a gain on them is a gain.
  bestTargetEnds: readonly number[];
  // Rework still searching as Optimize: the generations without gain of the whole search wait.
  isSeeding: boolean;
}

interface IslandInput {
  build: Build;
  context: SimulationContext;
  mode?: OptimizerMode;
  // Lot 8: the order of the weights; the default one when absent.
  priorities?: readonly PriorityId[];
}

// The original build and mutants of it: the search never ends below the original order. Rework starts the same way.
export const createIsland = (input: IslandInput, seed: number): Island => {
  const problem = toProblem(input.build, input.context, 'optimize', input.priorities);
  const random = createRandom(seed);
  const cache = new Map<string, Fitness>();
  const original = { genome: problem.genome, ...scoreGenome(problem.genome, problem, cache) };
  const island: Island = { problem, random, cache, population: [original], best: original, generation: 0, noGain: 0 };
  while (island.population.length < POPULATION_SIZE) {
    const mutant = repair(mutateTimes(problem.genome, island), problem);
    island.population.push({ genome: mutant, ...scoreGenome(mutant, problem, cache) });
  }
  island.best = toBest(island.population);
  if (input.mode === 'rework') island.rework = toProblem(input.build, input.context, 'rework', input.priorities);
  return island;
};

// Rework: once the Optimize search stalls (or the worker's share of time is spent), the original genome, the best one
// with every step free, and mutants of it. The best build of that search, its loops without time, is scored again.
export const endSeeding = (island: Island) => {
  const { rework } = island;
  if (!rework) return;
  const seed = withoutLoopTimes(toBestBuild(island).build);
  const freed = island.best.genome.map((gene): Gene => (gene.kind === 'anchor' ? { kind: 'free', uid: gene.uid } : gene));
  island.problem = rework;
  island.rework = undefined;
  island.cache = new Map();
  island.seeded = { build: seed, ...scoreBuild(seed, rework) };
  island.population = [rework.genome, freed].map((genome) => ({ genome, ...scoreGenome(genome, rework, island.cache) }));
  while (island.population.length < POPULATION_SIZE) {
    const mutant = repair(mutateTimes(freed, island), rework);
    island.population.push({ genome: mutant, ...scoreGenome(mutant, rework, island.cache) });
  }
  island.best = toBest(island.population);
  island.noGain = 0;
};

export const isSeeding = (island: Pick<Island, 'rework'>) => island.rework !== undefined;

// Rework: the Optimize search takes SEEDING_SHARE of the time budget at most.
export const endSeedingAfter = (island: Island, elapsedMs: number, maxSearchMs: number) => {
  if (isSeeding(island) && elapsedMs >= maxSearchMs * SEEDING_SHARE) endSeeding(island);
};

// Rework: never below the best of its Optimize search.
export const toProgress = (island: Island): IslandProgress => {
  const best = island.seeded && compareFitness(island.seeded, island.best) > 0 ? island.seeded : island.best;
  return {
    generation: island.generation,
    noGain: island.noGain,
    bestScore: best.score,
    bestTargetEnds: best.targetEnds,
    isSeeding: isSeeding(island),
  };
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
      next.push({ genome: child, ...scoreGenome(child, island.problem, island.cache) });
    }
    island.population = next;
    island.generation += 1;
    const best = toBest(next);
    if (compareFitness(best, island.best) > 0) {
      island.best = best;
      island.noGain = 0;
    } else {
      island.noGain += 1;
    }
    if (isSeeding(island) && island.noGain >= NO_GAIN_GENERATIONS) endSeeding(island);
  }
  return toProgress(island);
};

// A worker stops after NO_GAIN_GENERATIONS generations without gain, or its time budget.
export const isSearchOver = ({ noGain }: Pick<IslandProgress, 'noGain'>, elapsedMs: number, maxSearchMs: number) =>
  noGain >= NO_GAIN_GENERATIONS || elapsedMs >= maxSearchMs;

// The build of the best genome after the finishing pass; the original build when no candidate is valid. Rework: the
// best build of its Optimize search when higher. Optimize and Rework: without the added supply buildings it never needs
// (lot 9), each Legion turret clicked once its unit is out (Mazar 2026-12-02). Rework: only the click times that hold, the
// same simulation (Kieirra 2026-11-30).
export const toBestBuild = (island: Island) => {
  const { build } = evaluate(island.best.genome, island.problem);
  const best = build ? toFinishedBuild(build, island.problem) : { build: island.problem.base, ...REFUSED };
  const kept = island.seeded && compareFitness(island.seeded, best) > 0 ? island.seeded : best;
  if (kept.score === -Infinity) return kept;
  const finished = withTurretsAfterUnits(withoutUselessSupply(kept, island.problem), island.problem);
  return island.problem.mode === 'rework' ? withCleanClickTimes(finished, island.problem) : finished;
};

const scoreGenome = (genome: Gene[], problem: Problem, cache: Map<string, Fitness>) => {
  const key = toGenomeKey(genome);
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const { fitness } = evaluate(genome, problem);
  cache.set(key, fitness);
  return fitness;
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

// Best first: the ★ in their order, then the highest score.
const byScore = (a: Scored, b: Scored) => -compareFitness(a, b);
