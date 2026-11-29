import { formatClock } from '../../build-order.helpers.ts';
import { toAllSteps } from '../../build-editor/build-editor.helpers.ts';
import { simulateBuild } from '../../engine/engine.ts';
import { MAX_SEARCH_MS, MAX_WORKERS, NO_GAIN_GENERATIONS, OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { toGenome } from '../optimizer.genome.ts';
import { isAnchorOrderKept, toBaseDeadlines, toScore } from '../optimizer.score.ts';
import { toWeights } from '../optimizer.weights.ts';
import type { Build, BuildCatalog, QueuedStep, TimedStep } from '../../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../../engine/engine.types.ts';
import type { OptimizeOutcome } from '../optimizer.types.ts';

// One core left to the page, 4 workers at most.
export const toWorkerCount = (hardwareConcurrency?: number) => Math.min(MAX_WORKERS, Math.max(1, (hardwareConcurrency ?? 2) - 1));

// The search of all the workers (Kieirra 2026-11-29): the best score of any of them, the generation of the furthest
// one, and that generation when the best score last rose. The slowest worker is never waited for.
export interface SearchProgress {
  bestScore: number;
  generation: number;
  gainGeneration: number;
}

export const INITIAL_SEARCH_PROGRESS: SearchProgress = { bestScore: -Infinity, generation: 0, gainGeneration: 0 };

export const toSearchProgress = (search: SearchProgress, { generation, bestScore }: Pick<SearchProgress, 'generation' | 'bestScore'>) => {
  const furthest = Math.max(search.generation, generation);
  return bestScore > search.bestScore
    ? { bestScore, generation: furthest, gainGeneration: furthest }
    : { ...search, generation: furthest };
};

export const toSearchNoGain = ({ generation, gainGeneration }: SearchProgress) => generation - gainGeneration;

// The furthest of the time budget and the generations without gain of the search; 100 only once done.
export const toPercent = ({ elapsedMs, noGain }: { elapsedMs: number; noGain: number }) =>
  Math.min(99, Math.round(Math.max(elapsedMs / MAX_SEARCH_MS, noGain / NO_GAIN_GENERATIONS) * 100));

// Never trusts the workers: each build is simulated again here, the best one applies only when it scores higher than
// the original, without error, done by the original Done, without a base later than in the original and with its
// anchors in their original order.
export const toOutcome = (original: Build, builds: Build[], context: SimulationContext): OptimizeOutcome => {
  const before = simulateBuild(original, context);
  const horizon = before.endTime;
  const weights = toWeights(context);
  const baseDeadlines = toBaseDeadlines(before, context.catalog);
  const { anchorUids } = toGenome(original, before, context);
  const scoreOf = (result: SimulationResult) =>
    toScore({ ...result, isValid: result.diagnostics.every(({ severity }) => severity !== 'error') }, horizon, weights, baseDeadlines);
  const originalScore = scoreOf(before);
  const best = builds
    .filter((build) => keepsOriginalSteps(original, build))
    .map((build) => {
      const result = simulateBuild(build, context);
      return { build, result, score: isAnchorOrderKept(result.orders, anchorUids) ? scoreOf(result) : -Infinity };
    })
    .reduce<Candidate | undefined>((kept, next) => (kept && kept.score >= next.score ? kept : next), undefined);
  const common = { doneBefore: horizon, isSupplyChecked: context.isSupplyChecked };
  if (!best || !(best.score > originalScore)) return { kind: 'no-gain', ...common };
  return {
    kind: 'gain',
    ...common,
    build: best.build,
    doneAfter: best.result.endTime,
    earlierCount: countEarlier(before, best.result),
    added: toAddedCounts(original, best.build),
  };
};

interface Candidate {
  build: Build;
  result: SimulationResult;
  score: number;
}

// 'Done 6:42 → 5:58 · -0:44 · +2 Harvester', 'Done 6:42 · 0:00 · 14 steps earlier', 'Done 6:42 · no gain'.
export const toOutcomeMessage = (outcome: OptimizeOutcome, catalog: BuildCatalog) => {
  if (outcome.kind === 'failed') return OPTIMIZER_TEXTS.failed;
  const before = Math.round(outcome.doneBefore);
  if (outcome.kind === 'no-gain') return fill(OPTIMIZER_TEXTS.noGain, { before: formatClock(before) });
  const after = Math.round(outcome.doneAfter ?? outcome.doneBefore);
  const suffix = outcome.isSupplyChecked ? '' : OPTIMIZER_TEXTS.supplySuffix;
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

const keepsOriginalSteps = (original: Build, optimized: Build) => {
  const steps = new Map(toAllSteps(optimized).map((step) => [step.uid, step]));
  return toAllSteps(original).every((step) => {
    const kept = steps.get(step.uid);
    return kept?.entityId === step.entityId && kept.producerUid === step.producerUid && toRepeat(kept) === toRepeat(step);
  });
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

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
