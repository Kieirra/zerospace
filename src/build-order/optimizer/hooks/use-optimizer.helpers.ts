import { formatClock } from '../../build-order.helpers.ts';
import { toAllSteps } from '../../build-editor/build-editor.helpers.ts';
import { toTargetUids } from '../../build-editor/build-editor.targets.ts';
import { simulateBuild } from '../../engine/engine.ts';
import { MAX_SEARCH_MS, MAX_WORKERS, NO_GAIN_GENERATIONS, OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { isFrozenStep, toGenome } from '../optimizer.genome.ts';
import { DEFAULT_PRIORITIES } from '../optimizer.priorities.ts';
import { toRemoval } from '../optimizer.removable.ts';
import { REFUSED, compareFitness, isAnchorOrderKept, isFrozenStartKept, toBaseDeadlines, toFitness, toFrozenStarts } from '../optimizer.score.ts';
import { toWeights } from '../optimizer.weights.ts';
import type { Build, BuildCatalog, QueuedStep, TimedStep } from '../../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../../engine/engine.types.ts';
import type { PriorityId } from '../optimizer.priorities.ts';
import type { Removal } from '../optimizer.removable.ts';
import type { Fitness } from '../optimizer.score.ts';
import type { OptimizeOutcome, OptimizerMode } from '../optimizer.types.ts';

// One core left to the page, 4 workers at most.
export const toWorkerCount = (hardwareConcurrency?: number) => Math.min(MAX_WORKERS, Math.max(1, (hardwareConcurrency ?? 2) - 1));

// The search of all the workers (Kieirra 2026-11-29): the best score of any of them, the generation of the furthest
// one, and that generation when the best score last rose. The slowest worker is never waited for.
export interface SearchProgress {
  bestScore: number;
  // The ★ of the best build first (lot 8), compared by `compareFitness`.
  bestTargetEnds: readonly number[];
  generation: number;
  gainGeneration: number;
}

export const INITIAL_SEARCH_PROGRESS: SearchProgress = { bestScore: -Infinity, bestTargetEnds: [], generation: 0, gainGeneration: 0 };

export const toSearchProgress = (
  search: SearchProgress,
  { generation, bestScore, bestTargetEnds = [] }: Pick<SearchProgress, 'generation' | 'bestScore'> & Partial<Pick<SearchProgress, 'bestTargetEnds'>>,
): SearchProgress => {
  const furthest = Math.max(search.generation, generation);
  const isGain = compareFitness({ score: bestScore, targetEnds: bestTargetEnds }, { score: search.bestScore, targetEnds: search.bestTargetEnds }) > 0;
  return isGain ? { bestScore, bestTargetEnds, generation: furthest, gainGeneration: furthest } : { ...search, generation: furthest };
};

export const toSearchNoGain = ({ generation, gainGeneration }: SearchProgress) => generation - gainGeneration;

// The furthest of the time budget and the generations without gain of the search; 100 only once done.
export const toPercent = ({ elapsedMs, noGain }: { elapsedMs: number; noGain: number }) =>
  Math.min(99, Math.round(Math.max(elapsedMs / MAX_SEARCH_MS, noGain / NO_GAIN_GENERATIONS) * 100));

// Never trusts the workers: each build is simulated again here, the best one applies only when it scores higher than
// the original, without error, done by the original Done, without a base later than in the original, without a frozen
// step started later and with its anchors in their original order (Rework has none, and may remove a duplicate producer
// building, or with ★ targets a step none of them needs). The score of the search: the priorities' weights, the last ★
// target first (lot 8).
export const toOutcome = (
  original: Build,
  builds: Build[],
  context: SimulationContext,
  mode: OptimizerMode = 'optimize',
  priorities: readonly PriorityId[] = DEFAULT_PRIORITIES,
): OptimizeOutcome => {
  const before = simulateBuild(original, context);
  const horizon = before.endTime;
  const weights = toWeights(context, priorities);
  const baseDeadlines = toBaseDeadlines(before, context.catalog);
  const targetUids = toTargetUids(original);
  const { anchorUids, frozen } = toGenome(original, before, context, mode);
  const frozenStarts = toFrozenStarts(before, frozen);
  const removal = toRemoval(original, context, mode);
  const fitnessOf = (result: SimulationResult) =>
    toFitness(
      { ...result, isValid: result.diagnostics.every(({ severity }) => severity !== 'error') },
      horizon,
      weights,
      baseDeadlines,
      targetUids,
    );
  const originalFitness = fitnessOf(before);
  const best = builds
    .filter((build) => keepsOriginalSteps(original, build, removal))
    .map((build) => {
      const result = simulateBuild(build, context);
      const isKept = isAnchorOrderKept(result.orders, anchorUids) && isFrozenStartKept(result.orders, frozenStarts);
      return { build, result, fitness: isKept ? fitnessOf(result) : REFUSED };
    })
    .reduce<Candidate | undefined>((kept, next) => (kept && compareFitness(kept.fitness, next.fitness) >= 0 ? kept : next), undefined);
  const common = { mode, doneBefore: horizon, isSupplyChecked: context.isSupplyChecked };
  if (!best || compareFitness(best.fitness, originalFitness) <= 0) return { kind: 'no-gain', ...common };
  return {
    kind: 'gain',
    ...common,
    build: best.build,
    doneAfter: best.result.endTime,
    earlierCount: countEarlier(before, best.result),
    added: toAddedCounts(original, best.build),
    ...(mode === 'rework' && { reworked: toReworked(original, before, best, context.catalog) }),
  };
};

interface Candidate {
  build: Build;
  result: SimulationResult;
  fitness: Fitness;
}

// 'Done 6:42 → 5:58 · -0:44 · +2 Harvester', 'Done 6:42 · 0:00 · 14 steps earlier', 'Done 6:42 · no gain'.
export const toOutcomeMessage = (outcome: OptimizeOutcome, catalog: BuildCatalog) => {
  if (outcome.kind === 'failed') return outcome.mode === 'rework' ? OPTIMIZER_TEXTS.reworkFailed : OPTIMIZER_TEXTS.failed;
  const before = Math.round(outcome.doneBefore);
  if (outcome.kind === 'no-gain') return fill(OPTIMIZER_TEXTS.noGain, { before: formatClock(before) });
  const after = Math.round(outcome.doneAfter ?? outcome.doneBefore);
  const suffix = outcome.isSupplyChecked ? '' : OPTIMIZER_TEXTS.supplySuffix;
  if (
    outcome.reworked &&
    (after < before || outcome.reworked.movedUids.length > 0 || outcome.reworked.removedCount > 0)
  ) {
    return toReworkedMessage(outcome.reworked, before, after) + suffix;
  }
  if (after >= before) {
    return fill(OPTIMIZER_TEXTS.sameDone, { before: formatClock(before), count: outcome.earlierCount ?? 0 }) + suffix;
  }
  const added = (outcome.added ?? []).map(({ entityId, count }) =>
    fill(OPTIMIZER_TEXTS.added, { count, name: catalog.get(entityId)?.name ?? entityId }),
  );
  const done = fill(OPTIMIZER_TEXTS.gain, { before: formatClock(before), after: formatClock(after), delta: formatClock(before - after) });
  return done + added.join('') + suffix;
};

// Steps of the optimized build that the original one did not have: they become the selection.
export const toAddedUids = (original: Build, optimized: Build) => {
  const uids = new Set(toAllSteps(original).map(({ uid }) => uid));
  return toAllSteps(optimized)
    .filter(({ uid }) => !uids.has(uid))
    .map(({ uid }) => uid);
};

// 'Done 6:42 → 6:20 · -0:22 · 3 moved · 1 removed', a segment at 0 left out.
const toReworkedMessage = (
  { movedUids, removedCount }: NonNullable<OptimizeOutcome['reworked']>,
  before: number,
  after: number,
) => {
  const done =
    after < before
      ? fill(OPTIMIZER_TEXTS.gain, {
          before: formatClock(before),
          after: formatClock(after),
          delta: formatClock(before - after),
        })
      : fill(OPTIMIZER_TEXTS.done, { before: formatClock(before) });
  const moved = movedUids.length > 0 ? fill(OPTIMIZER_TEXTS.moved, { count: movedUids.length }) : '';
  const removed = removedCount > 0 ? fill(OPTIMIZER_TEXTS.removed, { count: removedCount }) : '';
  return done + moved + removed;
};

// A step of the original build only leaves with Rework, when removable and another step of its entity stays (or its
// entity may leave whole, lot 8). A ★ target stays one.
const keepsOriginalSteps = (original: Build, optimized: Build, { removableUids, keptEntityIds }: Removal) => {
  const steps = new Map(toAllSteps(optimized).map((step) => [step.uid, step]));
  const entityIds = new Set(toAllSteps(optimized).map(({ entityId }) => entityId));
  return toAllSteps(original).every((step) => {
    const kept = steps.get(step.uid);
    if (!kept) return removableUids.has(step.uid) && (entityIds.has(step.entityId) || !keptEntityIds.has(step.entityId));
    if ((kept.targetRank === undefined) !== (step.targetRank === undefined)) return false;
    return kept.entityId === step.entityId && kept.producerUid === step.producerUid && toRepeat(kept) === toRepeat(step);
  });
};

const toReworked = (original: Build, before: SimulationResult, best: Candidate, catalog: BuildCatalog) => {
  const uids = new Set(toAllSteps(best.build).map(({ uid }) => uid));
  return {
    movedUids: toMovedUids(original, before, best.result, catalog),
    removedCount: toAllSteps(original).filter(({ uid }) => !uids.has(uid)).length,
  };
};

type StartedSteps = { steps: Pick<SimulationResult['steps'][number], 'stepUid' | 'startAt'>[] };

// The fewest steps of the original build to move from its start order to the new one: the steps out of the longest run
// kept in order. The n-th step of an entity faces the n-th one of the original build: two harvesters swapped move nothing.
export const toMovedUids = (original: Build, before: StartedSteps, after: StartedSteps, catalog: BuildCatalog) => {
  const steps = toAllSteps(original).filter((step) => !isFrozenStep(step, catalog));
  const index = new Map(steps.map(({ uid }, position) => [uid, position]));
  const uids = new Set(after.steps.map(({ stepUid }) => stepUid));
  // The steps kept, by start; a tie keeps the order of the build.
  const toOrder = (result: StartedSteps) => {
    const startOf = new Map(result.steps.map(({ stepUid, startAt }) => [stepUid, startAt ?? Infinity]));
    return steps
      .filter(({ uid }) => startOf.has(uid) && uids.has(uid))
      .sort(
        (a, b) =>
          (startOf.get(a.uid) ?? 0) - (startOf.get(b.uid) ?? 0) || (index.get(a.uid) ?? 0) - (index.get(b.uid) ?? 0),
      );
  };
  const ranks = new Map(toOccurrenceKeys(toOrder(before)).map((key, rank) => [key, rank]));
  const next = toOrder(after);
  const kept = toLongestRising(toOccurrenceKeys(next).map((key) => ranks.get(key) ?? 0));
  return next.filter((_, position) => !kept.has(position)).map(({ uid }) => uid);
};

// 'entity#n' for the n-th step of an entity in that order.
const toOccurrenceKeys = (steps: (TimedStep | QueuedStep)[]) => {
  const seen = new Map<string, number>();
  return steps.map(({ entityId }) => {
    const occurrence = seen.get(entityId) ?? 0;
    seen.set(entityId, occurrence + 1);
    return `${entityId}#${occurrence}`;
  });
};

// Positions of a longest strictly rising run of the values.
const toLongestRising = (values: number[]) => {
  const lengths = values.map(() => 1);
  const previous = values.map(() => -1);
  values.forEach((value, position) => {
    for (let other = 0; other < position; other += 1) {
      if (values[other] < value && lengths[other] + 1 > lengths[position]) {
        lengths[position] = lengths[other] + 1;
        previous[position] = other;
      }
    }
  });
  const kept = new Set<number>();
  let position = lengths.indexOf(Math.max(0, ...lengths));
  while (position !== -1) {
    kept.add(position);
    position = previous[position];
  }
  return kept;
};

const toRepeat = (step: TimedStep | QueuedStep) => ('repeat' in step ? step.repeat : undefined);

// Steps of the original build ready earlier than before.
const countEarlier = (before: SimulationResult, after: SimulationResult) => {
  const endOf = new Map(after.steps.map(({ stepUid, endAt }) => [stepUid, endAt]));
  return before.steps.filter(({ stepUid, endAt }) => {
    const next = endOf.get(stepUid);
    return endAt !== null && next !== null && next !== undefined && next < endAt;
  }).length;
};

const toAddedCounts = (original: Build, optimized: Build) => {
  const added = new Map<string, number>();
  const ids = new Map(toAllSteps(optimized).map(({ uid, entityId }) => [uid, entityId]));
  for (const uid of toAddedUids(original, optimized)) {
    const entityId = ids.get(uid) ?? '';
    added.set(entityId, (added.get(entityId) ?? 0) + 1);
  }
  return [...added.entries()].map(([entityId, count]) => ({ entityId, count })).sort((a, b) => b.count - a.count);
};

export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
